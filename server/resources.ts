/**
 * Generic list / view / create / edit / delete / export for simple tables.
 * Each resource declares its SQL, searchable columns, filters and fields; the
 * routes in routes/resources.ts do the rest (permissions, validation, audit).
 */
import { randomBytes } from 'node:crypto';
import { HttpError } from './http.ts';

export type FieldType = 'text' | 'int' | 'date' | 'enum' | 'ref';

export interface FieldSpec {
  label: string;
  type?: FieldType;
  required?: boolean;
  max?: number;
  values?: string[];          // for enum
  pattern?: RegExp;
  patternMessage?: string;
  upper?: boolean;
}

export interface Resource {
  name: string;               // URL name
  module: string;             // permission module
  entity: string;             // used in audit actions: <entity>.created
  table: string;
  select: string;             // must alias the main table as t and select t.id
  search: string[];
  filters: Record<string, string>;
  order: string;
  fields: Record<string, FieldSpec>;
  codePrefix?: string;
  csv: { key: string; label: string }[];
  /** extra data returned when viewing one record */
  detail?: (q: Q, id: string) => Promise<Record<string, unknown>>;
  /** runs inside the save transaction after the main row is written */
  afterSave?: (q: Q, id: string, body: any) => Promise<void>;
  /** extra checks; throw HttpError to refuse */
  validate?: (data: Record<string, unknown>, body: any) => void;
}

export type Q = <R = any>(text: string, params?: unknown[]) => Promise<R[]>;

export function newCode(prefix: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = randomBytes(10);
  let s = '';
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return `${prefix}-${s}`;
}

/** Validate and coerce the writable fields of a resource. */
export function cleanFields(r: Resource, body: any, partial = false): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const [key, f] of Object.entries(r.fields)) {
    let v = body?.[key];
    const missing = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (missing) {
      if (f.required && !partial) errors[key] = `${f.label} is required.`;
      else if (!partial && !f.required) out[key] = f.type === 'text' || !f.type ? '' : null;
      continue;
    }
    switch (f.type ?? 'text') {
      case 'text': {
        v = String(v).trim().slice(0, f.max ?? 200);
        if (f.upper) v = (v as string).toUpperCase();
        if (f.pattern && !f.pattern.test(v as string)) errors[key] = f.patternMessage ?? `${f.label} is not valid.`;
        break;
      }
      case 'int': {
        const n = Number(v);
        if (!Number.isInteger(n)) errors[key] = `${f.label} must be a whole number.`;
        v = n;
        break;
      }
      case 'date': {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || isNaN(Date.parse(String(v)))) errors[key] = `${f.label} must be a date.`;
        v = String(v);
        break;
      }
      case 'enum': {
        if (!f.values!.includes(String(v))) errors[key] = `${f.label} must be one of: ${f.values!.join(', ')}.`;
        v = String(v);
        break;
      }
      case 'ref': {
        if (!/^[0-9a-f-]{36}$/i.test(String(v))) errors[key] = `${f.label} is not valid.`;
        v = String(v);
        break;
      }
    }
    out[key] = v;
  }
  if (Object.keys(errors).length) throw new HttpError(422, 'Please correct the highlighted fields.', errors);
  r.validate?.(out, body);
  return out;
}

const count = (sql: string) => `(${sql})::int`;

