import axios from "axios";
import connectDb from "../lib/mongodb.js";
import { LeaderboardConfig } from "../lib/LeaderboardConfig.js";
import { DEFAULT_SCHEDULE, normalizeSchedule, computeLeaderboardWindows } from "../lib/leaderboardSchedule.js";
import { setCors } from "../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  await connectDb();

  try {
    let schedule = DEFAULT_SCHEDULE;
    try {
      const doc = await LeaderboardConfig.findOne({ key: "roobet" });
      schedule = normalizeSchedule(doc?.schedule ?? DEFAULT_SCHEDULE);
    } catch {}

    const windows = computeLeaderboardWindows(schedule, Date.now());

    const response = await axios.get(
      `${process.env.API_BASE_URL || "https://roobetconnect.com"}/affiliate/v2/stats`,
      {
        params: {
          userId: process.env.USER_ID,
          startDate: windows.current.startAt,
          endDate: windows.current.statsEndAt,
          categories: "slots,provably fair",
          sortBy: "wagered",
        },
        headers: { Authorization: `Bearer ${process.env.ROOBET_API_KEY}` },
        timeout: 10000,
      }
    );

    const sorted = response.data
      .map((e) => ({ uid: String(e?.uid || ""), rawUsername: String(e?.username || ""), username: String(e?.username || ""), wagered: Number(e.wagered || 0), effectiveWager: Number(e.wagered || 0) }))
      .sort((a, b) => b.effectiveWager - a.effectiveWager);

    res.json({ periodType: "bi-weekly", startDate: windows.current.startAt, endDate: windows.current.statsEndAt, count: sorted.length, data: sorted });
  } catch (error) {
    console.error("wager-debug error:", error.message);
    res.status(500).json({ message: "Failed to fetch wager debug list." });
  }
}
