import { sb, $, $$, esc, t, money, qty, num, fdate, today, range, fetchAll, chunkedIn, must, toast, download } from "./core.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { M, byId, nameOf, modal, formModal, listView, optList, optSel, idSel, whOptions, loadMaster, stockOf, rangeBar, bindRange } from "./ui.js";
import { docForm, docsPage, viewDoc, paymentForm, customerQuickAdd, productFields } from "./docs.js";
import { buildTablePdf } from "./pdf.js";
const isAdmin = () => M.me?.role === "admin";
const partyFields = (s) => [{ k: "name", label: t("name"), req: 1, full: 1 }, { k: "phone", label: t("phone") }, { k: "email", label: t("email"), type: "email" }, { k: "address", label: t("address"), full: 1 }, { k: "city", label: t("city") }, { k: s ? "country" : "payment_days", label: s ? "Pays" : "Délai de paiement (jours)", type: s ? "text" : "number" }, { k: "ice", label: "ICE" }, { k: "if_no", label: "IF" }, { k: "rc", label: "RC" }, ...(s ? [] : [{ k: "credit_limit", label: "Plafond crédit", type: "number" }]), { k: "notes", label: t("notes"), type: "textarea" }];

// ---------- customers / suppliers ----------
export async function partyPage(el, kind) {
  const S = kind === "suppliers", table = S ? "suppliers" : "customers";
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`; await loadMaster([table]);
    const bal = await fetchAll(S ? "v_supplier_balances" : "v_customer_balances"); const bm = {}; bal.forEach(b => bm[b[S ? "supplier_id" : "customer_id"]] = Number(b.invoiced) - Number(b.credited || 0) - Number(b.paid));
    const rows = M[table].map(r => ({ ...r, balance: bm[r.id] || 0 }));
    listView(el, { title: t(kind), filename: kind, rows, search: r => [r.name, r.ice, r.city, r.phone].join(" "), toolbar: `<button class="pri" id="np">${t("new")}</button>`,
      cols: [{ label: t("name"), get: r => r.name }, { label: "ICE", get: r => r.ice || "" }, { label: t("city"), get: r => r.city || "" }, { label: t("phone"), get: r => r.phone || "" }, { label: t("balance"), get: r => money(r.balance), right: 1, html: r => `<span class="${r.balance > 0.005 ? "neg" : ""}">${money(r.balance)}</span>` }],
      footer: rs => ["", "", "", t("total"), money(rs.reduce((a, r) => a + r.balance, 0))], onRow: r => detail(r) });
    $("#np", el).onclick = () => formModal({ title: t("new"), fields: partyFields(S), onSave: async v => { must(await sb.from(table).insert(v)); toast(t("saved")); load(); } });
  };
  const detail = async r => {
    const docs = must(await sb.from("documents").select("*").eq(S ? "supplier_id" : "customer_id", r.id).in("type", S ? ["achat"] : ["facture", "avoir"]).eq("status", "valide").order("doc_date"));
    const pays = must(await sb.from("payments").select("*").eq(S ? "supplier_id" : "customer_id", r.id).order("pay_date"));
    const ev = [...docs.map(d => ({ date: d.doc_date, label: d.number, debit: d.type === "avoir" ? 0 : Number(d.total), credit: d.type === "avoir" ? Number(d.total) : 0, id: d.id })), ...pays.map(p => ({ date: p.pay_date, label: `Paiement ${p.method || ""} ${p.reference || ""}`.trim(), debit: 0, credit: Number(p.amount) }))].sort((a, b) => a.date.localeCompare(b.date));
    let run = 0; ev.forEach(e => { run += e.debit - e.credit; e.run = run; });
    const m = modal(`<h3>${esc(r.name)}</h3><div class="kv"><div>ICE: <b>${esc(r.ice || "-")}</b></div><div>IF: <b>${esc(r.if_no || "-")}</b></div><div>RC: <b>${esc(r.rc || "-")}</b></div><div>${t("phone")}: <b>${esc(r.phone || "-")}</b></div><div>${t("address")}: <b>${esc([r.address, r.city].filter(Boolean).join(", ") || "-")}</b></div></div>
     <h4>Relevé de compte</h4><div class="tw"><table><thead><tr><th>${t("date")}</th><th>Opération</th><th class="r">Débit</th><th class="r">Crédit</th><th class="r">${t("balance")}</th></tr></thead><tbody>${ev.map(e => `<tr><td>${fdate(e.date)}</td><td>${esc(e.label)}</td><td class="r">${e.debit ? money(e.debit) : ""}</td><td class="r">${e.credit ? money(e.credit) : ""}</td><td class="r">${money(e.run)}</td></tr>`).join("") || `<tr><td colspan=5 class="empty">${t("none")}</td></tr>`}</tbody></table></div>
     <p><b>${t("balance")}: ${money(run)}</b></p><div class="row wrap"><button class="pri" id="c_pay">${t("pay")}</button>${S ? "" : `<button class="sec" id="c_inv">${t("new")} ${t("facture_1").toLowerCase()}</button>`}<button class="sec" id="c_pdf">${t("download")} PDF</button><button class="sec" id="c_edit">${t("edit")}</button>${isAdmin() ? `<button class="del" id="c_del">${t("delete")}</button>` : ""}</div><p class="err" id="ferr"></p>`, { wide: true });
    $("#c_pay", m.el).onclick = () => { m.close(); paymentForm({ direction: S ? "out" : "in", customer_id: S ? null : r.id, supplier_id: S ? r.id : null }, load); };
    if ($("#c_inv", m.el)) $("#c_inv", m.el).onclick = () => { m.close(); docForm("facture", { customer_id: r.id }, () => { }); };
    $("#c_pdf", m.el).onclick = async () => { const doc = await buildTablePdf("Relevé de compte - " + r.name, [r.ice && "ICE " + r.ice, new Date().toLocaleDateString("fr-FR")].filter(Boolean).join(" - "), ["Date", "Opération", "Débit", "Crédit", "Solde"], ev.map(e => [fdate(e.date), e.label, e.debit ? money(e.debit) : "", e.credit ? money(e.credit) : "", money(e.run)]), M.settings, { right: [2, 3, 4], foot: ["", "Solde", "", "", money(run)] }); doc.save("releve_" + r.name.replace(/\W+/g, "_") + ".pdf"); };
    $("#c_edit", m.el).onclick = () => { m.close(); formModal({ title: t("edit"), values: r, fields: partyFields(S), onSave: async v => { must(await sb.from(table).update(v).eq("id", r.id)); toast(t("saved")); load(); } }); };
    if ($("#c_del", m.el)) $("#c_del", m.el).onclick = async () => { if (!confirm(t("delete") + " ?")) return; const e = await sb.from(table).delete().eq("id", r.id); if (e.error) $("#ferr", m.el).textContent = /foreign key|violates/i.test(e.error.message) ? "Impossible: ce compte a des documents ou paiements." : e.error.message; else { m.close(); load(); } };
  };
  await load();
}

// ---------- products ----------
export async function productsPage(el) {
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`; await loadMaster(["products", "stock", "warehouses"]);
    const rows = M.products.map(p => ({ ...p, total: stockOf(p.id) }));
    listView(el, { title: t("products"), filename: "produits", rows, search: r => [r.sku, r.name, r.category, r.brand, r.barcode].join(" "), toolbar: `<button class="pri" id="np">${t("new")}</button>`,
      cols: [{ label: t("sku"), get: r => r.sku || "" }, { label: t("name"), get: r => r.name }, { label: t("category"), get: r => r.category || "" }, { label: t("unit"), get: r => r.unit || "" }, { label: t("buy_price"), get: r => money(r.buy_price), right: 1 }, { label: t("sell_price"), get: r => money(r.sell_price), right: 1 },
        { label: t("stock"), get: r => qty(r.total), right: 1, html: r => `<span class="${r.min_stock > 0 && r.total <= r.min_stock ? "neg" : ""}">${qty(r.total)}</span>` }, { label: t("warehouses"), get: r => M.warehouses.map(w => `${w.name}: ${qty(stockOf(r.id, w.id))}`).join(" | ") }, { label: t("min_stock"), get: r => qty(r.min_stock), right: 1 }],
      footer: rs => ["", t("total"), "", "", "", "", qty(rs.reduce((a, r) => a + r.total, 0)), "", ""], onRow: r => edit(r) });
    $("#np", el).onclick = () => formModal({ title: t("new"), fields: productFields(), onSave: async v => { must(await sb.from("products").insert(v)); toast(t("saved")); load(); } });
  };
  const edit = r => { const m = formModal({ title: t("edit"), values: r, fields: productFields(), onSave: async v => { must(await sb.from("products").update(v).eq("id", r.id)); toast(t("saved")); load(); } });
    if (isAdmin()) { const b = document.createElement("button"); b.type = "button"; b.className = "del"; b.textContent = t("delete"); b.onclick = async () => { if (!confirm(t("delete") + " ?")) return; const e = await sb.from("products").delete().eq("id", r.id); if (e.error) $("#ferr", m.el).textContent = "Impossible: produit utilisé dans des documents."; else { m.close(); load(); } }; $(".row", m.el).appendChild(b); } };
  await load();
}

