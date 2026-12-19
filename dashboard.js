const labels = {
  new: "Needs review",
  proposed: "New time offered",
  confirmed: "Confirmed",
  ready: "Ready for pickup",
  completed: "Picked up",
  declined: "Declined"
};

const storageKey = "amihan.pickup-demo.v1";
const sampleOrders = [
  { id: 1042, name: "Mia Santos", time: "10:30", status: "new", note: "Both lattes iced, please.", items: [[2, "Sea salt latte", 185], [1, "Butter & sea salt pandesal", 95]] },
  { id: 1041, name: "Nico Reyes", time: "10:15", status: "new", items: [[1, "Amihan cold brew", 155], [2, "Tablea brownie", 115]] },
  { id: 1040, name: "Lara Cruz", time: "10:00", status: "confirmed", items: [[2, "Calamansi soda", 125]] },
  { id: 1039, name: "Jo Dizon", time: "09:45", status: "ready", items: [[1, "Flat white", 145], [1, "Tablea brownie", 115]] },
  { id: 1038, name: "Sam Flores", time: "09:30", status: "completed", items: [[1, "Buko cold foam", 155]] }
];

const queue = document.querySelector("#order-list");
const detail = document.querySelector("#detail");
const filter = document.querySelector("#filter");
const search = document.querySelector("#search");
const notice = document.querySelector("#notice");
const connected = location.protocol !== "file:";
const signIn = document.querySelector("#staff-login");
const signOut = document.querySelector("#logout");
const staffQueue = document.querySelector("#staff-queue");
const pesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
let orders = connected ? [] : readOrders();
let selected = orders[0]?.id;

function readOrders() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {
    // Storage can be disabled for a file opened directly from disk.
  }
  return structuredClone(sampleOrders);
}

