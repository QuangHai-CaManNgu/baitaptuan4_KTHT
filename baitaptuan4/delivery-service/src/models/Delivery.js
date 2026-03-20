const mongoose = require("mongoose");

const DeliveryEventSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const DeliverySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    orderId: { type: String, required: true, index: true },
    courierName: { type: String, default: "Courier" },
    status: {
      type: String,
      default: "ASSIGNED",
      enum: ["ASSIGNED", "DELIVERED"]
    },
    events: { type: [DeliveryEventSchema], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Delivery", DeliverySchema, "deliveries");

