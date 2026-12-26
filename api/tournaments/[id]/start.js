import connectDb from "../../lib/mongodb.js";
import { verifyToken, setCors } from "../../lib/auth.js";
import { startTournament } from "../../lib/tournamentService.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "PATCH") return res.status(405).json({ error: "Method not allowed" });
  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });
  if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });
  await connectDb();
  try {
    const tournament = await startTournament(req.query.id);
    return res.json({ message: "Tournament started.", tournament });
  } catch (e) { return res.status(e.statusCode || 500).json({ message: e.message || "Failed to start tournament." }); }
}
