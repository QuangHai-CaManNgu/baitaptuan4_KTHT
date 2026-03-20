const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const Notification = require("./models/Notification");
const { requireAuth } = require("./middleware/requireAuth");
const { requireInternalToken } = require("./middleware/requireInternalToken");

const PORT = Number(process.env.PORT || 3006);
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";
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

const app = express();
app.use(express.json());
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true
  })
);

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.post(
  "/api/internal/notifications/event",
  requireInternalToken({ expectedToken: INTERNAL_TOKEN }),
  async (req, res) => {
    const { userId, type, message } = req.body || {};
    if (!userId || !type || !message) return res.status(400).json({ error: "Invalid payload" });

    const n = await Notification.create({ userId: String(userId), type: String(type), message: String(message) });
    return res.status(201).json({ notification: n });
  }
);

app.get("/api/notifications", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const userId = req.auth.userId;
  const notifications = await Notification.find({ userId }).sort({ createdAt: -1 }).limit(50);
  return res.json({ notifications });
});

async function main() {
  await connectWithRetry(MONGODB_URI);
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Notification service listening on port ${PORT}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Notification service failed to start:", err?.message || err);
  process.exit(1);
});

