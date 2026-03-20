const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const { requireAuth } = require("./middleware/requireAuth");
const Delivery = require("./models/Delivery");

const PORT = Number(process.env.PORT || 3005);
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";
const ORDERS_BASE_URL = process.env.ORDERS_BASE_URL || "http://orders:3003";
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

async function fetchInternalOrder(orderId) {
  const res = await fetch(`${ORDERS_BASE_URL}/api/internal/orders/${orderId}`, {
    headers: { "x-internal-token": INTERNAL_TOKEN }
  });
  if (!res.ok) throw new Error(`Order fetch failed: ${res.status}`);
  const json = await res.json();
  return json.order;
}

async function patchInternalOrder(orderId, { deliveryStatus }) {
  const res = await fetch(`${ORDERS_BASE_URL}/api/internal/orders/${orderId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "x-internal-token": INTERNAL_TOKEN
    },
    body: JSON.stringify({ deliveryStatus })
  });
  if (!res.ok) throw new Error(`Order patch failed: ${res.status}`);
  const json = await res.json();
  return json.order;
}

const app = express();
app.use(express.json());
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true
  })
);

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.post("/api/deliveries", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const { orderId } = req.body || {};
  if (!orderId) return res.status(400).json({ error: "Missing orderId" });

  const userId = req.auth.userId;

  try {
    const order = await fetchInternalOrder(orderId);
    if (String(order.userId) !== String(userId)) return res.status(403).json({ error: "Forbidden" });

    const delivery = await Delivery.create({
      userId,
      orderId: String(order._id),
      courierName: "Courier A",
      status: "ASSIGNED",
      events: [{ type: "assigned", at: new Date() }]
    });

    await notify({
      userId,
      type: "delivery.assigned",
      message: `Order ${order._id} is assigned to a courier.`
    });

    // Simulate delivery completion.
    setTimeout(async () => {
      try {
        await delivery.updateOne({
          status: "DELIVERED",
          $push: { events: { type: "delivered", at: new Date() } }
        });

        await patchInternalOrder(String(order._id), { deliveryStatus: "DELIVERED" });

        await notify({
          userId,
          type: "delivery.delivered",
          message: `Order ${order._id} delivered. Enjoy your meal!`
        });
      } catch {
        // Ignore simulation failures.
      }
    }, Number(process.env.DELIVERY_SIM_MS || 5000));

    return res.status(201).json({ delivery });
  } catch (err) {
    return res.status(400).json({ error: err?.message || "Delivery failed" });
  }
});

app.get("/api/deliveries", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const userId = req.auth.userId;
  const deliveries = await Delivery.find({ userId }).sort({ createdAt: -1 }).limit(50);
  return res.json({ deliveries });
});

async function main() {
  await connectWithRetry(MONGODB_URI);
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Delivery service listening on port ${PORT}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Delivery service failed to start:", err?.message || err);
  process.exit(1);
});

