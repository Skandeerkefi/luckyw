import { useEffect, useState } from "react";
import { useAuthStore } from "../store/useAuthStore";
import { useRoobetStore } from "../store/RoobetStore";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_PRIZE_SPLIT } from "@/lib/roobetLeaderboard";

const AdminLeaderboardPage = () => {
    const user = useAuthStore((state) => state.user);
    const { leaderboardConfig, fetchLeaderboardConfig, saveLeaderboardConfig } = useRoobetStore();

    const [currentStartDate, setCurrentStartDate] = useState("2026-12-21");
    const [currentEndDate, setCurrentEndDate] = useState("2027-01-05");
    const [prevStartDate, setPrevStartDate] = useState("");
    const [prevEndDate, setPrevEndDate] = useState("");
    const [currentPrizes, setCurrentPrizes] = useState(DEFAULT_PRIZE_SPLIT.map((e) => ({ ...e })));
    const [previousPrizes, setPreviousPrizes] = useState(DEFAULT_PRIZE_SPLIT.map((e) => ({ ...e })));
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    useEffect(() => { fetchLeaderboardConfig(); }, [fetchLeaderboardConfig]);

    useEffect(() => {
        if (!leaderboardConfig) return;
        const cfg = leaderboardConfig;
        if (cfg.current?.startDate) setCurrentStartDate(cfg.current.startDate);
        if (cfg.current?.endDate) setCurrentEndDate(cfg.current.endDate);
        if (cfg.previous?.startDate) setPrevStartDate(cfg.previous.startDate);
        if (cfg.previous?.endDate) setPrevEndDate(cfg.previous.endDate);
        if (cfg.current?.prizeSplit?.length) {
            setCurrentPrizes(cfg.current.prizeSplit.map((e) => ({ ...e })));
        }
        if (cfg.previous?.prizeSplit?.length) {
            setPreviousPrizes(cfg.previous.prizeSplit.map((e) => ({ ...e })));
        }
    }, [leaderboardConfig]);

    const currentTotal = currentPrizes.reduce((s, e) => s + Number(e.amount || 0), 0);
    const previousTotal = previousPrizes.reduce((s, e) => s + Number(e.amount || 0), 0);

    const handleSave = async () => {
        if (!currentStartDate || !currentEndDate) {
            setMessage({ ok: false, text: "Current leaderboard dates are required." });
            return;
        }
        if (currentStartDate > currentEndDate) {
            setMessage({ ok: false, text: "Current start date must be before end date." });
            return;
        }
        if (prevStartDate && prevEndDate && prevStartDate > prevEndDate) {
            setMessage({ ok: false, text: "Previous start date must be before end date." });
            return;
        }

        setSaving(true);
        setMessage(null);

        const result = await saveLeaderboardConfig({
            schedule: {
                resetTime: "00:00:00",
                timezone: "UTC",
                cooldownHours: 24,
                cycleDays: 15,
                anchorDate: "2026-10-08",
                startDate: currentStartDate,
                endDate: currentEndDate,
            },
            current: {
                startDate: currentStartDate,
                endDate: currentEndDate,
                prizeSplit: currentPrizes,
            },
            previous: (prevStartDate && prevEndDate) ? {
                startDate: prevStartDate,
                endDate: prevEndDate,
                prizeSplit: previousPrizes,
            } : undefined,
        });

        setSaving(false);
        setMessage(result.ok
            ? { ok: true, text: "Leaderboard settings saved successfully!" }
            : { ok: false, text: result.error ?? "Failed to save." }
        );
    };

    if (!user) {
        return (
            <div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#FFFBED]">
                <Navbar />
                <main className="flex flex-grow items-center justify-center px-6">
                    <p className="text-lg text-[#F1A82F]/80">Sign in to manage the leaderboard.</p>
                </main>
                <Footer />
            </div>
        );
    }

    if (user.role !== "admin") {
        return (
            <div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#FFFBED]">
                <Navbar />
                <main className="flex flex-grow items-center justify-center px-6">
                    <p className="text-lg text-red-400">Admin access required.</p>
                </main>
                <Footer />
            </div>
        );
    }

    const renderPrizeEditor = (
        title: string,
        prizes: { rank: number; amount: number }[],
        setPrizes: (v: { rank: number; amount: number }[]) => void,
        total: number,
    ) => (
        <div className="rounded-xl border border-[#F1A82F]/20 bg-[#1a1a1a]/60 p-5">
            <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#F1A82F]">{title}</h3>
                <span className="rounded-full bg-[#F1A82F]/10 px-3 py-1 text-sm font-semibold text-[#F1A82F]">
                    Total: ${total.toLocaleString()}
                </span>
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {prizes.map((entry, index) => (
                    <div key={entry.rank} className="space-y-1">
                        <Label className="text-xs text-[#F1A82F]/60">
                            {entry.rank === 1 ? "🥇" : entry.rank === 2 ? "🥈" : entry.rank === 3 ? "🥉" : `#${entry.rank}`}
                        </Label>
                        <div className="relative">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-sm text-[#F1A82F]/40">$</span>
                            <Input
                                type="number"
                                min={0}
                                step={1}
                                value={entry.amount}
                                onChange={(e) => {
                                    const amount = Number(e.target.value);
                                    setPrizes(prizes.map((item, i) => i === index ? { ...item, amount } : item));
                                }}
                                className="border-[#F1A82F]/30 bg-[#0F0F0F] pl-6 text-[#FFFBED] text-sm"
                            />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );

    return (
        <div className="flex min-h-screen flex-col bg-[#0F0F0F] text-[#FFFBED]">
            <Navbar />
            <main className="mx-auto w-full max-w-4xl flex-grow px-6 py-10">
                <div className="mb-8">
                    <h1 className="text-3xl font-extrabold text-[#F1A82F]">Roobet Leaderboard Admin</h1>
                    <p className="mt-1 text-sm text-[#F1A82F]/60">Set the dates and prizes for current and previous leaderboard periods.</p>
                </div>

                <div className="space-y-6">
                    {/* Current Leaderboard */}
                    <Card className="border border-[#F1A82F]/20 bg-[#0F0F0F] shadow-lg">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-xl font-bold text-[#F1A82F]">
                                <span className="inline-flex h-3 w-3 rounded-full bg-green-400" />
                                Current Leaderboard Period
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="current-start" className="text-[#F1A82F]">Start Date</Label>
                                    <Input
                                        id="current-start"
                                        type="date"
                                        value={currentStartDate}
                                        onChange={(e) => setCurrentStartDate(e.target.value)}
                                        className="border-[#F1A82F]/30 bg-[#0F0F0F] text-[#FFFBED]"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="current-end" className="text-[#F1A82F]">End Date</Label>
                                    <Input
                                        id="current-end"
                                        type="date"
                                        value={currentEndDate}
                                        onChange={(e) => setCurrentEndDate(e.target.value)}
                                        className="border-[#F1A82F]/30 bg-[#0F0F0F] text-[#FFFBED]"
                                    />
                                </div>
                            </div>

                            {renderPrizeEditor("Current Prizes", currentPrizes, setCurrentPrizes, currentTotal)}
                        </CardContent>
                    </Card>

                    {/* Previous Leaderboard */}
                    <Card className="border border-[#F1A82F]/20 bg-[#0F0F0F] shadow-lg">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-xl font-bold text-[#F1A82F]">
                                <span className="inline-flex h-3 w-3 rounded-full bg-gray-400" />
                                Previous Leaderboard Period
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="prev-start" className="text-[#F1A82F]">Start Date</Label>
                                    <Input
                                        id="prev-start"
                                        type="date"
                                        value={prevStartDate}
                                        onChange={(e) => setPrevStartDate(e.target.value)}
                                        className="border-[#F1A82F]/30 bg-[#0F0F0F] text-[#FFFBED]"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="prev-end" className="text-[#F1A82F]">End Date</Label>
                                    <Input
                                        id="prev-end"
                                        type="date"
                                        value={prevEndDate}
                                        onChange={(e) => setPrevEndDate(e.target.value)}
                                        className="border-[#F1A82F]/30 bg-[#0F0F0F] text-[#FFFBED]"
                                    />
                                </div>
                            </div>

                            {renderPrizeEditor("Previous Prizes", previousPrizes, setPreviousPrizes, previousTotal)}
                        </CardContent>
                    </Card>

                    {/* Save Button */}
                    <div className="flex items-center gap-4 rounded-xl border border-[#F1A82F]/20 bg-[#0F0F0F] p-5">
                        <Button
                            onClick={handleSave}
                            disabled={saving}
                            className="rounded-full bg-[#F1A82F] px-8 font-semibold text-[#0F0F0F] hover:bg-[#F9B97C] disabled:opacity-50"
                        >
                            {saving ? "Saving..." : "Save All Settings"}
                        </Button>
                        {message && (
                            <p className={`text-sm ${message.ok ? "text-green-400" : "text-red-400"}`}>
                                {message.text}
                            </p>
                        )}
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
};

export default AdminLeaderboardPage;
