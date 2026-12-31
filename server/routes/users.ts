import { audit } from '../audit.ts';
import { can, canAction, hashPassword, passwordProblem } from '../auth.ts';
import { one, query, tx } from '../db.ts';
import { HttpError, route, send, str, toCsv, type Ctx } from '../http.ts';
import { dbError, needUser } from './util.ts';

function guard(ctx: Ctx, level: 'read' | 'full') {
  const user = needUser(ctx);
  if (!can(user, 'users', level)) throw new HttpError(403, level === 'read' ? 'You do not have access to this page.' : 'You can view users but not change them.');
  return user;
}

const LIST = `
  SELECT u.id, u.name, u.email, u.phone, u.user_type, u.is_active, u.last_login_at, u.created_at,
         coalesce((SELECT json_agg(json_build_object('id', r.id, 'name', r.name) ORDER BY r.name)
                     FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id), '[]'::json) AS roles
    FROM users u`;

function filters(url: URL) {
  const conds: string[] = []; const params: unknown[] = [];
  const q = (url.searchParams.get('q') ?? '').trim();
  if (q) { params.push(`%${q.replace(/[\\%_]/g, m => '\\' + m)}%`); conds.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`); }
  const type = url.searchParams.get('user_type');
  if (type) { params.push(type); conds.push(`u.user_type = $${params.length}`); }
  const role = url.searchParams.get('role_id');
  if (role) { params.push(role); conds.push(`EXISTS (SELECT 1 FROM user_roles x WHERE x.user_id = u.id AND x.role_id::text = $${params.length})`); }
  const active = url.searchParams.get('is_active');
  if (active === 'true' || active === 'false') { params.push(active === 'true'); conds.push(`u.is_active = $${params.length}`); }
  return { sql: conds.length ? ' WHERE ' + conds.join(' AND ') : '', params };
}

route('GET', '/api/users', async ctx => {
  guard(ctx, 'read');
  const f = filters(ctx.url);
  const pageSize = Math.min(Math.max(Number(ctx.url.searchParams.get('pageSize')) || 25, 1), 200);
  const page = Math.max(Number(ctx.url.searchParams.get('page')) || 0, 0);
  const [{ n }] = await query(`SELECT count(*)::int AS n FROM users u${f.sql}`, f.params);
  const rows = await query(`${LIST}${f.sql} ORDER BY u.created_at DESC LIMIT ${pageSize} OFFSET ${page * pageSize}`, f.params);
  return { rows, total: Number(n) };
});

route('GET', '/api/users/export.csv', async ctx => {
  guard(ctx, 'read');
  const f = filters(ctx.url);
  const rows = (await query(`${LIST}${f.sql} ORDER BY u.name`, f.params)).map(r => ({
    ...r, roles: (r.roles as any[]).map(x => x.name).join('; '), is_active: r.is_active ? 'Active' : 'Disabled',
  }));
  await audit(ctx, { action: 'user.exported', module: 'users', details: { rows: rows.length } });
  send(ctx.res, 200, toCsv([
    { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' },
    { key: 'user_type', label: 'Type' }, { key: 'roles', label: 'Roles' }, { key: 'is_active', label: 'Status' },
    { key: 'last_login_at', label: 'Last sign-in' },
  ], rows), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="users.csv"' });
  return undefined;
});

route('GET', '/api/users/role-options', async ctx => {
  guard(ctx, 'read');
  return { rows: await query(`SELECT id, name, is_super FROM roles ORDER BY is_super DESC, name`) };
});

route('GET', '/api/users/:id', async ctx => {
  guard(ctx, 'read');
  const row = await one(`${LIST} WHERE u.id::text = $1`, [ctx.params.id]);
  if (!row) throw new HttpError(404, 'This user no longer exists.');
  return row;
});

function clean(body: any, creating: boolean) {
  const errors: Record<string, string> = {};
  const name = str(body?.name, 120);
  const email = str(body?.email, 200).toLowerCase();
  const phone = str(body?.phone, 20);
  const user_type = body?.user_type === 'dealer' ? 'dealer' : body?.user_type === 'internal' ? 'internal' : '';
  const role_ids: string[] = Array.isArray(body?.role_ids) ? body.role_ids.filter((x: unknown) => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)) : [];
  if (!name) errors.name = 'Name is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (phone && !/^\+?[0-9 ]{9,15}$/.test(phone)) errors.phone = 'Enter a phone number like +265991234567.';
  if (!user_type) errors.user_type = 'Choose a type.';
  if (!role_ids.length) errors.role_ids = 'Give the user at least one role.';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (creating || password) {
    const p = passwordProblem(password);
    if (p) errors.password = p;
  }
  if (Object.keys(errors).length) throw new HttpError(422, 'Please correct the highlighted fields.', errors);
  return { name, email, phone, user_type, role_ids, password, is_active: body?.is_active !== false };
}

route('POST', '/api/users', async ctx => {
  const me = guard(ctx, 'full');
  const d = clean(ctx.body, true);
  const superRole = await one(`SELECT 1 FROM roles WHERE is_super AND id::text = ANY(string_to_array($1, ','))`, [d.role_ids.join(',')]);
  if (superRole && !me.isSuper) throw new HttpError(403, 'Only an administrator can give the Admin role.');
  try {
    const hash = await hashPassword(d.password);
    const id = await tx(async q => {
      const [u] = await q(`INSERT INTO users (office_id, name, email, phone, user_type, password_hash, is_active)
                           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [me.officeId, d.name, d.email, d.phone, d.user_type, hash, d.is_active]);
      for (const r of d.role_ids) await q(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) RETURNING user_id`, [u.id, r]);
      return u.id as string;
    });
    await audit(ctx, { action: 'user.created', module: 'users', subjectType: 'user', subjectId: id, subjectLabel: d.name, details: { email: d.email, user_type: d.user_type, role_ids: d.role_ids } });
    return { id };
  } catch (e) {
    throw dbError(e, 'user');
  }
});

route('PUT', '/api/users/:id', async ctx => {
  const me = guard(ctx, 'full');
  const before = await one(`${LIST} WHERE u.id::text = $1`, [ctx.params.id]);
  if (!before) throw new HttpError(404, 'This user no longer exists.');
  const d = clean(ctx.body, false);
  if (d.password && before.id !== me.id && !canAction(me, 'users.reset_password')) {
    throw new HttpError(403, 'You do not have permission to reset passwords.');
  }
  const superRole = await one(`SELECT 1 FROM roles WHERE is_super AND id::text = ANY(string_to_array($1, ','))`, [d.role_ids.join(',')]);
  const hadSuper = await one(`SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 AND r.is_super`, [before.id]);
  if ((superRole || hadSuper) && !me.isSuper) throw new HttpError(403, 'Only an administrator can change an administrator.');
  if (hadSuper && (!superRole || !d.is_active)) {
    const others = await one(`SELECT count(*)::int AS n FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
                              WHERE r.is_super AND u.is_active AND u.id <> $1`, [before.id]);
    if (!others || Number(others.n) === 0) throw new HttpError(409, 'This is the last active administrator. Give another user the Admin role first.');
  }
  try {
    const hash = d.password ? await hashPassword(d.password) : null;
    await tx(async q => {
      await q(`UPDATE users SET name=$1, email=$2, phone=$3, user_type=$4, is_active=$5, updated_at=now()
               ${hash ? ', password_hash=$7' : ''} WHERE id=$6 RETURNING id`,
        hash ? [d.name, d.email, d.phone, d.user_type, d.is_active, before.id, hash] : [d.name, d.email, d.phone, d.user_type, d.is_active, before.id]);
      await q(`DELETE FROM user_roles WHERE user_id = $1 RETURNING role_id`, [before.id]);
      for (const r of d.role_ids) await q(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) RETURNING user_id`, [before.id, r]);
      if (hash || !d.is_active) await q(`DELETE FROM sessions WHERE user_id = $1 AND $2 RETURNING user_id`, [before.id, before.id !== me.id]);
    });
  } catch (e) {
    throw dbError(e, 'user');
  }
  await audit(ctx, {
    action: d.password ? 'user.password_reset' : 'user.updated', module: 'users', subjectType: 'user', subjectId: before.id, subjectLabel: d.name,
    details: { from: { name: before.name, email: before.email, user_type: before.user_type, is_active: before.is_active, roles: before.roles },
               to: { name: d.name, email: d.email, user_type: d.user_type, is_active: d.is_active, role_ids: d.role_ids } },
  });
  return { id: before.id };
});

route('DELETE', '/api/users/:id', async ctx => {
  const me = guard(ctx, 'full');
  const before = await one(`SELECT u.*, EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.is_super) AS is_admin
                              FROM users u WHERE u.id::text = $1`, [ctx.params.id]);
  if (!before) throw new HttpError(404, 'This user no longer exists.');
  if (before.id === me.id) throw new HttpError(409, 'You cannot delete your own account.');
  if (before.is_admin && !me.isSuper) throw new HttpError(403, 'Only an administrator can delete an administrator.');
  try {
    await query(`DELETE FROM users WHERE id = $1 RETURNING id`, [before.id]);
  } catch (e) {
    throw dbError(e, 'user');
  }
  await audit(ctx, { action: 'user.deleted', module: 'users', subjectType: 'user', subjectId: before.id, subjectLabel: before.name, details: { email: before.email } });
  return { ok: true };
});