// ---------- stock ----------
export async function stockPage(el, st = {}) {
  st.tab = st.tab || "levels";
  const draw = async () => {
    el.innerHTML = `<div class="tabs"><button class="${st.tab === "levels" ? "on" : ""}" data-tab="levels">${t("stock")}</button><button class="${st.tab === "moves" ? "on" : ""}" data-tab="moves">${t("moves")}</button><button class="${st.tab === "transfers" ? "on" : ""}" data-tab="transfers">${t("transfert")}</button></div><div id="sc"></div>`;
    $$("[data-tab]", el).forEach(b => b.onclick = () => { st.tab = b.dataset.tab; draw(); });
    const box = $("#sc", el); await loadMaster(["stock", "products", "warehouses"]);
    if (st.tab === "transfers") return docsPage(box, "transfert", st);
    const btns = `<button class="pri" id="tr">${t("transfer")}</button><button class="sec" id="adj">${t("adjust")}</button>`;
    if (st.tab === "levels") {
      const rows = M.products.map(p => ({ p, per: M.warehouses.map(w => stockOf(p.id, w.id)), total: stockOf(p.id) }));
      listView(box, { title: t("stock"), filename: "stock", rows, search: r => r.p.name + " " + (r.p.sku || ""), toolbar: btns,
        cols: [{ label: t("sku"), get: r => r.p.sku || "" }, { label: t("product"), get: r => r.p.name }, ...M.warehouses.map((w, i) => ({ label: w.name, get: r => qty(r.per[i]), right: 1 })), { label: "Total", get: r => qty(r.total), right: 1, html: r => `<b class="${r.p.min_stock > 0 && r.total <= r.p.min_stock ? "neg" : ""}">${qty(r.total)}</b>` }, { label: t("stock_value"), get: r => money(r.total * Number(r.p.buy_price || 0)), right: 1 }],
        footer: rs => ["", t("total"), ...M.warehouses.map((w, i) => qty(rs.reduce((a, r) => a + r.per[i], 0))), qty(rs.reduce((a, r) => a + r.total, 0)), money(rs.reduce((a, r) => a + r.total * Number(r.p.buy_price || 0), 0))] });
    } else {
      const mv = await fetchAll("stock_moves", q => q.order("moved_at", { ascending: false }).order("id", { ascending: false }).limit(1000)); const ids = [...new Set(mv.map(x => x.doc_id).filter(Boolean))];
      const dn = {}; (ids.length ? await chunkedIn("documents", "id", ids, "id,number") : []).forEach(d => dn[d.id] = d.number);
      const KIND = { vente: "Vente", achat: "Achat", transfert_sortie: "Transfert (sortie)", transfert_entree: "Transfert (entrée)", retour_client: "Retour client", ajustement: "Ajustement", annulation: "Annulation" };
      listView(box, { title: t("moves"), filename: "mouvements_stock", rows: mv.slice(0, 1000), toolbar: btns, search: r => [nameOf(M.products, r.product_id), nameOf(M.warehouses, r.warehouse_id), r.kind, dn[r.doc_id], r.note].join(" "),
        cols: [{ label: t("date"), get: r => fdate(r.moved_at) }, { label: t("product"), get: r => nameOf(M.products, r.product_id) }, { label: t("warehouse"), get: r => nameOf(M.warehouses, r.warehouse_id) }, { label: "Type", get: r => KIND[r.kind] || r.kind }, { label: t("qty"), get: r => qty(r.qty), right: 1, html: r => `<span class="${Number(r.qty) < 0 ? "neg" : "pos"}">${Number(r.qty) > 0 ? "+" : ""}${qty(r.qty)}</span>` }, { label: "Document", get: r => dn[r.doc_id] || "" }, { label: t("notes"), get: r => r.note || "" }] });
    }
    $("#tr", box).onclick = () => docForm("transfert", {}, draw);
    $("#adj", box).onclick = () => formModal({ title: t("adjust"), fields: [{ k: "product", label: t("product"), type: "select", req: 1, options: () => idSel(M.products) }, { k: "wh", label: t("warehouse"), type: "select", req: 1, options: whOptions }, { k: "delta", label: "Quantité (+ entrée, - sortie)", type: "number", req: 1 }, { k: "note", label: t("notes"), full: 1 }],
      onSave: async v => { must(await sb.rpc("adjust_stock", { p_product: +v.product, p_wh: +v.wh, p_delta: v.delta, p_note: v.note })); toast(t("saved")); draw(); } });
  };
  await draw();
}

