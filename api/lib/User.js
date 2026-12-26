import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    kickUsername: { type: String, required: true, unique: true },
    rainbetUsername: { type: String, required: true },
    discordUsername: { type: String },
    password: { type: String, required: true },
    role: { type: String, default: "user" },
  },
  { timestamps: true }
);

export const User =
  mongoose.models.User || mongoose.model("User", userSchema);
