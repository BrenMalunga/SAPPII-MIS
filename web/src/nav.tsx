import type { ComponentType } from 'react';
import {
  MdAccountBalance, MdAgriculture, MdApartment, MdArticle, MdCalendarMonth, MdCallMerge, MdConfirmationNumber,
  MdDashboard, MdDescription, MdFactCheck, MdFingerprint, MdGrass, MdGroups, MdHistory, MdHolidayVillage, MdInsertChart,
  MdInventory2, MdLocationCity, MdLock, MdManageAccounts, MdMonitorHeart, MdOutbox, MdPalette, MdPeople, MdPerson,
  MdPin, MdPublic, MdReceiptLong, MdSms, MdStore, MdStorefront, MdSwapHoriz,
} from 'react-icons/md';

export interface NavItem {
  path: string;
  label: string;
  icon: ComponentType;
  module: string;        // permission module needed to see it
  stage?: number;        // build stage when the page is not ready yet
}
export interface NavGroup { title: string; items: NavItem[]; }

export const NAV: NavGroup[] = [
  { title: 'Overview', items: [
    { path: '/', label: 'Dashboard', icon: MdDashboard, module: 'dashboards' },
  ] },
  { title: 'Beneficiaries', items: [
    { path: '/beneficiaries', label: 'Beneficiary List', icon: MdFactCheck, module: 'beneficiary_list', stage: 2 },
    { path: '/matching', label: 'Matching', icon: MdCallMerge, module: 'farmers', stage: 2 },
    { path: '/farmer-groups', label: 'Farmer Groups', icon: MdGroups, module: 'groups', stage: 2 },
    { path: '/farmers', label: 'Farmers', icon: MdPerson, module: 'farmers', stage: 2 },
    { path: '/farmers/transfer', label: 'Transfer Farmers', icon: MdSwapHoriz, module: 'farmers', stage: 2 },
  ] },
  { title: 'Biometrics', items: [
    { path: '/biometrics/fingerprint-desk', label: 'Fingerprint Desk', icon: MdFingerprint, module: 'farmers', stage: 7 },
    { path: '/biometrics/remote-scanner', label: 'Remote Scanner', icon: MdFingerprint, module: 'farmers', stage: 7 },
  ] },
  { title: 'Vouchers', items: [
    { path: '/seasons', label: 'Seasons', icon: MdCalendarMonth, module: 'seasons' },
    { path: '/packages', label: 'Packages', icon: MdInventory2, module: 'packages' },
    { path: '/vouchers', label: 'Vouchers', icon: MdConfirmationNumber, module: 'vouchers', stage: 3 },
    { path: '/vouchers/pair-members', label: 'Pair Members', icon: MdPeople, module: 'vouchers', stage: 3 },
    { path: '/vouchers/numbering', label: 'Voucher Numbering', icon: MdPin, module: 'voucher_numbering', stage: 3 },
    { path: '/vouchers/sheets', label: 'Voucher Sheets', icon: MdDescription, module: 'vouchers', stage: 3 },
  ] },
  { title: 'Redemption', items: [
    { path: '/redemption/portal', label: 'Redemption Portal', icon: MdStorefront, module: 'redemptions', stage: 4 },
    { path: '/redemption/identity-check', label: 'Identity Check', icon: MdFingerprint, module: 'redemptions', stage: 4 },
    { path: '/redemption/counter-desk', label: 'Counter Fingerprint Desk', icon: MdFingerprint, module: 'redemptions', stage: 7 },
    { path: '/redemptions', label: 'Redemptions', icon: MdReceiptLong, module: 'redemptions', stage: 4 },
    { path: '/agro-dealers', label: 'Agro-Dealers', icon: MdApartment, module: 'agro_dealers', stage: 4 },
    { path: '/selling-points', label: 'Selling Points', icon: MdStore, module: 'agro_dealers', stage: 4 },
  ] },
  { title: 'SMS', items: [
    { path: '/sms/health', label: 'SMS Health', icon: MdMonitorHeart, module: 'notifications', stage: 5 },
    { path: '/sms/outbox', label: 'Outbox', icon: MdOutbox, module: 'notifications', stage: 5 },
    { path: '/sms/delivery-log', label: 'SMS Delivery Log', icon: MdSms, module: 'notifications', stage: 5 },
    { path: '/sms/templates', label: 'Message Templates', icon: MdArticle, module: 'notifications', stage: 5 },
  ] },
  { title: 'Reports & Audit', items: [
    { path: '/reports', label: 'Reports', icon: MdInsertChart, module: 'reports', stage: 6 },
    { path: '/audit-log', label: 'Audit Log', icon: MdHistory, module: 'audit_log' },
  ] },
  { title: 'Locations', items: [
    { path: '/locations/regions', label: 'Regions', icon: MdPublic, module: 'locations' },
    { path: '/locations/districts', label: 'Districts', icon: MdLocationCity, module: 'locations' },
    { path: '/locations/epas', label: 'EPAs', icon: MdGrass, module: 'locations' },
    { path: '/locations/sections', label: 'Sections', icon: MdAgriculture, module: 'locations' },
    { path: '/locations/tas', label: 'TAs', icon: MdAccountBalance, module: 'locations' },
    { path: '/locations/gvhs', label: 'GVHs', icon: MdGroups, module: 'locations' },
    { path: '/locations/villages', label: 'Villages', icon: MdHolidayVillage, module: 'locations' },
  ] },
  { title: 'Administration', items: [
    { path: '/admin/users', label: 'Users', icon: MdManageAccounts, module: 'users' },
    { path: '/admin/roles', label: 'Roles & Permissions', icon: MdLock, module: 'roles' },
    { path: '/admin/branding', label: 'Branding', icon: MdPalette, module: 'branding' },
  ] },
];

export const ALL_ITEMS = NAV.flatMap(g => g.items);
