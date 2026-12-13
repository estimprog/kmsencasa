/**
 * UUIDs y constantes Bluetooth usadas por KmsEnCasa.
 * Referencia: Bluetooth SIG - Fitness Machine Service (FTMS), Heart Rate,
 * Cycling Power, Cycling Speed & Cadence y los servicios propietarios de Zwift.
 */
export const BLE = {
  services: {
    ftms: '00001826-0000-1000-8000-00805f9b34fb',
    heartRate: '0000180d-0000-1000-8000-00805f9b34fb',
    cyclingPower: '00001818-0000-1000-8000-00805f9b34fb',
    cyclingSpeedCadence: '00001816-0000-1000-8000-00805f9b34fb',
    battery: '0000180f-0000-1000-8000-00805f9b34fb',
    deviceInformation: '0000180a-0000-1000-8000-00805f9b34fb',
    zwiftClick: '00000001-19ca-4651-86e5-fa29dcdd09d1',
    zwiftPlay: '00000001-19ca-4651-86e5-fa29dcdd09d1',
    /** Servicio «ride» que anuncian los Click/Play v2 (características 0002/0003/0004). */
    zwiftRide: '0000fc82-0000-1000-8000-00805f9b34fb',
  },
  characteristics: {
    indoorBikeData: '00002ad2-0000-1000-8000-00805f9b34fb',
    indoorBikeControlPoint: '00002ad9-0000-1000-8000-00805f9b34fb',
    fitnessMachineStatus: '00002ada-0000-1000-8000-00805f9b34fb',
    fitnessMachineFeature: '00002acc-0000-1000-8000-00805f9b34fb',
    supportedPowerRange: '00002ad8-0000-1000-8000-00805f9b34fb',
    heartRateMeasurement: '00002a37-0000-1000-8000-00805f9b34fb',
    bodySensorLocation: '00002a38-0000-1000-8000-00805f9b34fb',
    cyclingPowerMeasurement: '00002a63-0000-1000-8000-00805f9b34fb',
    cyclingPowerControlPoint: '00002a66-0000-1000-8000-00805f9b34fb',
    cyclingPowerFeature: '00002a65-0000-1000-8000-00805f9b34fb',
    cscMeasurement: '00002a5b-0000-1000-8000-00805f9b34fb',
    cscFeature: '00002a5c-0000-1000-8000-00805f9b34fb',
    batteryLevel: '00002a19-0000-1000-8000-00805f9b34fb',
    manufacturerName: '00002a29-0000-1000-8000-00805f9b34fb',
    modelNumber: '00002a24-0000-1000-8000-00805f9b34fb',
    serialNumber: '00002a25-0000-1000-8000-00805f9b34fb',
    firmwareRevision: '00002a26-0000-1000-8000-00805f9b34fb',
    zwiftClickNotify: '00000002-19ca-4651-86e5-fa29dcdd09d1',
    zwiftPlayNotify: '00000002-19ca-4651-86e5-fa29dcdd09d1',
    /** Canal de escritura (RideOn, RESET). */
    zwiftClickWrite: '00000003-19ca-4651-86e5-fa29dcdd09d1',
    /** Canal de indicaciones síncronas. */
    zwiftClickSync: '00000004-19ca-4651-86e5-fa29dcdd09d1',
  },
  /** Opcodes del FTMS Indoor Bike Control Point. */
  ftms: {
    requestControl: 0x00,
    reset: 0x01,
    setTargetResistance: 0x04,
    setTargetPower: 0x05,
    startResume: 0x07,
    stopPause: 0x08,
    setTargetCadence: 0x09,
    setSimulationParams: 0x11,
    responseCode: 0x80,
    spinDownControl: 0x0d,
  },
  /** Valores del campo "result code" de las respuestas FTMS. */
  ftmsResult: {
    success: 0x01,
    notSupported: 0x02,
    invalidParameter: 0x03,
    operationFailed: 0x04,
    controlNotPermitted: 0x05,
  },
  /** Servicios opcionales pedidos al abrir el selector del navegador. */
  optionalServices: [
    '00001826-0000-1000-8000-00805f9b34fb',
    '0000180d-0000-1000-8000-00805f9b34fb',
    '00001818-0000-1000-8000-00805f9b34fb',
    '00001816-0000-1000-8000-00805f9b34fb',
    '0000180f-0000-1000-8000-00805f9b34fb',
    '0000180a-0000-1000-8000-00805f9b34fb',
    '00000001-19ca-4651-86e5-fa29dcdd09d1',
    '0000fc82-0000-1000-8000-00805f9b34fb',
  ],
} as const;

/** Nombres comerciales que intentamos reconocer al escanear. */
export const KNOWN_DEVICES = {
  zwiftClickPrefix: 'Zwift Click',
  zwiftPlayPrefix: 'Zwift Play',
  zwiftHub: 'Zwift Hub',
} as const;
