import connectDb from "../lib/mongodb.js";
import { SlotCall } from "../lib/SlotCall.js";
import { verifyToken, setCors } from "../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();

  await connectDb();

  const user = verifyToken(req);

  if (req.method === "POST") {
    if (!user) return res.status(401).json({ message: "Access denied." });
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: "Slot name is required." });
    try {
      const slotCall = new SlotCall({ user: user.id, name });
      await slotCall.save();
      return res.status(201).json({ message: "Slot call submitted", slotCall });
    } catch {
      return res.status(500).json({ error: "Slot call failed" });
    }
  }

  if (req.method === "GET") {
    if (!user) return res.status(401).json({ message: "Access denied." });
    if (user.role !== "admin") return res.status(403).json({ message: "Admin access required." });
    try {
      const calls = await SlotCall.find().populate("user", "kickUsername").sort({ createdAt: -1 });
      return res.json(calls);
    } catch {
      return res.status(500).json({ error: "Fetch failed" });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
