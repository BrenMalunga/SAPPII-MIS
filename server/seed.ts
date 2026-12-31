/**
 * Loads starting data: one office, the roles, an administrator and SAMPLE
 * locations so the screens have something to show. People's names are
 * invented. Replace the sample locations with the official lists.
 */
import { randomBytes } from 'node:crypto';
import { hashPassword } from './auth.ts';
import { one, pool, tx } from './db.ts';
import { ACTION_KEYS, MODULE_KEYS, type Level } from './permissions.ts';
import { newCode } from './resources.ts';

type Access = Partial<Record<string, Level>>;

const ROLES: { name: string; description: string; access: Access; actions?: string[] }[] = [
  { name: 'Dealer', description: 'Agro-dealer counter staff', access: { vouchers: 'read' } },
  { name: 'Enumerator', description: 'Field verification staff', access: { groups: 'full', farmers: 'full', locations: 'read' },
    actions: ['groups.create', 'groups.edit', 'farmers.create', 'farmers.edit', 'farmers.capture_fingerprints'] },
  { name: 'Mne', description: 'Monitoring and evaluation', access: {
    groups: 'read', farmers: 'read', voucher_numbering: 'read', seasons: 'read', packages: 'read', vouchers: 'read',
    agro_dealers: 'read', redemptions: 'read', notifications: 'read', dashboards: 'read', locations: 'read',
    beneficiary_list: 'read', reports: 'read', audit_log: 'read' }, actions: ['reports.export', 'farmers.export'] },
  { name: 'Officer', description: 'District programme officer', access: {
    groups: 'full', farmers: 'full', voucher_numbering: 'read', seasons: 'read', packages: 'read', vouchers: 'read',
    agro_dealers: 'read', redemptions: 'read', notifications: 'read', dashboards: 'read', locations: 'read',
    beneficiary_list: 'read', reports: 'read' } },
  { name: 'Smallholder ICT Officer', description: 'Agro-dealer company ICT support', access: {
    vouchers: 'read', agro_dealers: 'read', redemptions: 'read', dashboards: 'read', reports: 'read' } },
];

// Sample locations (not complete lists)
const DISTRICTS = [
  { name: 'Balaka', code: 'BLK', vote: '901', region: 'South', epas: ['Bazale', 'Mpilisi', 'Phalula', 'Rivirivi', 'Ulongwe', 'Utale'], tas: ['Amidu', 'Chanthunya', 'Kalembo', 'Nsamala'] },
  { name: 'Dowa East', code: 'DAE', vote: '907', region: 'Central', epas: ['Chibvala', 'Mvera', 'Madisi', 'Bibanzi'], tas: ['Chiwere', 'Mkukula', 'Msakambewa'] },
  { name: 'Dowa West', code: 'DAW', vote: '907', region: 'Central', epas: ['Bowe', 'Mponela', 'Nachisaka', 'Chimungu'], tas: ['Chakhaza', 'Dzoole', 'Kayembe'] },
  { name: 'Lilongwe East', code: 'LLE', vote: '911', region: 'Central', epas: ['Chigodi', 'Chigonthi', 'Mkwinda', 'Nyanja'], tas: ['Chadza', 'Chimutu', 'Chiseka', 'Chitekwere'] },
  { name: 'Lilongwe West', code: 'LLW', vote: '911', region: 'Central', epas: ['Chilaza', 'Chileka', 'Chilobwe', "Ming'ongo"], tas: ['Chadza', 'Chingala', 'Chiseka', 'Kalumba'] },
  { name: 'Mzimba North', code: 'MZN', vote: '915', region: 'North', epas: ['Bwengu', 'Emsizini', 'Mpherembe', 'Euthini'], tas: ['Chindi', 'Mtwalo', 'Mpherembe'] },
  { name: 'Mzimba South', code: 'MZS', vote: '915', region: 'North', epas: ['Emfeni', 'Champhira', 'Bulala', 'Chikangawa', 'Mjinge', 'Eswazini', 'Kazomba'],
    tas: ['Chindi', 'Mzikubola', 'Mabilabo', "M'mbelwa", 'Khosolo', 'Mzukuzuku'] },
];
const SECTION_NAMES = ['Central', 'North', 'South', 'East', 'West'];
const GVH_NAMES = ['Chikondi', 'Mtendere', 'Chimwemwe', 'Tiyamike', 'Kondwani'];
const VILLAGE_NAMES = ['Dzuwa', 'Mwezi', 'Nyenyezi', 'Mvula', 'Mphepo', 'Kasupe'];

const DEMO_USERS = [
  { name: 'Thoko Banda', email: 'thoko.banda@example.org', type: 'internal', role: 'Officer' },
  { name: 'Grace Mvula', email: 'grace.mvula@example.org', type: 'internal', role: 'Enumerator' },
  { name: 'Chikondi Phiri', email: 'chikondi.phiri@example.org', type: 'internal', role: 'Mne' },
  { name: 'Yamikani Tembo', email: 'yamikani.tembo@example.org', type: 'dealer', role: 'Dealer' },
  { name: 'Kondwani Gondwe', email: 'kondwani.gondwe@example.org', type: 'dealer', role: 'Smallholder ICT Officer' },
];

