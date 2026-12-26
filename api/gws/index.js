import connectDb from "../lib/mongodb.js";
import { GWS } from "../lib/GWS.js";
import { verifyToken, setCors } from "../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();

  await connectDb();

  if (req.method === "GET") {
    try {
      const giveaways = await GWS.find()
        .populate("winner", "kickUsername rainbetUsername discordUsername")
        .populate("participants", "kickUsername rainbetUsername discordUsername");

      const normalized = giveaways.map((doc) => {
        const item = doc.toObject();
        const winnerObj = item.winner && typeof item.winner === "object" ? item.winner : null;
        const winnerId = winnerObj?._id ? String(winnerObj._id) : null;
        if (!winnerObj || !winnerId) return item;
        const hasFullWinnerDetails = Boolean(winnerObj.rainbetUsername) && Boolean(winnerObj.discordUsername);
        if (hasFullWinnerDetails) return item;
        const fallback = Array.isArray(item.participants)
          ? item.participants.find((p) => String(p?._id) === winnerId)
          : null;
        if (fallback) {
          item.winner = {
            _id: winnerObj._id,
            kickUsername: winnerObj.kickUsername || fallback.kickUsername,
            rainbetUsername: winnerObj.rainbetUsername || fallback.rainbetUsername,
            discordUsername: winnerObj.discordUsername || fallback.discordUsername,
          };
        }
        return item;
      });

      return res.json(normalized);
    } catch (err) {
      console.error("getAllGWS error:", err);
      return res.status(500).json({ message: "Failed to fetch giveaways." });
    }
  }

  if (req.method === "POST") {
    const user = verifyToken(req);
    if (!user) return res.status(401).json({ message: "Access denied." });
    if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });

    const { title, endTime, entryRequirement, requiredWagerAmount } = req.body;
    const requirement = entryRequirement === "no_wager_requirement" ? "no_wager_requirement" : "leaderboard_wager";
    const parsedWager = Number(requiredWagerAmount);
    const effectiveWager = requirement === "leaderboard_wager"
      ? (Number.isFinite(parsedWager) && parsedWager > 0 ? parsedWager : 1)
      : 0;

    try {
      const gws = new GWS({ title, endTime, entryRequirement: requirement, requiredWagerAmount: effectiveWager, state: "active" });
      await gws.save();
      return res.status(201).json({ message: "GWS created", gws });
    } catch {
      return res.status(500).json({ error: "Create GWS failed" });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
