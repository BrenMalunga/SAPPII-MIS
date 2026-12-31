import { useEffect, useState, type ReactNode } from 'react';
import { MdAdd } from 'react-icons/md';
import { api, fmtNumber, qs } from '../api';
import { useSession, useToast } from '../state';
import { DataTable, type Column } from './DataTable';
import { ConfirmDialog } from './Dialog';
import { FormDialog, type FieldDef, type Option } from './Form';
import { PageHead } from './Layout';

export interface FilterDef {
  name: string;
  placeholder: string;
  optionsFrom: (values: Record<string, string>) => { url: string; params?: Record<string, string | undefined> } | null;
  blockedText?: string;
  dependsOn?: string[];
  options?: Option[];
}

export interface ResourceConfig {
  title: string;
  sub: string;
  crumbs?: string[];
  api: string;                      // e.g. /api/r/districts
  module: string;                   // permission module
  entity: string;                   // "district"
  countNoun: (n: number) => string; // "7 districts"
  searchPlaceholder: string;
  newLabel: string;
  columns: Column[];
  fields: FieldDef[];
  filters?: FilterDef[];
  showView?: boolean;
  wideForm?: boolean;
  newDefaults?: () => Record<string, any>;
  toPayload?: (v: Record<string, any>) => Record<string, any>;
  showCount?: boolean;
  exportable?: boolean;
  label?: (row: any) => string;
  headerExtra?: ReactNode;
}

function FilterSelect({ f, values, onChange }: { f: FilterDef; values: Record<string, string>; onChange: (v: string) => void }) {
  const src = f.optionsFrom(values);
  const key = src ? src.url + qs(src.params ?? {}) : '';
  const [opts, setOpts] = useState<Option[]>(f.options ?? []);
  useEffect(() => {
    if (f.options) return;
    if (!src) { setOpts([]); return; }
    let live = true;
    api.get(src.url + qs({ ...(src.params ?? {}), pageSize: 500 })).then(d => live && setOpts(d.rows.map((r: any) => ({ value: r.id, label: r.name })))).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <select className="select" value={values[f.name] ?? ''} disabled={!f.options && !src} onChange={e => onChange(e.target.value)} aria-label={f.placeholder}>
      <option value="">{!f.options && !src ? f.blockedText ?? 'Select the filter before' : f.placeholder}</option>
      {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function ResourcePage({ cfg }: { cfg: ResourceConfig }) {
  const { can } = useSession();
  const toast = useToast();
  const canEdit = can(cfg.module, 'full');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [total, setTotal] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState<{ mode: 'new' | 'edit' | 'view'; values: Record<string, any>; id?: string } | null>(null);
  const [del, setDel] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const setFilter = (name: string, v: string) => {
    setFilters(prev => {
      const next = { ...prev, [name]: v };
      let changed = [name];
      while (changed.length) {
        const deps = (cfg.filters ?? []).filter(f => f.dependsOn?.some(d => changed.includes(d)));
        deps.forEach(f => { delete next[f.name]; });
        changed = deps.map(f => f.name);
      }
      return next;
    });
  };

  const open = async (mode: 'edit' | 'view', row: any) => {
    try {
      const full = await api.get(`${cfg.api}/${row.id}`);
      setForm({ mode, values: full, id: row.id });
    } catch (e) { toast((e as Error).message, 'error'); }
  };

  const save = async (values: Record<string, any>) => {
    const payload = cfg.toPayload ? cfg.toPayload(values) : values;
    if (form?.mode === 'edit') await api.put(`${cfg.api}/${form.id}`, payload);
    else await api.post(cfg.api, payload);
    toast(form?.mode === 'edit' ? `Saved ${cfg.entity}.` : `Created ${cfg.entity}.`, 'success');
    setForm(null); setReload(r => r + 1);
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await api.del(`${cfg.api}/${del.id}`);
      toast(`Deleted ${cfg.entity}.`, 'success');
      setDel(null); setReload(r => r + 1);
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  const label = (row: any) => (cfg.label ? cfg.label(row) : row.name);

  return (
    <>
      <PageHead title={cfg.title} sub={cfg.sub} crumbs={cfg.crumbs}>{cfg.headerExtra}</PageHead>
      {cfg.filters && (
        <div className="card filter-bar">
          <span className="lbl">FILTER BY</span>
          {cfg.filters.map(f => <FilterSelect key={f.name} f={f} values={filters} onChange={v => setFilter(f.name, v)} />)}
          <span className="right">{total === null ? '' : cfg.countNoun(total)}</span>
        </div>
      )}
      <DataTable
        storageKey={cfg.api}
        url={cfg.api}
        params={filters}
        columns={cfg.columns}
        reloadKey={reload}
        searchPlaceholder={cfg.searchPlaceholder}
        countLabel={cfg.showCount === false || cfg.filters ? undefined : n => cfg.countNoun(n)}
        exportUrl={cfg.exportable === false ? undefined : `${cfg.api}/export.csv`}
        onData={d => setTotal(d.total)}
        toolbar={canEdit && (
          <button className="btn primary" onClick={() => setForm({ mode: 'new', values: cfg.newDefaults?.() ?? {} })}><MdAdd /> {cfg.newLabel}</button>
        )}
        rowActions={row => (
          <>
            {cfg.showView && <a onClick={() => open('view', row)}>View</a>}
            {canEdit && <a onClick={() => open('edit', row)}>Edit</a>}
            {canEdit && <a className="del" onClick={() => setDel(row)}>Delete</a>}
          </>
        )}
      />
      {form && (
        <FormDialog
          key={form.id ?? 'new'}
          title={form.mode === 'new' ? cfg.newLabel : form.mode === 'edit' ? `Edit ${cfg.entity}` : label(form.values)}
          fields={cfg.fields}
          initial={form.values}
          readOnly={form.mode === 'view'}
          editing={form.mode === 'edit'}
          wide={cfg.wideForm}
          onSubmit={save}
          onClose={() => setForm(null)}
        />
      )}
      {del && (
        <ConfirmDialog
          title={`Delete ${cfg.entity}`}
          message={<>Delete <b>{label(del)}</b>? This cannot be undone. The deletion is recorded in the audit log.</>}
          busy={busy}
          onConfirm={doDelete}
          onClose={() => setDel(null)}
        />
      )}
    </>
  );
}

export const countOf = (singular: string, plural: string) => (n: number) => `${fmtNumber(n)} ${n === 1 ? singular : plural}`;
