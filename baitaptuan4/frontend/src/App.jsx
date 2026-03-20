import { useEffect, useMemo, useRef, useState } from "react";

function ApiStatus({ ok, error }) {
  if (ok) return <div style={{ color: "green" }}>API reachable</div>;
  if (error) return <div style={{ color: "crimson" }}>{error}</div>;
  return <div>Checking API...</div>;
}

export default function App() {
  const apiBase = import.meta.env.VITE_API_URL;
  const tokenKey = "food_delivery_token";

  const [apiOk, setApiOk] = useState(false);
  const [apiError, setApiError] = useState(null);
  const apiOkRef = useRef(false);

  const [menu, setMenu] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(tokenKey);
    } catch {
      return null;
    }
  });

  const isLoggedIn = !!token;

  const [authError, setAuthError] = useState(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [registerName, setRegisterName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerRole, setRegisterRole] = useState("customer");

  const [cart, setCart] = useState({});
  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity: Number(quantity) }))
      .filter((x) => x.quantity > 0);
  }, [cart]);

  const [deliveryAddress, setDeliveryAddress] = useState("221B Baker Street");
  const [actionError, setActionError] = useState(null);
  const [placing, setPlacing] = useState(false);

  async function api(path, { method = "GET", body } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${apiBase}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error || json?.message || `Request failed: ${res.status}`;
      throw new Error(msg);
    }
    return json;
  }

  function persistToken(next) {
    setToken(next);
    try {
      if (next) localStorage.setItem(tokenKey, next);
      else localStorage.removeItem(tokenKey);
    } catch {
      // ignore
    }
  }

  async function loadMenu() {
    const menuJson = await api("/api/menu", { method: "GET" });
    setMenu(menuJson.items || []);
  }

  async function loadOrdersAndNotifications() {
    if (!token) return;
    try {
      const o = await api("/api/orders", { method: "GET" });
      setOrders(o.orders || []);
    } catch {
      setOrders([]);
    }
    try {
      const n = await api("/api/notifications", { method: "GET" });
      setNotifications(n.notifications || []);
    } catch {
      setNotifications([]);
    }
  }

  useEffect(() => {
    apiOkRef.current = apiOk;
  }, [apiOk]);

  useEffect(() => {
    let cancelled = false;

    async function tick() {
      try {
        setApiError(null);
        const healthRes = await fetch(`${apiBase}/api/health`);
        if (!healthRes.ok) throw new Error(`Health status: ${healthRes.status}`);
        const healthJson = await healthRes.json();
        if (!healthJson?.ok) throw new Error("One or more services are unhealthy");
        if (cancelled) return;
        setApiOk(true);
        await loadMenu();
      } catch (err) {
        if (cancelled) return;
        setApiOk(false);
        setApiError(err?.message || "Unknown error");
      }
    }

    tick();
    const id = setInterval(() => {
      if (!apiOkRef.current) tick();
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase]);

  useEffect(() => {
    loadOrdersAndNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Login failed");
      persistToken(json.token);
    } catch (err) {
      setAuthError(err?.message || "Login error");
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch(`${apiBase}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: registerName,
          email: registerEmail,
          password: registerPassword,
          role: registerRole
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Register failed");
      persistToken(json?.token || null);

      // Auto-login (demo simplification).
      const loginRes = await fetch(`${apiBase}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: registerEmail, password: registerPassword })
      });
      const loginJson = await loginRes.json().catch(() => ({}));
      if (!loginRes.ok) throw new Error(loginJson?.error || "Auto-login failed");
      persistToken(loginJson.token);
    } catch (err) {
      setAuthError(err?.message || "Register error");
    }
  }

  function setQty(menuItemId, nextQty) {
    setCart((prev) => ({ ...prev, [menuItemId]: Math.max(0, Number(nextQty)) }));
  }

  async function placeOrderFlow() {
    setActionError(null);
    if (!token) return setActionError("Please login first.");
    if (cartItems.length === 0) return setActionError("Cart is empty.");
    if (!deliveryAddress) return setActionError("Missing delivery address.");

    setPlacing(true);
    try {
      const create = await api("/api/orders", {
        method: "POST",
        body: { items: cartItems, deliveryAddress }
      });
      const orderId = create?.order?._id || create?.order?.id;

      await api("/api/payments", {
        method: "POST",
        body: { orderId, method: "card" }
      });

      await api("/api/deliveries", {
        method: "POST",
        body: { orderId }
      });

      setCart({});
      await loadOrdersAndNotifications();
      setTimeout(() => {
        loadOrdersAndNotifications();
      }, 6500);
    } catch (err) {
      setActionError(err?.message || "Failed to place order");
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div style={{ fontFamily: "Arial, sans-serif", padding: 16 }}>
      <h1>Online Food Delivery</h1>
      <ApiStatus ok={apiOk} error={apiError} />

      <hr />

      <h2>Auth</h2>
      {isLoggedIn ? (
        <div>
          <div style={{ color: "green" }}>Logged in</div>
          <button
            onClick={() => persistToken(null)}
            style={{ marginTop: 8, cursor: "pointer" }}
          >
            Logout
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <form onSubmit={handleLogin} style={{ border: "1px solid #ddd", padding: 12, minWidth: 260 }}>
            <h3>Login</h3>
            {authError ? <div style={{ color: "crimson" }}>{authError}</div> : null}
            <label>
              Email
              <input value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />
            </label>
            <br />
            <label>
              Password
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
              />
            </label>
            <br />
            <button type="submit" style={{ marginTop: 8, cursor: "pointer" }}>
              Login
            </button>
          </form>

          <form onSubmit={handleRegister} style={{ border: "1px solid #ddd", padding: 12, minWidth: 300 }}>
            <h3>Register</h3>
            <label>
              Name
              <input value={registerName} onChange={(e) => setRegisterName(e.target.value)} />
            </label>
            <br />
            <label>
              Email
              <input value={registerEmail} onChange={(e) => setRegisterEmail(e.target.value)} />
            </label>
            <br />
            <label>
              Password
              <input
                type="password"
                value={registerPassword}
                onChange={(e) => setRegisterPassword(e.target.value)}
              />
            </label>
            <br />
            <label>
              Role
              <select value={registerRole} onChange={(e) => setRegisterRole(e.target.value)}>
                <option value="customer">customer</option>
                <option value="courier">courier</option>
                <option value="restaurant">restaurant</option>
                <option value="admin">admin</option>
              </select>
            </label>
            <br />
            <button type="submit" style={{ marginTop: 8, cursor: "pointer" }}>
              Register
            </button>
          </form>
        </div>
      )}

      <hr />

      <h2>Menu</h2>
      <ul style={{ paddingLeft: 18 }}>
        {menu.map((item) => {
          const qty = cart[item._id] ? Number(cart[item._id]) : 0;
          return (
            <li key={item._id} style={{ marginBottom: 10 }}>
              <b>{item.name}</b> - ${item.price}
              {item.description ? <div style={{ opacity: 0.8 }}>{item.description}</div> : null}
              <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
                <button type="button" onClick={() => setQty(item._id, qty - 1)} style={{ cursor: "pointer" }}>
                  -
                </button>
                <div style={{ width: 32, textAlign: "center" }}>{qty}</div>
                <button type="button" onClick={() => setQty(item._id, qty + 1)} style={{ cursor: "pointer" }}>
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <hr />

      <h2>Create Order</h2>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 320px" }}>
          <label>
            Delivery address
            <input
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              style={{ width: "100%" }}
            />
          </label>
          <div style={{ marginTop: 10 }}>
            Cart items: {cartItems.reduce((s, x) => s + x.quantity, 0)}
          </div>
          {actionError ? <div style={{ color: "crimson", marginTop: 8 }}>{actionError}</div> : null}
          <button
            onClick={placeOrderFlow}
            disabled={placing}
            style={{ marginTop: 10, cursor: placing ? "not-allowed" : "pointer" }}
          >
            {placing ? "Placing..." : "Place order (payment + delivery)"}
          </button>
        </div>
      </div>

      <hr />

      <h2>Your Orders</h2>
      <ul style={{ paddingLeft: 18 }}>
        {orders.map((o) => (
          <li key={o._id} style={{ marginBottom: 10 }}>
            <b>{o.status}</b> (payment: {o.paymentStatus}, delivery: {o.deliveryStatus})
            <div style={{ opacity: 0.8 }}>Total: ${Number(o.totalAmount).toFixed(2)}</div>
            <div style={{ opacity: 0.8 }}>{o.deliveryAddress}</div>
          </li>
        ))}
      </ul>

      <hr />

      <h2>Notifications</h2>
      <ul style={{ paddingLeft: 18 }}>
        {notifications.map((n) => (
          <li key={n._id} style={{ marginBottom: 10 }}>
            <b>{n.type}</b>
            <div style={{ opacity: 0.8 }}>{n.message}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

