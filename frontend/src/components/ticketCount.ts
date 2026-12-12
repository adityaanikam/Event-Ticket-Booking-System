export function ticketCount(tickets: number): string {
  return tickets === 1 ? '1 ticket' : `${String(tickets)} tickets`
}
