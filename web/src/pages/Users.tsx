import { useEffect, useState } from 'react';
import { MdAdd } from 'react-icons/md';
import { api, fmtDateTime, initials } from '../api';
import { DataTable } from '../components/DataTable';
import { ConfirmDialog } from '../components/Dialog';
import { FormDialog, type FieldDef } from '../components/Form';
import { PageHead } from '../components/Layout';
import { useSession, useToast } from '../state';

export function UsersPage() {
  const { can, canAction, me } = useSession();
  const toast = useToast();
  const canEdit = can('users', 'full');
  const [roles, setRoles] = useState<{ value: string; label: string }[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState<{ mode: 'new' | 'edit' | 'view'; values: any } | null>(null);
  const [del, setDel] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/api/users/role-options').then(d => setRoles(d.rows.map((r: any) => ({ value: r.id, label: r.name })))).catch(() => {});
  }, []);

  const fields: FieldDef[] = [
    { name: 'name', label: 'Full name', required: true },
    { name: 'email', label: 'Email', required: true, half: true },
    { name: 'phone', label: 'Phone', half: true, placeholder: '+265991234567' },
    { name: 'user_type', label: 'Type', type: 'select', required: true, half: true,
      options: [{ value: 'internal', label: 'Internal (ministry / programme staff)' }, { value: 'dealer', label: 'Dealer (agro-dealer staff)' }] },
    { name: 'is_active', label: 'Status', type: 'checkbox', half: true, placeholder: 'Account is active' },
    { name: 'role_ids', label: 'Roles', type: 'multicheck', required: true, options: roles },
    ...(form?.mode !== 'edit' || canAction('users.reset_password') || form?.values?.id === me.user.id
      ? [{ name: 'password', label: form?.mode === 'edit' ? 'New password' : 'Password', type: 'password' as const, required: form?.mode === 'new',
           hint: form?.mode === 'edit' ? 'Leave blank to keep the current password. At least 10 characters, letters and numbers.' : 'At least 10 characters, with letters and numbers.' }]
      : []),
  ];

  const open = async (mode: 'edit' | 'view', row: any) => {
    try {
      const u = await api.get(`/api/users/${row.id}`);
      setForm({ mode, values: { ...u, role_ids: u.roles.map((r: any) => r.id), password: '' } });
    } catch (e) { toast((e as Error).message, 'error'); }
  };

  const save = async (v: any) => {
    const body = { name: v.name, email: v.email, phone: v.phone, user_type: v.user_type, is_active: v.is_active !== false, role_ids: v.role_ids ?? [], password: v.password || undefined };
    if (form?.mode === 'edit') await api.put(`/api/users/${form.values.id}`, body);
    else await api.post('/api/users', body);
    toast(form?.mode === 'edit' ? 'User saved.' : 'User created.', 'success');
    setForm(null); setReload(r => r + 1);
  };

  const doDelete = async () => {
    setBusy(true);
    try { await api.del(`/api/users/${del.id}`); toast('User deleted.', 'success'); setDel(null); setReload(r => r + 1); }
    catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageHead title="Users" sub="Manage system users and their roles." />
      <div className="card filter-bar">
        <span className="lbl">FILTER BY</span>
        <select className="select" value={filters.user_type ?? ''} onChange={e => setFilters(f => ({ ...f, user_type: e.target.value }))} aria-label="Type">
          <option value="">Any type</option><option value="internal">Internal</option><option value="dealer">Dealer</option>
        </select>
        <select className="select" value={filters.role_id ?? ''} onChange={e => setFilters(f => ({ ...f, role_id: e.target.value }))} aria-label="Role">
          <option value="">Any role</option>{roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <select className="select" value={filters.is_active ?? ''} onChange={e => setFilters(f => ({ ...f, is_active: e.target.value }))} aria-label="Status">
          <option value="">Active and disabled</option><option value="true">Active</option><option value="false">Disabled</option>
        </select>
      </div>
      <DataTable
        storageKey="users" url="/api/users" params={filters} reloadKey={reload}
        searchPlaceholder="Search by name or email…" countLabel={n => `${n} users`} exportUrl="/api/users/export.csv"
        toolbar={canEdit && <button className="btn primary" onClick={() => setForm({ mode: 'new', values: { user_type: 'internal', is_active: true, role_ids: [] } })}><MdAdd /> New user</button>}
        columns={[
          { key: 'name', label: 'User', render: r => (
            <div className="with-icon"><div className="avatar soft">{initials(r.name)}</div>
              <div><div className="cell-main">{r.name}</div><div className="cell-sub2">{r.email}</div></div></div>) },
          { key: 'user_type', label: 'Type', render: r => <span className={`badge ${r.user_type === 'dealer' ? 'soft-green' : 'soft-blue'}`}>{r.user_type === 'dealer' ? 'Dealer' : 'Internal'}</span>, width: 130 },
          { key: 'roles', label: 'Roles', render: r => <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{r.roles.map((x: any) => <span key={x.id} className="badge grey">{x.name}</span>)}</div> },
          { key: 'is_active', label: 'Status', render: r => <span className={`badge ${r.is_active ? 'green' : 'grey'}`}>{r.is_active ? 'Active' : 'Disabled'}</span>, width: 110 },
          { key: 'last_login_at', label: 'Last sign-in', render: r => <span className="small muted">{r.last_login_at ? fmtDateTime(r.last_login_at) : 'Never'}</span>, width: 180 },
        ]}
        rowActions={r => (
          <>
            <a onClick={() => open('view', r)}>View</a>
            {canEdit && <a onClick={() => open('edit', r)}>Edit</a>}
            {canEdit && <a className={`del ${r.id === me.user.id ? 'disabled' : ''}`} onClick={() => setDel(r)}>Delete</a>}
          </>
        )}
      />
      {form && (
        <FormDialog key={form.values.id ?? 'new'} title={form.mode === 'new' ? 'New user' : form.mode === 'edit' ? 'Edit user' : form.values.name}
          fields={fields} initial={form.values} readOnly={form.mode === 'view'} editing={form.mode === 'edit'} wide
          onSubmit={save} onClose={() => setForm(null)} />
      )}
      {del && <ConfirmDialog title="Delete user" busy={busy} onConfirm={doDelete} onClose={() => setDel(null)}
        message={<>Delete <b>{del.name}</b> ({del.email})? They will no longer be able to sign in. To keep their history visible, consider disabling the account instead.</>} />}
    </>
  );
}
