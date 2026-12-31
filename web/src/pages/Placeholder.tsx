import { MdConstruction } from 'react-icons/md';
import { PageHead } from '../components/Layout';
import type { NavItem } from '../nav';

const STAGES: Record<number, string> = {
  2: 'Stage 2 — Beneficiaries: PMU list import, farmer groups, farmers, matching, transfers and the verification dashboard.',
  3: 'Stage 3 — Vouchers: numbering, allocation, pairing members and printable voucher sheets.',
  4: 'Stage 4 — Redemption: agro-dealers, selling points, the redemption portal, identity check and redemptions.',
  5: 'Stage 5 — SMS: message templates, the outbox queue, the SMS provider connection, delivery log and health.',
  6: 'Stage 6 — Reports: district reach, voucher funnel, dealer scorecard and validation pipeline.',
  7: 'Stage 7 — Biometrics: the fingerprint scanner bridge, fingerprint desks and the phone apps.',
};

export function PlaceholderPage({ item }: { item: NavItem }) {
  return (
    <>
      <PageHead title={item.label} />
      <div className="card placeholder">
        <div className="ring"><MdConstruction /></div>
        <h3 style={{ margin: '0 0 6px' }}>Planned for stage {item.stage}</h3>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto' }}>{STAGES[item.stage ?? 0]}</p>
      </div>
    </>
  );
}

export function NotFoundPage() {
  return <><PageHead title="Page not found" /><div className="card placeholder"><p className="muted">This address does not match any page.</p></div></>;
}

export function NoAccessPage() {
  return <><PageHead title="No access" /><div className="card placeholder"><p className="muted">Your role does not give you access to this page. Ask an administrator if you need it.</p></div></>;
}
