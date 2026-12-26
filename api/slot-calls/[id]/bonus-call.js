import connectDb from "../../lib/mongodb.js";
import { SlotCall } from "../../lib/SlotCall.js";
import { verifyToken, setCors } from "../../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });

  await connectDb();

  const { id } = req.query;
  const { name } = req.body;

  if (!name) return res.status(400).json({ message: "Bonus slot name required." });

  try {
    const slotCall = await SlotCall.findById(id);
    if (!slotCall) return res.status(404).json({ message: "Slot call not found." });
    if (!slotCall.x250Hit) return res.status(403).json({ message: "User is not eligible for a bonus call." });
    if (slotCall.bonusCall) return res.status(409).json({ message: "Bonus call already submitted for this slot." });

    slotCall.bonusCall = { name };
    await slotCall.save();
    res.json({ message: "Bonus call added.", slotCall });
  } catch {
    res.status(500).json({ message: "Failed to add bonus call." });
  }
}
