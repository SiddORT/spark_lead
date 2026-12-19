// Shared calendar-only rules. UTC arithmetic here measures calendar day gaps,
// not elapsed time from the instant a project was updated.
const ist = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function projectDay(now = new Date()) {
  return ist.format(now);
}
export const nextDay = (day: string) =>
  new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
export function scheduleError(day: string, today = projectDay()) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return "Enter a valid calendar date.";
  return day < today ? "Follow-up date cannot be earlier than today." : "";
}
export function urgency(
  day: string | undefined,
  today: string,
  state = "Active",
) {
  if (state === "Cancelled" || state === "Terminated") return "Cancelled";
  if (state === "Completed") return "Resolved";
  if (!day) return "Not set";
  const days = (Date.parse(today) - Date.parse(day)) / 86400000;
  if (days > 0) return `${days} day${days === 1 ? "" : "s"} overdue`;
  return days === 0 ? "Due today" : days === -1 ? "Due tomorrow" : "Upcoming";
}