function saveOrders() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(orders));
    return true;
  } catch {
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatTime(time) {
  const [hour, minute] = time.split(":").map(Number);
  return (hour % 12 || 12) + ":" + String(minute).padStart(2, "0") + (hour < 12 ? " AM" : " PM");
}

function total(order) {
  return pesos.format(order.items.reduce((sum, [qty, , price]) => sum + qty * price, 0));
}

function badge(status) {
  return '<span class="badge ' + escapeHtml(status) + '">' + escapeHtml(labels[status]) + "</span>";
}

function renderQueue() {
  for (const state of ["new", "confirmed", "ready", "completed"]) {
    document.querySelector("#count-" + state).textContent = orders.filter(order => order.status === state).length;
  }

  const term = search.value.trim().toLowerCase().replace(/^#/, "");
  const matches = orders.filter(order => (
    (!filter.value || order.status === filter.value) &&
    (order.name.toLowerCase().includes(term) || String(order.id).includes(term))
  ));
  document.querySelector("#results").textContent = matches.length + (matches.length === 1 ? " order" : " orders");
  queue.innerHTML = matches.map(order =>
    '<li><button type="button" class="order" data-id="' + escapeHtml(order.id) + '" aria-current="' + (order.id === selected) + '">' +
    "<strong>#" + escapeHtml(order.id) + " · " + escapeHtml(order.name) + "</strong>" + badge(order.status) +
    "<small>" + formatTime(order.time) + " · " + total(order) + "</small></button></li>"
  ).join("") || '<li class="empty">' + (orders.length ? "No orders match your search." : "No pickup orders yet.") + "</li>";
}

function action(type, label, primary = false) {
  return '<button class="' + (primary ? "primary" : "secondary") + '" type="button" data-action="' + type + '">' + label + "</button>";
}

function renderDetail() {
  const order = orders.find(entry => entry.id === selected);
  if (!order) {
    detail.innerHTML = '<h2 id="detail-title">Order details</h2><p>Select an order to review it.</p>';
    return;
  }

  const actions = {
    new: action("confirm", "Confirm order", true) + action("offer", "Offer another time") + action("decline", "Decline"),
    proposed: action("accept", "Record customer acceptance", true) + action("offer", "Change proposed time") + action("decline", "Decline"),
    confirmed: action("ready", "Mark ready", true),
    ready: action("completed", "Mark picked up", true)
  };
  const items = order.items.map(([qty, name, price]) =>
    "<li><span>" + qty + " × " + escapeHtml(name) + "</span><span>" + pesos.format(qty * price) + "</span></li>"
  ).join("");
  const messages = order.messages?.map(message => "<li>" + escapeHtml(message) + "</li>").join("");
  const pickupLabel = ["confirmed", "ready", "completed"].includes(order.status) ? "Confirmed pickup" : "Requested pickup";

  detail.innerHTML =
    '<div class="panel-head"><h2 id="detail-title" tabindex="-1">Order #' + escapeHtml(order.id) + "</h2>" + badge(order.status) + "</div>" +
    "<p><strong>" + escapeHtml(order.name) + "</strong></p>" +
    '<p class="muted">' + pickupLabel + " · " + formatTime(order.time) + " · Pay at pickup</p>" +
    (order.proposedTime ? '<p class="muted">Proposed pickup · ' + formatTime(order.proposedTime) + " · Awaiting acceptance</p>" : "") +
    (order.note ? '<p class="muted">Customer note · ' + escapeHtml(order.note) + "</p>" : "") +
    '<ul class="lines">' + items + '</ul><div class="total"><strong>Total</strong><strong>' + total(order) + "</strong></div>" +
    (actions[order.status] ? '<div class="actions">' + actions[order.status] + "</div>" : "") +
    '<form class="proposal" hidden><label for="proposal-time">Suggest a new pickup time</label><div>' +
    '<input type="time" id="proposal-time" required><button class="primary" type="submit">Save proposed time</button></div></form>' +
    (connected ? "" : '<details class="messages"><summary>Customer notification preview</summary>' +
      (messages ? "<ol>" + messages + "</ol>" : '<p class="muted">Status updates will appear here.</p>') + "</details>");
}

function render() {
  renderQueue();
  renderDetail();
}

const transitions = {
  new: { confirm: "confirmed", offer: "proposed", decline: "declined" },
  proposed: { accept: "confirmed", offer: "proposed", decline: "declined" },
  confirmed: { ready: "ready" },
  ready: { completed: "completed" }
};

async function update(actionName, alternate) {
  const order = orders.find(entry => entry.id === selected);
  const next = order && transitions[order.status]?.[actionName];
  if (!next) return;
  if (connected) {
    const controls = [...detail.querySelectorAll("button")];
    const id = order.id;
    controls.forEach(button => { button.disabled = true; });
    try {
      const response = await fetch("/api/staff/orders/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionName, time: alternate })
      });
      if (response.status === 401) return showSignIn();
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      orders = orders.map(entry => entry.id === id ? result : entry);
      render();
      if (selected === id) document.querySelector("#detail-title").focus({ preventScroll: true });
      setConnectionMessage("Order #" + id + " updated to " + labels[result.status] + ".");
    } catch (error) {
      setConnectionMessage(error.message);
    } finally {
      controls.forEach(button => { button.disabled = false; });
    }
    return;
  }
  if (actionName === "offer") order.proposedTime = alternate;
  if (actionName === "accept") order.time = order.proposedTime;
  if (next !== "proposed") delete order.proposedTime;
  order.status = next;

  const messages = {
    confirmed: "Your order is confirmed for " + formatTime(order.time) + ". " + total(order) + " due at pickup.",
    ready: "Your order is ready for pickup at Amihan Coffee House.",
    declined: "Amihan couldn't accept your pickup request.",
    completed: "Your order has been picked up. Thanks for stopping by!"
  };
  const message = next === "proposed"
    ? "Amihan can have your order ready at " + formatTime(order.proposedTime) + ". Please confirm if that works."
    : messages[next];
  (order.messages ??= []).push(message);
  const saved = saveOrders();
  render();
  detail.querySelector(".messages").open = true;
  document.querySelector("#detail-title").focus({ preventScroll: true });
  notice.textContent = "Order #" + order.id + " updated to " + labels[next] + "." +
    (saved ? "" : " Browser storage is unavailable. Changes may reset when you reload.");
}

queue.addEventListener("click", event => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  selected = Number(button.dataset.id);
  queue.querySelectorAll("[aria-current]").forEach(row => row.setAttribute("aria-current", String(row === button)));
  renderDetail();
  document.querySelector("#detail-title").focus();
});

