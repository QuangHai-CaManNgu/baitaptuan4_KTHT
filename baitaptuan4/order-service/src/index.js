const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const { requireAuth } = require("./middleware/requireAuth");
const { requireInternalToken } = require("./middleware/requireInternalToken");

const Order = require("./models/Order");

const PORT = Number(process.env.PORT || 3003);
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";
const CATALOG_BASE_URL = process.env.CATALOG_BASE_URL || "http://catalog:3002";
const NOTIFICATIONS_BASE_URL = process.env.NOTIFICATIONS_BASE_URL || "http://notifications:3006";
const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN || "internal-dev-token";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectWithRetry(uri, { retries = 30, intervalMs = 2000 } = {}) {
  if (!uri) throw new Error("Missing MONGODB_URI");

  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      return;
    } catch (err) {
      lastErr = err;
      await sleep(intervalMs);
    }
  }
  throw lastErr;
}

async function notify({ userId, type, message }) {
  await fetch(`${NOTIFICATIONS_BASE_URL}/api/internal/notifications/event`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-token": INTERNAL_TOKEN
    },
    body: JSON.stringify({ userId, type, message })
  }).catch(() => null);
}

async function lookupMenuItem(menuItemId) {
  const res = await fetch(`${CATALOG_BASE_URL}/api/menu/${menuItemId}`);
  if (!res.ok) throw new Error(`Menu item lookup failed: ${res.status}`);
  const json = await res.json();
  return json.item;
}

function deriveStatus({ paymentStatus, deliveryStatus }) {
  if (deliveryStatus === "DELIVERED") return "DELIVERED";
  if (paymentStatus === "SUCCEEDED") return "PAID";
  return "CREATED";
}

const app = express();
app.use(express.json());
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true
  })
);

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.post("/api/orders", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const { items, deliveryAddress } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: "Missing items" });
  if (!deliveryAddress) return res.status(400).json({ error: "Missing deliveryAddress" });

  const userId = req.auth.userId;

  // Resolve item price/name from catalog to prevent tampering.
  const resolvedItems = [];
  for (const it of items) {
    const { menuItemId, quantity } = it || {};
    if (!menuItemId) return res.status(400).json({ error: "Missing menuItemId" });
    const q = Number(quantity);
    if (!Number.isFinite(q) || q < 1) return res.status(400).json({ error: "Invalid quantity" });

    const menuItem = await lookupMenuItem(menuItemId);
    resolvedItems.push({
      menuItemId: String(menuItem._id),
      quantity: q,
      unitPrice: Number(menuItem.price),
      name: menuItem.name
    });
  }

  const totalAmount = resolvedItems.reduce((sum, x) => sum + x.unitPrice * x.quantity, 0);

  const order = await Order.create({
    userId,
    items: resolvedItems,
    deliveryAddress: String(deliveryAddress),
    paymentStatus: "UNPAID",
    deliveryStatus: "NOT_ASSIGNED",
    status: "CREATED",
    totalAmount
  });

  await notify({
    userId,
    type: "order.created",
    message: `Order ${order._id} created. Total: $${order.totalAmount.toFixed(2)}`
  });

  return res.status(201).json({ order });
});

app.get("/api/orders", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const userId = req.auth.userId;
  const orders = await Order.find({ userId }).sort({ createdAt: -1 }).limit(50);
  return res.json({ orders });
});

app.get("/api/orders/:id", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const userId = req.auth.userId;
  const { id } = req.params || {};
  const order = await Order.findOne({ _id: id, userId });
  if (!order) return res.status(404).json({ error: "Order not found" });
  return res.json({ order });
});

app.get(
  "/api/internal/orders/:id",
  requireInternalToken({ expectedToken: INTERNAL_TOKEN }),
  async (req, res) => {
    const { id } = req.params || {};
    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: "Order not found" });
    return res.json({ order });
  }
);

app.patch(
  "/api/internal/orders/:id",
  requireInternalToken({ expectedToken: INTERNAL_TOKEN }),
  async (req, res) => {
    const { id } = req.params || {};
    const { paymentStatus, deliveryStatus } = req.body || {};

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ error: "Order not found" });

    if (paymentStatus) order.paymentStatus = paymentStatus;
    if (deliveryStatus) order.deliveryStatus = deliveryStatus;

    order.status = deriveStatus({
      paymentStatus: order.paymentStatus,
      deliveryStatus: order.deliveryStatus
    });

    await order.save();
    return res.json({ order });
  }
);

async function main() {
  await connectWithRetry(MONGODB_URI);

  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Order service listening on port ${PORT}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Order service failed to start:", err?.message || err);
  process.exit(1);
});

