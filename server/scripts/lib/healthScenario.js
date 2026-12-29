/**
 * Demo equipment health: one status topic for all equipment and one detail
 * topic per equipment, each with its own (nested) JSON structure.
 */
export const HEALTH_STATUS_TOPIC = 'health.status';
export const HEALTH_DETAIL_TOPICS = [
  { topic: 'health.radar', equipment: 'RADAR' },
  { topic: 'health.sonar', equipment: 'SONAR' },
  { topic: 'health.ais', equipment: 'AIS' },
  { topic: 'health.gps', equipment: 'GPS' },
  { topic: 'health.esm', equipment: 'ESM' },
];

const vary = (base, spread, digits = 1) => Number((base + (Math.random() - 0.5) * 2 * spread).toFixed(digits));

export function createHealthScenario() {
  let n = 0;

  return function step() {
    n += 1;
    const timeStamp = Date.now();
    const header = { messageId: n, timeStamp, source: 'HEALTH_MONITOR' };
    const sonarFault = n % 20 < 12; // the sonar breaks down and recovers, to show live changes

    const status = {
      header,
      equipmentList: [
        { equipmentId: 'RADAR', name: 'Surveillance Radar', healthStatus: 'HEALTHY', mode: 'TRACK_WHILE_SCAN', location: { deck: 4, compartment: 'Mast' } },
        { equipmentId: 'SONAR', name: 'Hull Sonar', healthStatus: sonarFault ? 'NOT_HEALTHY' : 'HEALTHY', mode: 'PASSIVE', location: { deck: -2, compartment: 'Bow dome' }, activeFaults: sonarFault ? ['SNR-104', 'SNR-221'] : [] },
        { equipmentId: 'AIS', name: 'AIS Receiver', healthStatus: 'HEALTHY', mode: 'RECEIVE_ONLY' },
        { equipmentId: 'GPS', name: 'GPS / Navigation', healthStatus: 'HEALTHY', mode: 'DIFFERENTIAL' },
        { equipmentId: 'ESM', name: 'ESM Suite', healthStatus: 'NOT_HEALTHY', mode: 'STANDBY', reason: 'Receiver band 3 calibration expired' },
        { equipmentId: 'EO_IR', name: 'EO/IR Camera', healthStatus: 'UNAVAILABLE', reason: 'No link' },
      ],
    };

    const radar = {
      header: { ...header, source: 'RADAR' },
      operatingHours: 12843.5,
      transmitter: {
        powerKw: vary(24, 0.6),
        frequencyGhz: 3.05,
        cooling: { state: 'RUNNING', coolantTempC: vary(41, 1.5), pumps: [{ id: 'P1', rpm: Math.round(vary(2950, 25, 0)), running: true }, { id: 'P2', rpm: 0, running: false }] },
      },
      antenna: { rotationRpm: vary(15, 0.1, 2), azimuthDeg: Number(((n * 90) % 360).toFixed(1)), tiltDeg: 0.4 },
      modules: [
        { module: 'TX-1', state: 'OK', temperatureC: vary(52, 2), voltages: { v5: vary(5, 0.05, 2), v12: vary(12, 0.1, 2) } },
        { module: 'TX-2', state: 'OK', temperatureC: vary(54, 2), voltages: { v5: vary(5, 0.05, 2), v12: vary(12, 0.1, 2) } },
        {
          module: 'SIGNAL-PROC',
          state: 'OK',
          temperatureC: vary(61, 2),
          boards: [
            { slot: 1, type: 'DSP', loadPct: vary(48, 8, 0), errors: [] },
            { slot: 2, type: 'FPGA', loadPct: vary(63, 6, 0), errors: [{ code: 'E-17', count: 2, last: { at: timeStamp - 3600000, text: 'CRC retry' } }] },
          ],
        },
      ],
      builtInTest: { lastRun: '2026-09-30T04:00:00Z', passed: true, failedTests: [] },
    };

    const sonar = {
      header: { ...header, source: 'SONAR' },
      array: { elements: 512, failedElements: sonarFault ? [17, 18, 203] : [], sensitivityDb: sonarFault ? -192.4 : -186.1 },
      waterTemperatureC: vary(17.2, 0.2),
      soundSpeedMs: vary(1512, 1),
      faults: sonarFault
        ? [
            { code: 'SNR-104', severity: 'MAJOR', component: { name: 'Preamplifier 3', serial: 'PA-0093' }, text: 'Output below threshold' },
            { code: 'SNR-221', severity: 'MINOR', component: { name: 'Beamformer', serial: 'BF-0011' }, text: 'Reduced element count' },
          ]
        : [],
    };

    const ais = {
      header: { ...header, source: 'AIS' },
      channels: [
        { channel: 'A', frequencyMhz: 161.975, messagesPerMin: Math.round(vary(74, 9, 0)), signalDbm: vary(-83, 3, 0) },
        { channel: 'B', frequencyMhz: 162.025, messagesPerMin: Math.round(vary(69, 9, 0)), signalDbm: vary(-85, 3, 0) },
      ],
      vesselsInRange: 6,
      firmware: { version: '4.2.1', upToDate: true },
    };

    const gps = {
      header: { ...header, source: 'GPS' },
      fix: { type: '3D', hdop: vary(0.8, 0.1, 2), accuracyM: vary(1.6, 0.3) },
      satellites: [
        { prn: 5, elevationDeg: 62, snrDb: vary(44, 2, 0), used: true },
        { prn: 12, elevationDeg: 41, snrDb: vary(40, 2, 0), used: true },
        { prn: 25, elevationDeg: 28, snrDb: vary(36, 2, 0), used: true },
        { prn: 29, elevationDeg: 9, snrDb: vary(21, 3, 0), used: false },
      ],
    };

    const esm = {
      header: { ...header, source: 'ESM' },
      receivers: [
        { band: 1, rangeGhz: [2, 6], calibrated: true, noiseFigureDb: vary(6.1, 0.2) },
        { band: 2, rangeGhz: [6, 12], calibrated: true, noiseFigureDb: vary(6.8, 0.2) },
        { band: 3, rangeGhz: [12, 18], calibrated: false, noiseFigureDb: null },
      ],
      calibration: { expiredOn: '2026-09-12', responsible: null },
    };

    return [
      { topic: HEALTH_STATUS_TOPIC, messages: [status] },
      { topic: 'health.radar', messages: [radar] },
      { topic: 'health.sonar', messages: [sonar] },
      { topic: 'health.ais', messages: [ais] },
      { topic: 'health.gps', messages: [gps] },
      { topic: 'health.esm', messages: [esm] },
    ];
  };
}
