import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "../store/useAuthStore";
import { useRoobetStore } from "../store/RoobetStore";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEFAULT_SCHEDULE, DEFAULT_ANCHOR_DATE, LEADERBOARD_TIMEZONE_OPTIONS } from "@/lib/roobetSchedule";
import { DEFAULT_PRIZE_SPLIT } from "@/lib/roobetLeaderboard";

const TIME_RE = /^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$/;

const AdminLeaderboardPage = () => {
    const user = useAuthStore((state) => state.user);
    const { leaderboardConfig, fetchLeaderboardConfig, saveLeaderboardConfig } = useRoobetStore();
    const schedule = leaderboardConfig?.schedule ?? DEFAULT_SCHEDULE;

    const [resetTime, setResetTime] = useState(schedule.resetTime);
    const [timezone, setTimezone] = useState(schedule.timezone);
    const [cycleDays, setCycleDays] = useState<number>(schedule.cycleDays ?? 15);
    const [anchorDate, setAnchorDate] = useState(schedule.anchorDate ?? DEFAULT_ANCHOR_DATE);
    const [startDate, setStartDate] = useState(schedule.startDate ?? "");
    const [endDate, setEndDate] = useState(schedule.endDate ?? "");
    const [prevStartDate, setPrevStartDate] = useState("");
    const [prevEndDate, setPrevEndDate] = useState("");
    const [currentPrizes, setCurrentPrizes] = useState(DEFAULT_PRIZE_SPLIT.map((entry) => ({ ...entry })));
    const [previousPrizes, setPreviousPrizes] = useState(DEFAULT_PRIZE_SPLIT.map((entry) => ({ ...entry })));
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    useEffect(() => { fetchLeaderboardConfig(); }, [fetchLeaderboardConfig]);

    useEffect(() => {
        const value = leaderboardConfig?.schedule;
        if (!value) return;
        setResetTime(value.resetTime);
        setTimezone(value.timezone);
        if (value.cycleDays) setCycleDays(value.cycleDays);
        if (value.anchorDate) setAnchorDate(value.anchorDate);
        if (value.startDate) setStartDate(value.startDate);
        if (value.endDate) setEndDate(value.endDate);
        const prevWindow = leaderboardConfig?.previous;
        if (prevWindow?.startDate) setPrevStartDate(prevWindow.startDate);
        if (prevWindow?.endDate) setPrevEndDate(prevWindow.endDate);
        if (leaderboardConfig?.current?.prizeSplit?.length) {
            setCurrentPrizes(leaderboardConfig.current.prizeSplit.map((entry) => ({ ...entry })));
        }
        if (prevWindow?.prizeSplit?.length) {
            setPreviousPrizes(prevWindow.prizeSplit.map((entry) => ({ ...entry })));
        }
    }, [leaderboardConfig]);

    const timezoneOptions = useMemo(() => {
        const opts = [...LEADERBOARD_TIMEZONE_OPTIONS];
        if (schedule.timezone && !opts.includes(schedule.timezone)) opts.push(schedule.timezone);
        return opts;
    }, [schedule.timezone]);

    const normalizedTime = resetTime.trim();
    const timeValid = TIME_RE.test(normalizedTime);
    const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(anchorDate.trim());
    const startDateValid = startDate ? /^\d{4}-\d{2}-\d{2}$/.test(startDate.trim()) : true;
    const endDateValid = endDate ? /^\d{4}-\d{2}-\d{2}$/.test(endDate.trim()) : true;
    const prevStartDateValid = prevStartDate ? /^\d{4}-\d{2}-\d{2}$/.test(prevStartDate.trim()) : true;
    const prevEndDateValid = prevEndDate ? /^\d{4}-\d{2}-\d{2}$/.test(prevEndDate.trim()) : true;
    const currentPrizesValid = currentPrizes.every((entry) => Number.isFinite(entry.amount) && entry.amount >= 0);
    const previousPrizesValid = previousPrizes.every((entry) => Number.isFinite(entry.amount) && entry.amount >= 0);

    const handleSave = async () => {
        if (!timeValid || !dateValid || !startDateValid || !endDateValid || !prevStartDateValid || !prevEndDateValid ||
            (startDate && endDate && startDate > endDate) || (prevStartDate && prevEndDate && prevStartDate > prevEndDate) ||
            !currentPrizesValid || !previousPrizesValid) {
            setMessage({ ok: false, text: "Fix the highlighted fields before saving." });
            return;
        }
        setSaving(true);
        setMessage(null);
        const result = await saveLeaderboardConfig({
            schedule: {
                resetTime: normalizedTime.length === 5 ? `${normalizedTime}:00` : normalizedTime,
                timezone,
                cooldownHours: schedule.cooldownHours,
                cycleDays,
                anchorDate: anchorDate.trim(),
                startDate: startDate.trim() || undefined,
                endDate: endDate.trim() || undefined,
            },
            current: (startDate && endDate) ? {
                startDate: startDate.trim(),
                endDate: endDate.trim(),
                prizeSplit: currentPrizes,
            } : {
                startDate: leaderboardConfig?.current.startDate ?? anchorDate.trim(),
                endDate: leaderboardConfig?.current.endDate ?? anchorDate.trim(),
                prizeSplit: currentPrizes,
            },
            previous: (prevStartDate && prevEndDate) ? {
                startDate: prevStartDate.trim(),
                endDate: prevEndDate.trim(),
                prizeSplit: previousPrizes,
            } : undefined,
        });
        setSaving(false);
        setMessage(result.ok ? { ok: true, text: "Schedule saved successfully." } : { ok: false, text: result.error ?? "Failed to save." });
    };    if (!user) {
        return (<div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#FFFBED]"><Navbar /><main className="flex flex-grow items-center justify-center px-6"><p className="text-lg text-[#F1A82F]/80">Sign in to manage the leaderboard.</p></main><Footer /></div>);
    }
    if (user.role !== "admin") {
        return (<div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#FFFBED]"><Navbar /><main className="flex flex-grow items-center justify-center px-6"><p className="text-lg text-red-400">Admin access required.</p></main><Footer /></div>);
    }

    return (
        <div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#FFFBED]">
            <Navbar />
            <main className="mx-auto w-full max-w-3xl flex-grow px-6 py-10">
                <h1 className="mb-1 text-3xl font-extrabold text-[#F1A82F]">Roobet Leaderboard — Schedule</h1>
                <p className="mb-8 text-sm text-[#F1A82F]/70">Configure the cycle dates, reset time, timezone, and prizes. The cooldown starts automatically after the selected end date.</p>
                <Card className="border border-[#F1A82F]/20 bg-[#0F0F0F] shadow-lg">
                    <CardHeader>
                        <CardTitle className="text-xl font-bold text-[#F1A82F]">Schedule Settings</CardTitle>
                        <CardDescription className="text-[#F1A82F]/60">Controls when each cycle starts, how long it runs, and when it resets.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="lb-reset-time" className="text-[#F1A82F]">Reset time (HH:MM:SS)</Label>
                                <Input id="lb-reset-time" value={resetTime} onChange={(e) => setResetTime(e.target.value)}
                                    className={timeValid ? "border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]" : "border-red-500/60 bg-[#0F0F0F] text-red-400"} />
                                {!timeValid ? <p className="text-xs text-red-400">Use HH:MM:SS format.</p> : null}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="lb-timezone" className="text-[#F1A82F]">Timezone</Label>
                                <Select value={timezone} onValueChange={setTimezone}>
                                    <SelectTrigger id="lb-timezone" className="bg-[#0F0F0F] border-[#F1A82F]/40 text-[#FFFBED]"><SelectValue /></SelectTrigger>
                                    <SelectContent className="bg-[#1a1a1a] border-[#F1A82F]/20">
                                        {timezoneOptions.map((tz) => <SelectItem key={tz} value={tz} className="text-[#FFFBED] hover:bg-[#2a2a2a]">{tz}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="lb-cycle-days" className="text-[#F1A82F]">Cycle length (days)</Label>
                                <Select value={String(cycleDays)} onValueChange={(v) => setCycleDays(Number(v))}>
                                    <SelectTrigger id="lb-cycle-days" className="bg-[#0F0F0F] border-[#F1A82F]/40 text-[#FFFBED]"><SelectValue /></SelectTrigger>
                                    <SelectContent className="bg-[#1a1a1a] border-[#F1A82F]/20">
                                        {Array.from({length: 17}, (_, i) => i + 14).map((d) => (
                                            <SelectItem key={d} value={String(d)} className="text-[#FFFBED] hover:bg-[#2a2a2a]">{d} days</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>                            
                            <div className="space-y-2 sm:col-span-2">
                                <Label htmlFor="lb-anchor-date" className="text-[#F1A82F]">Anchor date (auto-compute base)</Label>
                                <Input id="lb-anchor-date" type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)}
                                    className={dateValid ? "border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]" : "border-red-500/60 bg-[#0F0F0F] text-red-400"} />
                                {!dateValid ? <p className="text-xs text-red-400">Use format YYYY-MM-DD.</p> : null}
                                <p className="text-xs text-[#F1A82F]/50">Used to auto-calculate cycle boundaries when no custom window is set.</p>
                            </div>
                        </div>

                        <div className="space-y-2 sm:col-span-2 rounded-lg border border-[#F1A82F]/20 bg-[#1a1a1a]/50 p-4">
                            <Label className="text-[#F1A82F]">Custom cycle window (optional)</Label>
                            <p className="mb-3 text-xs text-[#F1A82F]/60">Set both dates to pin the current cycle. Leave empty to auto-compute from the anchor date and cycle length above.</p>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="lb-start-date" className="text-[#F1A82F]/80">Cycle start date</Label>
                                    <Input id="lb-start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)}
                                        className={startDateValid ? "border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]" : "border-red-500/60 bg-[#0F0F0F] text-red-400"} />
                                    {!startDateValid ? <p className="text-xs text-red-400">YYYY-MM-DD required.</p> : null}
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    {[
                                        { title: "Current cycle prizes", values: currentPrizes, setValues: setCurrentPrizes },
                                        { title: "Previous cycle prizes", values: previousPrizes, setValues: setPreviousPrizes },
                                    ].map(({ title, values, setValues }) => (
                                        <div key={title} className="rounded-lg border border-[#F1A82F]/20 bg-[#1a1a1a]/50 p-4">
                                            <Label className="text-[#F1A82F]">{title}</Label>
                                            <p className="mb-3 text-xs text-[#F1A82F]/60">Prize amount for each rank.</p>
                                            <div className="grid grid-cols-2 gap-2">
                                                {values.map((entry, index) => (
                                                    <div key={entry.rank} className="flex items-center gap-2">
                                                        <span className="w-8 text-sm text-[#F1A82F]/80">#{entry.rank}</span>
                                                        <Input
                                                            aria-label={`${title} rank ${entry.rank} prize`}
                                                            type="number"
                                                            min={0}
                                                            step="0.01"
                                                            value={entry.amount}
                                                            onChange={(event) => {
                                                                const amount = Number(event.target.value);
                                                                setValues(values.map((item, itemIndex) => itemIndex === index ? { ...item, amount } : item));
                                                            }}
                                                            className="border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="lb-end-date" className="text-[#F1A82F]/80">Cycle end date</Label>
                                    <Input id="lb-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)}
                                        className={endDateValid ? "border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]" : "border-red-500/60 bg-[#0F0F0F] text-red-400"} />
                                    {!endDateValid ? <p className="text-xs text-red-400">YYYY-MM-DD required.</p> : null}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2 sm:col-span-2 rounded-lg border border-[#F1A82F]/20 bg-[#1a1a1a]/50 p-4">
                            <Label className="text-[#F1A82F]">Previous cycle window (optional)</Label>
                            <p className="mb-3 text-xs text-[#F1A82F]/60">Set both dates to pin the previous cycle when the schedule has auto-flipped or during manual overrides.</p>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="lb-prev-start-date" className="text-[#F1A82F]/80">Prev cycle start date</Label>
                                    <Input id="lb-prev-start-date" type="date" value={prevStartDate} onChange={(e) => setPrevStartDate(e.target.value)}
                                        className={prevStartDateValid ? "border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]" : "border-red-500/60 bg-[#0F0F0F] text-red-400"} />
                                    {!prevStartDateValid ? <p className="text-xs text-red-400">YYYY-MM-DD required.</p> : null}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="lb-prev-end-date" className="text-[#F1A82F]/80">Prev cycle end date</Label>
                                    <Input id="lb-prev-end-date" type="date" value={prevEndDate} onChange={(e) => setPrevEndDate(e.target.value)}
                                        className={prevEndDateValid ? "border-[#F1A82F]/40 bg-[#0F0F0F] text-[#FFFBED]" : "border-red-500/60 bg-[#0F0F0F] text-red-400"} />
                                    {!prevEndDateValid ? <p className="text-xs text-red-400">YYYY-MM-DD required.</p> : null}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 border-t border-[#F1A82F]/20 pt-6">
                            <Button onClick={handleSave} disabled={saving} className="rounded-full bg-[#F1A82F] px-6 font-semibold text-[#0F0F0F] hover:bg-[#F9B97C] disabled:opacity-50">
                                {saving ? "Saving..." : "Save leaderboard settings"}
                            </Button>
                            {message ? <p className={`text-sm ${message.ok ? "text-green-400" : "text-red-400"}`}>{message.text}</p> : null}
                        </div>
                    </CardContent>
                </Card>
            </main>
            <Footer />
        </div>
    );
};

export default AdminLeaderboardPage;