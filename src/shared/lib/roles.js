export const USER_ROLES = {
  STUDENT: 'student',
  ALUMNI: 'alumni',
  ADMIN: 'admin'
};

export const ROLE_LABELS = {
  [USER_ROLES.STUDENT]: 'Student',
  [USER_ROLES.ALUMNI]: 'Alumni',
  [USER_ROLES.ADMIN]: 'Admin'
};

export const PORTAL_NAMES = {
  [USER_ROLES.STUDENT]: 'Student Portal',
  [USER_ROLES.ALUMNI]: 'Alumni Portal',
  [USER_ROLES.ADMIN]: 'Admin Portal'
};

export const isStudent = (role) => role === USER_ROLES.STUDENT;
export const isAlumni = (role) => role === USER_ROLES.ALUMNI;
export const isAdmin = (role) => role === USER_ROLES.ADMIN;
