export function hasStarted(startsAt: string, now: Date): boolean {
  return now.getTime() >= new Date(startsAt).getTime()
}
