/**
 * Modules and action permissions. "Sync permissions" on the Roles page makes
 * sure every role has a row for each module listed here.
 */
export type Level = 'none' | 'read' | 'full';

export interface ModuleDef {
  key: string;
  label: string;
  actions: { key: string; label: string }[];
}

export const MODULES: ModuleDef[] = [
  { key: 'groups', label: 'Groups', actions: [
    { key: 'groups.create', label: 'Create groups' },
    { key: 'groups.edit', label: 'Edit groups' },
    { key: 'groups.delete', label: 'Delete groups' },
    { key: 'groups.validate', label: 'Validate groups' },
  ] },
  { key: 'farmers', label: 'Farmers', actions: [
    { key: 'farmers.create', label: 'Register farmers' },
    { key: 'farmers.edit', label: 'Edit farmers' },
    { key: 'farmers.delete', label: 'Delete farmers' },
    { key: 'farmers.validate', label: 'Validate farmers' },
    { key: 'farmers.transfer', label: 'Transfer farmers between FOs' },
    { key: 'farmers.match', label: 'Match farmers to the PMU list' },
    { key: 'farmers.mark_not_on_list', label: 'Mark farmers as not on the list' },
    { key: 'farmers.capture_fingerprints', label: 'Capture fingerprints' },
    { key: 'farmers.recapture_fingerprints', label: 'Recapture fingerprints' },
    { key: 'farmers.export', label: 'Export farmers' },
    { key: 'farmers.import_pmu_list', label: 'Import the PMU beneficiary list' },
  ] },
  { key: 'voucher_numbering', label: 'Voucher numbering', actions: [
    { key: 'voucher_numbering.change_format', label: 'Change number format' },
    { key: 'voucher_numbering.generate', label: 'Generate numbers' },
    { key: 'voucher_numbering.plan_renumbering', label: 'Plan a renumbering (dry run)' },
    { key: 'voucher_numbering.apply_renumbering', label: 'Apply a renumbering' },
  ] },
  { key: 'seasons', label: 'Seasons', actions: [] },
  { key: 'packages', label: 'Packages', actions: [] },
  { key: 'vouchers', label: 'Vouchers', actions: [
    { key: 'vouchers.allocate', label: 'Allocate vouchers' },
    { key: 'vouchers.cancel', label: 'Cancel vouchers' },
    { key: 'vouchers.delete', label: 'Delete vouchers' },
    { key: 'vouchers.pair_members', label: 'Pair members' },
    { key: 'vouchers.print_sheets', label: 'Print voucher sheets' },
    { key: 'vouchers.export', label: 'Export vouchers' },
  ] },
  { key: 'agro_dealers', label: 'Agro-dealers', actions: [
    { key: 'agro_dealers.accredit', label: 'Accredit selling points' },
    { key: 'agro_dealers.pair_devices', label: 'Pair dealer phones' },
  ] },
  { key: 'redemptions', label: 'Redemptions', actions: [
    { key: 'redemptions.redeem', label: 'Confirm hand-over at the counter' },
    { key: 'redemptions.override', label: 'Written override (no fingerprint)' },
    { key: 'redemptions.change_policy', label: 'Change counter rules' },
    { key: 'redemptions.export', label: 'Export redemptions' },
  ] },
  { key: 'notifications', label: 'Notifications (SMS)', actions: [
    { key: 'notifications.retry', label: 'Retry failed messages' },
    { key: 'notifications.cancel', label: 'Cancel queued messages' },
    { key: 'notifications.edit_templates', label: 'Edit message templates' },
    { key: 'notifications.show_pins', label: 'Show PINs on the delivery log' },
    { key: 'notifications.export', label: 'Export messages' },
  ] },
  { key: 'users', label: 'Users', actions: [
    { key: 'users.reset_password', label: 'Reset passwords' },
  ] },
  { key: 'branding', label: 'Office branding', actions: [] },
  { key: 'roles', label: 'Roles & Permissions', actions: [] },
  { key: 'dashboards', label: 'Dashboards', actions: [] },
  { key: 'locations', label: 'Locations', actions: [
    { key: 'locations.import', label: 'Import locations from CSV' },
  ] },
  { key: 'beneficiary_list', label: 'Beneficiary list', actions: [] },
  { key: 'reports', label: 'Reports', actions: [
    { key: 'reports.export', label: 'Export reports' },
  ] },
  { key: 'audit_log', label: 'Audit log', actions: [
    { key: 'audit_log.export', label: 'Export the audit log' },
  ] },
];

export const MODULE_KEYS = MODULES.map(m => m.key);
export const ACTION_KEYS = MODULES.flatMap(m => m.actions.map(a => a.key));

export function isLevel(v: unknown): v is Level {
  return v === 'none' || v === 'read' || v === 'full';
}
