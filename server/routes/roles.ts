import { audit } from '../audit.ts';
import { can } from '../auth.ts';
import { one, query, tx } from '../db.ts';
import { HttpError, route, str, type Ctx } from '../http.ts';
import { ACTION_KEYS, MODULES, MODULE_KEYS, isLevel } from '../permissions.ts';
import { dbError, needUser } from './util.ts';

function guard(ctx: Ctx, level: 'read' | 'full') {
  const user = needUser(ctx);
  if (!can(user, 'roles', level)) throw new HttpError(403, level === 'read' ? 'You do not have access to this page.' : 'You can view roles but not change them.');
  return user;
}

async function getRole(id: string) {
  const role = await one(`SELECT * FROM roles WHERE id::text = $1`, [id]);
  if (!role) throw new HttpError(404, 'This role no longer exists.');
  return role;
}

route('GET', '/api/roles', async ctx => {
  guard(ctx, 'read');
  const roles = await query(
    `SELECT r.id, r.name, r.description, r.is_super,
            (SELECT count(*) FROM user_roles ur WHERE ur.role_id = r.id)::int AS users
       FROM roles r ORDER BY r.is_super DESC, r.name`);
  const access = await query(`SELECT role_id, module, level FROM role_module_access`);
  const actions = await query(`SELECT role_id, action FROM role_actions`);
  return {
    modules: MODULES,
    roles: roles.map(r => ({
      ...r,
      users: Number(r.users),
      access: Object.fromEntries(MODULE_KEYS.map(m => [m, r.is_super ? 'full' : access.find(a => a.role_id === r.id && a.module === m)?.level ?? 'none'])),
      actions: r.is_super ? ACTION_KEYS : actions.filter(a => a.role_id === r.id).map(a => a.action),
    })),
  };
});

route('POST', '/api/roles', async ctx => {
  guard(ctx, 'full');
  const name = str(ctx.body?.name, 60);
  const description = str(ctx.body?.description, 200);
  if (!name) throw new HttpError(422, 'Please correct the highlighted fields.', { name: 'Name is required.' });
  try {
    const id = await tx(async q => {
      const [r] = await q(`INSERT INTO roles (name, description) VALUES ($1, $2) RETURNING id`, [name, description]);
      for (const m of MODULE_KEYS) await q(`INSERT INTO role_module_access (role_id, module, level) VALUES ($1, $2, 'none') RETURNING role_id`, [r.id, m]);
      return r.id as string;
    });
    await audit(ctx, { action: 'role.created', module: 'roles', subjectType: 'role', subjectId: id, subjectLabel: name });
    return { id };
  } catch (e) { throw dbError(e, 'role'); }
});

route('PUT', '/api/roles/:id', async ctx => {
  guard(ctx, 'full');
  const role = await getRole(ctx.params.id);
  if (role.is_super) throw new HttpError(409, 'The Admin role cannot be changed.');
  const name = str(ctx.body?.name, 60);
  const description = str(ctx.body?.description, 200);
  if (!name) throw new HttpError(422, 'Please correct the highlighted fields.', { name: 'Name is required.' });
  try {
    await query(`UPDATE roles SET name = $1, description = $2 WHERE id = $3 RETURNING id`, [name, description, role.id]);
  } catch (e) { throw dbError(e, 'role'); }
  await audit(ctx, { action: 'role.updated', module: 'roles', subjectType: 'role', subjectId: role.id, subjectLabel: name, details: { from: role.name, to: name } });
  return { ok: true };
});

route('DELETE', '/api/roles/:id', async ctx => {
  guard(ctx, 'full');
  const role = await getRole(ctx.params.id);
  if (role.is_super) throw new HttpError(409, 'The Admin role cannot be deleted.');
  const n = await one(`SELECT count(*)::int AS n FROM user_roles WHERE role_id = $1`, [role.id]);
  if (Number(n?.n) > 0) throw new HttpError(409, `This role is held by ${n!.n} user(s). Give them another role first.`);
  await query(`DELETE FROM roles WHERE id = $1 RETURNING id`, [role.id]);
  await audit(ctx, { action: 'role.deleted', module: 'roles', subjectType: 'role', subjectId: role.id, subjectLabel: role.name });
  return { ok: true };
});

route('PUT', '/api/roles/:id/modules/:module', async ctx => {
  guard(ctx, 'full');
  const role = await getRole(ctx.params.id);
  if (role.is_super) throw new HttpError(409, 'The Admin role always has full access.');
  const module = ctx.params.module;
  const level = ctx.body?.level;
  if (!MODULE_KEYS.includes(module) || !isLevel(level)) throw new HttpError(422, 'Unknown module or level.');
  const before = await one(`SELECT level FROM role_module_access WHERE role_id = $1 AND module = $2`, [role.id, module]);
  await query(`INSERT INTO role_module_access (role_id, module, level) VALUES ($1, $2, $3)
               ON CONFLICT (role_id, module) DO UPDATE SET level = EXCLUDED.level RETURNING role_id`, [role.id, module, level]);
  await audit(ctx, { action: 'role.module_access_changed', module: 'roles', subjectType: 'role', subjectId: role.id, subjectLabel: role.name,
                     details: { module, from: before?.level ?? 'none', to: level } });
  return { ok: true };
});

route('PUT', '/api/roles/:id/actions/:action', async ctx => {
  guard(ctx, 'full');
  const role = await getRole(ctx.params.id);
  if (role.is_super) throw new HttpError(409, 'The Admin role always has every permission.');
  const action = ctx.params.action;
  if (!ACTION_KEYS.includes(action)) throw new HttpError(422, 'Unknown permission.');
  const granted = ctx.body?.granted === true;
  if (granted) await query(`INSERT INTO role_actions (role_id, action) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING role_id`, [role.id, action]);
  else await query(`DELETE FROM role_actions WHERE role_id = $1 AND action = $2 RETURNING role_id`, [role.id, action]);
  await audit(ctx, { action: granted ? 'role.permission_granted' : 'role.permission_revoked', module: 'roles', subjectType: 'role',
                     subjectId: role.id, subjectLabel: role.name, details: { permission: action } });
  return { ok: true };
});

/** Make sure every role has a row for every module; remove permissions that no longer exist. */
route('POST', '/api/roles/sync', async ctx => {
  guard(ctx, 'full');
  let added = 0;
  const roles = await query(`SELECT id FROM roles WHERE NOT is_super`);
  for (const r of roles) {
    for (const m of MODULE_KEYS) {
      const rows = await query(`INSERT INTO role_module_access (role_id, module, level) VALUES ($1, $2, 'none') ON CONFLICT DO NOTHING RETURNING role_id`, [r.id, m]);
      added += rows.length;
    }
  }
  const removedA = await query(`DELETE FROM role_actions WHERE NOT (action = ANY(string_to_array($1, ','))) RETURNING action`, [ACTION_KEYS.join(',')]);
  const removedM = await query(`DELETE FROM role_module_access WHERE NOT (module = ANY(string_to_array($1, ','))) RETURNING module`, [MODULE_KEYS.join(',')]);
  await audit(ctx, { action: 'role.permissions_synced', module: 'roles', details: { added, removed: removedA.length + removedM.length } });
  return { added, removed: removedA.length + removedM.length };
});
