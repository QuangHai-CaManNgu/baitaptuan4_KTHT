const mongoose = require("mongoose");

const PaymentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    orderId: { type: String, required: true, index: true },
    method: { type: String, default: "card" },
    status: {
      type: String,
      default: "PENDING",
      enum: ["PENDING", "SUCCEEDED", "FAILED"]
    },
    amount: { type: Number, required: true, min: 0 }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Payment", PaymentSchema, "payments");

