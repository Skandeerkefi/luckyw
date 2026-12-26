import connectDb from "../../lib/mongodb.js";
import { verifyToken, setCors } from "../../lib/auth.js";
import { getTournamentById, deleteTournament } from "../../lib/tournamentService.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  await connectDb();
  const { id } = req.query;

  if (req.method === "GET") {
    try { return res.json(await getTournamentById(id)); }
    catch (e) { return res.status(e.statusCode || 500).json({ message: e.message || "Failed to fetch tournament." }); }
  }

  if (req.method === "DELETE") {
    const user = verifyToken(req);
    if (!user) return res.status(401).json({ message: "Access denied." });
    if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });
    try { await deleteTournament(id); return res.json({ message: "Tournament deleted." }); }
    catch (e) { return res.status(e.statusCode || 500).json({ message: e.message || "Failed to delete tournament." }); }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