// ---------- payments ----------
export async function paymentsPage(el, st = {}) {
  st.kind = st.kind || "month"; if (!st.from) [st.from, st.to] = range(st.kind); st.dir = st.dir || "all";
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`; await loadMaster(["customers", "suppliers"]);
    let rows = await fetchAll("payments", q => q.gte("pay_date", st.from).lte("pay_date", st.to).order("pay_date", { ascending: false }).order("id", { ascending: false }));
    if (st.dir === "in" || st.dir === "out") rows = rows.filter(r => r.direction === st.dir); if (st.dir === "pending") rows = rows.filter(r => !r.cleared);
    const ids = [...new Set(rows.map(r => r.doc_id).filter(Boolean))]; const dn = {}; (ids.length ? await chunkedIn("documents", "id", ids, "id,number") : []).forEach(d => dn[d.id] = d.number);
    const accs = await fetchAll("bank_accounts");
    const party = r => r.direction === "in" ? nameOf(M.customers, r.customer_id) : nameOf(M.suppliers, r.supplier_id);
    listView(el, { title: t("payments"), filename: "paiements", rows, search: r => [party(r), dn[r.doc_id], r.method, r.reference].join(" "),
      toolbar: `<button class="pri" id="np">${t("new")}</button>${rangeBar(st)}<select id="pd"><option value="all">${t("all")}</option><option value="in" ${st.dir === "in" ? "selected" : ""}>Encaissements</option><option value="out" ${st.dir === "out" ? "selected" : ""}>Décaissements</option><option value="pending" ${st.dir === "pending" ? "selected" : ""}>En attente (chèques/effets)</option></select>`,
      cols: [{ label: t("date"), get: r => fdate(r.pay_date) }, { label: "Sens", get: r => r.direction === "in" ? "Encaissement" : "Décaissement" }, { label: t("client") + "/" + t("supplier"), get: party }, { label: "Document", get: r => dn[r.doc_id] || "" }, { label: t("method"), get: r => r.method || "" }, { label: t("reference"), get: r => r.reference || "" }, { label: t("due_date"), get: r => fdate(r.due_date) },
        { label: t("amount"), get: r => (r.direction === "in" ? "" : "-") + money(r.amount), right: 1 }, { label: t("status"), get: r => r.cleared ? "OK" : "En attente", html: r => r.cleared ? '<span class="badge ok">OK</span>' : `<button class="sec" data-clear="${r.id}">Valider</button>` }],
      footer: rs => ["", "", "", "", "", "", t("total"), money(rs.reduce((a, r) => a + (r.direction === "in" ? 1 : -1) * Number(r.amount), 0)), ""],
      onDraw: (e, rs) => { $$("[data-clear]", e).forEach(b => b.onclick = async () => { const r = rows.find(x => x.id == b.dataset.clear); must(await sb.from("payments").update({ cleared: true }).eq("id", r.id)); if (r.bank_account_id) must(await sb.from("bank_moves").insert({ account_id: r.bank_account_id, move_date: today(), label: "Encaissement chèque/effet", amount: r.direction === "in" ? r.amount : -r.amount, kind: "paiement", payment_id: r.id, reference: r.reference })); toast(t("saved")); load(); }); } });
    $("#np", el).onclick = () => paymentForm({}, load); bindRange(el, st, load, range); $("#pd", el).onchange = e => { st.dir = e.target.value; load(); };
  };
  await load();
}

// ---------- simple CRUD with date range (expenses, incomes) ----------
export async function simpleCrud(el, o, st = {}) {
  st.kind = st.kind || "month"; if (!st.from) [st.from, st.to] = range(st.kind);
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`; await loadMaster(["suppliers", "warehouses", "opts"]);
    const rows = await fetchAll(o.table, q => q.gte(o.dateCol, st.from).lte(o.dateCol, st.to).order(o.dateCol, { ascending: false }).order("id", { ascending: false }));
    const fields = o.fields();
    listView(el, { title: o.title, filename: o.table, rows, toolbar: `<button class="pri" id="np">${t("new")}</button>${rangeBar(st)}`, cols: o.cols(), footer: rs => o.cols().map((c, i) => i === 0 ? t("total") : c.sum ? money(rs.reduce((a, r) => a + Number(r[c.sum] || 0), 0)) : ""),
      onRow: r => { const m = formModal({ title: t("edit"), values: r, fields, onSave: async v => { must(await sb.from(o.table).update(v).eq("id", r.id)); toast(t("saved")); load(); } }); if (isAdmin()) { const b = document.createElement("button"); b.type = "button"; b.className = "del"; b.textContent = t("delete"); b.onclick = async () => { if (confirm(t("delete") + " ?")) { must(await sb.from(o.table).delete().eq("id", r.id)); m.close(); load(); } }; $(".row", m.el).appendChild(b); } } });
    $("#np", el).onclick = () => formModal({ title: t("new"), values: { [o.dateCol]: today() }, fields, onSave: async v => { must(await sb.from(o.table).insert(v)); toast(t("saved")); load(); } });
    bindRange(el, st, load, range);
  };
  await load();
}
export const expensesCfg = { table: "expenses", dateCol: "exp_date", title: t("expenses"),
  fields: () => [{ k: "exp_date", label: t("date"), type: "date", req: 1 }, { k: "category", label: t("category"), type: "select", options: () => optSel(optList("expense_category")) }, { k: "label", label: t("description"), req: 1, full: 1 }, { k: "amount", label: t("amount") + " TTC", type: "number", req: 1 }, { k: "vat_amount", label: "dont TVA", type: "number" }, { k: "method", label: t("method"), type: "select", options: () => optSel(optList("payment_method").filter(x => x !== "Non payé")) }, { k: "supplier_id", label: t("supplier"), type: "select", options: () => idSel(M.suppliers) }, { k: "warehouse_id", label: t("warehouse"), type: "select", options: whOptions }, { k: "reference", label: t("reference") }, { k: "note", label: t("notes"), full: 1 }],
  cols: () => [{ label: t("date"), get: r => fdate(r.exp_date) }, { label: t("category"), get: r => r.category || "" }, { label: t("description"), get: r => r.label }, { label: t("supplier"), get: r => nameOf(M.suppliers, r.supplier_id) }, { label: t("method"), get: r => r.method || "" }, { label: t("amount"), get: r => money(r.amount), right: 1, sum: "amount" }] };
