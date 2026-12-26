import connectDb from "../../lib/mongodb.js";
import { SlotCall } from "../../lib/SlotCall.js";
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
  const { status, x250Hit } = req.body;

  if (!["accepted", "rejected", "played"].includes(status)) {
    return res.status(400).json({ message: "Invalid status." });
  }

  try {
    const updated = await SlotCall.findByIdAndUpdate(
      id,
      { status, x250Hit: !!x250Hit },
      { new: true }
    ).populate("user", "kickUsername");
    if (!updated) return res.status(404).json({ message: "Slot call not found." });
    res.json({ message: `Slot call ${status}`, slotCall: updated });
  } catch {
    res.status(500).json({ message: "Update failed" });
  }
}
