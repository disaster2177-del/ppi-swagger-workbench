/**
 * Reads equipment health messages without assuming one fixed schema.
 *
 * Only two things are ever interpreted: which equipment a message is about and
 * whether it is healthy. Everything else is passed on untouched, so the UI can
 * show the JSON exactly as it was published.
 */
export const HEALTHY = 'HEALTHY';
export const NOT_HEALTHY = 'NOT_HEALTHY';
export const UNAVAILABLE = 'UNAVAILABLE';

/** Fields that identify the equipment, most specific first. */
export const DEFAULT_ID_FIELDS = [
  'equipmentId', 'sensorId', 'deviceId', 'subsystemId', 'systemId', 'id',
  'equipment', 'sensor', 'device', 'equipmentName', 'sensorName', 'deviceName', 'name',
];
const NAME_FIELDS = ['equipmentName', 'sensorName', 'deviceName', 'displayName', 'name', 'label'];

/** Fields that carry the health state. */
export const DEFAULT_STATUS_FIELDS = ['healthStatus', 'healthState', 'health', 'status', 'state', 'isHealthy', 'healthy'];

const WORDS = {
  [HEALTHY]: ['HEALTHY', 'OK', 'GOOD', 'NORMAL', 'OPERATIONAL', 'SERVICEABLE', 'ONLINE', 'UP', 'AVAILABLE', 'PASS', 'NO_FAULT', 'NO_ERROR'],
  [NOT_HEALTHY]: [
    'NOT_HEALTHY', 'UNHEALTHY', 'FAULT', 'FAULTY', 'FAIL', 'FAILED', 'FAILURE', 'ERROR', 'DEGRADED', 'CRITICAL', 'BAD', 'DOWN',
    'WARNING', 'ALARM', 'INOPERATIVE', 'UNSERVICEABLE', 'ABNORMAL',
  ],
  [UNAVAILABLE]: [
    'UNAVAILABLE', 'NOT_AVAILABLE', 'OFFLINE', 'NOT_CONNECTED', 'DISCONNECTED', 'UNKNOWN', 'NO_DATA', 'NA', 'N_A', 'UNSPECIFIED',
  ],
};

// Longest first, so HEALTH_STATUS_NOT_HEALTHY is never read as HEALTHY.
const PHRASES = Object.entries(WORDS)
  .flatMap(([status, words]) => words.map((word) => ({ word, status })))
  .sort((a, b) => b.word.length - a.word.length);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Join key: "Radar-1", "radar_1" and "RADAR 1" are the same equipment. */
export const joinKey = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Published value -> HEALTHY | NOT_HEALTHY | UNAVAILABLE, or null when it is not a
 * known health word. Accepts enum style prefixes (HEALTH_STATUS_OK) and any case.
 */
export function classifyStatus(value) {
  if (value === true) return HEALTHY;
  if (value === false) return NOT_HEALTHY;
  if (typeof value !== 'string') return null;
  const text = value
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const hit = PHRASES.find(({ word }) => text === word || text.endsWith(`_${word}`));
  if (!hit) return null;
  const negated = /(^|_)(NOT|NON)$/.test(text.slice(0, -hit.word.length).replace(/_$/, ''));
  return negated && hit.status === HEALTHY ? NOT_HEALTHY : hit.status;
}

/** JSON.parse that keeps integers too large for a JS number as their exact digits. */
export function parseJson(text) {
  return JSON.parse(text, (_key, value, ctx) =>
    typeof value === 'number' && !Number.isSafeInteger(value) && /^-?\d+$/.test(ctx?.source ?? '') ? ctx.source : value,
  );
}

