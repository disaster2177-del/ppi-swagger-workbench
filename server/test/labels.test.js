import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseMessage } from '../src/services/normalizer.js';
import { handleShapeList } from '../src/kafka/shapeHandler.js';
import { handleTacticalGraphics } from '../src/kafka/topicControllers/TacticalGraphics.js';
import Geometry from '../src/models/Geometry.js';

const at = { lat: 20, lon: 70 };
const geometries = {
  TRACK: { position: at }, POINT: { position: at }, LINE: { points: [at, { lat: 21, lon: 70 }] },
  POLYGON: { points: [at, { lat: 21, lon: 70 }, { lat: 21, lon: 71 }] }, CIRCLE: { center: at, radius: 2 },
  ELLIPSE: { center: at, semiMajor: 2, semiMinor: 1 }, SECTOR: { center: at, startBearing: 0, endBearing: 90, outerRadius: 3 },
  BEARING: { origin: at, bearing: 10 }, LABEL: { position: at },
};
const label = (labelDetail) => normaliseMessage({ id: 1, kind: 'POINT', geometry: { position: at }, labelDetail }).labelDetail;

test('every kind takes a label position and orientation, and works without', () => {
  for (const [kind, geometry] of Object.entries(geometries)) {
    const labelDetail = { position: { lat: 20.5, lon: 70.5 }, orientation: 45 };
    assert.deepEqual(normaliseMessage({ id: 1, kind, geometry, labelDetail }).labelDetail, labelDetail, kind);
    assert.equal(normaliseMessage({ id: 1, kind, geometry }).labelDetail, undefined, kind);
  }
});

test('position and orientation are each optional', () => {
  assert.deepEqual(label({ position: at }), { position: at });
  assert.deepEqual(label({ orientation: -30 }), { orientation: 330 });
  assert.deepEqual(label({ orientation: 0 }), { orientation: 0 });
  assert.deepEqual(label({ lat: 0, lon: 0, orientation: '90' }), { position: { lat: 0, lon: 0 }, orientation: 90 });
  assert.deepEqual(label({ position: { range: 3, bearing: 51 } }), { position: { range: 3, bearing: 51 } });
  for (const empty of [undefined, null, {}, { position: null, orientation: null }, { position: { lat: '', lon: '' }, orientation: '' }])
    assert.equal(label(empty), undefined, JSON.stringify(empty));
});

test('an invalid label detail keeps the object and reports why', () => {
  for (const bad of [{ position: { lat: 95, lon: 0 } }, { position: { lat: 20 } }, { position: at, orientation: 'x' }, 'top', [1, 2]])
    assert.match(label(bad).error, /labelDetail/, JSON.stringify(bad));
});

const point = { coordSys: 'COORD_SYS_GEOGRAPHIC', rngXLatDr: 20, brgYLongCr: 70 };
const aes = { strokeType: 'STROKE_TYP_CONTINUOUS' };
const pointShape = (extra) => ({ shape: { type: 'SHAPE_POINT', info: { value: { 'Common.Point2D': point } }, ...extra }, aes });
const feed = (message) => handleShapeList(message, 'GeometryType', at).map((s) => normaliseMessage(s));
const summary = (objects) => objects.map((o) => [o.kind, o.label, o.labelDetail]);

test('GeometryType feed: labelList entries are labels of their own', () => {
  const labelList = [
    { text: 'A', position: { lat: 20.1, lon: 70.1 }, orientation: 15, style: { bold: true } },
    { text: 'B', position: { coordSys: 'COORD_SYS_GEOGRAPHIC', rngXLatDr: 20.2, brgYLongCr: 70.2 } },
    { text: 'C', position: { coordSys: 'COORD_SYS_CART_BOW', rngXLatDr: 0, brgYLongCr: 0 } },
  ];
  const expected = [['LABEL', 'A', { orientation: 15, style: { bold: true } }], ['LABEL', 'B', undefined], ['LABEL', 'C', undefined]];
  for (const message of [{ labelList }, { shapeList: [], labelList }]) {
    const out = feed(message);
    assert.deepEqual(summary(out), expected);
    assert.deepEqual(out.slice(0, 2).map((o) => o.geometry.position), [{ lat: 20.1, lon: 70.1 }, { lat: 20.2, lon: 70.2 }]);
    assert.ok(Math.abs(out[2].geometry.position.lat - 20) < 1e-9);
  }
  // Next to a shape: neither takes over the other's label.
  assert.deepEqual(summary(feed({ shapeList: [pointShape({ label: 'S' }), pointShape()], labelList })), [['POINT', 'S', undefined], ['POINT', '', undefined], ...expected]);
});

test('GeometryType feed: a shape carries its own label details', () => {
  const details = { position: { lat: 20.1, lon: 70.1 }, orientation: 15, style: { color: '#fff' } };
  const expected = [['POINT', 'S', details]];
  assert.deepEqual(summary(feed({ shapeList: [pointShape({ label: { text: 'S', ...details } })] })), expected);
  assert.deepEqual(summary(feed({ shapeList: [pointShape({ label: 'S', labelDetail: details })] })), expected);
  assert.deepEqual(summary(feed({ shapeList: [pointShape({ label: 'S' })] })), [['POINT', 'S', undefined]]);
});

