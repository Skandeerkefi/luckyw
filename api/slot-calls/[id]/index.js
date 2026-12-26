import connectDb from "../../lib/mongodb.js";
import { SlotCall } from "../../lib/SlotCall.js";
import { verifyToken, setCors } from "../../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "DELETE") return res.status(405).json({ error: "Method not allowed" });

  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });
  if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });

  await connectDb();

  const { id } = req.query;

  try {
    const deleted = await SlotCall.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ message: "Slot call not found" });
    res.json({ message: "Slot call deleted successfully" });
  } catch {
    res.status(500).json({ message: "Server error while deleting slot call" });
  }
}
