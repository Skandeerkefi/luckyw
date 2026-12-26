import connectDb from "../../lib/mongodb.js";
import { GWS } from "../../lib/GWS.js";
import { verifyToken, setCors } from "../../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "PATCH") return res.status(405).json({ error: "Method not allowed" });

  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });
  if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });

  await connectDb();

  const { id } = req.query;
  const { winnerId, state } = req.body;

  try {
    const gws = await GWS.findById(id);
    if (!gws) return res.status(404).json({ message: "GWS not found" });
    if (winnerId) gws.winner = winnerId;
    if (state && ["active", "complete"].includes(state)) gws.state = state;
    await gws.save();
    res.json({ message: "GWS updated", gws });
  } catch {
    res.status(500).json({ error: "Failed to update GWS" });
  }
}
