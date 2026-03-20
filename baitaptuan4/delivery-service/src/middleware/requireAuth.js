const jwt = require("jsonwebtoken");

function requireAuth({ jwtSecret }) {
  return function (req, res, next) {
    const authHeader = req.headers?.authorization || "";
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match ? match[1] : null;
    if (!token) return res.status(401).json({ error: "Missing bearer token" });

    try {
      const decoded = jwt.verify(token, jwtSecret);
      req.auth = { userId: decoded.userId, role: decoded.role };
      return next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid token" });
    }
  };
}

module.exports = { requireAuth };