export function createHealthParser({ idFields = DEFAULT_ID_FIELDS, statusFields = DEFAULT_STATUS_FIELDS } = {}) {
  const isId = (v) => (typeof v === 'string' && v.trim() !== '') || typeof v === 'number';

  /** Every identifying value of an object (also looks in its "header"), most specific first. */
  function idsOf(obj) {
    if (!isObject(obj)) return [];
    const pick = (o) => idFields.filter((f) => has(o, f) && isId(o[f])).map((f) => String(o[f]).trim());
    return [...new Set([...pick(obj), ...(isObject(obj.header) ? pick(obj.header) : [])])];
  }

  /** The published health value: { value } or null. Also reads { health: { status: "OK" } }. */
  function statusOf(obj, depth = 0) {
    for (const f of statusFields) {
      if (!has(obj, f)) continue;
      const v = obj[f];
      if (isObject(v)) {
        const inner = depth < 2 ? statusOf(v, depth + 1) : null;
        if (inner) return inner;
      } else if (!Array.isArray(v)) return { value: v };
    }
    return null;
  }

  function toItem(obj, fallbackId) {
    const ids = idsOf(obj);
    if (!ids.length && fallbackId) ids.push(String(fallbackId));
    if (!ids.length) return null;
    const value = statusOf(obj).value;
    const nameField = NAME_FIELDS.find((f) => typeof obj[f] === 'string' && obj[f].trim());
    return { id: ids[0], aliases: ids, name: nameField ? obj[nameField].trim() : ids[0], value, status: classifyStatus(value) ?? UNAVAILABLE, data: obj };
  }

  const wordItem = (key, value) => ({ id: key, aliases: [key], name: key, value, status: classifyStatus(value), data: { [key]: value } });

  /** Finds equipment entries below `node`; `key` is the property that holds it. */
  function collect(node, key, out, depth) {
    if (depth > 5) return;
    if (Array.isArray(node)) {
      node.forEach((child) => collect(child, null, out, depth + 1));
    } else if (isObject(node)) {
      if (statusOf(node)) {
        const item = toItem(node, key);
        if (item) out.push(item);
        return;
      }
      for (const [k, child] of Object.entries(node)) if (k !== 'header') collect(child, k, out, depth + 1);
    }
  }

  /** { "radar": "HEALTHY", "sonar": "FAULT" }, possibly inside a wrapper object. */
  function collectWords(node, out, depth) {
    if (!isObject(node) || depth > 5) return;
    const entries = Object.entries(node);
    const allBoolean = entries.length > 0 && entries.every(([, v]) => typeof v === 'boolean');
    for (const [k, v] of entries) {
      if (k === 'header') continue;
      if ((typeof v === 'string' && classifyStatus(v)) || allBoolean) out.push(wordItem(k, v));
      else collectWords(v, out, depth + 1);
    }
  }

  /**
   * One status message -> the equipment entries in it. Accepts one object, an
   * array, a wrapper with a list, or a map keyed by equipment.
   */
  function parseStatus(value, { key } = {}) {
    if (value === null || typeof value !== 'object') throw new Error('Expected a JSON object or array');
    if (isObject(value) && statusOf(value)) {
      const item = toItem(value, key);
      if (!item) throw new Error(`No equipment id found (looked for ${idFields.join(', ')} and the Kafka key)`);
      return [{ ...item, message: null }];
    }
    const items = [];
    collect(value, null, items, 0);
    if (!items.length) collectWords(value, items, 0);
    if (!items.length) throw new Error(`No equipment with a health field found (looked for ${statusFields.join(', ')})`);
    // The surrounding message is kept too, minus the equipment entries themselves.
    const rest = Array.isArray(value) ? null : without(value, new Set(items.map((i) => i.data)), items);
    return items.map((i) => ({ ...i, message: rest }));
  }

  return { parseStatus, idsOf };
}

/** Copy of `node` without the given entries; undefined when nothing else is left. */
function without(node, entries, items) {
  if (entries.has(node)) return undefined;
  if (Array.isArray(node)) {
    const kept = node.map((n) => without(n, entries, items)).filter((n) => n !== undefined);
    return kept.length || !node.length ? kept : undefined;
  }
  if (!isObject(node)) return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k !== 'header' && items.some((i) => i.id === k && i.data[k] === v)) continue; // "radar": "HEALTHY"
    const kept = without(v, entries, items);
    if (kept !== undefined) out[k] = kept;
  }
  return Object.keys(out).length || !Object.keys(node).length ? out : undefined;
}
