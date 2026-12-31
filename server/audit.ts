import { query } from './db.ts';
import type { Ctx } from './http.ts';

export interface AuditEntry {
  action: string;           // e.g. "district.created"
  module: string;           // e.g. "locations"
  outcome?: 'success' | 'failure';
  subjectType?: string;
  subjectId?: string;
  subjectLabel?: string;
  details?: Record<string, unknown>;
  actor?: { id?: string | null; name?: string; email?: string; type?: string };
}

/** Append one entry to the audit log. Never throws: a logging fault must not break the request. */
export async function audit(ctx: Pick<Ctx, 'user' | 'ip'> | null, e: AuditEntry) {
  const u = ctx?.user;
  const actor = e.actor ?? (u ? { id: u.id, name: u.name, email: u.email, type: u.userType } : {});
  try {
    await query(
      `INSERT INTO audit_log (actor_id, actor_name, actor_email, actor_type, action, module,
                              subject_type, subject_id, subject_label, outcome, ip, token_ref, details)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
      [actor.id ?? null, actor.name ?? '', actor.email ?? '', actor.type ?? '', e.action, e.module,
       e.subjectType ?? '', e.subjectId ?? '', e.subjectLabel ?? '', e.outcome ?? 'success',
       ctx?.ip ?? '', u?.tokenRef ?? '', JSON.stringify(e.details ?? {})],
    );
  } catch (err) {
    console.error('audit write failed:', (err as Error).message);
  }
}
