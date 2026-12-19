const form = document.querySelector("#order-form");
const options = document.querySelector("#menu-options");
const feedback = document.querySelector("#feedback");
const statusPanel = document.querySelector("#order-status");
const currency = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
const tokenPattern = /^[0-9a-f-]{36}$/;
let menu = [];

async function api(endpoint, method = "GET", data) {
  const response = await fetch(endpoint, {
    method, headers: data ? { "Content-Type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function quantity(id) {
  return Number(form.elements.namedItem(id).value) || 0;
}

function updateTotal() {
  const total = menu.reduce((sum, item) => sum + quantity(item.id) * item.price, 0);
  document.querySelector("#cart-total").textContent = currency.format(total);
}

async function loadMenu() {
  menu = await api("/api/menu");
  for (const item of menu) {
    const row = document.createElement("div");
    row.className = "menu-row";
    const input = Object.assign(document.createElement("input"), { type: "number", min: "0", max: "20", step: "1", value: "0", id: item.id, name: item.id });
    const label = Object.assign(document.createElement("label"), { htmlFor: item.id, textContent: item.name });
    label.append(Object.assign(document.createElement("span"), { textContent: currency.format(item.price) }));
    row.append(label, input);
    options.append(row);
  }
  options.addEventListener("input", updateTotal);
  form.hidden = false;
}

function showStatus(order) {
  form.hidden = true;
  statusPanel.hidden = false;
  statusPanel.replaceChildren();
  const text = {
    new: "Order received. Waiting for Amihan to confirm.",
    proposed: "Amihan offered another pickup time.",
    confirmed: "Confirmed. See you at Amihan!",
    ready: "Your order is ready for pickup.",
    completed: "Order picked up. Thank you!",
    declined: "Amihan couldn't accept this pickup order."
  };
  const heading = Object.assign(document.createElement("h2"), { textContent: "Order #" + order.id });
  statusPanel.append(heading, Object.assign(document.createElement("p"), { textContent: text[order.status] }));
  const itemList = document.createElement("ul");
  itemList.className = "lines";
  for (const [qty, name, price] of order.items) {
    const row = document.createElement("li");
    row.append(Object.assign(document.createElement("span"), { textContent: qty + " × " + name }),
      Object.assign(document.createElement("span"), { textContent: currency.format(qty * price) }));
    itemList.append(row);
  }
  statusPanel.append(itemList);
  const amount = currency.format(order.items.reduce((sum, [qty, , price]) => sum + qty * price, 0));
  const time = order.proposedTime ?? order.time;
  const label = order.proposedTime ? "Proposed pickup" : order.status === "new" || order.status === "declined" ? "Requested pickup" : "Pickup";
  statusPanel.append(Object.assign(document.createElement("p"), {
    textContent: label + " · " + time + " · " + amount + " · Pay at pickup"
  }));

  if (order.status === "proposed") {
    const accept = Object.assign(document.createElement("button"), { type: "button", className: "primary", textContent: "Accept " + time + " pickup" });
    accept.addEventListener("click", async () => {
      accept.disabled = true;
      try { showStatus(await api("/api/orders/" + order.token, "PATCH", { action: "accept" })); }
      catch (error) { feedback.textContent = error.message; accept.disabled = false; }
    });
    statusPanel.append(accept);
  }
  statusPanel.append(Object.assign(document.createElement("p"), { className: "muted", textContent: "Keep this link to check your order status." }));
}

function watchOrder(token, initial) {
  let last = initial ? JSON.stringify(initial) : "";
  if (initial) showStatus(initial);
  let checking = false;
  async function refresh() {
    if (checking) return;
    checking = true;
    try {
      const order = await api("/api/orders/" + token);
      const snapshot = JSON.stringify(order);
      if (snapshot !== last) showStatus(order);
      last = snapshot;
      feedback.textContent = "";
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      checking = false;
    }
  }
  refresh();
  setInterval(refresh, 2500);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  feedback.textContent = "";
  try {
    const quantities = Object.fromEntries(menu.map(item => [item.id, quantity(item.id)]));
    const order = await api("/api/orders", "POST", {
      name: form.elements.name.value,
      time: form.elements.time.value,
      note: form.elements.note.value,
      quantities
    });
    const url = new URL(location.href);
    url.searchParams.set("order", order.token);
    history.replaceState(null, "", url);
    watchOrder(order.token, order);
  } catch (error) {
    feedback.textContent = error.message;
    button.disabled = false;
  }
});

const token = new URLSearchParams(location.search).get("order");
if (location.protocol === "file:") {
  feedback.textContent = "Start the local Amihan server with node server.cjs and open http://127.0.0.1:4173/pickup.html to place an order.";
} else if (token && tokenPattern.test(token)) {
  watchOrder(token);
} else {
  loadMenu().catch(() => { feedback.textContent = "The pickup menu is unavailable. Check that the local Amihan server is running."; });
}
