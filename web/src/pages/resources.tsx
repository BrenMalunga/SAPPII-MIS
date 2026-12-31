import { MdCalendarMonth, MdInventory2 } from 'react-icons/md';
import { fmtNumber } from '../api';
import { NameCell } from '../components/DataTable';
import { countOf, type ResourceConfig } from '../components/ResourcePage';

const num = (v: any) => fmtNumber(v);
const DISTRICTS = { url: '/api/r/districts' };

export const regionsCfg: ResourceConfig = {
  title: 'Regions', sub: 'Top-level administrative units — North, Central and South. Each district belongs to a region.',
  api: '/api/r/regions', module: 'locations', entity: 'region', countNoun: countOf('region', 'regions'), showCount: false,
  searchPlaceholder: 'Search regions…', newLabel: 'New region',
  columns: [
    { key: 'name', label: 'Region', render: r => <NameCell name={r.name} code={r.code} /> },
    { key: 'districts', label: 'Districts', align: 'right', render: r => num(r.districts), width: 120 },
  ],
  fields: [{ name: 'name', label: 'Name', required: true }],
};

export const districtsCfg: ResourceConfig = {
  title: 'Districts', sub: 'Agricultural districts (BLK, LLE, LLW, DAE, DAW, MZN, MZS). Each group and dealer is assigned to a district.',
  api: '/api/r/districts', module: 'locations', entity: 'district', countNoun: countOf('district', 'districts'),
  searchPlaceholder: 'Search by name, code, or vote code…', newLabel: 'New district',
  filters: [{ name: 'region_id', placeholder: 'Region', optionsFrom: () => ({ url: '/api/r/regions' }) }],
  columns: [
    { key: 'name', label: 'District', render: r => <NameCell name={r.name} code={`${r.code} · vote ${r.vote || '—'}`} /> },
    { key: 'region_name', label: 'Region', render: r => <span className="badge grey">{r.region_name}</span> },
    { key: 'epas', label: 'EPAs', align: 'right', render: r => num(r.epas), width: 90 },
    { key: 'tas', label: 'TAs', align: 'right', render: r => num(r.tas), width: 90 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'code', label: 'Code', required: true, half: true, hint: '2–5 letters, e.g. BLK' },
    { name: 'vote', label: 'Vote', half: true, hint: 'Government vote number, e.g. 901' },
    { name: 'region_id', label: 'Region', type: 'select', required: true, optionsFrom: () => ({ url: '/api/r/regions' }) },
  ],
};

export const epasCfg: ResourceConfig = {
  title: 'EPAs', sub: "Extension Planning Areas — the Ministry of Agriculture's field unit.",
  api: '/api/r/epas', module: 'locations', entity: 'EPA', countNoun: countOf('EPA', 'EPAs'),
  searchPlaceholder: 'Search EPAs…', newLabel: 'New EPA',
  filters: [{ name: 'district_id', placeholder: 'District', optionsFrom: () => DISTRICTS }],
  columns: [
    { key: 'name', label: 'EPA', render: r => <NameCell name={r.name} code={r.code} /> },
    { key: 'district_name', label: 'District' },
    { key: 'sections', label: 'Sections', align: 'right', render: r => num(r.sections), width: 110 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'district_id', label: 'District', type: 'select', required: true, optionsFrom: () => DISTRICTS },
  ],
};

export const sectionsCfg: ResourceConfig = {
  title: 'Sections', sub: 'The lowest agricultural extension units. Each EPA contains one or more sections, and each section serves one or more villages.',
  api: '/api/r/sections', module: 'locations', entity: 'section', countNoun: countOf('section', 'sections'),
  searchPlaceholder: 'Search sections…', newLabel: 'New section',
  filters: [
    { name: 'district_id', placeholder: 'District', optionsFrom: () => DISTRICTS },
    { name: 'epa_id', placeholder: 'EPA', blockedText: 'Select district first', dependsOn: ['district_id'],
      optionsFrom: v => (v.district_id ? { url: '/api/r/epas', params: { district_id: v.district_id } } : null) },
  ],
  columns: [
    { key: 'name', label: 'Section', render: r => <NameCell name={r.name} code={r.code} /> },
    { key: 'epa_name', label: 'EPA · District', render: r => <NameCell name={r.epa_name} sub={r.district_name} /> },
    { key: 'villages', label: 'Villages', align: 'right', render: r => num(r.villages), width: 110 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'district_id', label: 'District', type: 'select', required: true, half: true, optionsFrom: () => DISTRICTS },
    { name: 'epa_id', label: 'EPA', type: 'select', required: true, half: true, dependsOn: ['district_id'], emptyText: 'Choose a district first',
      optionsFrom: v => (v.district_id ? { url: '/api/r/epas', params: { district_id: v.district_id } } : null) },
  ],
};

