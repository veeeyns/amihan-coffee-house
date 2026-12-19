const fs = require("node:fs");

function createFileStore(file) {
  let orders = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  function save(next) {
    fs.writeFileSync(file + ".tmp", JSON.stringify(next, null, 2), "utf8");
    fs.renameSync(file + ".tmp", file);
    orders = next;
  }
  return {
    init() { },
    list: () => orders.slice(0, 100),
    find: ({ id, token }) => orders.find(order => id ? order.id === id : order.token === token),
    create(order) {
      const created = { ...order, id: (orders[0]?.id ?? 1041) + 1 };
      save([created, ...orders]);
      return created;
    },
    update(order, updated) {
      if (!orders.includes(order)) return null;
      save(orders.map(entry => entry === order ? updated : entry));
      return updated;
    }
  };
}

function createPostgresStore(db) {
  const hydrate = row => row ? { ...row.document, id: row.id, token: row.token } : null;
  return {
    async init() {
      await db.query(`CREATE TABLE IF NOT EXISTS pickup_orders (
        id integer GENERATED ALWAYS AS IDENTITY (START WITH 1042) PRIMARY KEY,
        token uuid NOT NULL UNIQUE,
        document jsonb NOT NULL
      )`);
    },
    async list() {
      const result = await db.query("SELECT id, token, document FROM pickup_orders ORDER BY id DESC LIMIT 100");
      return result.rows.map(hydrate);
    },
    async find({ id, token }) {
      if (id && (!Number.isInteger(id) || id > 2147483647)) return null;
      const result = id
        ? await db.query("SELECT id, token, document FROM pickup_orders WHERE id = $1", [id])
        : await db.query("SELECT id, token, document FROM pickup_orders WHERE token = $1", [token]);
      return hydrate(result.rows[0]);
    },
    async create({ token, ...data }) {
      const result = await db.query(
        "INSERT INTO pickup_orders (token, document) VALUES ($1, $2) RETURNING id, token, document",
        [token, JSON.stringify(data)]
      );
      return hydrate(result.rows[0]);
    },
    async update({ id, token, ...oldData }, { id: updatedId, token: updatedToken, ...newData }) {
      const result = await db.query(
        "UPDATE pickup_orders SET document = $2 WHERE id = $1 AND document = $3::jsonb RETURNING id, token, document",
        [id, JSON.stringify(newData), JSON.stringify(oldData)]
      );
      return hydrate(result.rows[0]);
    }
  };
}
module.exports = { createFileStore, createPostgresStore };
