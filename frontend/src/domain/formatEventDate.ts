export type EventDate = {
  day: string
  month: string
  year: string
  time: string
}

export function formatEventDate(startsAt: string): EventDate {
  // No timeZone option: the viewer's local zone is wanted (D-41). The fixed locale keeps the wording stable.
  const parts = new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(startsAt))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    day: part('day'),
    month: part('month'),
    year: part('year'),
    time: `${part('hour')}:${part('minute')}`,
  }
}
