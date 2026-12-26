import { setCors } from "../lib/auth.js";
import { searchSlots } from "../lib/tournamentService.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  try {
    const slots = await searchSlots(req.query.q);
    return res.json({ data: slots });
  } catch (e) { return res.status(e.statusCode || 500).json({ message: e.message || "Slot search failed." }); }
}