export const tasCfg: ResourceConfig = {
  title: 'Traditional Authorities', sub: 'Customary authorities within each district.',
  api: '/api/r/tas', module: 'locations', entity: 'TA', countNoun: countOf('TA', 'TAs'),
  searchPlaceholder: 'Search TAs…', newLabel: 'New TA',
  filters: [{ name: 'district_id', placeholder: 'District', optionsFrom: () => DISTRICTS }],
  columns: [
    { key: 'name', label: 'Traditional Authority', render: r => <NameCell name={r.name} code={r.code} /> },
    { key: 'district_name', label: 'District' },
    { key: 'gvhs', label: 'GVHs', align: 'right', render: r => num(r.gvhs), width: 100 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'district_id', label: 'District', type: 'select', required: true, optionsFrom: () => DISTRICTS },
  ],
};

export const gvhsCfg: ResourceConfig = {
  title: 'GVHs', sub: 'Group Village Heads — customary authorities within Traditional Authorities.',
  api: '/api/r/gvhs', module: 'locations', entity: 'GVH', countNoun: countOf('GVH', 'GVHs'),
  searchPlaceholder: 'Search GVHs…', newLabel: 'New GVH',
  filters: [
    { name: 'district_id', placeholder: 'District', optionsFrom: () => DISTRICTS },
    { name: 'ta_id', placeholder: 'Traditional Authority', blockedText: 'Select district first', dependsOn: ['district_id'],
      optionsFrom: v => (v.district_id ? { url: '/api/r/tas', params: { district_id: v.district_id } } : null) },
  ],
  columns: [
    { key: 'name', label: 'Group Village Head', render: r => <NameCell name={r.name} code={r.code} /> },
    { key: 'ta_name', label: 'Traditional Authority', render: r => <NameCell name={r.ta_name} sub={r.district_name} /> },
    { key: 'villages', label: 'Villages', align: 'right', render: r => num(r.villages), width: 110 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'district_id', label: 'District', type: 'select', required: true, half: true, optionsFrom: () => DISTRICTS },
    { name: 'ta_id', label: 'Traditional Authority', type: 'select', required: true, half: true, dependsOn: ['district_id'], emptyText: 'Choose a district first',
      optionsFrom: v => (v.district_id ? { url: '/api/r/tas', params: { district_id: v.district_id } } : null) },
  ],
};

export const villagesCfg: ResourceConfig = {
  title: 'Villages', sub: 'The lowest customary unit. Approximately 10,000 villages nationally — filter by district before browsing.',
  api: '/api/r/villages', module: 'locations', entity: 'village', countNoun: countOf('village', 'villages'),
  searchPlaceholder: 'Search villages…', newLabel: 'New village', wideForm: true,
  filters: [
    { name: 'district_id', placeholder: 'District', optionsFrom: () => DISTRICTS },
    { name: 'ta_id', placeholder: 'Traditional Authority', blockedText: 'Select district first', dependsOn: ['district_id'],
      optionsFrom: v => (v.district_id ? { url: '/api/r/tas', params: { district_id: v.district_id } } : null) },
    { name: 'gvh_id', placeholder: 'GVH', blockedText: 'Select TA first', dependsOn: ['ta_id'],
      optionsFrom: v => (v.ta_id ? { url: '/api/r/gvhs', params: { ta_id: v.ta_id } } : null) },
  ],
  columns: [
    { key: 'name', label: 'Village', render: r => <NameCell name={r.name} code={r.code} /> },
    { key: 'gvh_name', label: 'GVH · TA · District', render: r => <NameCell name={r.gvh_name} sub={`${r.ta_name} · ${r.district_name}`} /> },
    { key: 'sections', label: 'Sections', align: 'right', render: r => num(r.sections), width: 110 },
  ],
  fields: [
    { name: 'name', label: 'Name', required: true },
    { name: 'district_id', label: 'District', type: 'select', required: true, half: true, optionsFrom: () => DISTRICTS },
    { name: 'ta_id', label: 'Traditional Authority', type: 'select', required: true, half: true, dependsOn: ['district_id'], emptyText: 'Choose a district first',
      optionsFrom: v => (v.district_id ? { url: '/api/r/tas', params: { district_id: v.district_id } } : null) },
    { name: 'gvh_id', label: 'Group Village Head', type: 'select', required: true, dependsOn: ['ta_id'], emptyText: 'Choose a TA first',
      optionsFrom: v => (v.ta_id ? { url: '/api/r/gvhs', params: { ta_id: v.ta_id } } : null) },
    { name: 'section_ids', label: 'Served by sections', type: 'multicheck', dependsOn: ['district_id'], emptyText: 'Choose a district to see its sections.',
      hint: 'Tick the agricultural sections that serve this village.',
      optionsFrom: v => (v.district_id ? { url: '/api/r/sections', params: { district_id: v.district_id } } : null) },
  ],
};

