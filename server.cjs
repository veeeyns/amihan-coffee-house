const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { createFileStore, createPostgresStore } = require("./order-store.cjs");
const staffAuth = require("./staff-auth.cjs");

const port = Number(process.env.PORT || 4173);
const external = process.env.RENDER_EXTERNAL_URL;
const hosted = Boolean(external || process.env.RENDER === "true");
const host = hosted ? "0.0.0.0" : "127.0.0.1";
const password = process.env.STAFF_PASSWORD;
if (hosted && (!external || !process.env.DATABASE_URL || !password || password.length < 16)) {
  throw new Error("Render requires its external URL, DATABASE_URL, and STAFF_PASSWORD of at least 16 characters.");
}
const auth = staffAuth(password, hosted);
const allowedOrigins = new Set(hosted ? [new URL(external).origin] :
  ["http://127.0.0.1:" + port, "http://localhost:" + port]);
const store = process.env.DATABASE_URL
  ? createPostgresStore(new (require("pg").Pool)({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 8000, max: 5 }).on("error", error => console.error("PostgreSQL connection error:", error.message)))
  : createFileStore(path.join(__dirname, ".local-orders.json"));
const menu = [
  { id: "latte", name: "Sea salt latte", price: 185 },
  { id: "coldbrew", name: "Amihan cold brew", price: 155 },
  { id: "flatwhite", name: "Flat white", price: 145 },
  { id: "calamansi", name: "Calamansi soda", price: 125 },
  { id: "buko", name: "Buko cold foam", price: 155 },
  { id: "pandesal", name: "Butter & sea salt pandesal", price: 95 },
  { id: "brownie", name: "Tablea brownie", price: 115 }
];
const transitions = {
  new: { confirm: "confirmed", offer: "proposed", decline: "declined" },
  proposed: { accept: "confirmed", offer: "proposed", decline: "declined" },
  confirmed: { ready: "ready" },
  ready: { completed: "completed" }
};
const validTime = value => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const staffView = ({ token, ...order }) => order;
const assets = new Map([
  ["/", "index.html"], ["/index.html", "index.html"],
  ["/pickup.html", "pickup.html"], ["/dashboard.html", "dashboard.html"],
  ["/style.css", "style.css"], ["/dashboard.css", "dashboard.css"], ["/pickup.css", "pickup.css"],
  ["/site.js", "site.js"], ["/pickup.js", "pickup.js"], ["/dashboard.js", "dashboard.js"],
  ...["coastal-latte", "counter", "pandesal", "shore"].map(name => ["/assets/" + name + ".jpg", "assets/" + name + ".jpg"])
]);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg" };

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 8192) throw Object.assign(new Error("Request is too large."), { status: 413 });
  }
  try { return JSON.parse(body); }
  catch { throw Object.assign(new Error("Invalid request."), { status: 400 }); }
}

const server = http.createServer(async (req, res) => {
  try {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    const { pathname } = new URL(req.url, "http://localhost");
    if (req.method === "GET" && pathname === "/health") return json(res, 200, { ok: true });
    if ((!hosted && !allowedOrigins.has("http://" + req.headers.host)) ||
        (req.headers.origin && !allowedOrigins.has(req.headers.origin))) {
      return json(res, 403, { error: "Open the demo at its official address." });
    }
    if (req.method === "GET" && assets.has(pathname)) {
      const file = assets.get(pathname);
      res.writeHead(200, { "Content-Type": types[path.extname(file)], "Cache-Control": "no-cache" });
      return res.end(fs.readFileSync(path.join(__dirname, file)));
    }
    if (req.method === "GET" && pathname === "/api/menu") return json(res, 200, menu);
    if (req.method === "POST" && pathname === "/api/staff/login") {
      const input = await readBody(req);
      const status = auth.login(req, res, input?.password);
      return json(res, status, status === 200 ? { ok: true } :
        { error: status === 429 ? "Too many sign-in attempts. Try again in a few minutes." : "Incorrect staff password." });
    }
    if (req.method === "POST" && pathname === "/api/staff/logout") {
      auth.logout(req, res);
      return json(res, 200, { ok: true });
    }
    if (pathname.startsWith("/api/staff/") && !auth.allowed(req)) {
      return json(res, 401, { error: "Staff sign-in required." });
    }
    if (req.method === "GET" && pathname === "/api/staff/orders") {
      return json(res, 200, (await store.list()).map(staffView));
    }
    if (req.method === "POST" && pathname === "/api/orders") {
      const input = await readBody(req);
      const name = typeof input?.name === "string" ? input.name.trim() : "";
      const note = typeof input?.note === "string" ? input.note.trim() : "";
      const items = menu.flatMap(item => {
        const qty = input?.quantities?.[item.id];
        return Number.isInteger(qty) && qty > 0 && qty <= 20 ? [[qty, item.name, item.price]] : [];
      });
      if (!name || name.length > 80 || note.length > 240 || !validTime(input.time) || !items.length) {
        return json(res, 400, { error: "Enter a name, a pickup time, and at least one menu item." });
      }
      const order = await store.create({
        token: randomUUID(), name, note, time: input.time,
        items, status: "new"
      });
      return json(res, 201, order);
    }

    const customer = pathname.match(/^\/api\/orders\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/);
    const staff = pathname.match(/^\/api\/staff\/orders\/(\d+)$/);
    if (customer || staff) {
      const input = req.method === "PATCH" ? await readBody(req) : null;
      const order = await store.find(customer ? { token: customer[1] } : { id: Number(staff[1]) });
      if (!order) return json(res, 404, { error: "Order not found." });
      if (customer && req.method === "GET") return json(res, 200, order);
      if (req.method === "PATCH") {
        const action = input?.action;
        const nextStatus = typeof action === "string" && Object.hasOwn(transitions[order.status] ?? {}, action)
          ? transitions[order.status][action] : null;
        if (!nextStatus || (customer && action !== "accept")) return json(res, 409, { error: "That change is no longer available. Refresh the order and try again." });
        const updated = { ...order, status: nextStatus };
        if (action === "offer") {
          if (!validTime(input.time) || input.time === order.time) return json(res, 400, { error: "Choose a different pickup time." });
          updated.proposedTime = input.time;
        } else {
          if (action === "accept") updated.time = order.proposedTime;
          delete updated.proposedTime;
        }
        const saved = await store.update(order, updated);
        if (!saved) return json(res, 409, { error: "Another device updated this order. Refresh and try again." });
        return json(res, 200, customer ? saved : staffView(saved));
      }
    }
    return json(res, 404, { error: "Page not found." });
  } catch (error) {
    if (!error.status) console.error(error);
    if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : "The local server could not complete the request." });
    else res.end();
  }
});
Promise.resolve().then(() => store.init()).then(() => {
  server.listen(port, host, () => console.log("Amihan demo running at " + (external || "http://" + host + ":" + port)));
}).catch(error => {
  console.error("Could not initialize order storage:", error.message);
  process.exitCode = 1;
});
