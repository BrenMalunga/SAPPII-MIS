import type { CurrentUser } from '../auth.ts';
import { HttpError, type Ctx } from '../http.ts';

export function needUser(ctx: Ctx): CurrentUser {
  if (!ctx.user) throw new HttpError(401, 'Please sign in.');
  return ctx.user;
}

/** Translate database errors into messages a user can act on. */
export function dbError(e: unknown, entity: string): Error {
  if (e instanceof HttpError) return e;
  const err = e as { code?: string; message?: string; detail?: string };
  if (err.code === '23505') {
    if (/seasons_one_active/.test(err.message ?? '')) return new HttpError(409, 'Only one season can be active at a time. Close the active season first.');
    return new HttpError(409, `A ${entity} with this name or code already exists.`);
  }
  if (err.code === '23503') {
    if (/delete|update/i.test(err.message ?? '') && /still referenced|is still referenced/.test((err.detail ?? '') + (err.message ?? ''))) {
      return new HttpError(409, `This ${entity} is used by other records, so it cannot be deleted. Remove or move those records first.`);
    }
    return new HttpError(409, `This ${entity} is used by other records, or refers to a record that no longer exists.`);
  }
  if (err.code === '23514') return new HttpError(422, 'One of the values is not allowed.');
  console.error(e);
  return new HttpError(500, 'Something went wrong on the server. The error has been logged.');
}
