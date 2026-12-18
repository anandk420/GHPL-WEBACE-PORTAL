/* Menu id -> screen component (prototype `SCREENS`). Every MENUS entry has a screen. */
import type { ComponentType } from 'react';
import { Dashboard } from './dashboard/Dashboard';
import { Policies } from './policies/Policies';
import { Ecards } from './policies/Ecards';
import { Claims } from './claims/Claims';
import { Mis } from './mis/Mis';
import { Hospitals } from './hospitals/Hospitals';
import { ListScreen } from './lists/ListScreen';
import { LIST_IDS } from '../services/lists';
import { Intimate } from './forms/Intimate';
import { Profile } from './forms/Profile';
import { Support } from './forms/Support';
import { AdminDash, AdminMenus, AdminPerms, AdminRoles } from './admin/Admin';

const lists = Object.fromEntries(LIST_IDS.map(id => [id, () => <ListScreen id={id} />]));

export const SCREENS: Record<string, ComponentType> = {
  dashboard: Dashboard, policies: Policies, ecards: Ecards, claims: Claims, intimate: Intimate, mis: Mis, hospitals: Hospitals,
  profile: Profile, support: Support, admin_dash: AdminDash, admin_roles: AdminRoles, admin_menus: AdminMenus, admin_perms: AdminPerms,
  ...lists,
};
