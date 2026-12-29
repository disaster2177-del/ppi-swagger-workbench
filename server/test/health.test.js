import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyStatus, createHealthParser, parseJson } from '../src/services/healthParser.js';
import { HealthStore } from '../src/services/healthStore.js';

const { parseStatus } = createHealthParser();
const brief = (v, meta) => parseStatus(v, meta).map((i) => `${i.id}=${i.status}`);
const newStore = (opts) =>
  new HealthStore({ statusTopics: ['st'], detailTopics: [{ topic: 'd.radar', equipment: 'RADAR' }, { topic: 'd.any' }], ...opts });

test('status words, enum prefixes and booleans map to three states', () => {
  for (const v of ['HEALTHY', 'ok', 'HEALTH_STATUS_OK', 'Operational', 'NO_FAULT', true]) assert.equal(classifyStatus(v), 'HEALTHY', String(v));
  for (const v of ['NOT_HEALTHY', 'not healthy', 'notHealthy', 'Unhealthy', 'HEALTH_STATUS_NOT_OK', 'Non-Operational', 'FAULT', 'DEGRADED', false])
    assert.equal(classifyStatus(v), 'NOT_HEALTHY', String(v));
  for (const v of ['UNAVAILABLE', 'not available', 'HEALTH_UNKNOWN', 'N/A', 'offline']) assert.equal(classifyStatus(v), 'UNAVAILABLE', String(v));
  for (const v of ['PURPLE', 1, 0, null, '']) assert.equal(classifyStatus(v), null, String(v));
});

test('unrecognised status is never shown as healthy', () => {
  assert.deepEqual(brief({ id: 'X', status: 'PURPLE' }), ['X=UNAVAILABLE']);
  assert.deepEqual(brief({ id: 'X', status: 7 }), ['X=UNAVAILABLE']);
});

test('accepts the common message layouts', () => {
  assert.deepEqual(brief({ equipmentId: 'RADAR', healthStatus: 'OK' }), ['RADAR=HEALTHY']);
  assert.deepEqual(brief([{ name: 'radar', status: 'OK' }, { name: 'sonar', status: 'FAULT' }]), ['radar=HEALTHY', 'sonar=NOT_HEALTHY']);
  assert.deepEqual(brief({ header: { id: 9 }, data: { list: [{ id: 1, status: 'OK' }] } }), ['1=HEALTHY']);
  assert.deepEqual(brief({ radar: { status: 'OK' }, sonar: { health: { state: 'DOWN' } } }), ['radar=HEALTHY', 'sonar=NOT_HEALTHY']);
  assert.deepEqual(brief({ type: 'REPORT', radar: 'HEALTHY', sonar: 'UNAVAILABLE' }), ['radar=HEALTHY', 'sonar=UNAVAILABLE']);
  assert.deepEqual(brief({ radar: true, sonar: false }), ['radar=HEALTHY', 'sonar=NOT_HEALTHY']);
  assert.deepEqual(brief({ status: 'OK' }, { key: 'radar' }), ['radar=HEALTHY']);
  assert.throws(() => parseStatus({ status: 'OK' }), /No equipment id/);
  assert.throws(() => parseStatus({ hello: 1 }), /No equipment/);
});

test('sub-systems inside an equipment entry are not separate equipment', () => {
  const v = { id: 'RADAR', status: 'OK', parts: [{ id: 'TX', status: 'FAULT' }] };
  assert.deepEqual(brief(v), ['RADAR=HEALTHY']);
  assert.deepEqual(parseStatus(v)[0].data, v);
});

test('fields around the equipment list are kept as the message part', () => {
  const [a] = parseStatus({ header: { seq: 4 }, site: 'A', list: [{ id: 'R', status: 'OK' }] });
  assert.deepEqual(a.message, { header: { seq: 4 }, site: 'A' });
  assert.deepEqual(parseStatus({ seq: 1, radar: 'OK', sonar: 'OK' })[0].message, { seq: 1 });
});

