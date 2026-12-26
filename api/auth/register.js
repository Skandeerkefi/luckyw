import bcrypt from "bcryptjs";
import connectDb from "../lib/mongodb.js";
import { User } from "../lib/User.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ message: "Method not allowed" });

  await connectDb();

  try {
    const { kickUsername, rainbetUsername, discordUsername, password, confirmPassword } = req.body;

    if (!kickUsername || !rainbetUsername || !discordUsername || !password || !confirmPassword) {
      return res.status(400).json({ message: "All fields are required." });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    const existing = await User.findOne({
      $or: [{ kickUsername }, { rainbetUsername }],
    });

    if (existing) {
      return res.status(400).json({ message: "Username already exists." });
    }

    const hashed = await bcrypt.hash(password, 10);

    await User.create({
      kickUsername,
      rainbetUsername,
      discordUsername,
      password: hashed,
      role: "user",
    });

    res.status(201).json({ message: "User registered." });
  } catch (error) {
    console.error("Registration error:", error.message);
    res.status(500).json({ message: "Registration failed." });
  }
}