export const incomesCfg = { table: "incomes", dateCol: "inc_date", title: t("incomes"),
  fields: () => [{ k: "inc_date", label: t("date"), type: "date", req: 1 }, { k: "category", label: t("category"), type: "select", options: () => optSel(optList("income_category")) }, { k: "label", label: t("description"), req: 1, full: 1 }, { k: "amount", label: t("amount"), type: "number", req: 1 }, { k: "method", label: t("method"), type: "select", options: () => optSel(optList("payment_method").filter(x => x !== "Non payé")) }, { k: "note", label: t("notes"), full: 1 }],
  cols: () => [{ label: t("date"), get: r => fdate(r.inc_date) }, { label: t("category"), get: r => r.category || "" }, { label: t("description"), get: r => r.label }, { label: t("method"), get: r => r.method || "" }, { label: t("amount"), get: r => money(r.amount), right: 1, sum: "amount" }] };

// ---------- bank ----------
export async function bankPage(el, st = {}) {
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`;
    const accs = await fetchAll("bank_accounts", q => q.order("id")); const mv = await fetchAll("bank_moves", q => q.order("move_date", { ascending: false }).order("id", { ascending: false }));
    const bal = a => Number(a.opening_balance || 0) + mv.filter(x => x.account_id === a.id).reduce((s, x) => s + Number(x.amount), 0);
    st.acc = st.acc && accs.find(a => a.id == st.acc) ? st.acc : accs[0]?.id;
    el.innerHTML = `<div class="tb"><button class="pri" id="na">${t("new")} compte</button>${st.acc ? `<button class="pri" id="nm">Nouveau mouvement</button>` : ""}</div><div class="cards">${accs.map(a => `<div class="card kpi-card ${a.id == st.acc ? "sel" : ""}" data-a="${a.id}"><small>${esc(a.bank || "")}</small><b>${esc(a.name)}</b><div class="kpi">${money(bal(a))}</div></div>`).join("") || `<div class="card">${t("none")}</div>`}</div><div id="bm"></div>`;
    $$("[data-a]", el).forEach(c => c.onclick = () => { st.acc = c.dataset.a; load(); });
    const a = accs.find(x => x.id == st.acc);
    if (a) { let run = Number(a.opening_balance || 0); const rows = mv.filter(x => x.account_id === a.id).slice().reverse().map(x => ({ ...x, run: (run += Number(x.amount)) })).reverse();
      listView($("#bm", el), { title: "Banque - " + a.name, filename: "banque_" + a.name, rows, cols: [{ label: t("date"), get: r => fdate(r.move_date) }, { label: "Libellé", get: r => r.label }, { label: t("reference"), get: r => r.reference || "" }, { label: "Type", get: r => r.kind || "" }, { label: t("amount"), get: r => money(r.amount), right: 1, html: r => `<span class="${r.amount < 0 ? "neg" : "pos"}">${money(r.amount)}</span>` }, { label: t("balance"), get: r => money(r.run), right: 1 }],
        footer: () => ["", "", "", "Solde actuel", "", money(bal(a))], onRow: r => { if (!isAdmin()) return; if (confirm("Supprimer ce mouvement ?")) sb.from("bank_moves").delete().eq("id", r.id).then(load); } }); }
    $("#na", el).onclick = () => formModal({ title: t("new"), fields: [{ k: "name", label: t("name"), req: 1 }, { k: "bank", label: "Banque" }, { k: "rib", label: "RIB", full: 1 }, { k: "opening_balance", label: "Solde d'ouverture", type: "number" }], onSave: async v => { must(await sb.from("bank_accounts").insert(v)); load(); } });
    if ($("#nm", el)) $("#nm", el).onclick = () => formModal({ title: "Mouvement bancaire", values: { move_date: today(), sign: "-1" }, fields: [{ k: "move_date", label: t("date"), type: "date" }, { k: "kind", label: "Type", type: "select", options: optSel(["dépôt", "retrait", "virement", "frais bancaires", "chèque", "effet", "autre"]) }, { k: "label", label: "Libellé", req: 1, full: 1 }, { k: "sign", label: "Sens", type: "select", blank: false, options: [{ v: "1", l: "Entrée (+)" }, { v: "-1", l: "Sortie (-)" }] }, { k: "amount", label: t("amount"), type: "number", req: 1 }, { k: "reference", label: t("reference") }],
      onSave: async v => { const { sign, ...r } = v; r.amount = Math.abs(r.amount) * Number(sign); r.account_id = a.id; must(await sb.from("bank_moves").insert(r)); load(); } });
  };
  await load();
}

// ---------- customs ----------
const landed = r => (Number(r.goods_value || 0) + Number(r.freight || 0) + Number(r.insurance || 0)) * Number(r.fx_rate || 1) + Number(r.duty || 0) + Number(r.other_fees || 0);
export async function customsPage(el) {
  const fields = () => [{ k: "ref", label: "Référence dossier", req: 1 }, { k: "file_date", label: t("date"), type: "date" }, { k: "supplier_id", label: t("supplier"), type: "select", options: () => idSel(M.suppliers) }, { k: "dum_no", label: "N° DUM" }, { k: "incoterm", label: "Incoterm (EXW, FOB, CIF...)" }, { k: "currency", label: "Devise facture" }, { k: "fx_rate", label: "Taux de change (1 devise = ? MAD)", type: "number" },
    { k: "goods_value", label: "Valeur marchandise (devise)", type: "number" }, { k: "freight", label: "Fret (devise)", type: "number" }, { k: "insurance", label: "Assurance (devise)", type: "number" }, { k: "duty", label: "Droits de douane (MAD)", type: "number" }, { k: "import_vat", label: "TVA import (MAD, récupérable)", type: "number" }, { k: "other_fees", label: "Transit, port, autres frais (MAD)", type: "number" },
    { k: "status", label: t("status"), type: "select", blank: false, options: [{ v: "ouvert", l: "Ouvert" }, { v: "dedouane", l: "Dédouané" }, { v: "clos", l: "Clos" }] }, { k: "warehouse_id", label: "Dépôt de réception", type: "select", options: whOptions }, { k: "note", label: t("notes"), type: "textarea" }];
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`; await loadMaster(["suppliers", "warehouses"]); const rows = await fetchAll("customs_files", q => q.order("file_date", { ascending: false }).order("id", { ascending: false }));
    listView(el, { title: t("customs"), filename: "douane", rows, toolbar: `<button class="pri" id="np">${t("new")}</button>`, search: r => [r.ref, r.dum_no, nameOf(M.suppliers, r.supplier_id)].join(" "),
      cols: [{ label: "Dossier", get: r => r.ref }, { label: t("date"), get: r => fdate(r.file_date) }, { label: t("supplier"), get: r => nameOf(M.suppliers, r.supplier_id) }, { label: "DUM", get: r => r.dum_no || "" }, { label: "Marchandise (MAD)", get: r => money(Number(r.goods_value) * Number(r.fx_rate || 1)), right: 1 }, { label: "Droits", get: r => money(r.duty), right: 1 }, { label: "TVA import", get: r => money(r.import_vat), right: 1 }, { label: "Frais", get: r => money(r.other_fees), right: 1 }, { label: "Coût de revient (MAD)", get: r => money(landed(r)), right: 1 }, { label: t("status"), get: r => r.status }],
      footer: rs => ["", "", "", "", "", money(rs.reduce((a, r) => a + Number(r.duty || 0), 0)), money(rs.reduce((a, r) => a + Number(r.import_vat || 0), 0)), money(rs.reduce((a, r) => a + Number(r.other_fees || 0), 0)), money(rs.reduce((a, r) => a + landed(r), 0)), ""],
      onRow: r => { const m = formModal({ title: r.ref, values: r, fields: fields(), onSave: async v => { must(await sb.from("customs_files").update(v).eq("id", r.id)); load(); } }); if (isAdmin()) { const b = document.createElement("button"); b.type = "button"; b.className = "del"; b.textContent = t("delete"); b.onclick = async () => { if (confirm(t("delete") + " ?")) { must(await sb.from("customs_files").delete().eq("id", r.id)); m.close(); load(); } }; $(".row", m.el).appendChild(b); } } });
    $("#np", el).onclick = () => formModal({ title: t("new"), values: { file_date: today(), currency: "USD", fx_rate: 1, status: "ouvert" }, fields: fields(), onSave: async v => { must(await sb.from("customs_files").insert(v)); load(); } });
  };
  await load();
}

