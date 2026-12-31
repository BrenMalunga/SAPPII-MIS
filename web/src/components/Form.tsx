import { useEffect, useState } from 'react';
import { MdAdd, MdDelete } from 'react-icons/md';
import { api, ApiError, qs } from '../api';
import { Dialog } from './Dialog';

export interface Option { value: string; label: string; }

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'select' | 'multicheck' | 'password' | 'checkbox' | 'items' | 'colour';
  required?: boolean;
  hint?: string;
  placeholder?: string;
  options?: Option[];
  /** load options from a list endpoint; return null to show "choose X first" */
  optionsFrom?: (values: Record<string, any>) => { url: string; params?: Record<string, string | undefined> } | null;
  dependsOn?: string[];          // clear this field when these change
  emptyText?: string;            // shown when optionsFrom returns null
  half?: boolean;                // half width (two per row)
  onlyCreate?: boolean;
  readOnlyOnEdit?: boolean;
}

function useOptions(f: FieldDef, values: Record<string, any>): { options: Option[]; blocked: boolean } {
  const src = f.optionsFrom ? f.optionsFrom(values) : null;
  const key = src ? src.url + qs(src.params ?? {}) : '';
  const [opts, setOpts] = useState<Option[]>(f.options ?? []);
  useEffect(() => {
    if (!f.optionsFrom) return;
    if (!src) { setOpts([]); return; }
    let live = true;
    api.get(src.url + qs({ ...(src.params ?? {}), pageSize: 500 }))
      .then(d => { if (live) setOpts(d.rows.map((r: any) => ({ value: r.id, label: r.name }))); })
      .catch(() => { if (live) setOpts([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { options: f.optionsFrom ? opts : f.options ?? [], blocked: !!f.optionsFrom && !src };
}

function Field({ f, values, setValue, error, readOnly }: {
  f: FieldDef; values: Record<string, any>; setValue: (name: string, v: any) => void; error?: string; readOnly: boolean;
}) {
  const { options, blocked } = useOptions(f, values);
  const v = values[f.name];
  const cls = `input ${error ? 'invalid' : ''}`;
  let control;
  switch (f.type ?? 'text') {
    case 'select':
      control = (
        <select className={`select ${error ? 'invalid' : ''}`} value={v ?? ''} disabled={readOnly || blocked} onChange={e => setValue(f.name, e.target.value)}>
          <option value="">{blocked ? f.emptyText ?? 'Choose the field above first' : `Choose ${f.label.toLowerCase()}`}</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
      break;
    case 'multicheck': {
      const sel: string[] = Array.isArray(v) ? v : [];
      control = blocked ? <div className="muted small">{f.emptyText}</div> : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', maxHeight: 160, overflowY: 'auto' }}>
          {options.map(o => (
            <label key={o.value} className="switch">
              <input type="checkbox" disabled={readOnly} checked={sel.includes(o.value)}
                onChange={() => setValue(f.name, sel.includes(o.value) ? sel.filter(x => x !== o.value) : [...sel, o.value])} />
              {o.label}
            </label>
          ))}
          {!options.length && <span className="muted small">None available.</span>}
        </div>
      );
      break;
    }
    case 'checkbox':
      control = <label className="switch"><input type="checkbox" disabled={readOnly} checked={!!v} onChange={e => setValue(f.name, e.target.checked)} /> {f.placeholder ?? 'Yes'}</label>;
      break;
    case 'items': {
      const items: any[] = Array.isArray(v) ? v : [];
      const set = (i: number, k: string, val: any) => setValue(f.name, items.map((it, j) => (j === i ? { ...it, [k]: val } : it)));
      control = (
        <div>
          <table className="items-table">
            <thead><tr><th>Input</th><th style={{ width: 120 }}>Kind</th><th style={{ width: 90 }}>Quantity</th><th style={{ width: 70 }}>Unit</th><th style={{ width: 30 }} /></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td><input className="input" disabled={readOnly} value={it.input_name ?? ''} placeholder="e.g. UREA" onChange={e => set(i, 'input_name', e.target.value)} /></td>
                  <td><select className="select" disabled={readOnly} value={it.item_kind ?? 'fertilizer'} onChange={e => set(i, 'item_kind', e.target.value)}>
                    <option value="fertilizer">Fertilizer</option><option value="seeds">Seeds</option></select></td>
                  <td><input className="input" disabled={readOnly} type="number" min="0" step="0.5" value={it.quantity ?? ''} onChange={e => set(i, 'quantity', e.target.value)} /></td>
                  <td><input className="input" disabled={readOnly} value={it.unit ?? 'KG'} onChange={e => set(i, 'unit', e.target.value)} /></td>
                  <td>{!readOnly && <button className="icon-btn" type="button" aria-label="Remove input" onClick={() => setValue(f.name, items.filter((_, j) => j !== i))}><MdDelete /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!readOnly && <button type="button" className="btn" onClick={() => setValue(f.name, [...items, { input_name: '', item_kind: 'fertilizer', quantity: '', unit: 'KG' }])}><MdAdd /> Add input</button>}
        </div>
      );
      break;
    }
    default:
      control = (
        <input className={cls} disabled={readOnly} type={f.type === 'password' ? 'password' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
          value={v ?? ''} placeholder={f.placeholder} autoComplete={f.type === 'password' ? 'new-password' : 'off'}
          onChange={e => setValue(f.name, e.target.value)} />
      );
  }
  return (
    <div className="field" style={f.half ? undefined : { gridColumn: '1 / -1' }}>
      <label>{f.label}{f.required && !readOnly ? ' *' : ''}</label>
      {control}
      {error ? <div className="err">{error}</div> : f.hint ? <div className="hint">{f.hint}</div> : null}
    </div>
  );
}

export function FormDialog({ title, fields, initial, onSubmit, onClose, readOnly, wide, submitLabel = 'Save', editing }: {
  title: string; fields: FieldDef[]; initial: Record<string, any>; onSubmit: (values: Record<string, any>) => Promise<void>;
  onClose: () => void; readOnly?: boolean; wide?: boolean; submitLabel?: string; editing?: boolean;
}) {
  const [values, setValues] = useState<Record<string, any>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const setValue = (name: string, v: any) => {
    setValues(prev => {
      const next = { ...prev, [name]: v };
      // clear fields that depend on this one
      let changed = [name];
      while (changed.length) {
        const deps = fields.filter(f => f.dependsOn?.some(d => changed.includes(d)) && next[f.name] !== undefined);
        deps.forEach(f => { next[f.name] = f.type === 'multicheck' ? [] : ''; });
        changed = deps.map(f => f.name);
      }
      return next;
    });
    setErrors(e => ({ ...e, [name]: '' }));
  };

  const submit = async () => {
    setBusy(true); setFormError('');
    try {
      await onSubmit(values);
    } catch (e) {
      if (e instanceof ApiError) { setErrors(e.fields ?? {}); setFormError(e.message); }
      else setFormError((e as Error).message);
    } finally { setBusy(false); }
  };

  const shown = fields.filter(f => !(f.onlyCreate && editing));
  return (
    <Dialog title={title} onClose={onClose} wide={wide} footer={readOnly ? <button className="btn" onClick={onClose}>Close</button> : <>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
    </>}>
      {formError && <div className="form-error">{formError}</div>}
      <form onSubmit={e => { e.preventDefault(); if (!readOnly) submit(); }} className="grid2">
        {shown.map(f => <Field key={f.name} f={f} values={values} setValue={setValue} error={errors[f.name]} readOnly={!!readOnly || (!!editing && !!f.readOnlyOnEdit)} />)}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
