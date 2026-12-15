import type { Perms, Right } from '../data/types';

/** Prototype `allowed(menuId)`: the role can open the menu. */
export const allowed = (perms: Perms, role: string, menuId: string) => !!perms[role]?.[menuId]?.includes('access');
/** Prototype `can(menuId, right)`. */
export const can = (perms: Perms, role: string, menuId: string, right: Right) => !!perms[role]?.[menuId]?.includes(right);
