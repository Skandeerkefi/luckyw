import mongoose from "mongoose";

const bonusCallSchema = new mongoose.Schema({
  name: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const slotCallSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true },
  status: {
    type: String,
    enum: ["pending", "accepted", "rejected", "played"],
    default: "pending",
  },
  x250Hit: { type: Boolean, default: false },
  bonusCall: bonusCallSchema,
  createdAt: { type: Date, default: Date.now },
});

export const SlotCall =
  mongoose.models.SlotCall || mongoose.model("SlotCall", slotCallSchema);
