import { audit } from '../audit.ts';
import { can, canAction } from '../auth.ts';
import { one, query } from '../db.ts';
import { HttpError, route, send, str, toCsv, type Ctx } from '../http.ts';
import { needUser } from './util.ts';

// ------------------------------------------------------------ branding
const COLOUR = /^#[0-9a-fA-F]{6}$/;

route('GET', '/api/branding', async ctx => {
  const user = needUser(ctx);
  if (!can(user, 'branding', 'read')) throw new HttpError(403, 'You do not have access to this page.');
  return one(`SELECT id, name, donor_name, programme_line, tagline, main_colour, accent_colour, donor_logo FROM offices WHERE id = $1`, [user.officeId]);
});

route('PUT', '/api/branding', async ctx => {
  const user = needUser(ctx);
  if (!can(user, 'branding', 'full')) throw new HttpError(403, 'You can view branding but not change it.');
  const b = ctx.body ?? {};
  const errors: Record<string, string> = {};
  const data = {
    donor_name: str(b.donor_name, 60) || 'IFAD',
    programme_line: str(b.programme_line, 120) || 'Ministry of Agriculture · SAPP II',
    tagline: str(b.tagline, 160),
    main_colour: str(b.main_colour, 7) || '#006eb6',
    accent_colour: str(b.accent_colour, 7) || '#f9a825',
  };
  if (!COLOUR.test(data.main_colour)) errors.main_colour = 'Use a colour like #003399.';
  if (!COLOUR.test(data.accent_colour)) errors.accent_colour = 'Use a colour like #FFCC00.';
  let logo: string | null | undefined;
  if (b.donor_logo === null) logo = null;
  else if (typeof b.donor_logo === 'string') {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.donor_logo)) errors.donor_logo = 'The logo must be a PNG, JPEG or WebP image.';
    else if (b.donor_logo.length > 700_000) errors.donor_logo = 'The logo must be smaller than 500 KB.';
    else logo = b.donor_logo;
  }
  if (Object.keys(errors).length) throw new HttpError(422, 'Please correct the highlighted fields.', errors);
  const before = await one(`SELECT donor_name, programme_line, tagline, main_colour, accent_colour FROM offices WHERE id = $1`, [user.officeId]);
  await query(
    `UPDATE offices SET donor_name=$1, programme_line=$2, tagline=$3, main_colour=$4, accent_colour=$5, updated_at=now()
       ${logo !== undefined ? ', donor_logo=$7' : ''} WHERE id=$6 RETURNING id`,
    logo !== undefined ? [...Object.values(data), user.officeId, logo] : [...Object.values(data), user.officeId],
  );
  await audit(ctx, { action: 'branding.updated', module: 'branding', subjectType: 'office', subjectId: user.officeId,
                     details: { before, after: data, logo: logo === undefined ? 'unchanged' : logo === null ? 'removed' : 'replaced' } });
  return { ok: true };
});

// ------------------------------------------------------------ audit log
function auditFilters(url: URL) {
  const conds: string[] = []; const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); conds.push(sql.replace('?', `$${params.length}`)); };
  const range = url.searchParams.get('range');
  if (range === '24h') conds.push(`at > now() - interval '24 hours'`);
  if (range === '7d') conds.push(`at > now() - interval '7 days'`);
  if (range === '30d') conds.push(`at > now() - interval '30 days'`);
  const module = url.searchParams.get('module'); if (module) add('module = ?', module);
  const outcome = url.searchParams.get('outcome'); if (outcome === 'success' || outcome === 'failure') add('outcome = ?', outcome);
  const action = url.searchParams.get('action'); if (action) add('action = ?', action);
  const q = (url.searchParams.get('q') ?? '').trim();
  if (q) add(`(actor_name || ' ' || actor_email || ' ' || subject_label || ' ' || ip || ' ' || action) ILIKE ?`, `%${q.replace(/[\\%_]/g, m => '\\' + m)}%`);
  return { sql: conds.length ? ' WHERE ' + conds.join(' AND ') : '', params };
}

function auditGuard(ctx: Ctx) {
  const user = needUser(ctx);
  if (!can(user, 'audit_log', 'read')) throw new HttpError(403, 'You do not have access to this page.');
  return user;
}

