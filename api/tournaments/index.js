import connectDb from "../lib/mongodb.js";
import { verifyToken, setCors } from "../lib/auth.js";
import { listTournaments, createTournament } from "../lib/tournamentService.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  await connectDb();

  if (req.method === "GET") {
    try { return res.json({ data: await listTournaments() }); }
    catch (e) { return res.status(500).json({ message: "Failed to fetch tournaments." }); }
  }

  if (req.method === "POST") {
    const user = verifyToken(req);
    if (!user) return res.status(401).json({ message: "Access denied." });
    if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });
    try {
      const tournament = await createTournament({ payload: req.body, adminUserId: user.id });
      return res.status(201).json({ message: "Tournament created.", tournament });
    } catch (e) { return res.status(e.statusCode || 500).json({ message: e.message || "Failed to create tournament." }); }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
