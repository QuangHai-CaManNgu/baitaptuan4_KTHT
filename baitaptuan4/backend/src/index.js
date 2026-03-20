const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const MenuItem = require("./models/MenuItem");

const PORT = Number(process.env.PORT || 3001);
const MONGODB_URI = process.env.MONGODB_URI;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectWithRetry(uri, { retries = 30, intervalMs = 2000 } = {}) {
  if (!uri) throw new Error("Missing MONGODB_URI");

  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(uri, {
        dbName: undefined,
        serverSelectionTimeoutMS: 5000
      });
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

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.get("/api/menu", async (req, res) => {
  const items = await MenuItem.find({}).sort({ createdAt: -1 }).limit(50);
  res.json({ items });
});

app.get("/api/menu/:id", async (req, res) => {
  const { id } = req.params || {};
  if (!id) return res.status(400).json({ error: "Missing menu item id" });

  const item = await MenuItem.findById(id);
  if (!item) return res.status(404).json({ error: "Menu item not found" });

  res.json({ item });
});

// Simple admin-less create endpoint (for demo/scaffold).
app.post("/api/menu", async (req, res) => {
  const { name, price, description } = req.body || {};
  const item = await MenuItem.create({ name, price, description });
  res.status(201).json({ item });
});

async function main() {
  await connectWithRetry(MONGODB_URI);

  // Seed a few menu items if empty.
  const count = await MenuItem.countDocuments();
  if (count === 0) {
    await MenuItem.insertMany([
      { name: "Margherita Pizza", price: 9.99, description: "Classic cheese & tomato." },
      { name: "Spicy Chicken Wrap", price: 7.49, description: "Fiery and filling." },
      { name: "Green Salad", price: 5.99, description: "Fresh and light." }
    ]);
  }

  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Backend listening on port ${PORT}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start backend:", err?.message || err);
  process.exit(1);
});

