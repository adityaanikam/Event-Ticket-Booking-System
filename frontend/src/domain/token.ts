export type Role = 'admin' | 'user'

export const roleFromToken: (token: string) => Role | null = () =>
  undefined as unknown as Role | null

export const isTokenExpired: (token: string, now: Date) => boolean = () =>
  undefined as unknown as boolean