async function main() {
  if (await one(`SELECT 1 FROM offices LIMIT 1`)) {
    console.log('The database already has data; seed skipped.');
    await pool.end();
    return;
  }
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@example.org').toLowerCase();
  const generated = !process.env.SEED_ADMIN_PASSWORD;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || randomBytes(9).toString('base64url') + '7';
  const adminHash = await hashPassword(adminPassword);
  const demoHashes = await Promise.all(DEMO_USERS.map(() => hashPassword(randomBytes(18).toString('base64url') + '1')));

  await tx(async q => {
    const [office] = await q(
      `INSERT INTO offices (code, name, donor_name, programme_line, tagline)
       VALUES ('IFAD', 'IFAD', 'IFAD', 'Ministry of Agriculture · SAPP II · IFAD', '') RETURNING id`);

    // Roles
    const [admin] = await q(`INSERT INTO roles (name, description, is_super) VALUES ('Admin', 'Super role · all access', true) RETURNING id`);
    const roleIds: Record<string, string> = { Admin: admin.id };
    for (const r of ROLES) {
      const [row] = await q(`INSERT INTO roles (name, description) VALUES ($1, $2) RETURNING id`, [r.name, r.description]);
      roleIds[r.name] = row.id;
      for (const m of MODULE_KEYS) {
        await q(`INSERT INTO role_module_access (role_id, module, level) VALUES ($1, $2, $3) RETURNING role_id`, [row.id, m, r.access[m] ?? 'none']);
      }
      for (const a of r.actions ?? []) {
        if (ACTION_KEYS.includes(a)) await q(`INSERT INTO role_actions (role_id, action) VALUES ($1, $2) RETURNING role_id`, [row.id, a]);
      }
    }

    // Users
    const [au] = await q(`INSERT INTO users (office_id, name, email, user_type, password_hash) VALUES ($1, 'System Administrator', $2, 'internal', $3) RETURNING id`,
      [office.id, adminEmail, adminHash]);
    await q(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) RETURNING user_id`, [au.id, admin.id]);
    for (const [i, d] of DEMO_USERS.entries()) {
      const [u] = await q(`INSERT INTO users (office_id, name, email, user_type, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [office.id, d.name, d.email, d.type, demoHashes[i]]);
      await q(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) RETURNING user_id`, [u.id, roleIds[d.role]]);
    }

    // Locations
    const regionIds: Record<string, string> = {};
    for (const r of ['Central', 'North', 'South']) {
      const [row] = await q(`INSERT INTO regions (code, name) VALUES ($1, $2) RETURNING id`, [newCode('REG'), r]);
      regionIds[r] = row.id;
    }
    for (const d of DISTRICTS) {
      const [dist] = await q(`INSERT INTO districts (code, name, vote, region_id) VALUES ($1, $2, $3, $4) RETURNING id`, [d.code, d.name, d.vote, regionIds[d.region]]);
      const sectionIds: string[] = [];
      for (const e of d.epas) {
        const [epa] = await q(`INSERT INTO epas (code, name, district_id) VALUES ($1, $2, $3) RETURNING id`, [newCode('EPA'), e, dist.id]);
        for (const s of SECTION_NAMES.slice(0, 3)) {
          const [sec] = await q(`INSERT INTO sections (code, name, epa_id) VALUES ($1, $2, $3) RETURNING id`, [newCode('SEC'), `${e} ${s}`, epa.id]);
          sectionIds.push(sec.id);
        }
      }
      let k = 0;
      for (const t of d.tas) {
        const [ta] = await q(`INSERT INTO tas (code, name, district_id) VALUES ($1, $2, $3) RETURNING id`, [newCode('TA'), t, dist.id]);
        for (const g of GVH_NAMES.slice(0, 3)) {
          const [gvh] = await q(`INSERT INTO gvhs (code, name, ta_id) VALUES ($1, $2, $3) RETURNING id`, [newCode('GVH'), `${g} ${t}`, ta.id]);
          for (const v of VILLAGE_NAMES.slice(0, 4)) {
            const [vil] = await q(`INSERT INTO villages (code, name, gvh_id) VALUES ($1, $2, $3) RETURNING id`, [newCode('VIL'), `${v} ${g}`, gvh.id]);
            await q(`INSERT INTO section_villages (section_id, village_id) VALUES ($1, $2) RETURNING section_id`, [sectionIds[k++ % sectionIds.length], vil.id]);
          }
        }
      }
    }

    // Season & package
    const [season] = await q(`INSERT INTO seasons (name, year, start_date, end_date, status) VALUES ('2026/27', 2026, '2026-12-04', '2027-03-01', 'active') RETURNING id`);
    const [pkg] = await q(`INSERT INTO packages (name, season_id, package_type, status) VALUES ('IFAD - SAPP II - FISP Package 2026/27', $1, 'combo', 'active') RETURNING id`, [season.id]);
    const items: [string, string, number, string][] = [
      ['NPK 23:10:5 + 6S + 1Zn', 'fertilizer', 50, 'KG'], ['UREA', 'fertilizer', 50, 'KG'], ['Maize - OPV', 'seeds', 5, 'KG'],
    ];
    for (const [i, [name, kind, qty, unit]] of items.entries()) {
      await q(`INSERT INTO package_items (package_id, input_name, item_kind, quantity, unit, sort_order) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [pkg.id, name, kind, qty, unit, i]);
    }

    await q(`INSERT INTO audit_log (actor_name, action, module, outcome, details) VALUES ('System', 'system.seeded', 'users', 'success', '{}') RETURNING id`);
  });

  console.log('\nSeed complete.');
  console.log(`  Administrator email:    ${adminEmail}`);
  if (generated) console.log(`  Administrator password: ${adminPassword}   <- shown once; change it after signing in`);
  else console.log('  Administrator password: the value of SEED_ADMIN_PASSWORD');
  console.log('  Demo users were created with random passwords; reset them from the Users page if you need them.\n');
  await pool.end();
}

main().catch(async e => { console.error(e); process.exitCode = 1; await pool.end(); });
