import { EmptyState, Icon } from '../../ui/index.jsx';

export const STATUS = {
  HEALTHY: { label: 'Healthy', tone: 'good', icon: 'success' },
  NOT_HEALTHY: { label: 'Not healthy', tone: 'bad', icon: 'error' },
  UNAVAILABLE: { label: 'Unavailable', tone: 'off', icon: 'info' },
};

export function HealthStatus({ status }) {
  const s = STATUS[status] ?? STATUS.UNAVAILABLE;
  return (
    <span className={`health-status ${s.tone}`}>
      <Icon name={s.icon} size={15} />
      {s.label}
    </span>
  );
}

/** All equipment with one of three states. Clicking one opens its details in the sidebar. */
export default function HealthPage({ health, selectedId, onSelect }) {
  const { list, errors, connection } = health;
  const count = (status) => list.filter((e) => e.status === status).length;
  const offline = connection === 'disconnected' || connection === 'error';

  return (
    <section className="health-page" aria-label="Equipment health">
      <header className="health-head">
        <h1>Equipment health</h1>
        {list.length > 0 && (
          <p className="health-counts">
            {Object.entries(STATUS).map(([key, s]) => (
              <span key={key} className={`health-count ${s.tone}`}>
                <b className="tabular">{count(key)}</b> {s.label.toLowerCase()}
              </span>
            ))}
          </p>
        )}
      </header>

      {offline && (
        <p className="health-note bad" role="alert">
          <Icon name="alert" size={15} /> No connection to the server. {list.length > 0 ? 'This is the last known status, not live.' : 'Reconnecting…'}
        </p>
      )}

      {errors.length > 0 && (
        <details className="health-note warn">
          <summary>Some health messages could not be read. Latest: {errors[0].topic}</summary>
          <ul>
            {errors.map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <b>{e.topic}</b> {new Date(e.at).toLocaleTimeString()}: {e.reason}
                <code>{e.payload}</code>
              </li>
            ))}
          </ul>
        </details>
      )}

      {list.length === 0 && !offline && (
        <EmptyState icon="activity" title="No health data yet">
          Equipment appears here as soon as a health message arrives from Kafka.
        </EmptyState>
      )}

      <ul className="health-grid">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className={`health-card ${(STATUS[e.status] ?? STATUS.UNAVAILABLE).tone}${selectedId === e.id ? ' selected' : ''}`}
              aria-expanded={selectedId === e.id}
              aria-controls="sidebar-right"
              onClick={() => onSelect(selectedId === e.id ? null : e.id)}
            >
              <span className="health-name">{e.name}</span>
              <HealthStatus status={e.status} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