export const RESOURCES: Resource[] = [
  {
    name: 'regions', module: 'locations', entity: 'region', table: 'regions',
    select: `SELECT t.id, t.code, t.name, ${count('SELECT count(*) FROM districts d WHERE d.region_id = t.id')} AS districts FROM regions t`,
    search: ['t.name', 't.code'], filters: {}, order: 't.name',
    fields: { name: { label: 'Name', required: true, max: 80 } },
    codePrefix: 'REG',
    csv: [{ key: 'name', label: 'Region' }, { key: 'code', label: 'Code' }, { key: 'districts', label: 'Districts' }],
  },
  {
    name: 'districts', module: 'locations', entity: 'district', table: 'districts',
    select: `SELECT t.id, t.code, t.name, t.vote, t.region_id, r.name AS region_name,
               ${count('SELECT count(*) FROM epas e WHERE e.district_id = t.id')} AS epas,
               ${count('SELECT count(*) FROM tas a WHERE a.district_id = t.id')} AS tas
             FROM districts t JOIN regions r ON r.id = t.region_id`,
    search: ['t.name', 't.code', 't.vote'], filters: { region_id: 't.region_id' }, order: 't.name',
    fields: {
      name: { label: 'Name', required: true, max: 80 },
      code: { label: 'Code', required: true, upper: true, pattern: /^[A-Z]{2,5}$/, patternMessage: 'Code must be 2 to 5 letters, for example BLK.' },
      vote: { label: 'Vote', max: 10, pattern: /^[0-9]{0,6}$/, patternMessage: 'Vote must be a number, for example 901.' },
      region_id: { label: 'Region', type: 'ref', required: true },
    },
    csv: [{ key: 'name', label: 'District' }, { key: 'code', label: 'Code' }, { key: 'vote', label: 'Vote' },
          { key: 'region_name', label: 'Region' }, { key: 'epas', label: 'EPAs' }, { key: 'tas', label: 'TAs' }],
  },
  {
    name: 'epas', module: 'locations', entity: 'epa', table: 'epas',
    select: `SELECT t.id, t.code, t.name, t.district_id, d.name AS district_name,
               ${count('SELECT count(*) FROM sections s WHERE s.epa_id = t.id')} AS sections
             FROM epas t JOIN districts d ON d.id = t.district_id`,
    search: ['t.name', 't.code'], filters: { district_id: 't.district_id' }, order: 't.name',
    fields: { name: { label: 'Name', required: true, max: 80 }, district_id: { label: 'District', type: 'ref', required: true } },
    codePrefix: 'EPA',
    csv: [{ key: 'name', label: 'EPA' }, { key: 'code', label: 'Code' }, { key: 'district_name', label: 'District' }, { key: 'sections', label: 'Sections' }],
  },
  {
    name: 'sections', module: 'locations', entity: 'section', table: 'sections',
    select: `SELECT t.id, t.code, t.name, t.epa_id, e.name AS epa_name, e.district_id, d.name AS district_name,
               ${count('SELECT count(*) FROM section_villages sv WHERE sv.section_id = t.id')} AS villages
             FROM sections t JOIN epas e ON e.id = t.epa_id JOIN districts d ON d.id = e.district_id`,
    search: ['t.name', 't.code', 'e.name'], filters: { district_id: 'e.district_id', epa_id: 't.epa_id' }, order: 't.name',
    fields: { name: { label: 'Name', required: true, max: 80 }, epa_id: { label: 'EPA', type: 'ref', required: true } },
    codePrefix: 'SEC',
    csv: [{ key: 'name', label: 'Section' }, { key: 'code', label: 'Code' }, { key: 'epa_name', label: 'EPA' },
          { key: 'district_name', label: 'District' }, { key: 'villages', label: 'Villages' }],
  },
  {
    name: 'tas', module: 'locations', entity: 'ta', table: 'tas',
    select: `SELECT t.id, t.code, t.name, t.district_id, d.name AS district_name,
               ${count('SELECT count(*) FROM gvhs g WHERE g.ta_id = t.id')} AS gvhs
             FROM tas t JOIN districts d ON d.id = t.district_id`,
    search: ['t.name', 't.code'], filters: { district_id: 't.district_id' }, order: 't.name',
    fields: { name: { label: 'Name', required: true, max: 80 }, district_id: { label: 'District', type: 'ref', required: true } },
    codePrefix: 'TA',
    csv: [{ key: 'name', label: 'Traditional Authority' }, { key: 'code', label: 'Code' }, { key: 'district_name', label: 'District' }, { key: 'gvhs', label: 'GVHs' }],
  },
  {
    name: 'gvhs', module: 'locations', entity: 'gvh', table: 'gvhs',
    select: `SELECT t.id, t.code, t.name, t.ta_id, a.name AS ta_name, a.district_id, d.name AS district_name,
               ${count('SELECT count(*) FROM villages v WHERE v.gvh_id = t.id')} AS villages
             FROM gvhs t JOIN tas a ON a.id = t.ta_id JOIN districts d ON d.id = a.district_id`,
    search: ['t.name', 't.code', 'a.name'], filters: { district_id: 'a.district_id', ta_id: 't.ta_id' }, order: 't.name',
    fields: { name: { label: 'Name', required: true, max: 120 }, ta_id: { label: 'Traditional Authority', type: 'ref', required: true } },
    codePrefix: 'GVH',
    csv: [{ key: 'name', label: 'Group Village Head' }, { key: 'code', label: 'Code' }, { key: 'ta_name', label: 'TA' },
          { key: 'district_name', label: 'District' }, { key: 'villages', label: 'Villages' }],
  },
  {
    name: 'villages', module: 'locations', entity: 'village', table: 'villages',
    select: `SELECT t.id, t.code, t.name, t.gvh_id, g.name AS gvh_name, g.ta_id, a.name AS ta_name, a.district_id, d.name AS district_name,
               ${count('SELECT count(*) FROM section_villages sv WHERE sv.village_id = t.id')} AS sections
             FROM villages t JOIN gvhs g ON g.id = t.gvh_id JOIN tas a ON a.id = g.ta_id JOIN districts d ON d.id = a.district_id`,
    search: ['t.name', 't.code', 'g.name'], filters: { district_id: 'a.district_id', ta_id: 'g.ta_id', gvh_id: 't.gvh_id' }, order: 't.name',
    fields: { name: { label: 'Name', required: true, max: 120 }, gvh_id: { label: 'Group Village Head', type: 'ref', required: true } },
    codePrefix: 'VIL',
    csv: [{ key: 'name', label: 'Village' }, { key: 'code', label: 'Code' }, { key: 'gvh_name', label: 'GVH' }, { key: 'ta_name', label: 'TA' },
          { key: 'district_name', label: 'District' }, { key: 'sections', label: 'Sections' }],
    detail: async (q, id) => ({
      section_ids: (await q(`SELECT section_id FROM section_villages WHERE village_id = $1`, [id])).map((r: any) => r.section_id),
    }),
    afterSave: async (q, id, body) => {
      if (!Array.isArray(body?.section_ids)) return;
      const ids = body.section_ids.filter((s: unknown) => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s)).slice(0, 50);
      await q(`DELETE FROM section_villages WHERE village_id = $1 RETURNING section_id`, [id]);
      for (const s of ids) await q(`INSERT INTO section_villages (section_id, village_id) VALUES ($1, $2) RETURNING section_id`, [s, id]);
    },
  },
  {
    name: 'seasons', module: 'seasons', entity: 'season', table: 'seasons',
    select: `SELECT t.id, t.name, t.year, to_char(t.start_date, 'YYYY-MM-DD') AS start_date,
               to_char(t.end_date, 'YYYY-MM-DD') AS end_date, t.status FROM seasons t`,
    search: ['t.name'], filters: { status: 't.status' }, order: 't.start_date DESC',
    fields: {
      name: { label: 'Season', required: true, max: 20, pattern: /^\d{4}\/\d{2}$/, patternMessage: 'Season must look like 2026/27.' },
      year: { label: 'Year', type: 'int', required: true },
      start_date: { label: 'Start date', type: 'date', required: true },
      end_date: { label: 'End date', type: 'date', required: true },
      status: { label: 'Status', type: 'enum', values: ['planned', 'active', 'closed'], required: true },
    },
    validate: d => {
      if (d.start_date && d.end_date && String(d.end_date) < String(d.start_date)) {
        throw new HttpError(422, 'Please correct the highlighted fields.', { end_date: 'End date must be on or after the start date.' });
      }
    },
    csv: [{ key: 'name', label: 'Season' }, { key: 'year', label: 'Year' }, { key: 'status', label: 'Status' },
          { key: 'start_date', label: 'Start' }, { key: 'end_date', label: 'End' }],
  },
  {
    name: 'packages', module: 'packages', entity: 'package', table: 'packages',
    select: `SELECT t.id, t.name, t.season_id, s.name AS season_name, t.package_type, t.status,
               ${count('SELECT count(*) FROM package_items i WHERE i.package_id = t.id')} AS items
             FROM packages t JOIN seasons s ON s.id = t.season_id`,
    search: ['t.name', 's.name', 't.package_type'], filters: { season_id: 't.season_id', status: 't.status' }, order: 's.start_date DESC, t.name',
    fields: {
      name: { label: 'Package name', required: true, max: 120 },
      season_id: { label: 'Season', type: 'ref', required: true },
      package_type: { label: 'Type', type: 'enum', values: ['fertilizer', 'seeds', 'combo'], required: true },
      status: { label: 'Status', type: 'enum', values: ['active', 'inactive'], required: true },
    },
    validate: (_d, body) => {
      const items = body?.items;
      if (!Array.isArray(items) || !items.length) throw new HttpError(422, 'Add at least one input to the package.', { items: 'Add at least one input.' });
      items.forEach((it: any, i: number) => {
        if (!String(it?.input_name ?? '').trim()) throw new HttpError(422, `Input ${i + 1}: name is required.`, { items: `Input ${i + 1}: name is required.` });
        if (!(Number(it?.quantity) > 0)) throw new HttpError(422, `Input ${i + 1}: quantity must be more than zero.`, { items: `Input ${i + 1}: quantity must be more than zero.` });
        if (!['fertilizer', 'seeds'].includes(it?.item_kind)) throw new HttpError(422, `Input ${i + 1}: choose fertilizer or seeds.`, { items: `Input ${i + 1}: choose fertilizer or seeds.` });
      });
    },
    detail: async (q, id) => ({
      items: await q(`SELECT input_name, item_kind, quantity::float AS quantity, unit FROM package_items WHERE package_id = $1 ORDER BY sort_order`, [id]),
    }),
    afterSave: async (q, id, body) => {
      await q(`DELETE FROM package_items WHERE package_id = $1 RETURNING id`, [id]);
      let i = 0;
      for (const it of body.items.slice(0, 20)) {
        await q(`INSERT INTO package_items (package_id, input_name, item_kind, quantity, unit, sort_order)
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [id, String(it.input_name).trim().slice(0, 80), it.item_kind, Number(it.quantity), String(it.unit || 'KG').trim().slice(0, 10).toUpperCase(), i++]);
      }
    },
    csv: [{ key: 'name', label: 'Package' }, { key: 'season_name', label: 'Season' }, { key: 'package_type', label: 'Type' },
          { key: 'items', label: 'Items' }, { key: 'status', label: 'Status' }],
  },
];

export function getResource(name: string): Resource {
  const r = RESOURCES.find(x => x.name === name);
  if (!r) throw new HttpError(404, 'Not found.');
  return r;
}
