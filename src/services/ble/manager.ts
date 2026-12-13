import { BLE } from '@/config/ble';
import type { SensorKind, SensorStatus, TrainerMetrics } from '@/types';
import type { BleEvents, TrainerCommand } from './types';
import { SENSOR_LABELS } from './types';
import {
  parseIndoorBikeData,
  parseControlResponse,
  requestControlCommand,
  startCommand,
  stopCommand,
  targetPowerCommand,
  resistanceCommand,
  simulationCommand,
  spinDownCommand,
  ftmsResultLabel,
  ftmsOpcodeLabel,
} from './ftms';
import { parseHeartRate } from './hr';
import { parseCsc, parseCyclingPower, resetCscCadence, resetPowerCadence } from './power';
import { buttonCode, controllerCode, decodeControllerNotification, isZwiftDevice, ZWIFT_RIDE_ON } from './zwift';

type NotifyListener = (ev: Event) => void;

/**
 * Gestor central de conexiones BLE. Permite conectar a la vez rodillo,
 * pulsómetro, potenciómetro, sensor de cadencia y mando, y expone eventos
 * tipados hacia la UI.
 */
class BleManager {
  private events: BleEvents = {};
  private devices = new Map<SensorKind, BluetoothDevice>();
  private statuses = new Map<SensorKind, SensorStatus>();
  private listeners = new Map<string, NotifyListener>();
  private trainerMetrics: TrainerMetrics = { power: 0, cadence: 0, speedKmh: 0 };
  private trainerControl: BluetoothRemoteGATTCharacteristic | null = null;
  private controlQueue: Promise<void> = Promise.resolve();
  private controlWaiters: Array<{ opcode: number; resolve: (ok: boolean) => void }> = [];
  private externalPower: number | null = null;
  private externalCadence: number | null = null;
  /** Mandos conectados a la vez (izquierdo + derecho), por device.id. */
  private controllerDevices = new Map<string, BluetoothDevice>();
  /** Canal de escritura de cada mando (por device.id), para RideOn/keepalive. */
  private controllerWrites = new Map<string, BluetoothRemoteGATTCharacteristic>();
  /** Último estado de botones de cada mando, para emitir sólo pulsaciones nuevas. */
  private controllerPressed = new Map<string, Set<number>>();

