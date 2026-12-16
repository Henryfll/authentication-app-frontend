/** Permisos de administración de `auth-admin` (sección 6.1). */
export const ADMIN_PERMISSIONS = [
  'users:read',
  'users:write',
  'applications:read',
  'applications:write',
  'access:read',
  'access:write',
  'audit:read',
] as const;
