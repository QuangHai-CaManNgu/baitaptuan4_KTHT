const express = require("express");
const cors = require("cors");
require("dotenv").config();

const PORT = Number(process.env.PORT || 3001);
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";
const CATALOG_BASE_URL = process.env.CATALOG_BASE_URL || "http://catalog:3002";
const AUTH_BASE_URL = process.env.AUTH_BASE_URL || "http://auth:3007";
const ORDERS_BASE_URL = process.env.ORDERS_BASE_URL || "http://orders:3003";
const PAYMENTS_BASE_URL = process.env.PAYMENTS_BASE_URL || "http://payments:3004";
const DELIVERIES_BASE_URL = process.env.DELIVERIES_BASE_URL || "http://deliveries:3005";
const NOTIFICATIONS_BASE_URL = process.env.NOTIFICATIONS_BASE_URL || "http://notifications:3006";

const app = express();
app.use(express.json());
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true
  })
);

function sanitizeHeaders(inHeaders) {
  const out = { ...inHeaders };
  delete out.host;
  delete out.connection;
  delete out["content-length"];
  return out;
}

function createProxy(baseUrl) {
  return async function (req, res) {
    const targetUrl = `${baseUrl}${req.originalUrl}`;

    const headers = sanitizeHeaders(req.headers);
    const hasBody = req.body !== undefined && req.body !== null && req.method !== "GET" && req.method !== "HEAD";

    let body;
    if (hasBody) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(req.body);
    } else {
      delete headers["content-type"];
      body = undefined;
    }

    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body
    });

    const contentType = upstreamRes.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const json = await upstreamRes.json().catch(() => ({}));
      return res.status(upstreamRes.status).json(json);
    }

    const text = await upstreamRes.text().catch(() => "");
    return res.status(upstreamRes.status).send(text);
  };
}

app.get("/api/health", async (req, res) => {
  try {
    const [authHealth, catalogHealth, ordersHealth, paymentsHealth, deliveriesHealth, notificationsHealth] =
      await Promise.allSettled([
        fetch(`${AUTH_BASE_URL}/api/health`).then((r) => r.json()),
        fetch(`${CATALOG_BASE_URL}/api/health`).then((r) => r.json()),
        fetch(`${ORDERS_BASE_URL}/api/health`).then((r) => r.json()),
        fetch(`${PAYMENTS_BASE_URL}/api/health`).then((r) => r.json()),
        fetch(`${DELIVERIES_BASE_URL}/api/health`).then((r) => r.json()),
        fetch(`${NOTIFICATIONS_BASE_URL}/api/health`).then((r) => r.json())
      ]);

    const allOk =
      authHealth.status === "fulfilled" &&
      catalogHealth.status === "fulfilled" &&
      ordersHealth.status === "fulfilled" &&
      paymentsHealth.status === "fulfilled" &&
      deliveriesHealth.status === "fulfilled" &&
      notificationsHealth.status === "fulfilled";

    return res.status(allOk ? 200 : 503).json({
      ok: allOk,
      services: {
        auth: authHealth.status === "fulfilled" ? authHealth.value : null,
        catalog: catalogHealth.status === "fulfilled" ? catalogHealth.value : null,
        orders: ordersHealth.status === "fulfilled" ? ordersHealth.value : null,
        payments: paymentsHealth.status === "fulfilled" ? paymentsHealth.value : null,
        deliveries: deliveriesHealth.status === "fulfilled" ? deliveriesHealth.value : null,
        notifications: notificationsHealth.status === "fulfilled" ? notificationsHealth.value : null
      }
    });
  } catch (err) {
    return res.status(503).json({ ok: false, error: err?.message || "Gateway health failed" });
  }
});

app.use("/api/auth", createProxy(AUTH_BASE_URL));
app.use("/api/orders", createProxy(ORDERS_BASE_URL));
app.use("/api/payments", createProxy(PAYMENTS_BASE_URL));
app.use("/api/deliveries", createProxy(DELIVERIES_BASE_URL));
app.use("/api/notifications", createProxy(NOTIFICATIONS_BASE_URL));
app.use("/api/menu", createProxy(CATALOG_BASE_URL));

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Gateway listening on port ${PORT}`);
});

