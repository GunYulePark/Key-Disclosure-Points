export function nextAnnualDividendReference(meetingDate: string) {
  const meeting = new Date(meetingDate);
  const correspondingDate = Date.UTC(meeting.getUTCFullYear() + 1, meeting.getUTCMonth(), meeting.getUTCDate());
  return new Date(correspondingDate - 42 * 86_400_000).toISOString().slice(0, 10);
}
