import { EventEmitter } from 'node:events';
import { createHealthParser, joinKey, UNAVAILABLE } from './healthParser.js';

const MAX_ERRORS = 20;

/**
 * Live equipment health: joins two levels of Kafka messages on the equipment id.
 *
 *   status topics   health of all equipment   -> one entry per equipment
 *   detail topics   one equipment's details   -> attached to the matching entry
 *
 * It is a full outer join: equipment with only a status, or only details
 * (shown as UNAVAILABLE until a status arrives), is listed as well.
 *
 * Events: "flush" ({ upserts: equipment[], deletes: string[], errors })
 *
 * This module also runs in the browser demo, so it must not import config.
 */
export class HealthStore extends EventEmitter {
  /**
   * @param {{ statusTopics: string[], detailTopics: { topic: string, equipment?: string }[],
   *           staleSec?: number, idFields?: string[], statusFields?: string[] }} options
   */
  constructor({ statusTopics = [], detailTopics = [], staleSec = 0, idFields, statusFields } = {}) {
    super();
    this.statusTopics = new Set(statusTopics);
    this.detailTopics = new Map(detailTopics.map((d) => [d.topic, d]));
    this.staleSec = staleSec;
    this.parser = createHealthParser({ idFields, statusFields });
    this.statuses = new Map(); // joinKey -> latest status entry
    this.details = new Map(); // joinKey + topic -> latest detail message
    this.errors = [];
    this.revision = 0;
    this.dirty = false;
    this.sent = new Map(); // id -> fingerprint of the last broadcast
  }

  get topics() {
    return [...new Set([...this.statusTopics, ...this.detailTopics.keys()])];
  }

  handles(topic) {
    return this.statusTopics.has(topic) || this.detailTopics.has(topic);
  }

  /** @returns {boolean} false if the message was rejected (see `errors`) */
  ingest(value, { topic, key } = {}, now = Date.now()) {
    try {
      if (this.statusTopics.has(topic)) this.#applyStatus(value, topic, key, now);
      if (this.detailTopics.has(topic)) this.#applyDetail(value, topic, key, now);
      this.dirty = true;
      return true;
    } catch (err) {
      this.reject(topic, err.message, value, now);
      return false;
    }
  }

  reject(topic, reason, payload, now = Date.now()) {
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload) ?? '';
    this.errors.unshift({ at: now, topic, reason, payload: text.length > 500 ? `${text.slice(0, 500)}…` : text });
    this.errors.length = Math.min(this.errors.length, MAX_ERRORS);
    this.dirty = true;
  }

  #applyStatus(value, topic, key, now) {
    for (const item of this.parser.parseStatus(value, { key })) {
      this.statuses.set(joinKey(item.id), { ...item, aliases: item.aliases.map(joinKey), topic, receivedAt: now, rev: ++this.revision });
    }
  }

  #applyDetail(value, topic, key, now) {
    if (value === null || typeof value !== 'object') throw new Error('Expected a JSON object or array');
    const bound = this.detailTopics.get(topic).equipment;
    // Without "topic:equipment" the equipment comes from the payload, the Kafka key or the end of the topic name.
    const names = bound ? [bound] : [...this.parser.idsOf(value), key, topic.split('.').at(-1)].filter(Boolean);
    this.details.set(`${joinKey(names[0])}|${topic}`, { names, topic, data: value, receivedAt: now, rev: ++this.revision });
  }

  /** The status entry a detail message belongs to: by id first, then by an unambiguous other name. */
  #match(names) {
    const keys = names.map(joinKey);
    for (const k of keys) if (this.statuses.has(k)) return k;
    for (const k of keys) {
      const hits = [...this.statuses].filter(([, s]) => s.aliases.includes(k));
      if (hits.length === 1) return hits[0][0];
    }
    return null;
  }

  /** The joined picture. */
  list(now = Date.now()) {
    const out = new Map();
    for (const [id, s] of this.statuses) {
      const stale = this.staleSec > 0 && now - s.receivedAt > this.staleSec * 1000;
      out.set(id, {
        id,
        name: s.name,
        status: stale ? UNAVAILABLE : s.status,
        stale,
        publishedStatus: s.value ?? null,
        statusData: { topic: s.topic, receivedAt: s.receivedAt, data: s.data, message: s.message ?? null },
        details: [],
        rev: s.rev,
      });
    }
    for (const d of this.details.values()) {
      const id = this.#match(d.names) ?? joinKey(d.names[0]);
      if (!out.has(id)) {
        out.set(id, { id, name: d.names[0], status: UNAVAILABLE, stale: false, publishedStatus: null, statusData: null, details: [], rev: 0 });
      }
      const entry = out.get(id);
      entry.details.push({ topic: d.topic, receivedAt: d.receivedAt, data: d.data });
      entry.rev = Math.max(entry.rev, d.rev);
    }
    return [...out.values()];
  }

  snapshot() {
    return { equipment: this.list(), errors: this.errors };
  }

  /** Emit what changed since the last call as one batch. */
  flush(now = Date.now()) {
    if (!this.dirty && !this.staleSec) return null;
    this.dirty = false;
    const list = this.list(now);
    const print = (e) => `${e.rev}/${e.details.length}/${e.stale}`;
    const upserts = list.filter((e) => this.sent.get(e.id) !== print(e));
    const ids = new Set(list.map((e) => e.id));
    const deletes = [...this.sent.keys()].filter((id) => !ids.has(id));
    const lastError = this.errors[0];
    if (!upserts.length && !deletes.length && lastError === this.sentError) return null;
    this.sent = new Map(list.map((e) => [e.id, print(e)]));
    this.sentError = lastError;
    const batch = { upserts, deletes, errors: this.errors };
    this.emit('flush', batch);
    return batch;
  }
}
