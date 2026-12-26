import connectDb from "../../lib/mongodb.js";
import { GWS } from "../../lib/GWS.js";
import { verifyToken, setCors } from "../../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });
  if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });

  await connectDb();

  const { id } = req.query;

  try {
    const gws = await GWS.findById(id)
      .select("title participants totalParticipants")
      .populate("participants", "kickUsername rainbetUsername discordUsername");
    if (!gws) return res.status(404).json({ message: "GWS not found" });
    res.json({ gwsId: gws._id, title: gws.title, totalParticipants: gws.totalParticipants, players: gws.participants || [] });
  } catch (error) {
    console.error("getGwsPlayers error:", error);
    res.status(500).json({ message: "Failed to fetch giveaway players." });
  }
}