test('GeometryType feed: a labelList entry without a position still names its shape', () => {
  const labelList = [{ text: 'L1' }, { text: 'L2', position: { lat: '', lon: '' }, orientation: 9 }, { text: 'L3' }];
  assert.deepEqual(summary(feed({ shapeList: [pointShape(), pointShape(), pointShape({ label: 'S' })], labelList })), [
    ['POINT', 'L1', undefined], ['POINT', 'L2', { orientation: 9 }], ['POINT', 'S', undefined],
  ]);
});

test('GeometryType feed: a broken shape does not take the labels with it', () => {
  assert.deepEqual(summary(feed({ shapeList: [{}], labelList: [{ text: 'A', position: at }] })), [['LABEL', 'A', undefined]]);
});

test('=GraphicType feed passes labelDetail on', () => {
  const v = { graphicId: 1, masterType: 'TACG_MASTER_TYP_DATUM', info: { updateTime: 1, centerPoint: { coordSys: 'COORD_SYS_CART_BOW', rngXLatDr: 0, brgYLongCr: 0 } } };
  assert.equal(normaliseMessage(handleTacticalGraphics(v, 't', at)).labelDetail, undefined);
  assert.deepEqual(normaliseMessage(handleTacticalGraphics({ ...v, labelDetail: { orientation: 20 } }, 't', at)).labelDetail, { orientation: 20 });
});

test('label placement is kept in MongoDB documents', () => {
  const doc = new Geometry({ _id: 'x', kind: 'POINT', labelDetail: { orientation: 20 } }).toObject();
  assert.deepEqual(doc.labelDetail, { orientation: 20 });
});

test('GeometryType feed: every shape type works with and without a label placement', () => {
  const c = (x, y) => ({ coordSys: 'COORD_SYS_CART_BOW', rngXLatDr: x, brgYLongCr: y });
  const axes = { majorAxis: 3704, minorAxis: 1852, majorAxisAngle: 30 };
  const shapes = [
    ['POINT', { 'Common.Point2D': c(0, 0) }],
    ['LINE', { 'Common.ShapeLine': { startPoint: c(0, 0), endPoint: c(1852, 0) } }],
    ['POLYGON', { 'Common.ShapePolygon': { vertices: [c(0, 0), c(1852, 0), c(0, 1852)] } }],
    ['CIRCLE', { 'Common.ShapeCircle': { center: c(0, 0), radius: 1852 } }],
    ['SECTOR', { 'Common.ShapeSector': { center: c(0, 0), radius: 1852, leftBearing: 10, rightBearing: 60 } }],
    ['ELLIPSE', { 'Common.ShapeEllipse': { center: c(0, 0), ...axes } }],
    ['ELLIPSE', { 'Common.ShapeEllipse': { coordSys: 'COORD_SYS_CART_BOW', center: { rngXLatDr: 0, brgYLongCr: 0 } }, ...axes }],
  ];
  const shapeList = shapes.map(([type, value]) => ({ shape: { type: `SHAPE_${type}`, info: { value } }, aes: { strokeType: 'STROKE_TYP_CONTINUOUS' } }));
  const placement = { position: { lat: 20.1, lon: 70.1 }, orientation: 15 };
  for (const extra of [placement, undefined]) {
    const out = feed({ shapeList: shapeList.map((item, i) => ({ ...item, shape: { ...item.shape, label: { text: shapes[i][0], ...extra } } })) });
    assert.deepEqual(out.map((o) => [o.kind, o.label, o.labelDetail]), shapes.map(([type]) => [type, type, extra]));
    for (const e of out.slice(5)) assert.deepEqual([e.geometry.semiMajor, e.geometry.semiMinor, e.geometry.orientation], [2, 1, 30]);
  }
});

test('label style: usable values are kept, others fall back to the default', () => {
  const style = { color: '#fff', background: 'rgba(0,0,0,.5)', fontSize: 14, bold: true, italic: false, opacity: 0.5 };
  assert.deepEqual(label({ style }), { style });
  assert.deepEqual(label({ style: { color: 4294940672, background: '4278190080' } }), { style: { color: '#ff9800ff', background: '#000000ff' } });
  assert.deepEqual(label({ style: { fontSize: 500, opacity: 3 } }), { style: { fontSize: 72, opacity: 1 } });
  assert.equal(label({ style: { color: -1, fontSize: 'big', bold: 'yes', opacity: null } }), undefined);
  const bad = label({ position: { lat: 99, lon: 0 }, style: { bold: true } });
  assert.deepEqual([typeof bad.error, bad.style], ['string', { bold: true }]);
});

test('feeds: label style is passed on, and lat/long centres are used as they are', () => {
  const center = { coordSys: 'COORD_SYS_GEOGRAPHIC', rngXLatDr: 20.4, brgYLongCr: 70.4 };
  const sector = { shape: { type: 'SHAPE_SECTOR', info: { value: { 'Common.ShapeSector': { center, radius: 1852, leftBearing: 0, rightBearing: 9 } } } }, aes };
  const [s] = handleShapeList({ shapeList: [sector], labelList: [{ text: 'S', style: { bold: true } }] }, 'GeometryType', at).map((x) => normaliseMessage(x));
  assert.deepEqual([s.geometry.center, s.labelDetail], [{ lat: 20.4, lon: 70.4 }, { style: { bold: true } }]);
  const datum = handleTacticalGraphics({ graphicId: 1, masterType: 'TACG_MASTER_TYP_DATUM', info: { updateTime: 1, centerPoint: center } }, 't', at);
  assert.deepEqual(datum.geometry.position, { lat: 20.4, lon: 70.4 });
});
