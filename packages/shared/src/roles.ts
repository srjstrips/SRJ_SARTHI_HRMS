export const Role = {
  SUPER_ADMIN: "super_admin",
  DIRECTOR: "director",
  HR: "hr",
  HOD: "hod",
  EMPLOYEE: "employee",
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export const ROLE_HIERARCHY: Role[] = [
  Role.SUPER_ADMIN,
  Role.DIRECTOR,
  Role.HR,
  Role.HOD,
  Role.EMPLOYEE,
];

export function canApproveSignups(role: Role): boolean {
  return ([Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR] as Role[]).includes(role);
}

export const UserStatus = {
  ACTIVE: "active",
  PENDING: "pending",
  INACTIVE: "inactive",
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];
