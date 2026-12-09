import { api } from './api';

export type PermissionKey = 'dashboard' | 'students' | 'staff' | 'batches' | 'fees' | 'ledger' | 'expenses' | 'enquiries' | 'assignments' | 'course_syllabus' | 'omr';

export interface RolePermissions {
  dashboard: boolean;
  students: boolean;
  staff: boolean;
  batches: boolean;
  fees: boolean;
  ledger: boolean;
  expenses: boolean;
  enquiries: boolean;
  assignments: boolean;
  course_syllabus: boolean;
  omr: boolean;
  [key: string]: boolean;
}

export const defaultPermissions: Record<string, RolePermissions> = {
  Admin: {
    dashboard: true,
    students: true,
    staff: true,
    batches: true,
    fees: true,
    ledger: true,
    expenses: true,
    enquiries: true,
    assignments: true,
    course_syllabus: true,
    omr: true,
  },
  Receptionist: {
    dashboard: true,
    students: true,
    staff: false,
    batches: false,
    fees: true,
    ledger: false,
    expenses: true,
    enquiries: true,
    assignments: true,
    course_syllabus: true,
    omr: true,
  }
};

let permissionsCache: Record<string, RolePermissions> = defaultPermissions;

export async function refreshPermissions(): Promise<Record<string, RolePermissions>> {
  try {
    const remote = await api.getRolePermissions();
    if (Object.keys(remote).length > 0) {
      // Merge with defaults to ensure all keys exist
      const merged: Record<string, RolePermissions> = {};
      Object.keys(defaultPermissions).forEach(role => {
        merged[role] = { ...defaultPermissions[role], ...(remote[role] || {}) };
      });
      // Handle custom roles if any
      Object.keys(remote).forEach(role => {
        if (!merged[role]) merged[role] = remote[role];
      });
      
      permissionsCache = merged;
      window.dispatchEvent(new Event('triyuga_permissions_updated'));
      return merged;
    }
  } catch (e) {
    console.error('Failed to refresh permissions from Supabase:', e);
    throw e;
  }
  
  return permissionsCache;
}

export function getRolePermissions(role: string): RolePermissions {
  return permissionsCache[role] || defaultPermissions[role] || defaultPermissions.Receptionist;
}

export async function saveRolePermissions(role: string, permissions: RolePermissions) {
  // 1. Update Supabase
  const result = await api.saveRolePermissions(role, permissions);
  
  // 2. Update local cache and notify
  if (result.success) {
    permissionsCache[role] = permissions;
    window.dispatchEvent(new Event('triyuga_permissions_updated'));
  }
  
  return result;
}

export function hasPermission(role: string, key: PermissionKey): boolean {
  if (role === 'Admin') return true;
  const perms = getRolePermissions(role);
  return perms[key] !== false;
}

export function getPermissionKeyFromPath(path: string): PermissionKey {
  if (path === '/' || path === '') return 'dashboard';
  if (path.startsWith('/students')) return 'students';
  if (path.startsWith('/enquiries')) return 'enquiries';
  if (path.startsWith('/staff')) return 'staff';
  if (path.startsWith('/batches')) return 'batches';
  if (path.startsWith('/fees')) return 'fees';
  if (path.startsWith('/ledger')) return 'ledger';
  if (path.startsWith('/expenses')) return 'expenses';
  if (path.startsWith('/assignments')) return 'assignments';
  if (path.startsWith('/course-syllabus')) return 'course_syllabus';
  return 'dashboard';
}
