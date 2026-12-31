import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MdChevronLeft, MdChevronRight, MdFileDownload, MdSearch, MdViewColumn } from 'react-icons/md';
import { api, fmtNumber, qs } from '../api';

export interface Column<T = any> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
}

export interface DataTableProps<T = any> {
  storageKey: string;
  url: string;                              // list endpoint returning { rows, total }
  params?: Record<string, string | undefined>;
  columns: Column<T>[];
  rowActions?: (row: T) => ReactNode;
  searchPlaceholder?: string;
  countLabel?: (n: number) => string;
  exportUrl?: string;
  toolbar?: ReactNode;
  defaultPageSize?: number;
  reloadKey?: number;
  onData?: (data: any) => void;
  onRowClick?: (row: T) => void;
}

export function DataTable<T extends { id?: string | number }>(p: DataTableProps<T>) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(p.defaultPageSize ?? 25);
  const [data, setData] = useState<{ rows: T[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`cols:${p.storageKey}`) ?? '[]'); } catch { return []; }
  });
  const [colMenu, setColMenu] = useState(false);
  const seq = useRef(0);

  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const paramKey = JSON.stringify(p.params ?? {});
  useEffect(() => { setPage(0); }, [debounced, paramKey, pageSize]);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const d = await api.get(p.url + qs({ ...(p.params ?? {}), q: debounced, page, pageSize }));
      if (my !== seq.current) return;
      setData(d); setError(''); p.onData?.(d);
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.url, paramKey, debounced, page, pageSize]);
  useEffect(() => { load(); }, [load, p.reloadKey]);

  useEffect(() => { try { localStorage.setItem(`cols:${p.storageKey}`, JSON.stringify(hidden)); } catch { /* ignore */ } }, [hidden, p.storageKey]);
  const cols = useMemo(() => p.columns.filter(c => !hidden.includes(c.key)), [p.columns, hidden]);

  const total = data?.total ?? 0;
  const from = total ? page * pageSize + 1 : 0;
  const to = Math.min(total, (page + 1) * pageSize);
  const exportHref = p.exportUrl ? p.exportUrl + qs({ ...(p.params ?? {}), q: debounced }) : '';

  return (
    <div className="card">
      <div className="toolbar">
        <div className="search">
          <MdSearch />
          <input className="input" placeholder={p.searchPlaceholder ?? 'Search…'} value={q} onChange={e => setQ(e.target.value)} aria-label="Search" />
        </div>
        <div className="spacer" />
        {p.exportUrl && <a className="btn" href={exportHref}><MdFileDownload /> Export CSV</a>}
        {p.toolbar}
        <div style={{ position: 'relative' }}>
          <button className="btn square" title="Columns" onClick={() => setColMenu(m => !m)}><MdViewColumn /></button>
          {colMenu && (
            <div className="colmenu" onMouseLeave={() => setColMenu(false)}>
              {p.columns.map(c => (
                <label key={c.key}>
                  <input type="checkbox" checked={!hidden.includes(c.key)}
                    onChange={() => setHidden(h => h.includes(c.key) ? h.filter(x => x !== c.key) : [...h, c.key])} />
                  {c.label}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
      {p.countLabel && <div className="count-line">{data ? p.countLabel(total) : ' '}</div>}
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              {cols.map(c => <th key={c.key} className={c.align === 'right' ? 'num' : ''} style={{ width: c.width, textAlign: c.align }}>{c.label}</th>)}
              {p.rowActions && <th />}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r, i) => (
              <tr key={(r.id as any) ?? i} onClick={p.onRowClick ? () => p.onRowClick!(r) : undefined} style={p.onRowClick ? { cursor: 'pointer' } : undefined}>
                {cols.map(c => <td key={c.key} className={c.align === 'right' ? 'num' : ''} style={{ textAlign: c.align }}>{c.render ? c.render(r) : (r as any)[c.key]}</td>)}
                {p.rowActions && <td className="actions row-actions" onClick={e => e.stopPropagation()}>{p.rowActions(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {error && <div className="empty" style={{ color: 'var(--red)' }}>{error}</div>}
        {!error && data && !data.rows.length && <div className="empty">Nothing found.</div>}
        {!data && !error && <div className="empty">Loading…</div>}
      </div>
      <div className="pager">
        <span>Rows per page:</span>
        <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))} aria-label="Rows per page">
          {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        <span>{fmtNumber(from)}–{fmtNumber(to)} of {fmtNumber(total)}</span>
        <div className="nav">
          <button onClick={() => setPage(x => x - 1)} disabled={page === 0} aria-label="Previous page"><MdChevronLeft /></button>
          <button onClick={() => setPage(x => x + 1)} disabled={to >= total} aria-label="Next page"><MdChevronRight /></button>
        </div>
      </div>
    </div>
  );
}

/** Code shown under a name in a table cell. */
export function NameCell({ name, code, sub }: { name: ReactNode; code?: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <div className="cell-main">{name}</div>
      {code && <div className="cell-sub">{code}</div>}
      {sub && <div className="cell-sub2">{sub}</div>}
    </div>
  );
}
