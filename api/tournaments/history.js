import connectDb from "../lib/mongodb.js";
import { setCors } from "../lib/auth.js";
import { listTournamentHistory } from "../lib/tournamentService.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  await connectDb();
  try { return res.json({ data: await listTournamentHistory() }); }
  catch { return res.status(500).json({ message: "Failed to fetch tournament history." }); }
}
