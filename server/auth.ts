import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { one, query } from './db.ts';
import type { Level } from './permissions.ts';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1 };
const SESSION_HOURS = 12;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, saltB64, keyB64] = stored.split('$');
  if (kind !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, SCRYPT);
  return timingSafeEqual(key, expected);
}

export function passwordProblem(pw: string): string | null {
  if (typeof pw !== 'string' || pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password must contain letters and numbers.';
  return null;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function createSession(userId: string, ip: string, ua: string) {
  const token = randomBytes(32).toString('base64url');
  const tokenRef = 'tok:' + randomBytes(4).toString('hex') + '-' + randomBytes(2).toString('hex');
  await query(
    `INSERT INTO sessions (token_hash, user_id, token_ref, ip, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' hours')::interval)`,
    [sha256(token), userId, tokenRef, ip, ua.slice(0, 300), String(SESSION_HOURS)],
  );
  return { token, tokenRef, maxAge: SESSION_HOURS * 3600 };
}

export async function deleteSession(token: string) {
  await query(`DELETE FROM sessions WHERE token_hash = $1 RETURNING user_id`, [sha256(token)]);
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  userType: string;
  officeId: string;
  tokenRef: string;
  roles: { id: string; name: string; isSuper: boolean }[];
  isSuper: boolean;
  modules: Record<string, Level>;
  actions: string[];
}

const RANK: Record<Level, number> = { none: 0, read: 1, full: 2 };

export async function userFromToken(token: string | undefined): Promise<CurrentUser | null> {
  if (!token) return null;
  const s = await one(
    `SELECT u.id, u.name, u.email, u.user_type, u.office_id, s.token_ref
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active`,
    [sha256(token)],
  );
  if (!s) return null;
  return loadPermissions(s);
}

export async function loadPermissions(u: any): Promise<CurrentUser> {
  const roles = await query(
    `SELECT r.id, r.name, r.is_super FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.name`,
    [u.id],
  );
  const isSuper = roles.some(r => r.is_super);
  const modules: Record<string, Level> = {};
  const actions = new Set<string>();
  if (roles.length) {
    const ids = roles.map(r => r.id);
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
    for (const row of await query(`SELECT module, level FROM role_module_access WHERE role_id IN (${placeholders})`, ids)) {
      const cur = modules[row.module] ?? 'none';
      if (RANK[row.level as Level] > RANK[cur]) modules[row.module] = row.level;
    }
    for (const row of await query(`SELECT DISTINCT action FROM role_actions WHERE role_id IN (${placeholders})`, ids)) {
      actions.add(row.action);
    }
  }
  return {
    id: u.id, name: u.name, email: u.email, userType: u.user_type, officeId: u.office_id,
    tokenRef: u.token_ref ?? '',
    roles: roles.map(r => ({ id: r.id, name: r.name, isSuper: r.is_super })),
    isSuper, modules, actions: [...actions],
  };
}

export function can(user: CurrentUser, module: string, need: Level): boolean {
  if (user.isSuper) return true;
  return RANK[user.modules[module] ?? 'none'] >= RANK[need];
}

export function canAction(user: CurrentUser, action: string): boolean {
  if (user.isSuper) return true;
  const module = action.split('.')[0];
  return user.actions.includes(action) && can(user, module, 'read');
}

// Simple in-memory brake on repeated failed sign-ins (per email and per IP).
const failures = new Map<string, { n: number; until: number }>();
export function signInBlocked(keys: string[]): boolean {
  const now = Date.now();
  return keys.some(k => (failures.get(k)?.until ?? 0) > now);
}
export function noteSignInFailure(keys: string[]) {
  const now = Date.now();
  for (const k of keys) {
    const f = failures.get(k) ?? { n: 0, until: 0 };
    f.n += 1;
    if (f.n >= 5) { f.until = now + 15 * 60_000; f.n = 0; }
    failures.set(k, f);
  }
}
export function clearSignInFailures(keys: string[]) {
  for (const k of keys) failures.delete(k);
}
