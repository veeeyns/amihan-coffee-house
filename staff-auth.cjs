const { createHash, randomBytes, timingSafeEqual } = require("node:crypto");

function staffAuth(password, secure) {
  const cookieName = secure ? "__Host-amihan-staff" : "amihan-staff";
  const duration = 2 * 60 * 60;
  const attempts = [];
  const sessions = new Map();
  const digest = value => createHash("sha256").update(value).digest();
  const expected = password ? digest(password) : null;
  const sessionId = req => (req.headers.cookie ?? "").split(";")
    .map(entry => entry.trim())
    .find(entry => entry.startsWith(cookieName + "="))?.slice(cookieName.length + 1);

  function setCookie(res, value, age) {
    res.setHeader("Set-Cookie", cookieName + "=" + value + "; Path=/; Max-Age=" + age +
      "; HttpOnly; SameSite=Strict" + (secure ? "; Secure" : ""));
  }

  return {
    allowed(req) {
      return !expected || (sessions.get(sessionId(req)) ?? 0) > Date.now();
    },
    login(req, res, supplied) {
      if (!expected) return 200;
      const now = Date.now();
      while (attempts.length && attempts[0] < now - 5 * 60_000) attempts.shift();
      if (attempts.length >= 20) return 429;
      if (typeof supplied !== "string" || !timingSafeEqual(digest(supplied), expected)) {
        attempts.push(now);
        return 401;
      }
      for (const [id, expires] of sessions) if (expires <= now) sessions.delete(id);
      sessions.delete(sessionId(req));
      const id = randomBytes(32).toString("hex");
      sessions.set(id, now + duration * 1000);
      setCookie(res, id, duration);
      return 200;
    },
    logout(req, res) {
      sessions.delete(sessionId(req));
      setCookie(res, "", 0);
    }
  };
}
module.exports = staffAuth;
