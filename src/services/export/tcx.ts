import type { SessionLap, SessionRecord, TelemetrySample } from '@/types';
import { APP } from '@/config/app';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function iso(ts: number): string {
  return new Date(ts).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function trackpoint(sample: TelemetrySample, start: number): string {
  const time = iso(start + sample.t * 1000);
  const hr = sample.hr > 0 ? `<HeartRateBpm><Value>${Math.round(sample.hr)}</Value></HeartRateBpm>` : '';
  const cadence = sample.cadence > 0 ? `<Cadence>${Math.round(sample.cadence)}</Cadence>` : '';
  return [
    '<Trackpoint>',
    `<Time>${time}</Time>`,
    `<AltitudeMeters>${sample.elevation.toFixed(1)}</AltitudeMeters>`,
    `<DistanceMeters>${sample.distance.toFixed(1)}</DistanceMeters>`,
    hr,
    cadence,
    '<Extensions>',
    '<TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2">',
    `<Speed>${(sample.speed / 3.6).toFixed(3)}</Speed>`,
    `<Watts>${Math.round(sample.power)}</Watts>`,
    '</TPX>',
    '</Extensions>',
    '</Trackpoint>',
  ].join('');
}

function lapXml(params: {
  start: number;
  startT: number;
  endT: number;
  duration: number;
  distance: number;
  calories: number;
  samples: TelemetrySample[];
  fallbackAvgHr: number;
  fallbackMaxHr: number;
  fallbackCadence: number;
}): string {
  const { samples } = params;
  const hrValues = samples.filter(s => s.hr > 0).map(s => s.hr);
  const cadenceValues = samples.filter(s => s.cadence > 0).map(s => s.cadence);
  const avgHr = hrValues.length
    ? Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length)
    : Math.round(params.fallbackAvgHr);
  const maxHr = hrValues.length ? Math.max(...hrValues) : Math.round(params.fallbackMaxHr);
  const avgCadence = cadenceValues.length
    ? Math.round(cadenceValues.reduce((a, b) => a + b, 0) / cadenceValues.length)
    : Math.round(params.fallbackCadence);
  const maxSpeed = samples.length ? Math.max(...samples.map(s => s.speed)) / 3.6 : 0;
  const trackpoints = samples.map(s => trackpoint(s, params.start)).join('');

  return `<Lap StartTime="${iso(params.start + params.startT * 1000)}">
        <TotalTimeSeconds>${params.duration.toFixed(1)}</TotalTimeSeconds>
        <DistanceMeters>${params.distance.toFixed(1)}</DistanceMeters>
        <MaximumSpeed>${maxSpeed.toFixed(3)}</MaximumSpeed>
        <Calories>${Math.max(0, Math.round(params.calories))}</Calories>
        <AverageHeartRateBpm><Value>${avgHr}</Value></AverageHeartRateBpm>
        <MaximumHeartRateBpm><Value>${maxHr}</Value></MaximumHeartRateBpm>
        <Intensity>Active</Intensity>
        <Cadence>${avgCadence}</Cadence>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>${trackpoints}</Track>
      </Lap>`;
}

/**
 * Genera un TCX válido (Training Center Database v2) a partir de una sesión.
 * Compatible con Strava, Garmin Connect y TrainingPeaks. Exporta una vuelta por
 * split cuando la sesión tiene laps; si no, una única vuelta.
 */
export function sessionToTcx(session: SessionRecord): string {
  const start = session.date;
  const startIso = iso(start);
  const samples = session.samples ?? [];
  const laps: SessionLap[] = session.laps && session.laps.length > 1 ? session.laps : [];

  const lapStrings = laps.length
    ? laps
        .map((lap, index) => {
          const isLast = index === laps.length - 1;
          const lapSamples = samples.filter(s => s.t >= lap.startT && (isLast ? s.t <= lap.endT : s.t < lap.endT));
          return lapXml({
            start,
            startT: lap.startT,
            endT: lap.endT,
            duration: lap.duration,
            distance: lap.distance,
            calories: session.duration > 0 ? (session.calories * lap.duration) / session.duration : 0,
            samples: lapSamples,
            fallbackAvgHr: lap.avgHr,
            fallbackMaxHr: session.maxHr,
            fallbackCadence: session.avgCadence,
          });
        })
        .join('\n      ')
    : lapXml({
        start,
        startT: 0,
        endT: session.duration,
        duration: session.duration,
        distance: session.distance,
        calories: session.calories,
        samples,
        fallbackAvgHr: session.avgHr,
        fallbackMaxHr: session.maxHr,
        fallbackCadence: session.avgCadence,
      });

  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
  <Activities>
    <Activity Sport="Biking">
      <Id>${startIso}</Id>
      ${lapStrings}
      <Creator xsi:type="Device_t">
        <Name>${escapeXml(APP.name)}</Name>
        <UnitId>0</UnitId>
        <ProductID>0</ProductID>
        <Version>
          <VersionMajor>1</VersionMajor>
          <VersionMinor>0</VersionMinor>
        </Version>
      </Creator>
    </Activity>
  </Activities>
  <Author xsi:type="Application_t">
    <Name>${escapeXml(APP.name)}</Name>
    <Build>
      <Version>
        <VersionMajor>1</VersionMajor>
        <VersionMinor>0</VersionMinor>
      </Version>
    </Build>
    <LangID>en</LangID>
    <PartNumber>${escapeXml(APP.developer)}</PartNumber>
  </Author>
</TrainingCenterDatabase>`;
}
