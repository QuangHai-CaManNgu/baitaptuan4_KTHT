const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("./models/User");
const { requireAuth } = require("./middleware/requireAuth");

const PORT = Number(process.env.PORT || 3007);
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";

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

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.post("/api/auth/register", async (req, res) => {
  const { email, password, name, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Missing email or password" });

  const passwordHash = await bcrypt.hash(String(password), 10);

  try {
    const user = await User.create({
      email: String(email),
      passwordHash,
      name: name ? String(name) : "",
      role: role ? String(role) : "customer"
    });

    return res.status(201).json({
      user: { id: user._id, email: user.email, name: user.name, role: user.role }
    });
  } catch (err) {
    // Unique constraint (duplicate email) or validation.
    return res.status(400).json({ error: err?.message || "Failed to register" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Missing email or password" });

  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const ok = await bcrypt.compare(String(password), user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  const token = jwt.sign(
    { userId: String(user._id), role: user.role },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

  return res.json({
    token,
    user: { id: user._id, email: user.email, name: user.name, role: user.role }
  });
});

app.get("/api/auth/me", requireAuth({ jwtSecret: JWT_SECRET }), async (req, res) => {
  const user = await User.findById(req.auth.userId);
  if (!user) return res.status(404).json({ error: "User not found" });
  return res.json({ user: { id: user._id, email: user.email, name: user.name, role: user.role } });
});

async function main() {
  await connectWithRetry(MONGODB_URI);
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Auth service listening on port ${PORT}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Auth service failed to start:", err?.message || err);
  process.exit(1);
});