// ---------- settings ----------
const SF = [["company_name", "Raison sociale"], ["address", "Adresse"], ["city", "Ville"], ["phone", "Téléphone"], ["email", "Email"], ["website", "Site web"], ["ice", "ICE"], ["if_no", "IF (identifiant fiscal)"], ["rc", "RC (registre de commerce)"], ["tribunal", "Tribunal du RC"], ["tp_no", "TP (taxe professionnelle)"], ["cnss", "CNSS"], ["bank_name", "Banque"], ["rib", "RIB"], ["footer_note", "Mention de pied de page"], ["terms", "Conditions (devis)"]];
export async function settingsPage(el) {
  await loadMaster(["settings", "warehouses", "opts"]); const s = M.settings; const adm = isAdmin();
  const kinds = [["payment_method", t("pay_methods")], ["expense_category", "Catégories de dépenses"], ["income_category", "Catégories de revenus"], ["unit", "Unités"]];
  el.innerHTML = `<div class="card"><h3>${t("company")}</h3><div class="fgrid">${SF.map(([k, l]) => `<div class="fld ${["address", "footer_note", "terms"].includes(k) ? "full" : ""}"><label>${l}</label><input data-s="${k}" value="${esc(s[k])}" ${adm ? "" : "disabled"}></div>`).join("")}
    <div class="fld"><label>TVA par défaut %</label><input data-s="vat_rate" data-n value="${esc(s.vat_rate ?? 20)}" ${adm ? "" : "disabled"}></div><div class="fld"><label>Délai de paiement (jours)</label><input data-s="payment_days" data-n value="${esc(s.payment_days ?? 60)}" ${adm ? "" : "disabled"}></div>
    <div class="fld"><label>Devise</label><input data-s="currency" value="${esc(s.currency || "MAD")}" ${adm ? "" : "disabled"}></div>
    <div class="fld chk"><label><input type="checkbox" id="neg" ${s.allow_negative_stock ? "checked" : ""} ${adm ? "" : "disabled"}> Autoriser le stock négatif</label></div>
    <div class="fld full"><label>Préfixes de numérotation (ex: FA, DV, BL, BC, AV, BT, BA)</label><div class="row wrap">${["devis", "bc", "bl", "facture", "avoir", "transfert", "achat"].map(k => `<label class="mini">${k}<input data-p="${k}" value="${esc((s.prefixes || {})[k] || "")}" placeholder="${{ devis: "DV", bc: "BC", bl: "BL", facture: "FA", avoir: "AV", transfert: "BT", achat: "BA" }[k]}" ${adm ? "" : "disabled"}></label>`).join("")}</div></div>
    ${adm ? `<div class="fld"><label>${t("logo")} ${s.logo_url ? `<img src="${esc(s.logo_url)}" class="thumb">` : ""}</label><input type="file" id="logo" accept="image/*"></div><div class="fld"><label>${t("stamp")} ${s.stamp_url ? `<img src="${esc(s.stamp_url)}" class="thumb">` : ""}</label><input type="file" id="stamp" accept="image/*"></div><div class="full row"><button class="pri" id="sv">${t("save")}</button></div>` : ""}<p class="err full" id="ferr"></p></div></div>
    <div class="card"><h3>${t("warehouses")}</h3><table><tbody>${M.warehouses.map(w => `<tr><td>${esc(w.name)}</td><td>${esc(w.city || "")}</td><td>${esc(w.address || "")}</td><td>${adm ? `<button class="del" data-wd="${w.id}">×</button>` : ""}</td></tr>`).join("")}</tbody></table>${adm ? `<div class="row wrap"><input id="wn" placeholder="${t("name")}"><input id="wc" placeholder="${t("city")}"><button class="pri" id="wa">${t("add")}</button></div>` : ""}</div>
    ${kinds.map(([k, l]) => `<div class="card"><h3>${l}</h3><div class="chips">${(M.opts[k] || []).map(o => `<span class="chip">${esc(o.label)} ${adm ? `<button data-od="${o.id}">×</button>` : ""}</span>`).join("")}</div>${adm ? `<div class="row"><input data-on="${k}" placeholder="${t("add")}..."><button class="pri" data-oa="${k}">${t("add")}</button></div>` : ""}</div>`).join("")}
    ${adm ? `<div class="card"><h3>Sauvegarde</h3><p>Télécharge toutes les données en un fichier JSON (à garder en lieu sûr).</p><button class="sec" id="bk">Exporter toutes les données</button></div>` : ""}`;
  if (!adm) return; const err = $("#ferr", el);
  const up = async (id, name) => { const f = $(id, el).files[0]; if (!f) return null; const path = `${name}-${Date.now()}`; const r = await sb.storage.from("branding").upload(path, f); if (r.error) throw r.error; return sb.storage.from("branding").getPublicUrl(path).data.publicUrl; };
  $("#sv", el).onclick = async () => { try { err.textContent = ""; const o = {}; $$("[data-s]", el).forEach(i => o[i.dataset.s] = i.dataset.n !== undefined ? num(i.value) : (i.value.trim() || null)); o.allow_negative_stock = $("#neg", el).checked; const pf = {}; $$("[data-p]", el).forEach(i => { if (i.value.trim()) pf[i.dataset.p] = i.value.trim().toUpperCase(); }); o.prefixes = pf; const l = await up("#logo", "logo"), st = await up("#stamp", "stamp"); if (l) o.logo_url = l; if (st) o.stamp_url = st; must(await sb.from("settings").update(o).eq("id", 1)); toast(t("saved")); settingsPage(el); } catch (e) { err.textContent = e.message; } };
  $("#wa", el).onclick = async () => { const n = $("#wn", el).value.trim(); if (!n) return; must(await sb.from("warehouses").insert({ name: n, city: $("#wc", el).value.trim() || null })); settingsPage(el); };
  $$("[data-wd]", el).forEach(b => b.onclick = async () => { if (!confirm(t("delete") + " ?")) return; const r = await sb.from("warehouses").delete().eq("id", b.dataset.wd); if (r.error) err.textContent = "Impossible: ce dépôt est utilisé."; else settingsPage(el); });
  $$("[data-oa]", el).forEach(b => b.onclick = async () => { const v = $(`[data-on="${b.dataset.oa}"]`, el).value.trim(); if (v) { await sb.from("option_lists").insert({ kind: b.dataset.oa, label: v }); settingsPage(el); } });
  $$("[data-od]", el).forEach(b => b.onclick = async () => { await sb.from("option_lists").delete().eq("id", b.dataset.od); settingsPage(el); });
  $("#bk", el).onclick = async () => { const out = {}; for (const tb of ["settings", "warehouses", "customers", "suppliers", "products", "documents", "document_lines", "stock_moves", "payments", "expenses", "incomes", "bank_accounts", "bank_moves", "customs_files"]) out[tb] = await fetchAll(tb); download("sauvegarde_" + today() + ".json", new Blob([JSON.stringify(out)], { type: "application/json" })); };
}

