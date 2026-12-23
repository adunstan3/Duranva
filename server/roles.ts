/** What someone may do with a drawing or folder, from least to most. The database keeps the number. */
export const roles = ['viewer', 'editor', 'owner'] as const
export type Role = (typeof roles)[number]

export const isRole = (value: unknown): value is Role => roles.includes(value as Role)
export const rankOf = (role: Role): number => roles.indexOf(role) + 1
export const roleOf = (rank: number): Role => roles[rank - 1]!
