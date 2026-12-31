import { useEffect, useState } from 'react';
import { MdInfoOutline } from 'react-icons/md';
import { api, fmtNumber } from '../api';
import { PageHead } from '../components/Layout';
import { Link, useToast } from '../state';

export function DashboardPage() {
  const toast = useToast();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get('/api/dashboard/summary').then(setD).catch(e => toast(e.message, 'error')); }, [toast]);
  if (!d) return <div className="empty">Loading…</div>;
  const c = d.counts;
  const max = Math.max(1, ...d.activity.map((a: any) => a.events));
  const kpi = (label: string, value: number, foot: string, to?: string) => (
    <div className="card kpi">
      <div className="lbl" style={{ textTransform: 'none', letterSpacing: 0, fontSize: 12, fontWeight: 400 }}>{label}</div>
      <div className="val">{fmtNumber(value)}</div>
      <div className="foot">{to ? <Link to={to}>{foot}</Link> : foot}</div>
    </div>
  );
  return (
    <>
      <PageHead title="Dashboard" sub={d.season ? `Season ${d.season.name} · ${d.season.start_date} to ${d.season.end_date}` : 'No season is active. Activate one on the Seasons page.'} />
      <div className="notice info"><MdInfoOutline /><div>Stage 1 dashboard. The verification figures (PMU list found, verified in the field, still to match, fingerprints) arrive with the beneficiary module in stage 2.</div></div>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {kpi('Districts', c.districts, `${fmtNumber(c.regions)} regions`, '/locations/districts')}
        {kpi('EPAs', c.epas, `${fmtNumber(c.sections)} sections`, '/locations/epas')}
        {kpi('Villages', c.villages, `${fmtNumber(c.tas)} TAs · ${fmtNumber(c.gvhs)} GVHs`, '/locations/villages')}
        {kpi('Active users', c.users, `${fmtNumber(c.roles)} roles · ${fmtNumber(c.packages)} active package(s)`, '/admin/users')}
      </div>
      <div className="two-col">
        <div className="card card-pad">
          <h3>Coverage by district</h3>
          <div className="sub">Agricultural and customary units loaded for each district.</div>
          <table className="grid">
            <thead><tr><th>District</th><th>Region</th><th className="num">EPAs</th><th className="num">Sections</th><th className="num">Villages</th></tr></thead>
            <tbody>
              {d.districts.map((r: any) => (
                <tr key={r.code}><td><b>{r.name}</b> <span className="cell-sub" style={{ display: 'inline' }}>{r.code}</span></td><td>{r.region}</td>
                  <td className="num">{fmtNumber(r.epas)}</td><td className="num">{fmtNumber(r.sections)}</td><td className="num">{fmtNumber(r.villages)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card card-pad">
          <h3>System activity per day</h3>
          <div className="sub">Audit log entries, last 14 days.</div>
          <div className="bars">
            {d.activity.map((a: any) => <div key={a.day} className="bar" style={{ height: `${(a.events / max) * 100}%` }} title={`${a.day}: ${a.events}`}>{a.events > 0 && <span>{a.events}</span>}</div>)}
          </div>
          <div className="bar-labels">{d.activity.map((a: any, i: number) => <span key={a.day}>{i % 2 ? '' : a.day}</span>)}</div>
        </div>
      </div>
    </>
  );
}
