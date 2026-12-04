import { sb, $, $$, esc, t, getLang, setLang, toast } from "./core.js";
import { M, loadMaster } from "./ui.js";
import { docsPage } from "./docs.js";
import { partyPage, productsPage, stockPage, paymentsPage, simpleCrud, expensesCfg, incomesCfg, bankPage, customsPage, settingsPage, usersPage } from "./pages.js";
import { reportsPage } from "./reports.js";
import { dashPage } from "./dash.js";
import { helpPage, initSearch } from "./extras.js";
const root = $("#root"); const trace = []; const step = x => { trace.push(x); console.log("step", x); };
const NAV = [["dash", "📊"], ["sales", "🧾"], ["purchases", "🛒"], ["customers", "👥"], ["suppliers", "🏭"], ["products", "📦"], ["stock", "🏬"], ["payments", "💳"], ["expenses", "💸"], ["incomes", "💰"], ["bank", "🏦"], ["customs", "🛃"], ["reports", "📈"], ["settings", "⚙️"], ["users", "🔑"], ["help", "❓"]];
const state = {};
const out = async () => { await sb.auth.signOut(); location.hash = ""; boot(); };
const toggleLang = () => { setLang(getLang() === "fr" ? "ar" : "fr"); boot(); };
async function boot() {
  step("boot"); root.innerHTML = `<div class="card login">${t("loading")}</div>`;
  step("getSession"); const { data: { session } } = await sb.auth.getSession(); step("session=" + !!session);
  if (!session) return loginView();
  step("profile"); const r = await sb.from("profiles").select("*").eq("id", session.user.id).single(); step("profile=" + !!r.data + (r.error ? " err=" + r.error.message : ""));
  M.me = r.data;
  if (!M.me) { root.innerHTML = `<div class="card login">${t("pending")}<br><br><button class="pri" id="lo">${t("logout")}</button></div>`; $("#lo").onclick = out; return; }
  if (M.me.active === false) { root.innerHTML = `<div class="card login">${t("pending")}<br><br><button class="pri" id="lo">${t("logout")}</button></div>`; $("#lo").onclick = out; return; }
  step("probe"); const probe = await sb.from("suppliers").select("id", { count: "exact", head: true });
  if (probe.error && /schema cache|does not exist|PGRST205|42P01/i.test(probe.error.message)) return migrateView();
  step("master"); await loadMaster().catch(e => { step("master err " + e.message); });
  M.me.id = M.me.id || session.user.id; shell(); route();
}
function migrateView() {
  root.innerHTML = `<div class="card mig"><h2>${t("migrate_title")}</h2><ol><li>Ouvrir <a href="https://raw.githubusercontent.com/mouradcam3-sketch/Orasci_ERP-/main/002_erp.sql" target="_blank">ce lien (script SQL)</a>, tout sélectionner, copier.</li><li>Supabase &gt; <b>SQL Editor</b> &gt; New query &gt; coller &gt; <b>Run</b> (une seule fois, sans risque si répété).</li><li>Revenir ici et appuyer sur « ${t("recheck")} ».</li></ol><button class="pri" id="rc">${t("recheck")}</button> <button class="sec" id="lo">${t("logout")}</button></div>`;
  $("#rc").onclick = () => boot(); $("#lo").onclick = out;
}
function loginView(msg = "") {
  root.innerHTML = `<form class="card login"><h2>${t("app")}</h2><input id="em" type="email" placeholder="${t("email")}" autocomplete="username"><input id="pw" type="password" placeholder="${t("password")}" autocomplete="current-password"><button class="pri" id="go">${t("enter")}</button> <button type="button" id="lg" class="sec">${t("lang")}</button><p class="err">${esc(msg)}</p></form>`;
  $("#lg").onclick = toggleLang;
  $("form.login").onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email: $("#em").value.trim(), password: $("#pw").value }); error ? loginView(t("bad_login")) : boot(); };
}
function shell() {
  const items = NAV.filter(([k]) => k !== "users" || M.me.role === "admin");
  root.innerHTML = `<div class="app"><aside id="side"><div class="brand">${M.settings.logo_url ? `<img src="${esc(M.settings.logo_url)}">` : ""}<b>${esc(M.settings.company_name || t("app"))}</b></div><nav>${items.map(([k, ic]) => `<a href="#/${k}" data-n="${k}"><span>${ic}</span> ${t(k)}</a>`).join("")}</nav></aside>
   <div class="main"><header><button id="burger">☰</button><div class="gsw"><input id="gs" placeholder="${t("search_ph")}" autocomplete="off"><div id="gsr"></div></div><span class="grow"></span><span class="who">${esc(M.me.full_name || M.me.email || "")} (${M.me.role})</span><button id="lg" class="sec">${t("lang")}</button><button id="lo" class="sec">${t("logout")}</button></header><main id="page"></main></div></div>`;
  initSearch(); $("#lg").onclick = toggleLang; $("#lo").onclick = out; $("#burger").onclick = () => $("#side").classList.toggle("open");
  $("#side").onclick = e => { if (e.target.closest("a")) $("#side").classList.remove("open"); };
}
async function route() {
  if (!M.me) return; const [, page = "dash", sub] = (location.hash || "#/dash").split("/");
  $$("#side a").forEach(a => a.classList.toggle("on", a.dataset.n === page)); const el = $("#page"); if (!el) return;
  const S = state[page] = state[page] || {};
  el.innerHTML = `<h2 class="ph">${t(page)}</h2><div id="pc"><div class="card">${t("loading")}</div></div>`; const pc = $("#pc");
  try {
    if (page === "dash") await dashPage(pc, S);
    else if (page === "sales") { const ty = sub || S.ty || "facture"; S.ty = ty; pc.innerHTML = `<div class="tabs">${["devis", "bc", "bl", "facture", "avoir"].map(k => `<a href="#/sales/${k}" class="${k === ty ? "on" : ""}">${t(k)}</a>`).join("")}</div><div id="dl"></div>`; await docsPage($("#dl"), ty, S[ty] = S[ty] || {}); }
    else if (page === "purchases") { pc.innerHTML = `<div class="tabs"><a class="on">${t("achat")}</a></div><div id="dl"></div>`; await docsPage($("#dl"), "achat", S.achat = S.achat || {}); }
    else if (page === "customers") await partyPage(pc, "customers");
    else if (page === "suppliers") await partyPage(pc, "suppliers");
    else if (page === "products") await productsPage(pc);
    else if (page === "stock") await stockPage(pc, S);
    else if (page === "payments") await paymentsPage(pc, S);
    else if (page === "expenses") await simpleCrud(pc, expensesCfg, S);
    else if (page === "incomes") await simpleCrud(pc, incomesCfg, S);
    else if (page === "bank") await bankPage(pc, S);
    else if (page === "customs") await customsPage(pc);
    else if (page === "reports") await reportsPage(pc, S);
    else if (page === "settings") await settingsPage(pc);
    else if (page === "help") helpPage(pc);
    else if (page === "users" && M.me.role === "admin") await usersPage(pc);
  } catch (e) { pc.innerHTML = `<div class="card err">${esc(e.message || e)}</div>`; console.error(e); }
}
window.addEventListener("hashchange", route);
const showErr = e => { const msg = (e && e.message) || String(e); console.error("ERR", msg); if (!$("#toast")) { } toast(msg, true); if (!document.querySelector(".app, .login")) { root.innerHTML = `<div class="card login"><b>Erreur / خطأ</b><p class="err">${esc(msg)}</p><small>${esc(trace.join(" > "))}</small><br><button class="pri" id="rl">Recharger</button> <button id="lo2" class="sec">${t("logout")}</button></div>`; $("#rl").onclick = () => location.reload(); $("#lo2").onclick = async () => { try { await sb.auth.signOut(); } catch (_) { } location.reload(); }; } };
window.addEventListener("error", e => showErr(e.error || e.message));
window.addEventListener("unhandledrejection", e => showErr(e.reason));
boot().catch(showErr);
setTimeout(() => { if (!document.querySelector(".app, .login input")) showErr("Délai dépassé (le chargement est bloqué)"); }, 12000);
