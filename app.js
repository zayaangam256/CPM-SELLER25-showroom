const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let currentUser = null;
let designFilter = "";

function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}
async function api(url, options = {}) {
  const response = await fetch(`/api${url}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong");
  return data;
}
function openModal(id) { $(id).showModal(); }
function closeModal(el) { el.closest("dialog")?.close(); }
$$("[data-close]").forEach(btn => btn.addEventListener("click", () => closeModal(btn)));
$$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
function safeImage(url) {
  try { const u = new URL(url); return ["http:", "https:"].includes(u.protocol) ? u.href : ""; } catch { return ""; }
}
function money(price, currency = "PKR") {
  return `${currency} ${Number(price || 0).toLocaleString()}`;
}
function setUser(user) {
  currentUser = user;
  $("#user-label").textContent = user ? user.name : "Guest";
  $("#auth-open").textContent = user ? "SIGN OUT" : "SIGN IN";
  $("#admin-open").hidden = !user || user.role !== "admin";
}
async function loadMe() {
  try { const data = await api("/auth/me"); setUser(data.user); }
  catch { setUser(null); }
}
function listingCard(item) {
  const img = safeImage(item.imageUrl);
  return `<article class="listing-card">
    <div class="listing-image">${img ? `<img src="${img}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="listing-placeholder">🏎️</span>`}</div>
    <div class="card-content"><div class="card-top"><span class="chip">${escapeHtml(item.category || "OTHER")}</span><span class="price">${money(item.price,item.currency)}</span></div>
    <h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description || "Community car listing. Contact seller for details.")}</p>
    <div class="card-meta">SELLER · ${escapeHtml(item.seller?.name || "Community member")}</div>
    <div class="card-actions"><button class="btn btn-red order-btn" data-id="${item._id}">REQUEST ORDER</button><button class="btn btn-outline trade-btn" data-id="${item._id}">TRADE</button></div></div></article>`;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
async function loadListings() {
  const params = new URLSearchParams();
  if ($("#search").value.trim()) params.set("q", $("#search").value.trim());
  if ($("#category").value) params.set("category", $("#category").value);
  if ($("#max-price").value) params.set("maxPrice", $("#max-price").value);
  const grid = $("#market-grid"); grid.innerHTML = `<div class="empty-state">Loading garage listings...</div>`;
  try {
    const data = await api(`/listings?${params}`);
    grid.innerHTML = data.listings.length ? data.listings.map(listingCard).join("") : `<div class="empty-state">No listings found. Try another search or publish the first car.</div>`;
    $("#stat-cars").textContent = data.listings.length;
    $$(".order-btn").forEach(b => b.addEventListener("click", () => createOrder(b.dataset.id)));
    $$(".trade-btn").forEach(b => b.addEventListener("click", () => startTrade(b.dataset.id)));
  } catch (e) { grid.innerHTML = `<div class="empty-state">${escapeHtml(e.message)}</div>`; }
}
async function loadDesigns() {
  const grid = $("#design-grid"); grid.innerHTML = `<div class="empty-state">Loading designs...</div>`;
  try {
    const data = await api("/designs");
    const items = designFilter ? data.designs.filter(d => d.type === designFilter) : data.designs;
    grid.innerHTML = items.length ? items.map(d => {
      const img = safeImage(d.imageUrl);
      return `<article class="design-card"><div class="design-image">${img ? `<img src="${img}" alt="" loading="lazy">` : "🎨"}</div><div class="card-content"><div class="card-top"><span class="chip">${escapeHtml(d.type)}</span><span class="price">${money(d.price)}</span></div><h3>${escapeHtml(d.title)}</h3><p>${escapeHtml(d.description || "Community design concept")}</p><div class="card-meta">BY ${escapeHtml(d.createdBy?.name || "COMMUNITY")}</div></div></article>`;
    }).join("") : `<div class="empty-state">No designs in this category yet. Add the first one.</div>`;
  } catch (e) { grid.innerHTML = `<div class="empty-state">${escapeHtml(e.message)}</div>`; }
}
async function requireLogin() {
  if (!currentUser) { openModal("#auth-modal"); throw new Error("Please sign in to continue"); }
}
async function createOrder(listingId) {
  try { await requireLogin(); const message = prompt("Add a short message for the seller (optional):") || ""; await api("/orders", { method:"POST", body:JSON.stringify({ listingId, message }) }); toast("Order request sent"); }
  catch (e) { toast(e.message); }
}
async function startTrade(requestedListingId) {
  try {
    await requireLogin();
    const mine = await api("/listings/mine");
    if (!mine.listings.length) return toast("Publish a car first to make a trade offer");
    const choice = prompt("Enter the ID of your active car listing to offer:\n" + mine.listings.map(x => `${x.title} — ID: ${x._id}`).join("\n"));
    if (!choice) return;
    await api("/trades", { method:"POST", body:JSON.stringify({ offeredListingId:choice.trim(), requestedListingId }) });
    toast("Trade offer sent");
  } catch (e) { toast(e.message); }
}
$("#auth-open").addEventListener("click", async () => {
  if (currentUser) { await api("/auth/logout", { method:"POST" }); setUser(null); toast("Signed out"); }
  else { $("#auth-title").textContent = "SIGN IN"; $("#signup-name-wrap").hidden = true; $("#auth-form").dataset.mode = "login"; $("#auth-switch-text").textContent = "New here?"; $("#auth-switch").textContent = "CREATE ACCOUNT"; openModal("#auth-modal"); }
});
$("#auth-switch").addEventListener("click", () => {
  const signup = $("#auth-form").dataset.mode !== "signup";
  $("#auth-form").dataset.mode = signup ? "signup" : "login";
  $("#auth-title").textContent = signup ? "CREATE ACCOUNT" : "SIGN IN";
  $("#signup-name-wrap").hidden = !signup;
  $("#auth-switch-text").textContent = signup ? "Already a member?" : "New here?";
  $("#auth-switch").textContent = signup ? "SIGN IN" : "CREATE ACCOUNT";
});
$("#auth-form").addEventListener("submit", async e => {
  e.preventDefault(); const form = new FormData(e.currentTarget); const mode = e.currentTarget.dataset.mode || "login";
  const body = Object.fromEntries(form.entries());
  try {
    const data = await api(`/auth/${mode === "signup" ? "signup" : "login"}`, { method:"POST", body:JSON.stringify(body) });
    setUser(data.user); $("#auth-modal").close(); e.currentTarget.reset(); toast("Welcome to CPM SELLER25");
  } catch (err) { $("#auth-message").textContent = err.message; }
});
$("#sell-open").addEventListener("click", () => { if (!currentUser) return openModal("#auth-modal"); openModal("#listing-modal"); });
$("#listing-form").addEventListener("submit", async e => {
  e.preventDefault(); const body = Object.fromEntries(new FormData(e.currentTarget).entries());
  try { await api("/listings", { method:"POST", body:JSON.stringify(body) }); $("#listing-modal").close(); e.currentTarget.reset(); toast("Your car listing is live"); loadListings(); }
  catch (err) { $("#listing-message").textContent = err.message; }
});
$("#design-add").addEventListener("click", () => { if (!currentUser) return openModal("#auth-modal"); openModal("#design-modal"); });
$("#design-form").addEventListener("submit", async e => {
  e.preventDefault(); const body = Object.fromEntries(new FormData(e.currentTarget).entries());
  try { await api("/designs", { method:"POST", body:JSON.stringify(body) }); $("#design-modal").close(); e.currentTarget.reset(); toast("Design published"); loadDesigns(); }
  catch (err) { $("#design-message").textContent = err.message; }
});
$$(".tab").forEach(tab => tab.addEventListener("click", () => { $$(".tab").forEach(t => t.classList.remove("active")); tab.classList.add("active"); designFilter = tab.dataset.type; loadDesigns(); }));
$("#search-btn").addEventListener("click", loadListings);
$("#refresh-market").addEventListener("click", loadListings);
$("#search").addEventListener("keydown", e => { if (e.key === "Enter") loadListings(); });
$("#support-form").addEventListener("submit", async e => {
  e.preventDefault();
  try { await requireLogin(); const body = Object.fromEntries(new FormData(e.currentTarget).entries()); await api("/support", { method:"POST", body:JSON.stringify(body) }); e.currentTarget.reset(); toast("Support request sent"); }
  catch (err) { toast(err.message); }
});
function showContent(title, html) { $("#content-body").innerHTML = `<div class="eyebrow">ACCOUNT CENTER</div><h2>${title}</h2><div class="data-list">${html}</div>`; openModal("#content-modal"); }
async function accountAction(path, title, render) {
  try { await requireLogin(); const data = await api(path); showContent(title, render(data)); }
  catch (e) { toast(e.message); }
}
$("#my-orders").addEventListener("click", () => accountAction("/orders/mine", "MY ORDERS", d => d.orders.length ? d.orders.map(o => `<div class="data-row"><span><b>${escapeHtml(o.listing?.title || "Listing")}</b><br><small>${escapeHtml(o.status)} · ${new Date(o.createdAt).toLocaleDateString()}</small></span><span>${escapeHtml(o.buyer?._id === currentUser.id ? "Buyer" : "Seller")}</span></div>`).join("") : "<p>No orders yet</p>"));
$("#my-trades").addEventListener("click", () => accountAction("/trades/mine", "MY TRADES", d => d.trades.length ? d.trades.map(t => `<div class="data-row"><span>${escapeHtml(t.offeredListing?.title || "Offered car")} ↔ ${escapeHtml(t.requestedListing?.title || "Requested car")}<br><small>${escapeHtml(t.status)}</small></span></div>`).join("") : "<p>No trade requests yet</p>"));
$("#my-listings").addEventListener("click", () => accountAction("/listings/mine", "MY LISTINGS", d => d.listings.length ? d.listings.map(x => `<div class="data-row"><span>${escapeHtml(x.title)}<br><small>${escapeHtml(x.status)} · ${money(x.price,x.currency)}</small></span><button class="btn btn-outline remove-listing" data-id="${x._id}">HIDE</button></div>`).join("") : "<p>You have not listed any cars</p>"));
$("#content-body").addEventListener("click", async e => {
  const b = e.target.closest(".remove-listing"); if (!b) return;
  try { await api(`/listings/${b.dataset.id}`, { method:"DELETE" }); b.closest(".data-row").remove(); toast("Listing hidden"); loadListings(); }
  catch (err) { toast(err.message); }
});
$("#admin-open").addEventListener("click", async () => {
  try {
    if (!currentUser || currentUser.role !== "admin") return toast("Admin access only");
    const data = await api("/admin/overview");
    showContent("ADMIN DASHBOARD", `<div class="stat-grid">${Object.entries(data.stats).map(([k,v])=>`<div class="stat-box"><b>${v}</b><span>${escapeHtml(k.toUpperCase())}</span></div>`).join("")}</div><button class="btn btn-red" id="admin-orders">VIEW ALL ORDERS</button><button class="btn btn-outline" id="admin-tickets">VIEW SUPPORT TICKETS</button>`);
  } catch (e) { toast(e.message); }
});
$("#content-body").addEventListener("click", async e => {
  if (e.target.id === "admin-orders") {
    try { const d = await api("/admin/orders"); showContent("ALL ORDERS", d.orders.map(o=>`<div class="data-row"><span>${escapeHtml(o.listing?.title || "Listing")}<br><small>${escapeHtml(o.status)} · Buyer: ${escapeHtml(o.buyer?.name || "-")}</small></span></div>`).join("") || "No orders"); } catch(err){toast(err.message);}
  }
  if (e.target.id === "admin-tickets") {
    try { const d = await api("/admin/tickets"); showContent("SUPPORT TICKETS", d.tickets.map(t=>`<div class="data-row"><span>${escapeHtml(t.subject)}<br><small>${escapeHtml(t.user?.email || "")} · ${escapeHtml(t.status)}</small></span><select class="ticket-status" data-id="${t._id}"><option ${t.status==="open"?"selected":""}>open</option><option ${t.status==="in-progress"?"selected":""}>in-progress</option><option ${t.status==="closed"?"selected":""}>closed</option></select></div>`).join("") || "No tickets"); } catch(err){toast(err.message);}
  }
  if (e.target.matches(".ticket-status")) {
    try { await api(`/admin/tickets/${e.target.dataset.id}`, { method:"PATCH", body:JSON.stringify({status:e.target.value}) }); toast("Ticket updated"); } catch(err){toast(err.message);}
  }
});
(async function init(){ await loadMe(); await Promise.all([loadListings(), loadDesigns()]); })();
