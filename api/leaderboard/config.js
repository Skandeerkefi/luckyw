import jwt from "jsonwebtoken";
import connectDb from "../lib/mongodb.js";
import { LeaderboardConfig } from "../lib/LeaderboardConfig.js";
import {
  DEFAULT_SCHEDULE,
  normalizeSchedule,
  computeLeaderboardWindows,
} from "../lib/leaderboardSchedule.js";

const CONFIG_KEY = "roobet";

const DEFAULT_PRIZE_SPLIT = [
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

const normalizePrizeSplit = (prizeSplit) => {
  if (!Array.isArray(prizeSplit) || prizeSplit.length === 0) {
    return DEFAULT_PRIZE_SPLIT.map((entry) => ({ ...entry }));
  }
  return prizeSplit
    .map((entry, index) => ({
      rank: Number(entry?.rank ?? index + 1),
      amount: Number(entry?.amount ?? 0),
    }))
    .filter((entry) => Number.isFinite(entry.rank) && entry.rank > 0)
    .sort((a, b) => a.rank - b.rank);
};

const normalizeWindow = (windowValue) => {
  if (!windowValue?.startDate || !windowValue?.endDate) {
    throw new Error("startDate and endDate are required");
  }
  return {
    startDate: String(windowValue.startDate).slice(0, 10),
    endDate: String(windowValue.endDate).slice(0, 10),
    prizeSplit: normalizePrizeSplit(windowValue.prizeSplit),
  };
};

const mergeWindow = (existingWindow, windowValue) => {
  if (!windowValue) return existingWindow || null;
  return normalizeWindow({
    startDate: windowValue.startDate,
    endDate: windowValue.endDate,
    prizeSplit: windowValue.prizeSplit ?? existingWindow?.prizeSplit,
  });
};

const serializeConfig = (doc) => {
  const schedule = normalizeSchedule(doc?.schedule ?? DEFAULT_SCHEDULE);
  const windows = computeLeaderboardWindows(schedule, Date.now());
  const currentPrizeSplit = normalizePrizeSplit(doc?.current?.prizeSplit);
  const previousPrizeSplit = normalizePrizeSplit(
    doc?.previous?.prizeSplit ?? doc?.current?.prizeSplit
  );
  return {
    current: { ...windows.current, prizeSplit: currentPrizeSplit },
    previous: doc?.previous?.startDate
      ? { startDate: doc.previous.startDate, endDate: doc.previous.endDate, prizeSplit: previousPrizeSplit }
      : { ...windows.previous, prizeSplit: previousPrizeSplit },
    schedule: windows.schedule,
    updatedAt: doc?.updatedAt || null,
  };
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  await connectDb();

  if (req.method === "GET") {
    try {
      const doc = await LeaderboardConfig.findOne({ key: CONFIG_KEY });
      return res.json(serializeConfig(doc));
    } catch (error) {
      console.error("Failed to fetch leaderboard config:", error.message);
      return res.status(500).json({ error: "Failed to fetch leaderboard config" });
    }
  }

  if (req.method === "PUT") {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "Access denied." });

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded.role !== "admin") {
        return res.status(403).json({ message: "Admin access required." });
      }
    } catch {
      return res.status(403).json({ message: "Invalid token." });
    }

    try {
      const { current, previous, archiveCurrent, schedule } = req.body || {};

      let doc = await LeaderboardConfig.findOne({ key: CONFIG_KEY });
      if (!doc) {
        doc = new LeaderboardConfig({ key: CONFIG_KEY });
      }

      const normalizedSchedule = schedule !== undefined
        ? normalizeSchedule(schedule)
        : normalizeSchedule(doc.schedule ?? DEFAULT_SCHEDULE);

      doc.schedule = normalizedSchedule;

      if (current) {
        doc.current = normalizeWindow(current);
      }

      const normalizedPrevious = mergeWindow(
        doc.previous,
        previous || (archiveCurrent ? doc.current : undefined)
      );

      if (normalizedPrevious) {
        doc.previous = normalizedPrevious;
      }

      if (!doc.current) {
        const windows = computeLeaderboardWindows(normalizedSchedule, Date.now());
        doc.current = {
          startDate: windows.current.startDate,
          endDate: windows.current.endDate,
          prizeSplit: normalizePrizeSplit(current?.prizeSplit),
        };
      }

      await doc.save();

      return res.json({
        message: "Leaderboard config saved",
        ...serializeConfig(doc),
      });
    } catch (error) {
      console.error("Failed to save leaderboard config:", error.message);
      return res.status(400).json({ error: error.message || "Failed to save leaderboard config" });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
