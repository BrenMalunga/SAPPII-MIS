import { audit } from '../audit.ts';
import { can } from '../auth.ts';
import { query, tx } from '../db.ts';
import { HttpError, route, send, toCsv, type Ctx } from '../http.ts';
import { cleanFields, getResource, newCode, type Resource } from '../resources.ts';
import { dbError, needUser } from './util.ts';

function where(r: Resource, url: URL) {
  const conds: string[] = [];
  const params: unknown[] = [];
  const q = (url.searchParams.get('q') ?? '').trim();
  if (q && r.search.length) {
    params.push(`%${q.replace(/[\\%_]/g, m => '\\' + m)}%`);
    conds.push('(' + r.search.map(c => `${c}::text ILIKE $${params.length}`).join(' OR ') + ')');
  }
  for (const [key, col] of Object.entries(r.filters)) {
    const v = url.searchParams.get(key);
    if (v) { params.push(v); conds.push(`${col}::text = $${params.length}`); }
  }
  return { sql: conds.length ? ' WHERE ' + conds.join(' AND ') : '', params };
}

function guard(ctx: Ctx, r: Resource, level: 'read' | 'full') {
  const user = needUser(ctx);
  if (!can(user, r.module, level)) throw new HttpError(403, level === 'read' ? 'You do not have access to this page.' : 'You can view this page but not change it.');
  return user;
}

route('GET', '/api/r/:res', async ctx => {
  const r = getResource(ctx.params.res);
  guard(ctx, r, 'read');
  const w = where(r, ctx.url);
  const pageSize = Math.min(Math.max(Number(ctx.url.searchParams.get('pageSize')) || 25, 1), 500);
  const page = Math.max(Number(ctx.url.searchParams.get('page')) || 0, 0);
  const [{ n }] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM (${r.select}${w.sql}) c`, w.params);
  const rows = await query(`${r.select}${w.sql} ORDER BY ${r.order} LIMIT ${pageSize} OFFSET ${page * pageSize}`, w.params);
  return { rows, total: Number(n) };
});

route('GET', '/api/r/:res/export.csv', async ctx => {
  const r = getResource(ctx.params.res);
  guard(ctx, r, 'read');
  const w = where(r, ctx.url);
  const rows = await query(`${r.select}${w.sql} ORDER BY ${r.order} LIMIT 100000`, w.params);
  await audit(ctx, { action: `${r.entity}.exported`, module: r.module, details: { rows: rows.length, q: ctx.url.searchParams.get('q') ?? '' } });
  send(ctx.res, 200, toCsv(r.csv, rows), {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${r.name}.csv"`,
  });
  return undefined;
});

route('GET', '/api/r/:res/:id', async ctx => {
  const r = getResource(ctx.params.res);
  guard(ctx, r, 'read');
  const [row] = await query(`${r.select} WHERE t.id::text = $1`, [ctx.params.id]);
  if (!row) throw new HttpError(404, 'This record no longer exists.');
  const extra = r.detail ? await r.detail((t, p) => query(t, p ?? []), row.id) : {};
  return { ...row, ...extra };
});

route('POST', '/api/r/:res', async ctx => {
  const r = getResource(ctx.params.res);
  guard(ctx, r, 'full');
  const data = cleanFields(r, ctx.body);
  if (r.codePrefix) data.code = newCode(r.codePrefix);
  try {
    const id = await tx(async q => {
      const cols = Object.keys(data);
      const [row] = await q(`INSERT INTO ${r.table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`, Object.values(data));
      if (r.afterSave) await r.afterSave(q, row.id, ctx.body);
      return row.id as string;
    });
    await audit(ctx, { action: `${r.entity}.created`, module: r.module, subjectType: r.entity, subjectId: id, subjectLabel: String(data.name ?? ''), details: { after: data } });
    return { id };
  } catch (e) {
    await audit(ctx, { action: `${r.entity}.created`, module: r.module, outcome: 'failure', subjectType: r.entity, subjectLabel: String(data.name ?? ''), details: { error: (e as Error).message } });
    throw dbError(e, r.entity);
  }
});

route('PUT', '/api/r/:res/:id', async ctx => {
  const r = getResource(ctx.params.res);
  guard(ctx, r, 'full');
  const data = cleanFields(r, ctx.body);
  const [before] = await query(`SELECT * FROM ${r.table} WHERE id::text = $1`, [ctx.params.id]);
  if (!before) throw new HttpError(404, 'This record no longer exists.');
  try {
    await tx(async q => {
      const cols = Object.keys(data);
      await q(`UPDATE ${r.table} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1} RETURNING id`, [...Object.values(data), before.id]);
      if (r.afterSave) await r.afterSave(q, before.id, ctx.body);
    });
  } catch (e) {
    await audit(ctx, { action: `${r.entity}.updated`, module: r.module, outcome: 'failure', subjectType: r.entity, subjectId: before.id, subjectLabel: before.name ?? '', details: { error: (e as Error).message } });
    throw dbError(e, r.entity);
  }
  const changed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) if (String(before[k] ?? '') !== String(v ?? '')) changed[k] = { from: before[k], to: v };
  await audit(ctx, { action: `${r.entity}.updated`, module: r.module, subjectType: r.entity, subjectId: before.id, subjectLabel: String(data.name ?? before.name ?? ''), details: { changed } });
  return { id: before.id };
});

route('DELETE', '/api/r/:res/:id', async ctx => {
  const r = getResource(ctx.params.res);
  guard(ctx, r, 'full');
  const [before] = await query(`SELECT * FROM ${r.table} WHERE id::text = $1`, [ctx.params.id]);
  if (!before) throw new HttpError(404, 'This record no longer exists.');
  try {
    await query(`DELETE FROM ${r.table} WHERE id = $1 RETURNING id`, [before.id]);
  } catch (e) {
    await audit(ctx, { action: `${r.entity}.deleted`, module: r.module, outcome: 'failure', subjectType: r.entity, subjectId: before.id, subjectLabel: before.name ?? '', details: { error: (e as Error).message } });
    throw dbError(e, r.entity);
  }
  await audit(ctx, { action: `${r.entity}.deleted`, module: r.module, subjectType: r.entity, subjectId: before.id, subjectLabel: before.name ?? '', details: { before } });
  return { ok: true };
});
