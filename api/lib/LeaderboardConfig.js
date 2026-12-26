import mongoose from "mongoose";

const prizeSplitSchema = new mongoose.Schema(
  {
    rank: { type: Number, required: true },
    amount: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const leaderboardWindowSchema = new mongoose.Schema(
  {
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    prizeSplit: { type: [prizeSplitSchema], default: [] },
  },
  { _id: false }
);

const scheduleSchema = new mongoose.Schema(
  {
    resetTime: { type: String, default: "00:00:00" },
    timezone: { type: String, default: "UTC" },
    cooldownHours: { type: Number, default: 24 },
    cycleDays: { type: Number, default: 15 },
    anchorDate: { type: String, default: "2026-10-08" },
    startDate: { type: String, default: "" },
    endDate: { type: String, default: "" },
  },
  { _id: false }
);

const leaderboardConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "roobet" },
    current: { type: leaderboardWindowSchema, default: null },
    previous: { type: leaderboardWindowSchema, default: null },
    schedule: { type: scheduleSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export const LeaderboardConfig =
  mongoose.models.LeaderboardConfig ||
  mongoose.model("LeaderboardConfig", leaderboardConfigSchema);
