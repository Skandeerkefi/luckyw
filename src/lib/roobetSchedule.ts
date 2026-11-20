// Client-side mirror of luckywData/utils/leaderboardSchedule.js so the UI can
// compute schedule windows/countdowns without waiting on the API.
export const ROOBET_LEADERBOARD_CYCLE_DAYS = 15;
export const DEFAULT_ANCHOR_DATE = "2026-10-08";
const DAY_MS = 86400000;

export const LEADERBOARD_TIMEZONE_OPTIONS = [
	"UTC",
	"Europe/London",
	"Europe/Paris",
	"Europe/Istanbul",
	"Africa/Lagos",
	"Asia/Dubai",
	"Asia/Kolkata",
	"Asia/Singapore",
	"Asia/Tokyo",
	"America/Toronto",
	"America/New_York",
	"America/Chicago",
	"America/Denver",
	"America/Los_Angeles",
	"America/Sao_Paulo",
	"Pacific/Auckland",
] as const;

export interface LeaderboardSchedule {
	resetTime: string;
	timezone: string;
	cooldownHours: number;
	anchorDate?: string;
	cycleDays?: number;
	startDate?: string;
	endDate?: string;
}

export const DEFAULT_SCHEDULE: LeaderboardSchedule = {
	resetTime: "00:00:00",
	timezone: "UTC",
	cooldownHours: 24,
	cycleDays: 15,
};

export type LeaderboardPhase = "upcoming" | "active" | "cooldown";

export interface ScheduleWindow {
	startDate: string;
	endDate: string;
	startAt: string;
	statsEndAt: string;
	resetAt: string;
	phase: LeaderboardPhase;
}

const TIME_RE = /^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$/;

const isKnownTimezone = (timezone: string): boolean => {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: timezone.trim() });
		return true;
	} catch {
		return false;
	}
};

export function normalizeClientSchedule(input?: Partial<LeaderboardSchedule>): LeaderboardSchedule {
	const source = input && typeof input === "object" ? input : {};
	let timezone = String(source.timezone ?? DEFAULT_SCHEDULE.timezone).trim() || DEFAULT_SCHEDULE.timezone;
	if (!isKnownTimezone(timezone)) timezone = DEFAULT_SCHEDULE.timezone;
	let resetTime = String(source.resetTime ?? DEFAULT_SCHEDULE.resetTime).trim();
	if (!TIME_RE.test(resetTime)) resetTime = DEFAULT_SCHEDULE.resetTime;
	if (resetTime.length === 5) resetTime = `${resetTime}:00`;
	let cooldownHours = Number(source.cooldownHours ?? DEFAULT_SCHEDULE.cooldownHours);
	if (!Number.isFinite(cooldownHours) || cooldownHours < 0) cooldownHours = DEFAULT_SCHEDULE.cooldownHours;
	cooldownHours = Math.min(Math.round(cooldownHours * 10) / 10, 336);
	let cycleDays = Number(source.cycleDays ?? DEFAULT_SCHEDULE.cycleDays);
	if (!Number.isFinite(cycleDays) || cycleDays < 1) cycleDays = DEFAULT_SCHEDULE.cycleDays;
	cycleDays = Math.min(Math.max(Math.round(cycleDays), 1), 60);
	return {
		...DEFAULT_SCHEDULE,
		resetTime, timezone, cooldownHours, cycleDays,
		anchorDate: source.anchorDate ? String(source.anchorDate).slice(0, 10) : DEFAULT_ANCHOR_DATE,
		startDate: String(source.startDate ?? "").slice(0, 10) || undefined,
		endDate: String(source.endDate ?? "").slice(0, 10) || undefined,
	};
}

const tzOffsetMsAt = (ms: number, timezone: string): number => {
	const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", minute: "2-digit", second: "2-digit", year: "numeric", month: "2-digit", day: "2-digit", hour12: false }).formatToParts(new Date(ms));
	const grab = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
	return Date.UTC(grab("year"), grab("month") - 1, grab("day"), grab("hour") % 24, grab("minute"), grab("second")) - ms;
};

const zonedDateAtTimeToUtc = (dateStr: string, timeStr: string, timezone: string): number => {
	const guess = Date.parse(`${dateStr}T${timeStr}Z`);
	let offset = tzOffsetMsAt(guess, timezone);
	let candidate = guess - offset;
	for (let i = 0; i < 2; i++) { const next = tzOffsetMsAt(candidate, timezone); if (next === offset) break; offset = next; candidate = guess - offset; }
	return candidate;
};

const zonedDateOf = (ms: number, timezone: string): string => {
	const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
	const grab = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
	return `${grab("year")}-${grab("month")}-${grab("day")}`;
};

export function computeClientScheduleWindows(rawSchedule?: Partial<LeaderboardSchedule>, nowMs = Date.now()): { current: ScheduleWindow; previous: ScheduleWindow } {
	const schedule = normalizeClientSchedule(rawSchedule);
	const periodMs = schedule.cycleDays * DAY_MS + schedule.cooldownHours * 3600 * 1000;
	const anchorMs = zonedDateAtTimeToUtc(schedule.anchorDate ?? DEFAULT_ANCHOR_DATE, schedule.resetTime, schedule.timezone);
	let cycleStartMs: number;
	let cycleDurationMs = schedule.cycleDays * DAY_MS;
	if (schedule.startDate) cycleStartMs = zonedDateAtTimeToUtc(schedule.startDate, schedule.resetTime, schedule.timezone);
	else { const index = Math.max(0, Math.floor((nowMs - anchorMs) / periodMs)); cycleStartMs = anchorMs + index * periodMs; }
	if (schedule.endDate) cycleDurationMs = zonedDateAtTimeToUtc(schedule.endDate, "23:59:59", schedule.timezone) - cycleStartMs + 1000;
	const buildWindow = (startMs: number, statsEndMs: number, resetMs: number): ScheduleWindow => ({
		startDate: zonedDateOf(startMs, schedule.timezone),
		endDate: zonedDateOf(statsEndMs - 1, schedule.timezone),
		startAt: new Date(startMs).toISOString(),
		statsEndAt: new Date(statsEndMs).toISOString(),
		resetAt: new Date(resetMs).toISOString(),
		phase: nowMs < startMs ? "upcoming" : nowMs < statsEndMs ? "active" : "cooldown",
	});
	return {
		current: buildWindow(
			cycleStartMs,
			cycleStartMs + cycleDurationMs,
			cycleStartMs + cycleDurationMs + schedule.cooldownHours * 3600 * 1000,
		),
		previous: buildWindow(cycleStartMs - periodMs, cycleStartMs - periodMs + schedule.cycleDays * DAY_MS, cycleStartMs),
	};
}
