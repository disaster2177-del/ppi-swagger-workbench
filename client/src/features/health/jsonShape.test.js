import { describe, expect, it } from 'vitest';
import { isLeaf, leafText, toTable } from './jsonShape.js';

describe('toTable', () => {
  it('uses every field of every row as a column and marks missing ones', () => {
    const t = toTable([{ a: 1 }, { b: { c: 2 }, a: null }]);
    expect(t.columns).toEqual(['a', 'b']);
    expect(t.rows[0]).toEqual([{ has: true, value: 1 }, { has: false, value: undefined }]);
    expect(t.rows[1]).toEqual([{ has: true, value: null }, { has: true, value: { c: 2 } }]);
  });
  it('lays out arrays of arrays by position and mixed arrays as one column', () => {
    expect(toTable([[1, 2], [3]]).columns).toEqual(['[0]', '[1]']);
    expect(toTable([[1, 2], [3]]).rows[1][1].has).toBe(false);
    expect(toTable([1, { a: 1 }, null])).toEqual({ columns: ['value'], rows: [1, { a: 1 }, null].map((value) => [{ has: true, value }]) });
  });
});

describe('leaves', () => {
  it('shows values exactly', () => {
    expect([0, false, null, '', ' x', 1.5, [], {}].map(leafText)).toEqual(['0', 'false', 'null', '""', ' x', '1.5', '[]', '{}']);
    expect([[], {}, null, 'a'].every(isLeaf)).toBe(true);
    expect(isLeaf([0]) || isLeaf({ a: 1 })).toBe(false);
  });
});
