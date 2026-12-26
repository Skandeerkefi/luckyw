import connectDb from "../../lib/mongodb.js";
import { GWS } from "../../lib/GWS.js";
import { User } from "../../lib/User.js";
import { verifyToken, setCors } from "../../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });
  if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });

  await connectDb();

  const { id } = req.query;

  try {
    const gws = await GWS.findById(id).populate("participants");
    if (!gws || gws.participants.length === 0) {
      return res.status(400).json({ message: "No participants to draw from." });
    }

    const randomIndex = Math.floor(Math.random() * gws.participants.length);
    const winner = gws.participants[randomIndex];
    gws.winner = winner._id;
    gws.state = "complete";
    await gws.save();

    const winnerProfile = await User.findById(winner._id).select("kickUsername rainbetUsername discordUsername");

    res.json({
      message: "Winner selected",
      winner: {
        id: (winnerProfile || winner)._id,
        kickUsername: (winnerProfile || winner).kickUsername,
        rainbetUsername: (winnerProfile || winner).rainbetUsername,
        discordUsername: (winnerProfile || winner).discordUsername,
      },
      gws,
    });
  } catch (error) {
    console.error("Draw winner error:", error);
    res.status(500).json({ message: "Failed to draw winner." });
  }
}
