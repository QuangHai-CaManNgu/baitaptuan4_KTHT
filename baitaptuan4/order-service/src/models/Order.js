const mongoose = require("mongoose");

const OrderItemSchema = new mongoose.Schema(
  {
    menuItemId: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    name: { type: String, required: true }
  },
  { _id: false }
);

const OrderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    items: { type: [OrderItemSchema], default: [] },
    deliveryAddress: { type: String, required: true, trim: true },

    paymentStatus: {
      type: String,
      default: "UNPAID",
      enum: ["UNPAID", "PENDING", "SUCCEEDED", "FAILED"]
    },
    deliveryStatus: {
      type: String,
      default: "NOT_ASSIGNED",
      enum: ["NOT_ASSIGNED", "ASSIGNED", "DELIVERED"]
    },
    status: {
      type: String,
      default: "CREATED",
      enum: ["CREATED", "PAID", "DELIVERED"]
    },
    totalAmount: { type: Number, required: true, min: 0 }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", OrderSchema, "orders");

