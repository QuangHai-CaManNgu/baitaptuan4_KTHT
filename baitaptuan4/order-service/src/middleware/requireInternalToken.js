function requireInternalToken({ internalTokenHeader = "x-internal-token", expectedToken }) {
  return function (req, res, next) {
    const token = req.headers[internalTokenHeader];
    if (!token || token !== expectedToken) {
      return res.status(403).json({ error: "Forbidden" });
    }
    return next();
  };
}

module.exports = { requireInternalToken };