const STATUS_BADGE: Record<string, string> = { active: 'green', planned: 'soft-blue', closed: 'grey', inactive: 'grey' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const seasonsCfg: ResourceConfig = {
  title: 'Seasons', sub: 'Programme cycles. Only one season can be active at a time.',
  api: '/api/r/seasons', module: 'seasons', entity: 'season', countNoun: countOf('season', 'seasons'), showCount: false,
  searchPlaceholder: 'Search seasons…', newLabel: 'New season', showView: true,
  label: r => `Season ${r.name}`,
  columns: [
    { key: 'name', label: 'Season', render: r => <div className="with-icon"><div className="icon-avatar"><MdCalendarMonth /></div><NameCell name={r.name} sub={`Year ${r.year}`} /></div> },
    { key: 'status', label: 'Status', render: r => <span className={`badge ${STATUS_BADGE[r.status]}`}>{cap(r.status)}</span>, width: 140 },
    { key: 'period', label: 'Period', render: r => <span className="mono small">{r.start_date} → {r.end_date}</span>, width: 260 },
  ],
  fields: [
    { name: 'name', label: 'Season', required: true, half: true, placeholder: '2027/28' },
    { name: 'year', label: 'Year', type: 'number', required: true, half: true },
    { name: 'start_date', label: 'Start date', type: 'date', required: true, half: true },
    { name: 'end_date', label: 'End date', type: 'date', required: true, half: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: [
      { value: 'planned', label: 'Planned' }, { value: 'active', label: 'Active' }, { value: 'closed', label: 'Closed' }],
      hint: 'Only one season can be active. Close the current one before activating another.' },
  ],
  newDefaults: () => ({ status: 'planned', year: new Date().getFullYear() }),
};

const TYPE_LABEL: Record<string, string> = { combo: 'Combo · Fertilizer + Seeds', fertilizer: 'Fertilizer', seeds: 'Seeds' };

export const packagesCfg: ResourceConfig = {
  title: 'Packages', sub: 'Subsidy bundles (fertilizer, seeds, combos) issued via vouchers.',
  api: '/api/r/packages', module: 'packages', entity: 'package', countNoun: countOf('package', 'packages'), showCount: false,
  searchPlaceholder: 'Search by name, season, type…', newLabel: 'New package', showView: true, wideForm: true,
  columns: [
    { key: 'name', label: 'Package', render: r => <div className="with-icon"><div className="icon-avatar"><MdInventory2 /></div><NameCell name={r.name} sub={r.season_name} /></div> },
    { key: 'package_type', label: 'Type', render: r => <span className="badge blue">{TYPE_LABEL[r.package_type] ?? r.package_type}</span>, width: 200 },
    { key: 'items', label: 'Items', align: 'right', render: r => num(r.items), width: 90 },
    { key: 'status', label: 'Status', render: r => <span className={`badge ${STATUS_BADGE[r.status]}`}>{cap(r.status)}</span>, width: 120 },
  ],
  fields: [
    { name: 'name', label: 'Package name', required: true },
    { name: 'season_id', label: 'Season', type: 'select', required: true, half: true, optionsFrom: () => ({ url: '/api/r/seasons' }) },
    { name: 'package_type', label: 'Type', type: 'select', required: true, half: true, options: [
      { value: 'combo', label: 'Combo · Fertilizer + Seeds' }, { value: 'fertilizer', label: 'Fertilizer' }, { value: 'seeds', label: 'Seeds' }] },
    { name: 'status', label: 'Status', type: 'select', required: true, half: true, options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }] },
    { name: 'items', label: 'Inputs in the package', type: 'items', required: true },
  ],
  newDefaults: () => ({ status: 'active', package_type: 'combo', items: [{ input_name: '', item_kind: 'fertilizer', quantity: '', unit: 'KG' }] }),
};