test('joins details to status whatever the order, case or topic style', () => {
  const s = newStore();
  s.ingest({ temp: 40 }, { topic: 'd.radar' });
  assert.deepEqual(s.list().map((e) => [e.id, e.status, e.details.length]), [['radar', 'UNAVAILABLE', 1]]);
  s.ingest([{ id: 7, name: 'Radar', status: 'OK' }, { id: 'Hull-Sonar', status: 'FAULT' }], { topic: 'st' });
  s.ingest({ equipmentId: 'hull_sonar', depth: { m: 4 } }, { topic: 'd.any' });
  const list = s.list();
  assert.deepEqual(list.map((e) => [e.id, e.status, e.details.length]), [['7', 'HEALTHY', 1], ['hullsonar', 'NOT_HEALTHY', 1]]);
  assert.deepEqual(list[1].details[0].data, { equipmentId: 'hull_sonar', depth: { m: 4 } });
});

test('a shared detail topic keeps one entry per equipment', () => {
  const s = newStore();
  s.ingest({ id: 'A', v: 1 }, { topic: 'd.any' });
  s.ingest({ id: 'B', v: 1 }, { topic: 'd.any' });
  s.ingest({ id: 'A', v: 2 }, { topic: 'd.any' });
  assert.deepEqual(s.list().map((e) => e.details[0].data.v), [2, 1]);
});

test('ambiguous names are not joined to the wrong equipment', () => {
  const s = newStore();
  s.ingest([{ id: 1, name: 'Radar', status: 'OK' }, { id: 2, name: 'Radar', status: 'OK' }], { topic: 'st' });
  s.ingest({ t: 1 }, { topic: 'd.radar' });
  assert.deepEqual(s.list().map((e) => [e.id, e.details.length]), [['1', 0], ['2', 0], ['radar', 1]]);
});

test('flush sends only changes, and replaces an entry that got joined', () => {
  const s = newStore();
  s.ingest({ t: 1 }, { topic: 'd.radar' });
  assert.deepEqual(s.flush().upserts.map((e) => e.id), ['radar']);
  assert.equal(s.flush(), null);
  s.ingest([{ id: 7, name: 'Radar', status: 'OK' }, { id: 8, status: 'OK' }], { topic: 'st' });
  const b = s.flush();
  assert.deepEqual([b.upserts.map((e) => e.id), b.deletes], [['7', '8'], ['radar']]);
  s.ingest({ id: 8, status: 'FAULT' }, { topic: 'st' });
  assert.deepEqual(s.flush().upserts.map((e) => e.id), ['8']);
});

test('rejected messages are reported and leave the picture intact', () => {
  const s = newStore();
  s.ingest({ id: 'A', status: 'OK' }, { topic: 'st' });
  assert.equal(s.ingest({ nope: 1 }, { topic: 'st' }), false);
  assert.equal(s.ingest(null, { topic: 'd.radar' }), false);
  assert.equal(s.list().length, 1);
  assert.equal(s.flush().errors.length, 2);
});

test('HEALTH_STALE_SEC turns silent equipment unavailable, 0 keeps it', () => {
  for (const [staleSec, expected] of [[10, 'UNAVAILABLE'], [0, 'HEALTHY']]) {
    const s = newStore({ staleSec });
    s.ingest({ id: 'A', status: 'OK' }, { topic: 'st' }, 1000);
    s.flush(1000);
    assert.equal(s.list(20_000)[0].status, expected);
    assert.equal(s.flush(20_000)?.upserts[0].status, staleSec ? 'UNAVAILABLE' : undefined);
  }
});

test('large integers keep all their digits', { skip: Number(process.versions.node.split('.')[0]) < 22 }, () => {
  assert.deepEqual(parseJson('{"a":1798525088120123456,"b":1.5,"c":3}'), { a: '1798525088120123456', b: 1.5, c: 3 });
});
