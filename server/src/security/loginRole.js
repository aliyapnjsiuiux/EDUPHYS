const selectedRoles = Object.freeze({
  student: 'siswa',
  teacher: 'guru',
  admin: 'admin',
});

export function resolveLoginRole(selection) {
  return typeof selection === 'string' ? selectedRoles[selection] || null : null;
}

export function loginRoleMatches(accountRole, selection) {
  return resolveLoginRole(selection) === accountRole;
}
