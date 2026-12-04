import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { lock: async (n, t, fn) => await fn() } });
const trace = []; const step = x => { trace.push(x); console.log("step", x); };
const $ = s => document.querySelector(s), root = $("#root");
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const D={fr:{dash:"Tableau de bord",products:"Produits",customers:"Clients",wh:"Dépôts",settings:"Paramètres",users:"Utilisateurs",app:"Compta & Stock",out:"Sortir",login:"Connexion",email:"Email",pw:"Mot de passe",enter:"Entrer",bad:"Email ou mot de passe incorrect",add:"Ajouter",del:"Supprimer ?",save:"Enregistrer",saved:"Enregistré",company:"Société",pay:"Modes de paiement",newpay:"Nouveau mode",logo:"Logo",stamp:"Cachet",later:"Stock, ventes, dépenses : phases suivantes.",name:"Nom",phone:"Téléphone",address:"Adresse",city:"Ville",sku:"Référence",unit:"Unité",buy_price:"Prix d'achat",sell_price:"Prix de vente",min_stock:"Stock minimum",company_name:"Nom de la société",currency:"Devise",vat_rate:"TVA %",if_no:"IF",usersnote:"Création d'utilisateurs depuis l'app : étape suivante. Pour l'instant, l'admin les crée dans Supabase > Authentication.",noprofile:"Compte sans profil. Contactez l'admin.",lang:"عربي"},
ar:{dash:"لوحة التحكم",products:"المنتجات",customers:"الزبناء",wh:"المخازن",settings:"الإعدادات",users:"المستخدمون",app:"المحاسبة والمخزون",out:"خروج",login:"تسجيل الدخول",email:"البريد الإلكتروني",pw:"كلمة المرور",enter:"دخول",bad:"البريد أو كلمة المرور غير صحيحة",add:"إضافة",del:"حذف؟",save:"حفظ",saved:"تم الحفظ",company:"الشركة",pay:"طرق الأداء",newpay:"طريقة جديدة",logo:"الشعار",stamp:"الختم",later:"المخزون والمبيعات والمصاريف: المراحل القادمة.",name:"الاسم",phone:"الهاتف",address:"العنوان",city:"المدينة",sku:"المرجع",unit:"الوحدة",buy_price:"ثمن الشراء",sell_price:"ثمن البيع",min_stock:"أدنى مخزون",company_name:"اسم الشركة",currency:"العملة",vat_rate:"TVA %",if_no:"IF",usersnote:"إضافة المستخدمين من التطبيق: المرحلة القادمة. حاليا يضيفهم الأدمين من Supabase.",noprofile:"الحساب بدون ملف. اتصل بالأدمين.",lang:"Français"}};
let lang=localStorage.getItem("lang")||"fr";
const t=k=>(D[lang][k]??D.fr[k]??k);
const setDir=()=>{document.documentElement.lang=lang;document.documentElement.dir=lang==="ar"?"rtl":"ltr"};setDir();
const toggleLang=()=>{lang=lang==="fr"?"ar":"fr";localStorage.setItem("lang",lang);setDir();boot()};
let me = null, tab = "dash";
const tabs = { dash:1, products:1, customers:1, wh:1, settings:1, users:1 };
async function boot() {
  step("boot");
  root.innerHTML = "<div class=\"card login\">Chargement...</div>";
  step("getSession"); const { data: { session } } = await sb.auth.getSession(); step("session=" + !!session);
  if (!session) return loginView();
  step("profile"); const { data, error: perr } = await sb.from("profiles").select("*").eq("id", session.user.id).single();
  step("profile=" + !!data + (perr ? " err=" + perr.message : "")); me = data; if (!me) { root.innerHTML = `<div class="card login">${t("noprofile")}<br><button class="pri" id="lo">${t("out")}</button></div>`; $("#lo").onclick = out; return; }
  shell();
}
const out = async () => { await sb.auth.signOut(); boot(); };
function loginView(msg = "") {
  root.innerHTML = `<div class="card login"><h2>${t("login")}</h2><input id="em" type="email" placeholder="${t("email")}"><input id="pw" type="password" placeholder="${t("pw")}"><button class="pri" id="go">${t("enter")}</button> <button id="lg">${t("lang")}</button><p class="err">${esc(msg)}</p></div>`;
  $("#lg").onclick = toggleLang;
  $("#go").onclick = async () => { const { error } = await sb.auth.signInWithPassword({ email: $("#em").value, password: $("#pw").value }); error ? loginView(t("bad")) : boot(); };
}
function shell() {
  const vis = Object.entries(tabs).filter(([k]) => me.role === "admin" || !["users"].includes(k));
  root.innerHTML = `<header><b>${t("app")}</b><span><button id="lg">${t("lang")}</button> ${esc(me.full_name || "")} (${me.role}) <button id="lo">${t("out")}</button></span></header><nav>${vis.map(([k]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${t(k)}</button>`).join("")}</nav><main id="m"></main>`;
  $("#lo").onclick = out; $("#lg").onclick = toggleLang;
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => { tab = b.dataset.t; shell(); });
  ({ dash, products: crud("products", ["sku", "name", "unit", "buy_price", "sell_price", "min_stock"], "Produit"), customers: crud("customers", ["name", "phone", "email", "address", "ice"], "Client"), wh: crud("warehouses", ["name", "city"], "Dépôt", true), settings: settingsView, users: usersView })[tab]();
}
async function dash() {
  const [p, c, w] = await Promise.all(["products", "customers", "warehouses"].map(t => sb.from(t).select("id", { count: "exact", head: true })));
  $("#m").innerHTML = `<div class="grid"><div class="card">${t("products")}<div class="kpi">${p.count}</div></div><div class="card">${t("customers")}<div class="kpi">${c.count}</div></div><div class="card">${t("wh")}<div class="kpi">${w.count}</div></div></div><div class="card">${t("later")}</div>`;
}
function crud(table, cols, label, adminOnly = false) {
  return async () => {
    const { data = [] } = await sb.from(table).select("*").order("id", { ascending: false }).limit(200);
    const can = !adminOnly || me.role === "admin";
    $("#m").innerHTML = `${can ? `<div class="card"><b>${t("add")}</b>${cols.map(c => `<input data-c="${c}" placeholder="${t(c)}">`).join("")}<button class="pri" id="add">${t("add")}</button><p class="err" id="e"></p></div>` : ""}<div class="card"><table><tr>${cols.map(c => `<th>${t(c)}</th>`).join("")}<th></th></tr>${data.map(r => `<tr>${cols.map(c => `<td>${esc(r[c])}</td>`).join("")}<td>${can ? `<button class="del" data-d="${r.id}">x</button>` : ""}</td></tr>`).join("")}</table></div>`;
    if (can) {
      $("#add").onclick = async () => { const o = {}; document.querySelectorAll("input[data-c]").forEach(i => { if (i.value !== "") o[i.dataset.c] = i.value; }); const { error } = await sb.from(table).insert(o); error ? $("#e").textContent = error.message : crud(table, cols, label, adminOnly)(); };
      document.querySelectorAll("[data-d]").forEach(b => b.onclick = async () => { if (confirm(t("del"))) { await sb.from(table).delete().eq("id", b.dataset.d); crud(table, cols, label, adminOnly)(); } });
    }
  };
}
async function settingsView() {
  const { data: s } = await sb.from("settings").select("*").eq("id", 1).single();
  const { data: opts = [] } = await sb.from("option_lists").select("*").order("id");
  const f = ["company_name", "address", "phone", "ice", "rc", "if_no", "currency", "vat_rate"], adm = me.role === "admin";
  $("#m").innerHTML = `<div class="card"><b>${t("company")}</b>${f.map(k => `<label>${t(k)}<input data-s="${k}" value="${esc(s[k])}" ${adm ? "" : "disabled"}></label>`).join("")}${adm ? `<label>${t("logo")}<input type="file" id="logo" accept="image/*"></label><label>${t("stamp")}<input type="file" id="stamp" accept="image/*"></label><button class="pri" id="sv">${t("save")}</button>` : ""}<p id="e" class="err"></p></div>
  <div class="card"><b>${t("pay")}</b>${opts.filter(o => o.kind === "payment_method").map(o => `<div>${esc(o.label)} ${adm ? `<button class="del" data-o="${o.id}">x</button>` : ""}</div>`).join("")}${adm ? `<input id="newopt" placeholder="${t("newpay")}"><button class="pri" id="addopt">${t("add")}</button>` : ""}</div>`;
  if (!adm) return;
  const up = async (id, name) => { const f = $(id).files[0]; if (!f) return null; const path = `${name}-${Date.now()}`; const { error } = await sb.storage.from("branding").upload(path, f); return error ? null : sb.storage.from("branding").getPublicUrl(path).data.publicUrl; };
  $("#sv").onclick = async () => { const o = {}; document.querySelectorAll("[data-s]").forEach(i => o[i.dataset.s] = i.value); const l = await up("#logo", "logo"), st = await up("#stamp", "stamp"); if (l) o.logo_url = l; if (st) o.stamp_url = st; const { error } = await sb.from("settings").update(o).eq("id", 1); $("#e").textContent = error ? error.message : t("saved"); };
  $("#addopt").onclick = async () => { const v = $("#newopt").value.trim(); if (v) { await sb.from("option_lists").insert({ kind: "payment_method", label: v }); settingsView(); } };
  document.querySelectorAll("[data-o]").forEach(b => b.onclick = async () => { await sb.from("option_lists").delete().eq("id", b.dataset.o); settingsView(); });
}
async function usersView() {
  const { data = [] } = await sb.from("profiles").select("*");
  $("#m").innerHTML = `<div class="card"><b>${t("users")}</b><table>${data.map(u => `<tr><td>${esc(u.full_name)}</td><td>${u.role}</td></tr>`).join("")}</table></div><div class="card">${t("usersnote")}</div>`;
}
sb.auth.onAuthStateChange(() => { });
const showErr = e => { root.innerHTML = '<div class="card login"><b>Erreur / خطأ</b><p class="err">' + esc(e && e.message || e) + '</p><button class="pri" id="rl">Recharger</button> <button id="lo2">Sortir</button></div>'; $("#rl").onclick = () => location.reload(); $("#lo2").onclick = async () => { try { await sb.auth.signOut(); } catch (_) {} location.reload(); }; };
window.addEventListener("error", e => showErr(e.error || e.message));
window.addEventListener("unhandledrejection", e => showErr(e.reason));
boot().catch(showErr);
setTimeout(() => { if (!document.querySelector("header, .login input")) showErr("Délai dépassé (le chargement est bloqué)"); }, 10000);