route('GET', '/api/audit', async ctx => {
  auditGuard(ctx);
  const f = auditFilters(ctx.url);
  const pageSize = Math.min(Math.max(Number(ctx.url.searchParams.get('pageSize')) || 25, 1), 200);
  const page = Math.max(Number(ctx.url.searchParams.get('page')) || 0, 0);
  const [stats] = await query(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE outcome = 'success')::int AS successes,
            count(*) FILTER (WHERE outcome = 'failure')::int AS failures,
            count(DISTINCT actor_id)::int AS actors FROM audit_log${f.sql}`, f.params);
  const rows = await query(
    `SELECT id, at, actor_id, actor_name, actor_email, actor_type, action, module, subject_type, subject_id, subject_label,
            outcome, ip, token_ref, details FROM audit_log${f.sql} ORDER BY at DESC, id DESC LIMIT ${pageSize} OFFSET ${page * pageSize}`, f.params);
  const modules = await query(`SELECT DISTINCT module FROM audit_log ORDER BY module`);
  const actions = await query(`SELECT DISTINCT action FROM audit_log ORDER BY action`);
  return {
    rows, total: Number(stats.total),
    stats: { total: Number(stats.total), successes: Number(stats.successes), failures: Number(stats.failures), actors: Number(stats.actors) },
    modules: modules.map(m => m.module), actions: actions.map(a => a.action),
  };
});

route('GET', '/api/audit/export.csv', async ctx => {
  const user = auditGuard(ctx);
  if (!canAction(user, 'audit_log.export')) throw new HttpError(403, 'You do not have permission to export the audit log.');
  const f = auditFilters(ctx.url);
  const rows = await query(`SELECT * FROM audit_log${f.sql} ORDER BY at DESC LIMIT 200000`, f.params);
  await audit(ctx, { action: 'audit_log.exported', module: 'audit_log', details: { rows: rows.length } });
  send(ctx.res, 200, toCsv([
    { key: 'at', label: 'When' }, { key: 'actor_name', label: 'Actor' }, { key: 'actor_email', label: 'Email' },
    { key: 'actor_type', label: 'Actor type' }, { key: 'action', label: 'Action' }, { key: 'module', label: 'Module' },
    { key: 'subject_label', label: 'Affected record' }, { key: 'subject_id', label: 'Record ID' }, { key: 'outcome', label: 'Outcome' },
    { key: 'ip', label: 'IP' }, { key: 'token_ref', label: 'Session' }, { key: 'details', label: 'Details' },
  ], rows), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="audit-log.csv"' });
  return undefined;
});

// ------------------------------------------------------------ dashboard summary (stage 1)
route('GET', '/api/dashboard/summary', async ctx => {
  const user = needUser(ctx);
  if (!can(user, 'dashboards', 'read')) throw new HttpError(403, 'You do not have access to this page.');
  const [c] = await query(`SELECT
      (SELECT count(*) FROM regions)::int AS regions, (SELECT count(*) FROM districts)::int AS districts,
      (SELECT count(*) FROM epas)::int AS epas, (SELECT count(*) FROM sections)::int AS sections,
      (SELECT count(*) FROM tas)::int AS tas, (SELECT count(*) FROM gvhs)::int AS gvhs,
      (SELECT count(*) FROM villages)::int AS villages, (SELECT count(*) FROM users WHERE is_active)::int AS users,
      (SELECT count(*) FROM roles)::int AS roles, (SELECT count(*) FROM packages WHERE status = 'active')::int AS packages`);
  const districts = await query(
    `SELECT d.name, d.code, r.name AS region,
            (SELECT count(*) FROM epas e WHERE e.district_id = d.id)::int AS epas,
            (SELECT count(*) FROM sections s JOIN epas e ON e.id = s.epa_id WHERE e.district_id = d.id)::int AS sections,
            (SELECT count(*) FROM villages v JOIN gvhs g ON g.id = v.gvh_id JOIN tas a ON a.id = g.ta_id WHERE a.district_id = d.id)::int AS villages
       FROM districts d JOIN regions r ON r.id = d.region_id ORDER BY d.name`);
  const season = await one(`SELECT name, to_char(start_date,'YYYY-MM-DD') AS start_date, to_char(end_date,'YYYY-MM-DD') AS end_date FROM seasons WHERE status='active'`);
  const activity = await query(
    `SELECT to_char(d, 'Mon DD') AS day, (SELECT count(*) FROM audit_log a WHERE a.at::date = d::date)::int AS events
       FROM generate_series(current_date - 13, current_date, interval '1 day') d ORDER BY d`);
  return { counts: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Number(v)])), districts, season, activity };
});
