import { useCallback, useEffect, useState } from 'react';
import { MdAdd, MdDelete, MdEdit, MdLock, MdSync } from 'react-icons/md';
import { api } from '../api';
import { ConfirmDialog } from '../components/Dialog';
import { FormDialog } from '../components/Form';
import { PageHead } from '../components/Layout';
import { useSession, useToast } from '../state';

type Level = 'none' | 'read' | 'full';
interface Role { id: string; name: string; description: string; is_super: boolean; users: number; access: Record<string, Level>; actions: string[]; }
interface ModuleDef { key: string; label: string; actions: { key: string; label: string }[]; }

const NEXT: Record<Level, Level> = { none: 'read', read: 'full', full: 'none' };
const LABEL: Record<Level, string> = { none: 'None', read: 'Read only', full: 'Full' };

export function RolesPage() {
  const { can, reload: reloadMe } = useSession();
  const toast = useToast();
  const canEdit = can('roles', 'full');
  const [data, setData] = useState<{ roles: Role[]; modules: ModuleDef[] } | null>(null);
  const [tab, setTab] = useState<'modules' | 'actions'>('modules');
  const [form, setForm] = useState<{ role?: Role } | null>(null);
  const [del, setDel] = useState<Role | null>(null);

  const load = useCallback(() => api.get('/api/roles').then(setData).catch(e => toast(e.message, 'error')), [toast]);
  useEffect(() => { load(); }, [load]);

  const setLevel = async (role: Role, module: string) => {
    if (!canEdit || role.is_super) return;
    const level = NEXT[role.access[module] ?? 'none'];
    setData(d => d && { ...d, roles: d.roles.map(r => (r.id === role.id ? { ...r, access: { ...r.access, [module]: level } } : r)) });
    try { await api.put(`/api/roles/${role.id}/modules/${module}`, { level }); reloadMe(); }
    catch (e) { toast((e as Error).message, 'error'); load(); }
  };

  const toggleAction = async (role: Role, action: string) => {
    if (!canEdit || role.is_super) return;
    const granted = !role.actions.includes(action);
    setData(d => d && { ...d, roles: d.roles.map(r => (r.id === role.id ? { ...r, actions: granted ? [...r.actions, action] : r.actions.filter(a => a !== action) } : r)) });
    try { await api.put(`/api/roles/${role.id}/actions/${action}`, { granted }); reloadMe(); }
    catch (e) { toast((e as Error).message, 'error'); load(); }
  };

  const sync = async () => {
    try { const r = await api.post('/api/roles/sync'); toast(`Permissions synced: ${r.added} added, ${r.removed} removed.`, 'success'); load(); }
    catch (e) { toast((e as Error).message, 'error'); }
  };

  const saveRole = async (v: any) => {
    if (form?.role) await api.put(`/api/roles/${form.role.id}`, { name: v.name, description: v.description });
    else await api.post('/api/roles', { name: v.name, description: v.description });
    toast(form?.role ? 'Role saved.' : 'Role created. Set its access in the table.', 'success');
    setForm(null); load();
  };

  const deleteRole = async () => {
    try { await api.del(`/api/roles/${del!.id}`); toast('Role deleted.', 'success'); setDel(null); load(); }
    catch (e) { toast((e as Error).message, 'error'); }
  };

  if (!data) return <div className="empty">Loading…</div>;
  const actionCount = data.modules.reduce((n, m) => n + m.actions.length, 0);

  const head = (r: Role) => (
    <th key={r.id} className="role-head">
      <div>{r.name} {r.is_super && <MdLock size={12} style={{ color: 'var(--main)' }} />}</div>
      <div className="users">{r.is_super ? 'Super role · all access' : `${r.users} user${r.users === 1 ? '' : 's'}`}</div>
      {!r.is_super && canEdit && (
        <div className="tools">
          <button title="Rename" onClick={() => setForm({ role: r })}><MdEdit /></button>
          <button className="del" title={r.users ? 'Held by users — cannot delete' : 'Delete role'} disabled={r.users > 0} onClick={() => setDel(r)}><MdDelete /></button>
        </div>
      )}
    </th>
  );

  return (
    <>
      <PageHead title="Roles & Permissions" sub={`${data.modules.length} modules · ${data.roles.length} roles. Click a cell to cycle None → Read only → Full.`}>
        {canEdit && <button className="btn" onClick={sync}><MdSync /> Sync permissions</button>}
        {canEdit && <button className="btn primary" onClick={() => setForm({})}><MdAdd /> New role</button>}
      </PageHead>
      <div className="tabs">
        <button className={tab === 'modules' ? 'on' : ''} onClick={() => setTab('modules')}>Module Access ({data.modules.length})</button>
        <button className={tab === 'actions' ? 'on' : ''} onClick={() => setTab('actions')}>Action Permissions ({actionCount})</button>
      </div>
      <div className="card matrix-wrap">
        <table className="matrix">
          <thead><tr><th>{tab === 'modules' ? 'Module' : 'Permission'}</th>{data.roles.map(head)}</tr></thead>
          <tbody>
            {tab === 'modules' && data.modules.map(m => (
              <tr key={m.key}>
                <td><div className="cell-main">{m.label}</div><div className="small" style={{ color: 'var(--main)' }}>{m.actions.length ? `${m.actions.length} action${m.actions.length > 1 ? 's' : ''}` : 'module access only'}</div></td>
                {data.roles.map(r => {
                  if (r.is_super) return <td key={r.id}><span className="lvl locked"><MdLock size={11} /> Full</span></td>;
                  const lvl = r.access[m.key] ?? 'none';
                  return <td key={r.id}><button className={`lvl ${lvl}`} disabled={!canEdit} onClick={() => setLevel(r, m.key)} aria-label={`${r.name} ${m.label}: ${LABEL[lvl]}`}>{LABEL[lvl]}</button></td>;
                })}
              </tr>
            ))}
            {tab === 'actions' && data.modules.filter(m => m.actions.length).flatMap(m => [
              <tr key={m.key}><td colSpan={data.roles.length + 1} style={{ background: 'var(--line)', fontWeight: 700, fontSize: 11, letterSpacing: '.05em', textTransform: 'uppercase' }}>{m.label}</td></tr>,
              ...m.actions.map(a => (
                <tr key={a.key}>
                  <td><div className="cell-main">{a.label}</div><div className="cell-sub">{a.key}</div></td>
                  {data.roles.map(r => {
                    const on = r.is_super || r.actions.includes(a.key);
                    const moduleOff = !r.is_super && (r.access[m.key] ?? 'none') === 'none';
                    return (
                      <td key={r.id}>
                        <input type="checkbox" checked={on} disabled={!canEdit || r.is_super} onChange={() => toggleAction(r, a.key)}
                          title={moduleOff && on ? 'Granted, but has no effect until the role has access to this module' : undefined}
                          style={{ accentColor: 'var(--main)', width: 16, height: 16, opacity: moduleOff && on ? 0.5 : 1 }} aria-label={`${r.name}: ${a.label}`} />
                      </td>
                    );
                  })}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
      {tab === 'actions' && <p className="small muted" style={{ marginTop: 8 }}>An action only works when the role also has at least Read only access to that module.</p>}
      {form && (
        <FormDialog title={form.role ? 'Edit role' : 'New role'} initial={{ name: form.role?.name ?? '', description: form.role?.description ?? '' }}
          fields={[{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description' }]}
          onSubmit={saveRole} onClose={() => setForm(null)} />
      )}
      {del && <ConfirmDialog title="Delete role" message={<>Delete the role <b>{del.name}</b>?</>} onConfirm={deleteRole} onClose={() => setDel(null)} />}
    </>
  );
}