detail.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const name = button.dataset.action;
  if (name === "offer") {
    const order = orders.find(entry => entry.id === selected);
    const proposal = detail.querySelector(".proposal");
    proposal.hidden = false;
    const input = proposal.querySelector("input");
    input.value = order.proposedTime ?? order.time;
    input.focus();
  } else if (name !== "decline" || window.confirm("Decline this pickup order?")) {
    update(name);
  }
});

detail.addEventListener("submit", event => {
  event.preventDefault();
  const input = event.target.querySelector("input");
  const order = orders.find(entry => entry.id === selected);
  if (input.value === order.time) {
    input.setCustomValidity("Choose a time different from the requested pickup time.");
    input.reportValidity();
    return;
  }
  update("offer", input.value);
});

detail.addEventListener("input", event => {
  if (event.target.id === "proposal-time") event.target.setCustomValidity("");
});

search.addEventListener("input", renderQueue);
filter.addEventListener("change", renderQueue);
document.querySelector("#reset").addEventListener("click", () => {
  if (!window.confirm("Reset the sample orders and clear your demo changes?")) return;
  orders = structuredClone(sampleOrders);
  selected = orders[0].id;
  search.value = "";
  filter.value = "";
  const saved = saveOrders();
  render();
  notice.textContent = saved ? "Demo orders reset." : "Demo orders reset for this session.";
});

function setConnectionMessage(message) {
  const bar = document.querySelector(".demo-notice span");
  bar.textContent = message;
  notice.textContent = message;
}

async function refreshQueue() {
  try {
    const response = await fetch("/api/staff/orders", { cache: "no-store" });
    if (response.status === 401) {
      if (signIn.hidden) showSignIn();
      return;
    }
    if (!response.ok) throw new Error();
    const incoming = await response.json();
    signIn.hidden = true;
    staffQueue.hidden = false;
    signOut.hidden = !requiresLogin;
    if (JSON.stringify(orders) === JSON.stringify(incoming)) return;
    const previous = orders.find(order => order.id === selected);
    const newCount = incoming.filter(order => !orders.some(entry => entry.id === order.id)).length;
    orders = incoming;
    selected ??= orders[0]?.id;
    renderQueue();
    if (JSON.stringify(previous) !== JSON.stringify(orders.find(order => order.id === selected))) renderDetail();
    if (newCount) setConnectionMessage(newCount + (newCount === 1 ? " pickup order received." : " pickup orders received.") + " This queue refreshes automatically.");
  } catch {
    setConnectionMessage("Could not reach the local server. Check that it is running.");
  }
}

let requiresLogin = false;
function showSignIn() {
  requiresLogin = true;
  staffQueue.hidden = true;
  signOut.hidden = true;
  signIn.hidden = false;
  orders = [];
  selected = undefined;
  render();
  setConnectionMessage("Sign in to view and manage pickup orders.");
}

render();
if (connected) {
  document.querySelector("#reset").hidden = true;
  staffQueue.hidden = true;
  document.querySelector(".demo-notice strong").textContent = "Portfolio demo";
  setConnectionMessage("Waiting for orders from the café site. This queue refreshes automatically.");
  signIn.addEventListener("submit", async event => {
    event.preventDefault();
    const errorMessage = document.querySelector("#login-error");
    errorMessage.textContent = "";
    event.submitter.disabled = true;
    try {
      const response = await fetch("/api/staff/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: signIn.elements.password.value })
      });
      if (!response.ok) throw new Error((await response.json()).error);
      signIn.reset();
      setConnectionMessage("Signed in. The queue refreshes automatically.");
      await refreshQueue();
    } catch (error) {
      errorMessage.textContent = error.message;
    } finally {
      event.submitter.disabled = false;
    }
  });
  signOut.addEventListener("click", async () => {
    try {
      const response = await fetch("/api/staff/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sign-out did not complete. Try again.");
      showSignIn();
    } catch (error) { setConnectionMessage(error.message); }
  });
  refreshQueue();
  setInterval(refreshQueue, 2500);
}
