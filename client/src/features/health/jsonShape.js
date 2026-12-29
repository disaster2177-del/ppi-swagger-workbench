/** How a JSON value is laid out by JsonView. Pure functions, no React. */
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Values shown inline: primitives and empty containers. */
export const isLeaf = (v) => v === null || typeof v !== 'object' || (Array.isArray(v) ? v.length === 0 : Object.keys(v).length === 0);

/** Exact text of a leaf value, as published. */
export function leafText(v) {
  if (v === '') return '""';
  if (typeof v === 'string') return v;
  return JSON.stringify(v) ?? String(v);
}

export function leafType(v) {
  if (v === null) return 'null';
  if (typeof v === 'object') return 'empty';
  return typeof v;
}

export const sizeLabel = (v) => {
  const n = Array.isArray(v) ? v.length : Object.keys(v).length;
  const unit = Array.isArray(v) ? 'row' : 'field';
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
};

/**
 * An array as a table.
 *   objects         one column per field (every field that occurs in any row)
 *   arrays          one column per position
 *   anything else   a single "value" column
 * cells[c] is { has, value }; has = false when that row does not contain the field.
 */
export function toTable(array) {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  if (array.every(isObject)) {
    const columns = [...new Set(array.flatMap((row) => Object.keys(row)))];
    return { columns, rows: array.map((row) => columns.map((c) => ({ has: own(row, c), value: own(row, c) ? row[c] : undefined }))) };
  }
  if (array.every(Array.isArray)) {
    const width = array.reduce((max, row) => Math.max(max, row.length), 0);
    const columns = Array.from({ length: width }, (_, i) => `[${i}]`);
    return { columns, rows: array.map((row) => columns.map((_, i) => ({ has: i < row.length, value: row[i] }))) };
  }
  return { columns: ['value'], rows: array.map((value) => [{ has: true, value }]) };
}
