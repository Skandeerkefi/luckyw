// Shared client-side model for the Roobet leaderboard API shape.
import { DEFAULT_SCHEDULE, computeClientScheduleWindows } from "./roobetSchedule";
import type { LeaderboardSchedule } from "./roobetSchedule";

export type {
LeaderboardSchedule,
LeaderboardPhase,
ScheduleWindow,
} from "./roobetSchedule";
export {
DEFAULT_SCHEDULE,
LEADERBOARD_TIMEZONE_OPTIONS,
ROOBET_LEADERBOARD_CYCLE_DAYS,
computeClientScheduleWindows,
normalizeClientSchedule,
} from "./roobetSchedule";

export type PrizeSplitEntry = {
rank: number;
amount: number;
};

export type LeaderboardWindowConfig = {
startDate: string;
endDate: string;
// Exact UTC instants returned when the server-side schedule is active.
startAt?: string;
statsEndAt?: string; // stats stop counting here (cooldown begins)
resetAt?: string; // next cycle begins here
phase?: "upcoming" | "active" | "cooldown";
prizeSplit: PrizeSplitEntry[];
};

export type LeaderboardConfigResponse = {
current: LeaderboardWindowConfig;
previous: LeaderboardWindowConfig;
schedule?: LeaderboardSchedule;
updatedAt?: string | null;
};

export interface LeaderboardConfigPayload {
current: { startDate: string; endDate: string; prizeSplit: PrizeSplitEntry[] };
previous: { startDate: string; endDate: string; prizeSplit: PrizeSplitEntry[] };
schedule: LeaderboardSchedule;
archiveCurrent?: boolean;
}

export const DEFAULT_PRIZE_SPLIT: PrizeSplitEntry[] = [
{ rank: 1, amount: 600 },
{ rank: 2, amount: 450 },
{ rank: 3, amount: 350 },
{ rank: 4, amount: 275 },
{ rank: 5, amount: 225 },
{ rank: 6, amount: 200 },
{ rank: 7, amount: 175 },
{ rank: 8, amount: 150 },
{ rank: 9, amount: 125 },
{ rank: 10, amount: 100 },
{ rank: 11, amount: 90 },
{ rank: 12, amount: 80 },
{ rank: 13, amount: 70 },
{ rank: 14, amount: 60 },
{ rank: 15, amount: 50 },
];

export function toDateOnlyUtc(date: Date): string {
return date.toISOString().split("T")[0];
}

const clonePrizeSplit = (): PrizeSplitEntry[] =>
DEFAULT_PRIZE_SPLIT.map((entry) => ({ ...entry }));

// Fallback windows (used only when the config API is unavailable) - computed
// client-side from the default UTC schedule so they match the server math.
export function buildDefaultCurrentRange(): LeaderboardWindowConfig {
const { current } = computeClientScheduleWindows(DEFAULT_SCHEDULE);
return { ...current, prizeSplit: clonePrizeSplit() };
}

export function buildDefaultPreviousRange(): LeaderboardWindowConfig {
const { previous } = computeClientScheduleWindows(DEFAULT_SCHEDULE);
return { ...previous, prizeSplit: clonePrizeSplit() };
}

export function getPrizeAmountByRank(prizeSplit: PrizeSplitEntry[]) {
return prizeSplit.reduce<Record<number, number>>((accumulator, entry) => {
accumulator[entry.rank] = entry.amount;
return accumulator;
}, {});
}

export function getTotalPrize(prizeSplit: PrizeSplitEntry[]) {
return prizeSplit.reduce((total, entry) => total + Number(entry.amount || 0), 0);
}

// The [startDate, endDate] pair to send to the stats API. Prefers the exact
// scheduled instants; falls back to UTC day boundaries otherwise.
export function getStatsQueryRange(window: LeaderboardWindowConfig): {
startDate: string;
endDate: string;
} {
if (window.startAt && window.statsEndAt) {
return { startDate: window.startAt, endDate: window.statsEndAt };
}
const start = window.startAt ?? `${window.startDate}T00:00:00.000Z`;
const end = window.statsEndAt ?? `${window.endDate}T23:59:59.999Z`;
return { startDate: start, endDate: end };
}

// When the next cycle starts (end of cooldown). Falls back to end-of-day + 24h.
export function getResetAtMs(window: LeaderboardWindowConfig): number {
if (window.resetAt) return Date.parse(window.resetAt);
const statsEnd = window.statsEndAt
? Date.parse(window.statsEndAt)
: Date.parse(`${window.endDate}T23:59:59.999Z`);
return statsEnd + 24 * 3600 * 1000;
}

// Have the stats for this period stopped counting? (start of cooldown)
export function isStatsEnded(window: LeaderboardWindowConfig, nowMs = Date.now()): boolean {
const statsEnd = window.statsEndAt
? Date.parse(window.statsEndAt)
: getResetAtMs(window) - 24 * 3600 * 1000;
return nowMs >= statsEnd;
}

// Has the countdown fully elapsed (a new cycle should be starting)?
export function isCycleFlipped(window: LeaderboardWindowConfig, nowMs = Date.now()): boolean {
return nowMs >= getResetAtMs(window);
}

export function formatCountdown(msRemaining: number, timezone = "UTC"): string {
if (msRemaining <= 0) return "0d 00h 00m 00s";
const totalSeconds = Math.floor(msRemaining / 1000);
const days = Math.floor(totalSeconds / 86400);
const hours = Math.floor((totalSeconds % 86400) / 3600);
const minutes = Math.floor((totalSeconds % 3600) / 60);
const seconds = totalSeconds % 60;
const pad = (n: number) => String(n).padStart(2, "0");

let clock = "";
try {
clock = new Intl.DateTimeFormat("en-GB", {
hour: "2-digit",
minute: "2-digit",
second: "2-digit",
hourCycle: "h23",
timeZone: timezone,
}).format(new Date());
} catch {
clock = "";
}

return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s${clock ? ` · ${clock}` : ""}`;
}

export function formatRangeLabel(range: { startDate: string; endDate: string }) {
const start = new Date(`${range.startDate}T00:00:00.000Z`);
const end = new Date(`${range.endDate}T00:00:00.000Z`);

const pad = (n: number) => String(n).padStart(2, "0");
return `${pad(start.getUTCMonth() + 1)}/${pad(start.getUTCDate())}/${start.getUTCFullYear()} - ${pad(end.getUTCMonth() + 1)}/${pad(end.getUTCDate())}/${end.getUTCFullYear()}`;
}

export function maskUsername(username: string): string {
if (!username || username.length <= 2) return "***";
const first = username.charAt(0);
const last = username.charAt(username.length - 1);
const asterisks = "*".repeat(Math.max(1, username.length - 2));
return first + asterisks + last;
}

export function formatMoney(value: number) {
return Number(value || 0).toLocaleString(undefined, {
minimumFractionDigits: 2,
maximumFractionDigits: 2,
});
}