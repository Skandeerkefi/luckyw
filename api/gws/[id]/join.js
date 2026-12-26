import axios from "axios";
import connectDb from "../../lib/mongodb.js";
import { GWS } from "../../lib/GWS.js";
import { User } from "../../lib/User.js";
import { verifyToken, setCors } from "../../lib/auth.js";

async function fetchRoobetStats(startDate, endDate) {
  const response = await axios.get(
    `${process.env.API_BASE_URL || "https://roobetconnect.com"}/affiliate/v2/stats`,
    {
      params: {
        userId: process.env.USER_ID,
        startDate,
        endDate,
        categories: "slots,provably fair",
        sortBy: "wagered",
      },
      headers: { Authorization: `Bearer ${process.env.ROOBET_API_KEY}` },
      timeout: 10000,
    }
  );
  return response.data;
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const decoded = verifyToken(req);
  if (!decoded) return res.status(401).json({ message: "Access denied." });

  await connectDb();

  try {
    const user = await User.findById(decoded.id);
    if (!user || !user.rainbetUsername) {
      return res.status(400).json({ message: "Roobet username is required to join giveaways." });
    }

    const { id } = req.query;
    const gws = await GWS.findById(id);
    if (!gws) return res.status(404).json({ message: "GWS not found" });

    if (gws.entryRequirement === "leaderboard_wager") {
      const minWager = Number(gws.requiredWagerAmount || 0);
      try {
        const leaderboard = await fetchRoobetStats();
        const userName = String(user.rainbetUsername || "").toLowerCase();
        const isEligible = leaderboard.some((entry) => {
          const entryName = String(entry.username || "").toLowerCase();
          return entryName === userName && Number(entry.wagered || 0) >= minWager;
        });
        if (!isEligible) {
          return res.status(403).json({
            message: `This giveaway requires at least ${minWager} wager on the current Roobet leaderboard.`,
          });
        }
      } catch {
        return res.status(403).json({
          message: `This giveaway requires at least ${minWager} wager on the bi-weekly leaderboard.`,
        });
      }
    }

    const updated = await GWS.findOneAndUpdate(
      { _id: gws._id, participants: { $ne: decoded.id } },
      { $addToSet: { participants: decoded.id }, $inc: { totalParticipants: 1, totalEntries: 1 } },
      { new: true }
    ).populate("participants", "kickUsername");

    if (!updated) return res.status(400).json({ message: "Already joined" });
    res.json({ message: "Joined GWS", gws: updated });
  } catch (error) {
    console.error("GWS join failed:", error);
    res.status(500).json({ message: "Join failed" });
  }
}
