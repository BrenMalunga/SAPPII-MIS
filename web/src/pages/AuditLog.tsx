import { useState } from 'react';
import { MdCancel, MdCheckCircle, MdClose, MdFileDownload, MdLock, MdOpenInFull } from 'react-icons/md';
import { fmtDateTime, fmtNumber, initials, qs, timeAgo } from '../api';
import { DataTable } from '../components/DataTable';
import { PageHead } from '../components/Layout';
import { useSession } from '../state';

const MODULE_TONE: Record<string, string> = { redemptions: 'soft-orange', farmers: 'soft-blue', biometrics: 'soft-blue', locations: 'soft-green', users: 'grey', roles: 'grey' };

export function AuditLogPage() {
  const { canAction } = useSession();
  const [range, setRange] = useState('');
  const [module, setModule] = useState('');
  const [outcome, setOutcome] = useState('');
  const [action, setAction] = useState('');
  const [meta, setMeta] = useState<{ stats: any; modules: string[]; actions: string[] } | null>(null);
  const [open, setOpen] = useState<any>(null);
  const params = { range, module, outcome, action };

  const kpi = (label: string, value: number | undefined, tone: string, edge: string) => (
    <div className={`card kpi ${edge}`}><div className="lbl">{label}</div><div className={`val ${tone}`}>{value === undefined ? '…' : fmtNumber(value)}</div></div>
  );

  return (
    <>
      <PageHead title="Audit log" sub="All significant actions across the programme: who performed each action, when, on which record, and from where. Select a row to view the full record.">
        {canAction('audit_log.export') && <a className="btn" href={'/api/audit/export.csv' + qs(params)}><MdFileDownload /> Export CSV</a>}
      </PageHead>
      <div className="small muted" style={{ marginTop: -8, marginBottom: 10, fontStyle: 'italic' }}><MdLock size={11} /> Read-only record — entries cannot be edited or deleted</div>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {kpi('Total events', meta?.stats.total, '', 'edge-dark')}
        {kpi('Successes', meta?.stats.successes, 'green', 'edge-green')}
        {kpi('Failures', meta?.stats.failures, 'red', 'edge-red')}
        {kpi('Distinct actors', meta?.stats.actors, 'blue', 'edge-blue')}
      </div>
      <div className="card filter-bar" style={{ flexWrap: 'wrap' }}>
        <span className="lbl">RANGE</span>
        <div className="range">
          {[['', 'All time'], ['24h', 'Last 24h'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days']].map(([v, l]) => (
            <button key={v} className={range === v ? 'on' : ''} onClick={() => setRange(v)}>{l}</button>
          ))}
        </div>
        <select className="select" value={module} onChange={e => setModule(e.target.value)} aria-label="Module">
          <option value="">Module</option>{meta?.modules.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="lbl">OUTCOME</span>
        <div className="range">
          <button className={outcome === 'success' ? 'on' : ''} onClick={() => setOutcome(o => (o === 'success' ? '' : 'success'))}><MdCheckCircle style={{ verticalAlign: -2, color: outcome === 'success' ? '#fff' : 'var(--green)' }} /> Success</button>
          <button className={outcome === 'failure' ? 'on' : ''} onClick={() => setOutcome(o => (o === 'failure' ? '' : 'failure'))}><MdCancel style={{ verticalAlign: -2, color: outcome === 'failure' ? '#fff' : 'var(--red)' }} /> Failure</button>
        </div>
        <select className="select" style={{ marginLeft: 'auto', width: 240 }} value={action} onChange={e => setAction(e.target.value)} aria-label="Filter by exact action">
          <option value="">Filter by exact action</option>{meta?.actions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <DataTable
        storageKey="audit" url="/api/audit" params={params} searchPlaceholder="Search actor, subject, IP, action…"
        onData={d => setMeta({ stats: d.stats, modules: d.modules, actions: d.actions })}
        onRowClick={r => setOpen(r)}
        columns={[
          { key: 'at', label: 'When', width: 110, render: r => <div><div>{timeAgo(r.at)}</div><div className="cell-sub2">{new Date(r.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div></div> },
          { key: 'actor', label: 'Actor', render: r => r.actor_name ? (
            <div className="with-icon"><div className="avatar soft">{initials(r.actor_name)}</div>
              <div><div>{r.actor_name} {r.actor_type && <span className={`badge ${r.actor_type === 'dealer' ? 'soft-green' : 'soft-blue'}`} style={{ marginLeft: 4 }}>{r.actor_type === 'dealer' ? 'Dealer' : 'Internal'}</span>}</div>
                <div className="cell-sub2">{r.actor_email}</div></div></div>) : <span className="muted">{r.actor_email || 'System'}</span> },
          { key: 'activity', label: 'Activity', render: r => (
            <div><div>{r.action} {r.outcome === 'failure' && <span className="badge red" style={{ marginLeft: 4 }}>Failed</span>}</div>
              <div style={{ marginTop: 3 }}><span className={`badge ${MODULE_TONE[r.module] ?? 'grey'}`}>{r.module}</span> <span className="cell-sub" style={{ display: 'inline' }}>{r.action}</span></div></div>) },
          { key: 'subject', label: 'Affected record', render: r => r.subject_label || r.subject_id ? <div><div>{r.subject_label || '—'}</div><div className="cell-sub">{r.subject_type} {String(r.subject_id).slice(0, 8)}{r.subject_id ? '…' : ''}</div></div> : <span className="muted">—</span> },
          { key: 'source', label: 'Source', render: r => <div><div className="mono small">{r.ip || '—'}</div><div className="cell-sub">{r.token_ref}</div></div> },
          { key: 'open', label: '', width: 40, render: () => <MdOpenInFull className="muted" /> },
        ]}
      />
      {open && (
        <div className="overlay" style={{ placeItems: 'stretch end', padding: 0 }} onMouseDown={e => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="drawer" role="dialog" aria-label="Audit entry">
            <div className="dialog-head"><h2>Audit entry #{open.id}</h2><button className="icon-btn" onClick={() => setOpen(null)} aria-label="Close"><MdClose /></button></div>
            <div className="dialog-body">
              <dl className="kv">
                <dt>When</dt><dd>{fmtDateTime(open.at)}</dd>
                <dt>Outcome</dt><dd><span className={`badge ${open.outcome === 'success' ? 'green' : 'red'}`}>{open.outcome}</span></dd>
                <dt>Actor</dt><dd>{open.actor_name || 'System'} {open.actor_email && `(${open.actor_email})`}</dd>
                <dt>Actor type</dt><dd>{open.actor_type || '—'}</dd>
                <dt>Action</dt><dd className="mono">{open.action}</dd>
                <dt>Module</dt><dd>{open.module}</dd>
                <dt>Record</dt><dd>{open.subject_label || '—'} <div className="cell-sub">{open.subject_type} {open.subject_id}</div></dd>
                <dt>IP address</dt><dd className="mono">{open.ip || '—'}</dd>
                <dt>Session</dt><dd className="mono">{open.token_ref || '—'}</dd>
              </dl>
              <div className="lbl small" style={{ fontWeight: 700, marginBottom: 6 }}>Details</div>
              <pre>{JSON.stringify(open.details, null, 2)}</pre>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
