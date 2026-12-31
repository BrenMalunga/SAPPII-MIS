import { audit } from '../audit.ts';
import {
  clearSignInFailures, createSession, deleteSession, loadPermissions, noteSignInFailure,
  signInBlocked, verifyPassword,
} from '../auth.ts';
import { one, query } from '../db.ts';
import { HttpError, parseCookies, route, str } from '../http.ts';
import { MODULES } from '../permissions.ts';
import { needUser } from './util.ts';

export const COOKIE = 'mis_session';
const secure = () => (process.env.COOKIE_SECURE === 'true' ? '; Secure' : '');

// A real hash of a random password, so unknown emails take as long as wrong passwords.
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

route('POST', '/api/auth/login', async ctx => {
  const email = str(ctx.body?.email, 200).toLowerCase();
  const password = typeof ctx.body?.password === 'string' ? ctx.body.password : '';
  if (!email || !password) throw new HttpError(422, 'Enter your email and password.');
  const keys = [`e:${email}`, `ip:${ctx.ip}`];
  if (signInBlocked(keys)) throw new HttpError(429, 'Too many failed attempts. Wait 15 minutes and try again.');

  const u = await one(`SELECT * FROM users WHERE lower(email) = $1`, [email]);
  const ok = await verifyPassword(password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok || !u.is_active) {
    noteSignInFailure(keys);
    await audit(ctx, {
      action: 'auth.sign_in', module: 'users', outcome: 'failure', subjectType: 'user', subjectLabel: email,
      actor: { id: u?.id ?? null, name: u?.name ?? '', email, type: u?.user_type ?? '' },
      details: { reason: !u ? 'unknown email' : !u.is_active ? 'account disabled' : 'wrong password' },
    });
    throw new HttpError(401, 'The email or password is not correct.');
  }
  clearSignInFailures(keys);
  const s = await createSession(u.id, ctx.ip, String(ctx.req.headers['user-agent'] ?? ''));
  await query(`UPDATE users SET last_login_at = now() WHERE id = $1 RETURNING id`, [u.id]);
  ctx.res.setHeader('Set-Cookie', `${COOKIE}=${s.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${s.maxAge}${secure()}`);
  const user = await loadPermissions({ ...u, token_ref: s.tokenRef });
  await audit({ user, ip: ctx.ip }, { action: 'auth.sign_in', module: 'users', subjectType: 'user', subjectId: u.id, subjectLabel: u.name });
  return { ok: true };
});

route('POST', '/api/auth/logout', async ctx => {
  const token = parseCookies(ctx.req.headers.cookie)[COOKIE];
  if (token) {
    if (ctx.user) await audit(ctx, { action: 'auth.sign_out', module: 'users', subjectType: 'user', subjectId: ctx.user.id, subjectLabel: ctx.user.name });
    await deleteSession(token);
  }
  ctx.res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure()}`);
  return { ok: true };
});

/** Public: branding for the sign-in page. */
route('GET', '/api/branding/public', async () => {
  const o = await one(`SELECT name, donor_name, programme_line, tagline, main_colour, accent_colour, donor_logo FROM offices ORDER BY created_at LIMIT 1`);
  return o ?? {};
});

route('GET', '/api/me', async ctx => {
  const user = needUser(ctx);
  const office = await one(
    `SELECT id, code, name, donor_name, programme_line, tagline, main_colour, accent_colour, donor_logo FROM offices WHERE id = $1`,
    [user.officeId],
  );
  const season = await one(`SELECT id, name FROM seasons WHERE status = 'active' LIMIT 1`);
  return {
    user: { id: user.id, name: user.name, email: user.email, userType: user.userType, roles: user.roles, isSuper: user.isSuper, modules: user.modules, actions: user.actions },
    office, season,
    moduleList: MODULES.map(m => ({ key: m.key, label: m.label })),
  };
});