  setEvents(events: BleEvents): void {
    this.events = events;
  }

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth;
  }

  private log(message: string, level: 'info' | 'warn' | 'error' = 'info'): void {
    this.events.onLog?.({ at: Date.now(), level, message });
  }

  private emitStatus(kind: SensorKind, connected: boolean, name?: string, battery?: number): void {
    const status: SensorStatus = { kind, connected, name, battery };
    this.statuses.set(kind, status);
    this.events.onSensorStatus?.(status);
  }

  getStatuses(): SensorStatus[] {
    return [...this.statuses.values()];
  }

  isConnected(kind: SensorKind): boolean {
    return this.statuses.get(kind)?.connected ?? false;
  }

  getTrainerMetrics(): TrainerMetrics {
    return this.trainerMetrics;
  }

  getExternalPower(): number | null {
    return this.externalPower;
  }

  getExternalCadence(): number | null {
    return this.externalCadence;
  }

  private async readBattery(device: BluetoothDevice): Promise<number | undefined> {
    try {
      if (!device.gatt?.connected) return undefined;
      const service = await device.gatt.getPrimaryService(BLE.services.battery);
      const level = await service.getCharacteristic(BLE.characteristics.batteryLevel);
      const value = await level.readValue();
      return value.getUint8(0);
    } catch {
      return undefined;
    }
  }

  private wireDisconnect(kind: SensorKind, device: BluetoothDevice): void {
    device.addEventListener('gattserverdisconnected', () => {
      if (this.devices.get(kind) === device) this.devices.delete(kind);
      if (kind === 'trainer') {
        this.trainerControl = null;
        this.cancelControlWaiters();
      }
      if (kind === 'controller') {
        this.controllerWrites.delete(device.id);
        this.controllerPressed.delete(device.id);
        this.controllerDevices.delete(device.id);
        const remaining = [...this.controllerDevices.values()];
        if (remaining.length) this.devices.set('controller', remaining[0]);
        this.emitStatus('controller', remaining.length > 0, remaining[0]?.name ?? undefined);
        this.log(`Mando desconectado${remaining.length ? ` · quedan ${remaining.length}` : ''}`, 'warn');
        return;
      }
      if (kind === 'power') resetPowerCadence();
      if (kind === 'cadence') resetCscCadence();
      this.emitStatus(kind, false);
      this.log(`${SENSOR_LABELS[kind]} desconectado`, 'warn');
    });
  }

  private async subscribe(characteristic: BluetoothRemoteGATTCharacteristic, listener: NotifyListener): Promise<void> {
    const key = characteristic.uuid + (characteristic.service.device.id ?? '');
    const previous = this.listeners.get(key);
    if (previous) characteristic.removeEventListener('characteristicvaluechanged', previous);
    characteristic.addEventListener('characteristicvaluechanged', listener);
    this.listeners.set(key, listener);
    await characteristic.startNotifications();
  }

  private async requestDevice(options: BluetoothRequestDeviceOptions): Promise<BluetoothDevice> {
    if (!navigator.bluetooth) {
      throw new Error('Web Bluetooth no está disponible. Usa Chrome/Edge en escritorio o Android con HTTPS.');
    }
    return navigator.bluetooth.requestDevice(options);
  }

  /* ---------------------------------------------------------------- */
  /* Rodillo FTMS                                                     */
  /* ---------------------------------------------------------------- */

  async connectTrainer(): Promise<boolean> {
    try {
      const device = await this.requestDevice({
        filters: [{ services: [BLE.services.ftms] }],
        optionalServices: [...BLE.optionalServices],
      });
      if (!device.gatt) throw new Error('El dispositivo no expone GATT.');
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(BLE.services.ftms);
      const data = await service.getCharacteristic(BLE.characteristics.indoorBikeData);
      await this.subscribe(data, event => {
        const char = event.target as BluetoothRemoteGATTCharacteristic;
        if (!char.value) return;
        const metrics = parseIndoorBikeData(char.value);
        this.trainerMetrics = {
          power: metrics.hasPower ? metrics.power : 0,
          cadence: metrics.hasCadence ? metrics.cadence : this.trainerMetrics.cadence,
          speedKmh: metrics.hasSpeed ? metrics.speedKmh : this.trainerMetrics.speedKmh,
          resistance: metrics.resistance ?? this.trainerMetrics.resistance,
        };
        this.events.onTrainerMetrics?.(this.trainerMetrics);
      });

      try {
        this.trainerControl = await service.getCharacteristic(BLE.characteristics.indoorBikeControlPoint);
        await this.subscribe(this.trainerControl, event => {
          const char = event.target as BluetoothRemoteGATTCharacteristic;
          if (!char.value) return;
          const res = parseControlResponse(char.value);
          const index = this.controlWaiters.findIndex(w => w.opcode === res.requestOpcode);
          if (index >= 0) {
            const [waiter] = this.controlWaiters.splice(index, 1);
            waiter.resolve(res.success);
          }
          this.events.onControlResponse?.(res.requestOpcode, res.resultCode, res.success);
          if (!res.success) {
            this.log(`FTMS ${ftmsOpcodeLabel(res.requestOpcode)}: ${ftmsResultLabel(res.resultCode)}`, 'warn');
          }
        });
      } catch {
        this.trainerControl = null;
        this.log('El rodillo no expone Indoor Bike Control Point (modo sólo lectura).', 'warn');
      }

      this.devices.set('trainer', device);
      this.wireDisconnect('trainer', device);
      const battery = await this.readBattery(device);
      this.emitStatus('trainer', true, device.name ?? 'Rodillo FTMS', battery);
      this.log(`Rodillo conectado: ${device.name ?? 'FTMS'}`);
      if (this.trainerControl) {
        // Algunos rodillos (Elite, Tacx…) necesitan un instante tras conectar
        // antes de aceptar el control point.
        await new Promise(resolve => setTimeout(resolve, 250));
        let controlled = await this.enqueueControl(requestControlCommand());
        if (!controlled) {
          await new Promise(resolve => setTimeout(resolve, 400));
          controlled = await this.enqueueControl(requestControlCommand());
        }
        if (controlled) {
          const started = await this.enqueueControl(startCommand());
          if (!started) this.log('FTMS Start/Resume no confirmado; se intentará controlar igualmente.', 'warn');
        } else {
          this.log('No se pudo obtener el control del rodillo (¿otra app o dispositivo conectado?).', 'warn');
        }
      }
      return true;
    } catch (err) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        this.log('No se seleccionó ningún rodillo.', 'info');
      } else {
        this.log(`Error conectando rodillo: ${(err as Error).message}`, 'error');
      }
      return false;
    }
  }

  /** Serializa las escrituras del control point (FTMS exige una respuesta por comando). */
  private enqueueControl(command: Uint8Array): Promise<boolean> {
    const control = this.trainerControl;
    if (!control) return Promise.resolve(false);
    const job = this.controlQueue.then(async () => {
      const response = this.waitForControlResponse(command[0]);
      try {
        await this.writeCharacteristic(control, command);
      } catch (err) {
        this.log(`Error escribiendo en FTMS: ${(err as Error).message}`, 'error');
        return false;
      }
      const ok = await response;
      await new Promise(resolve => setTimeout(resolve, 120));
      return ok;
    });
    // La cola no debe romperse si un comando falla.
    this.controlQueue = job.then(
      () => undefined,
      () => undefined,
    );
    return job;
  }

  /** Espera la respuesta (indicación 0x80) del control point para un opcode. */
  private waitForControlResponse(opcode: number, timeoutMs = 1600): Promise<boolean> {
    return new Promise<boolean>(resolve => {
      const waiter = {
        opcode,
        resolve: (ok: boolean) => {
          window.clearTimeout(timer);
          resolve(ok);
        },
      };
      const timer = window.setTimeout(() => {
        this.controlWaiters = this.controlWaiters.filter(w => w !== waiter);
        resolve(false);
      }, timeoutMs);
      this.controlWaiters.push(waiter);
    });
  }

  private cancelControlWaiters(): void {
    const waiters = this.controlWaiters;
    this.controlWaiters = [];
    for (const waiter of waiters) waiter.resolve(false);
  }

  /** Escritura compatible con implementaciones parciales de Web Bluetooth. */
  private async writeCharacteristic(
    characteristic: BluetoothRemoteGATTCharacteristic,
    command: Uint8Array,
  ): Promise<void> {
    const value = command as unknown as BufferSource;
    if (characteristic.properties.write && typeof characteristic.writeValueWithResponse === 'function') {
      await characteristic.writeValueWithResponse(value);
    } else if (
      characteristic.properties.writeWithoutResponse &&
      typeof characteristic.writeValueWithoutResponse === 'function'
    ) {
      await characteristic.writeValueWithoutResponse(value);
    } else {
      await characteristic.writeValue(value);
    }
  }

  async sendTrainer(command: TrainerCommand): Promise<void> {
    if (!this.trainerControl) {
      this.log('No hay control point disponible en el rodillo.', 'warn');
      return;
    }
    switch (command.mode) {
      case 'erg':
        await this.enqueueControl(targetPowerCommand(command.targetPower ?? 100));
        break;
      case 'sim':
        await this.enqueueControl(
          simulationCommand({
            grade: command.grade ?? 0,
            windSpeed: command.windSpeed,
            rollingResistance: command.rollingResistance,
            windResistance: command.windResistance,
          }),
        );
        break;
      case 'resistance':
        await this.enqueueControl(resistanceCommand(command.resistance ?? 0));
        break;
      case 'start':
        await this.enqueueControl(startCommand());
        break;
      case 'pause':
        await this.enqueueControl(stopCommand(true));
        break;
      case 'stop':
        await this.enqueueControl(stopCommand(false));
        break;
      case 'calibrate':
        await this.enqueueControl(spinDownCommand(true));
        break;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Pulsómetro                                                        */
  /* ---------------------------------------------------------------- */

  async connectHeartRate(): Promise<boolean> {
    try {
      const device = await this.requestDevice({
        filters: [{ services: [BLE.services.heartRate] }],
        optionalServices: [BLE.services.battery],
      });
      const server = await device.gatt!.connect();
      const service = await server.getPrimaryService(BLE.services.heartRate);
      const char = await service.getCharacteristic(BLE.characteristics.heartRateMeasurement);
      await this.subscribe(char, event => {
        const c = event.target as BluetoothRemoteGATTCharacteristic;
        if (!c.value) return;
        const reading = parseHeartRate(c.value);
        if (reading.bpm > 0) this.events.onHeartRate?.(reading.bpm);
      });
      this.devices.set('hr', device);
      this.wireDisconnect('hr', device);
      const battery = await this.readBattery(device);
      this.emitStatus('hr', true, device.name ?? 'Pulsómetro', battery);
      this.log(`Pulsómetro conectado: ${device.name ?? 'HR'}`);
      return true;
    } catch (err) {
      this.log(
        `Error conectando pulsómetro: ${(err as Error).message}`,
        err instanceof Error && err.name === 'NotFoundError' ? 'info' : 'error',
      );
      return false;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Potenciómetro / cadencia                                          */
  /* ---------------------------------------------------------------- */

  async connectPower(): Promise<boolean> {
    try {
      const device = await this.requestDevice({
        filters: [{ services: [BLE.services.cyclingPower] }],
        optionalServices: [BLE.services.battery],
      });
      const server = await device.gatt!.connect();
      const service = await server.getPrimaryService(BLE.services.cyclingPower);
      const char = await service.getCharacteristic(BLE.characteristics.cyclingPowerMeasurement);
      await this.subscribe(char, event => {
        const c = event.target as BluetoothRemoteGATTCharacteristic;
        if (!c.value) return;
        const reading = parseCyclingPower(c.value);
        this.externalPower = reading.power;
        if (reading.cadence) this.externalCadence = reading.cadence;
        this.events.onPower?.(reading.power, reading.cadence);
      });
      this.devices.set('power', device);
      this.wireDisconnect('power', device);
      const battery = await this.readBattery(device);
      this.emitStatus('power', true, device.name ?? 'Potenciómetro', battery);
      this.log(`Potenciómetro conectado: ${device.name ?? 'CPS'}`);
      return true;
    } catch (err) {
      this.log(
        `Error conectando potenciómetro: ${(err as Error).message}`,
        err instanceof Error && err.name === 'NotFoundError' ? 'info' : 'error',
      );
      return false;
    }
  }

  async connectCadence(): Promise<boolean> {
    try {
      const device = await this.requestDevice({
        filters: [{ services: [BLE.services.cyclingSpeedCadence] }],
        optionalServices: [BLE.services.battery],
      });
      const server = await device.gatt!.connect();
      const service = await server.getPrimaryService(BLE.services.cyclingSpeedCadence);
      const char = await service.getCharacteristic(BLE.characteristics.cscMeasurement);
      await this.subscribe(char, event => {
        const c = event.target as BluetoothRemoteGATTCharacteristic;
        if (!c.value) return;
        const reading = parseCsc(c.value);
        if (reading.cadence) {
          this.externalCadence = reading.cadence;
          this.events.onCadence?.(reading.cadence);
        }
      });
      this.devices.set('cadence', device);
      this.wireDisconnect('cadence', device);
      const battery = await this.readBattery(device);
      this.emitStatus('cadence', true, device.name ?? 'Sensor cadencia', battery);
      this.log(`Sensor de cadencia conectado: ${device.name ?? 'CSC'}`);
      return true;
    } catch (err) {
      this.log(
        `Error conectando cadencia: ${(err as Error).message}`,
        err instanceof Error && err.name === 'NotFoundError' ? 'info' : 'error',
      );
      return false;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Mandos / controladores BLE                                       */
  /* ---------------------------------------------------------------- */

  async connectController(generic = false): Promise<boolean> {
    try {
      const options: BluetoothRequestDeviceOptions = generic
        ? { acceptAllDevices: true, optionalServices: [...BLE.optionalServices] }
        : {
            filters: [
              { namePrefix: 'Zwift' },
              { services: [BLE.services.zwiftClick] },
              { services: [BLE.services.zwiftRide] },
            ],
            optionalServices: [...BLE.optionalServices],
          };
      const device = await this.requestDevice(options);
      const server = await device.gatt!.connect();
      const services = await server.getPrimaryServices();
      let subscribed = 0;
      let writeChar: BluetoothRemoteGATTCharacteristic | null = null;
      let fallbackWrite: BluetoothRemoteGATTCharacteristic | null = null;
      for (const service of services) {
        const chars = await service.getCharacteristics();
        for (const char of chars) {
          if (char.properties.write || char.properties.writeWithoutResponse) {
            if (!fallbackWrite) fallbackWrite = char;
            // El canal 0003 es el de escritura del protocolo Zwift (RideOn/RESET).
            if (!writeChar && char.uuid.startsWith('00000003-')) writeChar = char;
          }
          if (!char.properties.notify && !char.properties.indicate) continue;
          await this.subscribe(char, event => {
            const c = event.target as BluetoothRemoteGATTCharacteristic;
            if (!c.value) return;
            this.handleControllerNotification(device, c.uuid, c.value);
          });
          subscribed++;
        }
      }
      if (subscribed === 0) throw new Error('El dispositivo no tiene notificaciones utilizables.');
      const write = writeChar ?? fallbackWrite;
      if (write) this.controllerWrites.set(device.id, write);
      this.controllerDevices.set(device.id, device);
      this.devices.set('controller', device);
      this.wireDisconnect('controller', device);
      this.emitStatus('controller', true, device.name ?? 'Mando BLE');
      this.log(`Mando conectado: ${device.name ?? 'BLE'} (${subscribed} canales)`);
      if (isZwiftDevice(device.name)) {
        // Los Click/Play necesitan el handshake para reportar correctamente los botones.
        await this.writeController(device.id, ZWIFT_RIDE_ON, 'RideOn');
      }
      return true;
    } catch (err) {
      this.log(
        `Error conectando mando: ${(err as Error).message}`,
        err instanceof Error && err.name === 'NotFoundError' ? 'info' : 'error',
      );
      return false;
    }
  }

  /**
   * Procesa una notificación de mando. Los Zwift Click/Play envían el estado de
   * todos sus botones en una máscara (bit a 0 = pulsado), por lo que hay que
   * decodificarla y emitir una pulsación por botón, no un código por paquete.
   */
  private handleControllerNotification(device: BluetoothDevice, characteristicUuid: string, view: DataView): void {
    const name = device.name ?? 'Mando BLE';
    const message = decodeControllerNotification(view);
    switch (message.kind) {
      case 'buttons': {
        // En los Zwift los botones llegan por el canal asíncrono (0002); el 0004
        // es de indicaciones y puede repetir o mezclar datos.
        if (isZwiftDevice(device.name) && !characteristicUuid.startsWith('00000002-')) return;
        const previous = this.controllerPressed.get(device.id) ?? new Set<number>();
        const current = new Set(message.pressedBits);
        this.controllerPressed.set(device.id, current);
        for (const bit of current) {
          if (previous.has(bit)) continue;
          this.events.onControllerButton?.(buttonCode(bit), device.id, name);
        }
        return;
      }
      case 'keepalive':
        if (isZwiftDevice(device.name)) void this.writeController(device.id, ZWIFT_RIDE_ON, 'RideOn (keepalive)');
        return;
      case 'battery':
        if (message.percent !== undefined) this.log(`Batería del mando (${name}): ${message.percent}%`);
        return;
      case 'challenge':
        this.log('Mando Zwift: challenge de desbloqueo recibido.', 'info');
        return;
      default: {
        // Mandos genéricos: mantenemos el comportamiento anterior (código crudo).
        const code = controllerCode(view);
        if (isZwiftDevice(device.name)) {
          this.log(`Mando Zwift: notificación no reconocida ${code}`, 'info');
        } else {
          this.events.onControllerButton?.(code, device.id, name);
        }
      }
    }
  }

  private async writeController(deviceId: string, command: Uint8Array, label: string): Promise<void> {
    const characteristic = this.controllerWrites.get(deviceId);
    if (!characteristic) return;
    try {
      await this.writeCharacteristic(characteristic, command);
    } catch (err) {
      this.log(`Error escribiendo en el mando (${label}): ${(err as Error).message}`, 'warn');
    }
  }

  /* ---------------------------------------------------------------- */
  /* Desconexión                                                       */
  /* ---------------------------------------------------------------- */

  disconnect(kind: SensorKind): void {
    if (kind === 'controller') {
      // Un mando nunca debe dejar huérfano al otro.
      for (const controller of this.controllerDevices.values()) {
        try {
          controller.gatt?.disconnect();
        } catch {
          /* ignorado */
        }
      }
      this.controllerDevices.clear();
      this.controllerWrites.clear();
      this.controllerPressed.clear();
      this.devices.delete('controller');
      this.emitStatus('controller', false);
      return;
    }
    const device = this.devices.get(kind);
    try {
      device?.gatt?.disconnect();
    } catch {
      /* ignorado */
    }
    this.devices.delete(kind);
    if (kind === 'trainer') {
      this.trainerControl = null;
      this.cancelControlWaiters();
      this.trainerMetrics = { power: 0, cadence: 0, speedKmh: 0 };
    }
    if (kind === 'power') this.externalPower = null;
    if (kind === 'cadence') this.externalCadence = null;
    this.emitStatus(kind, false);
  }

  disconnectAll(): void {
    for (const kind of [...this.devices.keys()]) this.disconnect(kind);
  }
}

export const bleManager = new BleManager();
