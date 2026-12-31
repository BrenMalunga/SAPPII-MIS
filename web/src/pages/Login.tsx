import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { BrandMark } from '../components/Layout';
import { applyBranding } from '../state';

export function LoginPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [brand, setBrand] = useState<any>({});
  useEffect(() => { api.get('/api/branding/public').then(b => { setBrand(b); applyBranding(b); }).catch(() => {}); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api.post('/api/auth/login', { email, password }); onSignedIn(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <BrandMark donorName={brand.donor_name} donorLogo={brand.donor_logo} />
        <h1>Sign in</h1>
        <p className="sub">{brand.programme_line || 'Ministry of Agriculture · SAPP II'}</p>
        {error && <div className="form-error">{error}</div>}
        <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required autoFocus /></div>
        <div className="field"><label htmlFor="pw">Password</label><input id="pw" className="input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
        <button className="btn primary" style={{ width: '100%', justifyContent: 'center', padding: '9px 12px' }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="foot">Every sign-in is recorded in the audit log.</div>
      </form>
    </div>
  );
}
