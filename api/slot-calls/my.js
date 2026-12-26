import connectDb from "../lib/mongodb.js";
import { SlotCall } from "../lib/SlotCall.js";
import { verifyToken, setCors } from "../lib/auth.js";

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const user = verifyToken(req);
  if (!user) return res.status(401).json({ message: "Access denied." });

  await connectDb();

  try {
    const calls = await SlotCall.find({ user: user.id }).sort({ createdAt: -1 });
    res.json(calls);
  } catch {
    res.status(500).json({ error: "Fetch failed" });
  }
}
