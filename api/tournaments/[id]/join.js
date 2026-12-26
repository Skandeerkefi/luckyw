import connectDb from "../../lib/mongodb.js";
import { verifyToken, setCors } from "../../lib/auth.js";
import { joinTournament } from "../../lib/tournamentService.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });
  await connectDb();
  try {
    const result = await joinTournament({ tournamentId: req.query.id, userId: user.id, userRole: user.role, payload: req.body });
    return res.json({ message: "Joined tournament.", ...result });
  } catch (e) { return res.status(e.statusCode || 500).json({ message: e.message || "Failed to join tournament." }); }
}
