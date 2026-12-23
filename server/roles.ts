import { roles, type Role } from '../src/shared/sharing'

/** The database keeps a number, which is higher for someone who may do more. */
export const isRole = (value: unknown): value is Role => roles.includes(value as Role)
export const rankOf = (role: Role): number => roles.indexOf(role) + 1
export const roleOf = (rank: number): Role => roles[rank - 1]!
