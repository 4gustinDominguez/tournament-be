export const REMINDER_HOUR = 10;
export const DEFAULT_NOTIFICATION_TIMEZONE = "Europe/Madrid";

function localDay(date: Date, timeZone: string): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(date);
}

function localHour(date: Date, timeZone: string): number {
	return Number(
		new Intl.DateTimeFormat("en-GB", {
			timeZone,
			hour: "2-digit",
			hourCycle: "h23",
		}).format(date),
	);
}

export function isReminderDue(matchDate: Date, now: Date, timeZone: string): boolean {
	if (matchDate.getTime() <= now.getTime()) {
		return false;
	}

	return (
		localDay(matchDate, timeZone) === localDay(now, timeZone) &&
		localHour(now, timeZone) >= REMINDER_HOUR
	);
}
