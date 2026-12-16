import { isPermissionCode, ROLE_CODE_PATTERN } from './role-rules';

describe('role-rules', () => {
  it.each(['ADMIN', 'APP_MANAGER', 'A1', 'SUPER_ADMIN_2'])('acepta el rol %s', (code) => {
    expect(ROLE_CODE_PATTERN.test(code)).toBe(true);
  });
  it.each(['A', 'admin', '1ADMIN', '_ADMIN', 'APP-MANAGER', 'A'.repeat(51)])('rechaza el rol %s', (code) => {
    expect(ROLE_CODE_PATTERN.test(code)).toBe(false);
  });
  it.each(['invoice:read', 'reports:sales:export', 'a:b', 'users-admin:write'])('acepta el permiso %s', (code) => {
    expect(isPermissionCode(code)).toBe(true);
  });
  it.each(['invoice', 'Invoice:read', ':read', 'invoice:', 'invoice::read', 'a b:c', `a:${'b'.repeat(99)}`])(
    'rechaza el permiso %s',
    (code) => {
      expect(isPermissionCode(code)).toBe(false);
    },
  );
});
