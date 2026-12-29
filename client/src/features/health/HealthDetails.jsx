import { useState } from 'react';
import { Button, CopyButton, EmptyState, Tabs } from '../../ui/index.jsx';
import useNow from '../ppi/hooks/useNow.js';
import JsonView from './JsonView.jsx';
import { HealthStatus } from './HealthPage.jsx';

const FORMATS = [
  { id: 'view', label: 'Formatted' },
  { id: 'json', label: 'JSON' },
];

/** Sidebar content: everything published about one equipment, from both topic levels. */
export default function HealthDetails({ equipment }) {
  const now = useNow(1000);
  const [format, setFormat] = useState('view');
  const [expand, setExpand] = useState({ all: null, n: 0 });

  if (!equipment) return <EmptyState icon="info" title="No data for this equipment" />;
  const { statusData, details, publishedStatus, status, stale } = equipment;
  const unrecognised = status === 'UNAVAILABLE' && !stale && statusData && !/unavailable/i.test(String(publishedStatus));

  const show = (data) =>
    format === 'json' ? <pre className="json-raw">{JSON.stringify(data, null, 2)}</pre> : <JsonView key={expand.n} value={data} openAll={expand.all} />;

  return (
    <div className="health-details">
      <div className="health-details-head">
        <h2>{equipment.name}</h2>
        <HealthStatus status={status} />
      </div>
      {stale && <p className="health-hint">No recent status message. The last published status was “{String(publishedStatus)}”.</p>}
      {unrecognised && <p className="health-hint">Published status: “{String(publishedStatus)}”.</p>}

      <div className="health-tools">
        <Tabs items={FORMATS} value={format} onChange={setFormat} label="Format" />
        {format === 'view' && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setExpand((e) => ({ all: true, n: e.n + 1 }))}>
              Expand all
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setExpand((e) => ({ all: false, n: e.n + 1 }))}>
              Collapse all
            </Button>
          </>
        )}
      </div>

      <Section title="Health status" source={statusData} now={now} missing="No status message has arrived for this equipment.">
        {statusData && show(statusData.data)}
        {statusData?.message && (
          <>
            <h4>Rest of the status message</h4>
            {show(statusData.message)}
          </>
        )}
      </Section>

      {details.length === 0 && <Section title="Details" now={now} missing="No details message has arrived for this equipment." />}
      {details.map((d) => (
        <Section key={d.topic} title="Details" source={d} now={now}>
          {show(d.data)}
        </Section>
      ))}
    </div>
  );
}

function Section({ title, source, now, missing, children }) {
  return (
    <section className="health-section">
      <header>
        <h3>{title}</h3>
        {source && (
          <span className="health-source">
            {source.topic} · {age(now - source.receivedAt)}
          </span>
        )}
        {source && <CopyButton text={JSON.stringify(source.data, null, 2)} label="Copy JSON" />}
      </header>
      {source ? children : <p className="health-hint">{missing}</p>}
    </section>
  );
}

function age(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}
