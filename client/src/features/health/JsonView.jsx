/**
 * Renders any JSON, with any depth of nesting, exactly as it was published:
 *   object  -> list of fields; a nested object is an expandable group
 *   array   -> table; a nested value in a cell opens in a row below it
 * What the user opened stays open while live updates replace the values.
 */
import { createContext, Fragment, useContext, useState } from 'react';
import { Icon } from '../../ui/index.jsx';
import { isLeaf, isObject, leafText, leafType, sizeLabel, toTable } from './jsonShape.js';

const ROWS_SHOWN = 100;
const OpenByDefault = createContext(null); // null: first level only, or true / false for everything

export default function JsonView({ value, openAll = null }) {
  return (
    <OpenByDefault.Provider value={openAll}>
      <div className="json-view">
        <Value value={value} depth={0} />
      </div>
    </OpenByDefault.Provider>
  );
}

function Value({ value, depth }) {
  if (isLeaf(value)) return <Leaf value={value} />;
  return Array.isArray(value) ? <ArrayTable array={value} depth={depth} /> : <Fields object={value} depth={depth} />;
}

function Leaf({ value }) {
  return <span className={`json-leaf ${leafType(value)}`}>{leafText(value)}</span>;
}

function Fields({ object, depth }) {
  return (
    <div className="json-fields">
      {Object.entries(object).map(([key, value]) =>
        isLeaf(value) ? (
          <div className="json-field" key={key}>
            <span className="json-key">{key}</span>
            <Leaf value={value} />
          </div>
        ) : (
          <Group key={key} label={key} value={value} depth={depth} />
        ),
      )}
    </div>
  );
}

function Group({ label, value, depth }) {
  const openAll = useContext(OpenByDefault);
  const [open, setOpen] = useState(openAll ?? depth === 0);
  return (
    <div className="json-group">
      <button type="button" className="json-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={13} />
        <span className="json-key">{label}</span>
        <span className="json-size">{sizeLabel(value)}</span>
      </button>
      {open && (
        <div className="json-nested">
          <Value value={value} depth={depth + 1} />
        </div>
      )}
    </div>
  );
}

function ArrayTable({ array, depth }) {
  const [all, setAll] = useState(false);
  const { columns, rows } = toTable(array);
  const shown = all ? rows : rows.slice(0, ROWS_SHOWN);
  return (
    <div className="json-table-wrap" tabIndex={0} role="group" aria-label="Table, scrolls sideways">
      <table className="json-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            {columns.map((c) => (
              <th scope="col" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((cells, i) => (
            <Row key={i} index={i} cells={cells} columns={columns} depth={depth} />
          ))}
        </tbody>
      </table>
      {rows.length > shown.length && (
        <button type="button" className="btn-link json-more" onClick={() => setAll(true)}>
          Show all {rows.length} rows
        </button>
      )}
    </div>
  );
}

function Row({ index, cells, columns, depth }) {
  const openAll = useContext(OpenByDefault);
  const [toggled, setToggled] = useState({}); // column -> open, once the user has clicked it
  const isOpen = (c) => toggled[c] ?? openAll === true;
  return (
    <Fragment>
      <tr>
        <td className="json-index">{index}</td>
        {cells.map(({ has, value }, i) => {
          const c = columns[i];
          return (
            <td key={c}>
              {!has ? null : isLeaf(value) ? (
                <Leaf value={value} />
              ) : (
                <button type="button" className="json-toggle cell" aria-expanded={isOpen(c)} aria-label={`${c}, row ${index}: ${sizeLabel(value)}`} onClick={() => setToggled({ ...toggled, [c]: !isOpen(c) })}>
                  <Icon name={isOpen(c) ? 'chevronDown' : 'chevronRight'} size={12} />
                  <span className="json-size">{isObject(value) ? '{ }' : '[ ]'} {sizeLabel(value)}</span>
                </button>
              )}
            </td>
          );
        })}
      </tr>
      {cells.map(({ has, value }, i) => {
        const c = columns[i];
        if (!has || isLeaf(value) || !isOpen(c)) return null;
        return (
          <tr key={c} className="json-expanded">
            <td />
            <td colSpan={columns.length}>
              <div className="json-expanded-label json-key">{c}</div>
              <Value value={value} depth={depth + 1} />
            </td>
          </tr>
        );
      })}
    </Fragment>
  );
}