// ---------- users ----------
const tempClient = () => window.__sbStub ? window.__sbStub : window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, lock: async (n, tt, fn) => await fn() } });
export async function usersPage(el) {
  const load = async () => {
    const rows = await fetchAll("profiles", q => q.order("created_at"));
    listView(el, { title: t("users"), filename: "utilisateurs", rows, toolbar: `<button class="pri" id="nu">${t("new")}</button>`, cols: [{ label: t("name"), get: r => r.full_name || "" }, { label: t("email"), get: r => r.email || "" }, { label: t("role"), get: r => r.role }, { label: t("active"), get: r => r.active ? "Oui" : "Non", html: r => r.id === M.me.id ? "Oui" : `<button class="sec" data-tg="${r.id}">${r.active ? "Oui (désactiver)" : "Non (activer)"}</button>` }],
      onRow: r => { if (r.id === M.me.id) return; formModal({ title: r.email || r.full_name, values: r, fields: [{ k: "full_name", label: t("name") }, { k: "role", label: t("role"), type: "select", blank: false, options: [{ v: "user", l: t("user") }, { v: "admin", l: t("admin") }] }], onSave: async v => { must(await sb.from("profiles").update(v).eq("id", r.id)); load(); } }); },
      onDraw: (e) => { $$("[data-tg]", e).forEach(b => b.onclick = async ev => { ev.stopPropagation(); const r = rows.find(x => x.id === b.dataset.tg); must(await sb.from("profiles").update({ active: !r.active }).eq("id", r.id)); load(); }); } });
    $("#nu", el).onclick = () => formModal({ title: "Nouvel utilisateur", values: { role: "user" }, extraHtml: `<p class="hint full">L'utilisateur se connecte avec cet email et ce mot de passe. Si Supabase demande une confirmation par email, il doit cliquer le lien reçu avant sa première connexion.</p>`,
      fields: [{ k: "full_name", label: t("name"), req: 1 }, { k: "email", label: t("email"), type: "email", req: 1 }, { k: "password", label: t("password") + " (8 caractères min.)", req: 1 }, { k: "role", label: t("role"), type: "select", blank: false, options: [{ v: "user", l: t("user") }, { v: "admin", l: t("admin") }] }],
      onSave: async v => { if ((v.password || "").length < 8) throw new Error("Mot de passe trop court (8 min.)"); const c = tempClient(); const r = await c.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.full_name } } }); if (r.error) throw r.error; const uid = r.data?.user?.id; if (!uid) throw new Error("Création impossible"); if (r.data.user.identities && r.data.user.identities.length === 0) throw new Error("Cet email existe déjà"); must(await sb.from("profiles").update({ active: true, role: v.role, full_name: v.full_name, email: v.email }).eq("id", uid)); toast(t("saved")); load(); } });
  };
  await load();
}
