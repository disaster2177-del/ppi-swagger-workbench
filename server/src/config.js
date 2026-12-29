import 'dotenv/config';

const bool = (v, def = false) => (v === undefined || v === '' ? def : /^(1|true|yes)$/i.test(v));
const num = (v, def) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? def : Number(v));
const list = (v, def = []) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : def);

/**
 * KAFKA_TOPICS entries look like "topic" or "topic:adapterName".
 */
function parseTopics(value) {
  const defaults = [
    'radar.geometry',
    'radar.tracks',
    'radar.ownship',
    'radar.legacy-plots:legacyPlot',
    'radar.nmea:nmea0183',
    'ais.nmea:nmea0183',
    'c2.zones',
  ];
  return list(value, defaults).map((entry) => {
    const [topic, adapter = 'canonical'] = entry.split(':').map((s) => s.trim());
    return { topic, adapter };
  });
}

/**
 * HEALTH_DETAIL_TOPICS entries look like "topic:equipmentId" (all messages of the topic
 * belong to that equipment) or "topic" (the equipment is read from each message).
 */
function parseDetailTopics(value) {
  const defaults = ['health.radar:RADAR', 'health.sonar:SONAR', 'health.ais:AIS', 'health.gps:GPS', 'health.esm:ESM'];
  return list(value, defaults).map((entry) => {
    const [topic, equipment] = entry.split(':').map((s) => s.trim());
    return { topic, equipment: equipment || undefined };
  });
}

const config = {
  port: num(process.env.PORT, 4000),
  corsOrigin: list(process.env.CORS_ORIGIN, ['http://localhost:5173']),

  mongo: {
    uri: process.env.MONGO_URI || 'mongodb://localhost:27017/naval_geometry',
    persistHistory: bool(process.env.PERSIST_HISTORY, true),
    historyTtlHours: num(process.env.HISTORY_TTL_HOURS, 24),
  },

  kafka: {
    enabled: bool(process.env.KAFKA_ENABLED, true),
    brokers: list(process.env.KAFKA_BROKERS, ['localhost:9092']),
    clientId: process.env.KAFKA_CLIENT_ID || 'nauran-ppi-ui',
    groupId: process.env.KAFKA_GROUP_ID || 'testGrp',
    topics: parseTopics(process.env.KAFKA_TOPICS),
    fromBeginning: bool(process.env.KAFKA_FROM_BEGINNING, false),
    ssl: bool(process.env.KAFKA_SSL, false),
    sasl: process.env.KAFKA_SASL_MECHANISM
      ? {
          mechanism: process.env.KAFKA_SASL_MECHANISM,
          username: process.env.KAFKA_SASL_USERNAME,
          password: process.env.KAFKA_SASL_PASSWORD,
        }
      : undefined,
  },

  // Equipment health tab. Undefined field lists use the defaults in services/healthParser.js.
  health: {
    statusTopics: list(process.env.HEALTH_STATUS_TOPICS, ['health.status']),
    detailTopics: parseDetailTopics(process.env.HEALTH_DETAIL_TOPICS),
    staleSec: num(process.env.HEALTH_STALE_SEC, 0),
    idFields: process.env.HEALTH_ID_FIELDS ? list(process.env.HEALTH_ID_FIELDS) : undefined,
    statusFields: process.env.HEALTH_STATUS_FIELDS ? list(process.env.HEALTH_STATUS_FIELDS) : undefined,
  },

  picture: {
    defaultTtlSec: num(process.env.DEFAULT_TTL_SEC, 300),
    trackHistoryLength: num(process.env.TRACK_HISTORY_LENGTH, 30),
    broadcastIntervalMs: num(process.env.BROADCAST_INTERVAL_MS, 200),
  },
};

export default config;
