import { useEffect, useRef, useState } from 'react';
import { MdUpload } from 'react-icons/md';
import { api, ApiError } from '../api';
import { PageHead } from '../components/Layout';
import { applyBranding, useSession, useToast } from '../state';

interface Branding { donor_name: string; programme_line: string; tagline: string; main_colour: string; accent_colour: string; donor_logo: string | null; }

export function BrandingPage() {
  const { can, reload } = useSession();
  const toast = useToast();
  const canEdit = can('branding', 'full');
  const [b, setB] = useState<Branding | null>(null);
  const [logo, setLogo] = useState<string | null | undefined>(undefined); // undefined = unchanged
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { api.get('/api/branding').then(setB).catch(e => toast(e.message, 'error')); }, [toast]);
  if (!b) return <div className="empty">Loading…</div>;

  const set = (k: keyof Branding, v: string) => { setB({ ...b, [k]: v }); setErrors(e => ({ ...e, [k]: '' })); };
  const shownLogo = logo === undefined ? b.donor_logo : logo;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast('Choose a PNG, JPEG or WebP image.', 'error'); return; }
    if (f.size > 500_000) { toast('The logo must be smaller than 500 KB.', 'error'); return; }
    const r = new FileReader();
    r.onload = () => setLogo(String(r.result));
    r.readAsDataURL(f);
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.put('/api/branding', { ...b, donor_logo: logo });
      applyBranding(b);
      await reload();
      setLogo(undefined);
      toast('Branding saved.', 'success');
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields ?? {});
      toast((e as Error).message, 'error');
    } finally { setBusy(false); }
  };

  const field = (k: keyof Branding, label: string, hint: string, placeholder = '') => (
    <div className="field">
      <label>{label}</label>
      <input className={`input ${errors[k] ? 'invalid' : ''}`} value={(b[k] as string) ?? ''} placeholder={placeholder} disabled={!canEdit} onChange={e => set(k, e.target.value)} />
      {errors[k] ? <div className="err">{errors[k]}</div> : <div className="hint">{hint}</div>}
    </div>
  );

  return (
    <>
      <PageHead title="Office branding" sub={`How ${b.donor_name || 'this office'} looks on every page, PDF and email. Other offices are not changed.`} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 14, alignItems: 'start' }}>
        <div className="card card-pad">
          {field('donor_name', 'Donor name', 'Shown beside SAPP II, for example European Union.')}
          {field('programme_line', 'Programme line', 'The line at the top of PDFs and the foot of emails.')}
          {field('tagline', 'Tagline', 'Optional. A short line about the programme.')}
          <div className="grid2">
            <div className="field">
              <label>Main colour</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="color" value={b.main_colour} disabled={!canEdit} onChange={e => set('main_colour', e.target.value)} style={{ width: 42, height: 36, border: 0, background: 'none' }} aria-label="Pick main colour" />
                <input className={`input ${errors.main_colour ? 'invalid' : ''}`} value={b.main_colour} disabled={!canEdit} onChange={e => set('main_colour', e.target.value)} />
              </div>
              {errors.main_colour ? <div className="err">{errors.main_colour}</div> : <div className="hint">Like #003399.</div>}
            </div>
            <div className="field">
              <label>Accent colour</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="color" value={b.accent_colour} disabled={!canEdit} onChange={e => set('accent_colour', e.target.value)} style={{ width: 42, height: 36, border: 0, background: 'none' }} aria-label="Pick accent colour" />
                <input className={`input ${errors.accent_colour ? 'invalid' : ''}`} value={b.accent_colour} disabled={!canEdit} onChange={e => set('accent_colour', e.target.value)} />
              </div>
              {errors.accent_colour ? <div className="err">{errors.accent_colour}</div> : <div className="hint">Like #FFCC00.</div>}
            </div>
          </div>
          <p className="small muted" style={{ margin: '0 0 14px' }}>Clear a field and save to put the default back.</p>
          {canEdit && <button className="btn primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save branding'}</button>}
        </div>
        <div className="card card-pad">
          <div className="lbl small" style={{ fontWeight: 700, letterSpacing: '.06em', color: 'var(--head)', marginBottom: 8 }}>DONOR LOGO</div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 6, height: 110, display: 'grid', placeItems: 'center', padding: 8, marginBottom: 10, background: '#fff' }}>
            {shownLogo ? <img src={shownLogo} alt="Donor logo" style={{ maxWidth: '100%', maxHeight: 94 }} /> : <span className="muted small">No logo uploaded</span>}
          </div>
          {errors.donor_logo && <div className="err small" style={{ color: 'var(--red)', marginBottom: 8 }}>{errors.donor_logo}</div>}
          {canEdit && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 18 }}>
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pick(e.target.files?.[0])} />
              <button className="btn outline-main" onClick={() => file.current?.click()}><MdUpload /> {shownLogo ? 'Replace' : 'Upload'}</button>
              {shownLogo && <a onClick={() => setLogo(null)} style={{ color: 'var(--text)' }}>Remove</a>}
            </div>
          )}
          {logo !== undefined && <p className="small muted" style={{ marginTop: -8 }}>Press “Save branding” to keep the logo change.</p>}
          <div className="lbl small" style={{ fontWeight: 700, letterSpacing: '.06em', color: 'var(--head)', marginBottom: 8 }}>PDF HEADER</div>
          <div style={{ background: b.main_colour, color: '#fff', borderRadius: 6, padding: '12px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/logo-sapp.svg" alt="" style={{ width: 26, height: 26, background: '#fff', borderRadius: '50%' }} />
            <div style={{ flex: 1, lineHeight: 1.3 }}>
              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>{b.programme_line}</div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{b.donor_name} e-Voucher Programme</div>
            </div>
            {shownLogo ? <img src={shownLogo} alt="" style={{ height: 24, background: '#fff', borderRadius: 3, padding: 2 }} /> : <b>{b.donor_name}</b>}
          </div>
        </div>
      </div>
    </>
  );
}
