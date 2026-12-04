import { sb, $, $$, esc, t, money, qty, num, fdate, today, addDays, range, fetchAll, must, toast } from "./core.js";
import { M, byId, nameOf, modal, formModal, listView, optList, optSel, idSel, whOptions, loadMaster, stockOf, rangeBar, bindRange } from "./ui.js";
import { buildDocPdf, savePdf, openPdf, docTitle } from "./pdf.js";

export const TYPES = { devis: { p: "c" }, bc: { p: "c" }, bl: { p: "c", stock: 1 }, facture: { p: "c", stock: 1 }, avoir: { p: "c", stock: 1 }, achat: { p: "s", stock: 1 }, transfert: { p: null, stock: 1 } };
const CONV = { devis: ["bc", "bl", "facture"], bc: ["bl", "facture"], bl: ["facture"], facture: ["avoir"] };
export const partyOf = d => d.p === "s" ? null : null;
const lineCalc = l => { const ht = Math.round(num(l.qty) * num(l.unit_price) * (1 - num(l.discount_pct) / 100) * 100) / 100; const vat = Math.round(ht * num(l.vat_rate) / 100 * 100) / 100; return { ht, vat, ttc: ht + vat }; };
const defVat = () => M.settings.vat_rate ?? 20;

export async function customerQuickAdd() { return quickAdd("customers", [{ k: "name", label: t("name"), req: 1 }, { k: "phone", label: t("phone") }, { k: "city", label: t("city") }, { k: "address", label: t("address"), full: 1 }, { k: "ice", label: "ICE" }, { k: "if_no", label: "IF" }, { k: "rc", label: "RC" }], "customers"); }
export async function supplierQuickAdd() { return quickAdd("suppliers", [{ k: "name", label: t("name"), req: 1 }, { k: "phone", label: t("phone") }, { k: "city", label: t("city") }, { k: "address", label: t("address"), full: 1 }, { k: "ice", label: "ICE" }], "suppliers"); }
export async function productQuickAdd() { return quickAdd("products", productFields(), "products"); }
export const productFields = () => [{ k: "name", label: t("name"), req: 1, full: 1 }, { k: "sku", label: t("sku") }, { k: "category", label: t("category") }, { k: "brand", label: t("brand") }, { k: "unit", label: t("unit"), type: "select", options: () => optSel(optList("unit")), blank: false, def: "pcs" }, { k: "buy_price", label: t("buy_price"), type: "number" }, { k: "sell_price", label: t("sell_price"), type: "number" }, { k: "vat_rate", label: t("vat"), type: "number", ph: String(defVat()) }, { k: "min_stock", label: t("min_stock"), type: "number" }, { k: "barcode", label: t("barcode") }, { k: "description", label: t("description"), type: "textarea" }];
function quickAdd(table, fields, master) {
  return new Promise(res => { let done = false; const m = formModal({ title: t("new"), fields, onSave: async v => { const r = must(await sb.from(table).insert(v).select().single()); await loadMaster([master]); done = true; res(r); } }); const oc = m.ov; new MutationObserver(() => { if (!document.body.contains(oc) && !done) { done = true; res(null); } }).observe(document.body, { childList: true }); });
}

// ---------- form ----------
export function docForm(type, pre = {}, after = () => { }) {
  const meta = TYPES[type]; const L = (pre.lines || []).map(l => ({ ...l })); if (!L.length) L.push({ qty: 1, discount_pct: 0, vat_rate: defVat() });
  const isS = meta.p === "s"; const dflt = { affect: pre.affect_stock ?? (type !== "devis" && type !== "bc") };
  const partyList = () => isS ? M.suppliers : M.customers;
  const m = modal(`<h3>${esc(t(type + "_1"))} - ${t("new")}</h3><form id="df">
   <div class="fgrid">
    ${meta.p ? `<div class="fld"><label>${isS ? t("supplier") : t("client")} *</label><div class="row"><select id="d_party" style="flex:1"></select><button type="button" class="sec" id="d_qa">${t("quick_add")}</button></div></div>` : ""}
    <div class="fld"><label>${t("date")}</label><input type="date" id="d_date" value="${today()}"></div>
    ${["facture", "achat"].includes(type) ? `<div class="fld"><label>${t("due_date")}</label><input type="date" id="d_due" value="${addDays(today(), M.settings.payment_days ?? 60)}"></div>` : ""}
    ${meta.stock ? `<div class="fld"><label>${type === "transfert" ? t("from_wh") : t("warehouse")}${type === "transfert" ? " *" : ""}</label><select id="d_wh" blank><option value=""></option>${M.warehouses.map(w => `<option value="${w.id}" ${w.id == pre.warehouse_id ? "selected" : ""}>${esc(w.name)}</option>`).join("")}</select></div>` : ""}
    ${type === "transfert" ? `<div class="fld"><label>${t("to_wh")} *</label><select id="d_wh2"><option value=""></option>${M.warehouses.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join("")}</select></div>` : ""}
    ${meta.stock && type !== "transfert" ? `<div class="fld chk"><label><input type="checkbox" id="d_aff" ${dflt.affect ? "checked" : ""}> ${type === "avoir" ? "Remettre les articles en stock" : t("affect_stock")}</label></div>` : ""}
    ${type !== "transfert" ? `<div class="fld"><label>${t("method")}</label><select id="d_pm"><option value=""></option>${[...optList("payment_method"), "Non payé"].filter((v, i, a) => a.indexOf(v) === i).map(o => `<option>${esc(o)}</option>`).join("")}</select></div>` : ""}
    ${type !== "transfert" ? `<div class="fld chk"><label><input type="checkbox" id="d_stamp"> ${t("with_stamp")}</label></div>` : ""}
    <div class="fld full"><label>${t("notes")}</label><input id="d_notes" value="${esc(pre.notes || "")}"></div>
   </div>
   <h4>${t("lines")}</h4><div class="tw"><table id="lt"></table></div>
   <div class="row"><button type="button" class="sec" id="d_addl">${t("add_line")}</button><button type="button" class="sec" id="d_newp">${t("quick_add")} ${t("product").toLowerCase()}</button></div>
   <div class="tot" id="d_tot"></div><p class="err" id="ferr"></p>
   <div class="row"><button class="pri" type="submit">${t("save")}</button><button type="button" class="sec" id="d_cancel">${t("cancel")}</button></div></form>`, { wide: true });
  const el = m.el; $("#d_cancel", el).onclick = m.close;
  const fillParty = sel => { const s = $("#d_party", el); if (!s) return; s.innerHTML = `<option value=""></option>` + partyList().map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join(""); s.value = sel || ""; };
  fillParty(pre.customer_id || pre.supplier_id);
  if ($("#d_qa", el)) $("#d_qa", el).onclick = async () => { const r = await (isS ? supplierQuickAdd() : customerQuickAdd()); if (r) fillParty(r.id); };
  if (pre.payment_method) $("#d_pm", el).value = pre.payment_method;
  const prodLabel = p => (p.sku ? p.sku + " - " : "") + p.name;
  const dl = `<datalist id="plist">${M.products.map(p => `<option value="${esc(prodLabel(p))}"></option>`).join("")}</datalist>`;
  const redrawLines = () => {
    $("#lt", el).innerHTML = `<thead><tr><th>${t("product")}</th><th>${t("description")}</th><th>${t("qty")}</th><th>${t("price")}</th><th>${t("discount")}</th><th>${t("vat")}</th><th class="r">${t("ht")}</th><th></th></tr></thead><tbody>${L.map((l, i) => `<tr data-i="${i}">
      <td><input list="plist" data-f="prod" value="${esc(l.product_id ? prodLabel(byId(M.products, l.product_id) || {}) : "")}" placeholder="${t("search")}"></td>
      <td><input data-f="description" value="${esc(l.description || "")}"></td>
      <td><input data-f="qty" inputmode="decimal" value="${l.qty ?? ""}" class="n"></td>
      <td><input data-f="unit_price" inputmode="decimal" value="${l.unit_price ?? ""}" class="n" ${type === "transfert" ? "disabled" : ""}></td>
      <td><input data-f="discount_pct" inputmode="decimal" value="${l.discount_pct ?? 0}" class="n" ${type === "transfert" ? "disabled" : ""}></td>
      <td><input data-f="vat_rate" inputmode="decimal" value="${l.vat_rate ?? defVat()}" class="n" ${type === "transfert" ? "disabled" : ""}></td>
      <td class="r" data-lt>${money(lineCalc(l).ht)}</td><td><button type="button" class="del" data-rm>×</button></td></tr>`).join("")}</tbody>`; if (!$("#plist", el)) el.insertAdjacentHTML("beforeend", dl);
    $$("tr[data-i]", el).forEach(tr => {
      const i = +tr.dataset.i, l = L[i];
      $$("input[data-f]", tr).forEach(inp => inp.oninput = () => {
        const f = inp.dataset.f;
        if (f === "prod") return;
        l[f] = f === "description" ? inp.value : inp.value; $("[data-lt]", tr).textContent = money(lineCalc(l).ht); totals();
      });
      $("[data-f=prod]", tr).onchange = e => {
        const p = M.products.find(x => prodLabel(x) === e.target.value); if (!p) { l.product_id = null; return; }
        l.product_id = p.id; l.description = p.name; l.unit = p.unit; l.unit_price = isS ? (p.buy_price ?? 0) : (p.sell_price ?? 0); l.vat_rate = p.vat_rate ?? defVat(); redrawLines(); totals();
      };
      $("[data-rm]", tr).onclick = () => { L.splice(i, 1); if (!L.length) L.push({ qty: 1, discount_pct: 0, vat_rate: defVat() }); redrawLines(); totals(); };
    });
  };
  const totals = () => {
    const c = L.map(lineCalc); const ht = c.reduce((a, x) => a + x.ht, 0), v = c.reduce((a, x) => a + x.vat, 0);
    $("#d_tot", el).innerHTML = type === "transfert" ? "" : `<div>${t("ht")}: <b>${money(ht)}</b></div><div>${t("tva")}: <b>${money(v)}</b></div><div class="big">${t("ttc")}: <b>${money(ht + v)}</b></div>`;
  };
  $("#d_addl", el).onclick = () => { L.push({ qty: 1, discount_pct: 0, vat_rate: defVat() }); redrawLines(); };
  $("#d_newp", el).onclick = async () => { const p = await productQuickAdd(); if (p) { const first = L.length === 1 && !L[0].product_id && !L[0].description; const nl = { product_id: p.id, description: p.name, unit: p.unit, qty: 1, discount_pct: 0, unit_price: isS ? p.buy_price ?? 0 : p.sell_price ?? 0, vat_rate: p.vat_rate ?? defVat() }; if (first) L[0] = nl; else L.push(nl); redrawLines(); totals(); } };
  redrawLines(); totals();
  $("#df", el).onsubmit = async e => {
    e.preventDefault(); const btn = e.submitter; btn.disabled = true; $("#ferr", el).textContent = "";
    try {
      const payload = { type, doc_date: $("#d_date", el).value || today(), due_date: $("#d_due", el)?.value || null, notes: $("#d_notes", el).value || null,
        warehouse_id: $("#d_wh", el)?.value || null, to_warehouse_id: $("#d_wh2", el)?.value || null, payment_method: $("#d_pm", el)?.value || null, with_stamp: !!$("#d_stamp", el)?.checked,
        ref_doc_id: pre.ref_doc_id || null,
        lines: L.filter(l => l.description || l.product_id).map(l => ({ product_id: l.product_id || null, description: l.description, unit: l.unit || null, qty: num(l.qty), unit_price: type === "transfert" ? 0 : num(l.unit_price), discount_pct: type === "transfert" ? 0 : num(l.discount_pct), vat_rate: type === "transfert" ? 0 : num(l.vat_rate) })) };
      if (meta.p === "c") payload.customer_id = $("#d_party", el).value || null; if (meta.p === "s") payload.supplier_id = $("#d_party", el).value || null;
      if (meta.stock && type !== "transfert") payload.affect_stock = $("#d_aff", el).checked;
      const id = must(await sb.rpc("create_document", { p: payload }));
      await loadMaster(["stock"]); m.close(); toast(t("saved")); after(id); viewDoc(id, after);
    } catch (err) { $("#ferr", el).textContent = err.message || String(err); btn.disabled = false; }
  };
}

// ---------- payment ----------
export async function paymentForm({ doc, direction, customer_id, supplier_id } = {}, after = () => { }) {
  const dir = doc ? (doc.type === "achat" ? "out" : "in") : direction || "in";
  const accs = must(await sb.from("bank_accounts").select("*").order("id"));
  formModal({
    title: t("pay"), values: { pay_date: today(), amount: doc ? Math.max(0, Number(doc.due)) : "", direction: dir, customer_id: doc?.customer_id ?? customer_id, supplier_id: doc?.supplier_id ?? supplier_id, cleared: true },
    fields: [
      ...(doc ? [] : [{ k: "direction", label: "Sens", type: "select", blank: false, options: [{ v: "in", l: "Encaissement (client)" }, { v: "out", l: "Décaissement (fournisseur)" }] }, { k: "customer_id", label: t("client"), type: "select", options: () => idSel(M.customers) }, { k: "supplier_id", label: t("supplier"), type: "select", options: () => idSel(M.suppliers) }]),
      { k: "amount", label: t("amount"), type: "number", req: 1 }, { k: "pay_date", label: t("date"), type: "date" },
      { k: "method", label: t("method"), type: "select", options: () => optSel(optList("payment_method").filter(x => x !== "Non payé")) }, { k: "reference", label: "N° chèque / virement" },
      { k: "due_date", label: "Échéance (chèque/effet)", type: "date" }, { k: "bank_account_id", label: t("bank"), type: "select", options: () => idSel(accs) },
      { k: "cleared", label: "Encaissé / décaissé (sinon en attente)", type: "checkbox" }, { k: "note", label: t("notes"), full: 1 }],
    onSave: async v => {
      if (!(v.amount > 0)) throw new Error("Montant invalide");
      if (doc && v.amount > Number(doc.due) + 0.005 && !confirm(`Le montant dépasse le reste à payer (${money(doc.due)}). Continuer ?`)) throw new Error("Annulé");
      const row = { ...v, direction: dir, doc_id: doc?.id ?? null }; if (doc) { row.customer_id = doc.customer_id; row.supplier_id = doc.supplier_id; }
      if (dir === "in") row.supplier_id = null; else row.customer_id = null;
      const p = must(await sb.from("payments").insert(row).select().single());
      if (p.bank_account_id && p.cleared) must(await sb.from("bank_moves").insert({ account_id: p.bank_account_id, move_date: p.pay_date, label: (dir === "in" ? "Encaissement " : "Paiement ") + (doc?.number || ""), amount: dir === "in" ? p.amount : -p.amount, kind: "paiement", payment_id: p.id, reference: p.reference }));
      toast(t("saved")); after(p);
    }
  });
}

// ---------- view ----------
export async function viewDoc(id, after = () => { }) {
  const [d] = must(await sb.from("v_documents").select("*").eq("id", id)); if (!d) return toast("Introuvable", true);
  const lines = must(await sb.from("document_lines").select("*").eq("doc_id", id).order("position"));
  const pays = must(await sb.from("payments").select("*").eq("doc_id", id).order("pay_date"));
  const ref = d.ref_doc_id ? (must(await sb.from("documents").select("number,type").eq("id", d.ref_doc_id))[0]) : null;
  const meta = TYPES[d.type]; const party = d.type === "achat" ? byId(M.suppliers, d.supplier_id) : byId(M.customers, d.customer_id);
  const m = modal(`<h3>${esc(docTitle(d.type))} ${esc(d.number)} ${d.status === "annule" ? `<span class="badge bad">${t("void_status")}</span>` : ""}</h3>
   <div class="kv"><div>${t("date")}: <b>${fdate(d.doc_date)}</b></div>${d.type === "transfert" ? `<div>${nameOf(M.warehouses, d.warehouse_id)} → <b>${esc(nameOf(M.warehouses, d.to_warehouse_id))}</b></div>` : `<div>${d.type === "achat" ? t("supplier") : t("client")}: <b>${esc(party?.name || "")}</b></div>`}
   ${d.due_date && ["facture", "achat"].includes(d.type) ? `<div>${t("due_date")}: <b>${fdate(d.due_date)}</b></div>` : ""}${ref ? `<div>Réf: <b>${esc(ref.number)}</b></div>` : ""}${d.warehouse_id && d.type !== "transfert" ? `<div>${t("warehouse")}: <b>${esc(nameOf(M.warehouses, d.warehouse_id))}</b>${d.affect_stock ? "" : " (sans mouvement de stock)"}</div>` : ""}${d.payment_method ? `<div>${t("method")}: <b>${esc(d.payment_method)}</b></div>` : ""}${d.with_stamp ? `<div>${t("with_stamp")}</div>` : ""}</div>
   <div class="tw"><table><thead><tr><th>${t("description")}</th><th class="r">${t("qty")}</th><th class="r">${t("price")}</th><th class="r">${t("discount")}</th><th class="r">${t("vat")}</th><th class="r">${t("ht")}</th></tr></thead><tbody>${lines.map(l => `<tr><td>${esc(l.description)}</td><td class="r">${qty(l.qty)}</td><td class="r">${money(l.unit_price)}</td><td class="r">${l.discount_pct ? money(l.discount_pct) : ""}</td><td class="r">${money(l.vat_rate)}</td><td class="r">${money(l.line_ht)}</td></tr>`).join("")}</tbody></table></div>
   ${d.type !== "transfert" ? `<div class="tot"><div>${t("ht")}: <b>${money(d.subtotal)}</b></div><div>${t("tva")}: <b>${money(d.vat_total)}</b></div><div class="big">${t("ttc")}: <b>${money(d.total)}</b></div>${["facture", "achat"].includes(d.type) ? `<div>${t("paid")}: <b>${money(d.paid)}</b></div><div class="big">${t("due")}: <b>${money(d.due)}</b></div>` : ""}</div>` : ""}
   ${pays.length ? `<h4>${t("payments")}</h4><table><tbody>${pays.map(p => `<tr><td>${fdate(p.pay_date)}</td><td>${esc(p.method || "")}</td><td>${esc(p.reference || "")}</td><td class="r">${money(p.amount)}</td><td>${p.cleared ? "" : "(en attente)"}</td></tr>`).join("")}</tbody></table>` : ""}
   <p class="err" id="ferr"></p>
   <div class="row wrap"><button class="pri" id="v_pdf">${t("download")} PDF</button><button class="sec" id="v_print">${t("print")}</button>
   ${d.status === "valide" ? (CONV[d.type] || []).map(c => `<button class="sec" data-conv="${c}">${t("convert")} ${esc(docTitle(c).toLowerCase())}</button>`).join("") : ""}
   ${d.status === "valide" && ["facture", "achat"].includes(d.type) && Number(d.due) > 0.005 ? `<button class="pri" id="v_pay">${t("pay")}</button>` : ""}
   ${d.status === "valide" ? `<button class="del" id="v_void">${t("void")}</button>` : ""}</div>`, { wide: true });
  const el = m.el; const mk = async () => { const doc = await buildDocPdf(d, lines, party, M.settings, { refNumber: ref?.number, fromWh: nameOf(M.warehouses, d.warehouse_id), toWh: nameOf(M.warehouses, d.to_warehouse_id) }); return doc; };
  $("#v_pdf", el).onclick = async () => { try { savePdf(await mk(), d.number); } catch (e) { $("#ferr", el).textContent = e.message; } };
  $("#v_print", el).onclick = async () => { try { openPdf(await mk()); } catch (e) { $("#ferr", el).textContent = e.message; } };
  if ($("#v_pay", el)) $("#v_pay", el).onclick = () => { m.close(); paymentForm({ doc: d }, () => { after(); viewDoc(id, after); }); };
  if ($("#v_void", el)) $("#v_void", el).onclick = async () => { if (!confirm(`${t("void")} ${d.number} ?`)) return; try { must(await sb.rpc("cancel_document", { p_id: id })); await loadMaster(["stock"]); m.close(); toast(t("saved")); after(); viewDoc(id, after); } catch (e) { $("#ferr", el).textContent = e.message; } };
  $$("[data-conv]", el).forEach(b => b.onclick = async () => {
    const to = b.dataset.conv;
    if (to === "avoir") { m.close(); return docForm("avoir", { customer_id: d.customer_id, ref_doc_id: d.id, warehouse_id: d.warehouse_id, affect_stock: !!d.affect_stock || d.type === "bl", lines: lines.map(l => ({ product_id: l.product_id, description: l.description, unit: l.unit, qty: l.qty, unit_price: l.unit_price, discount_pct: l.discount_pct, vat_rate: l.vat_rate })) }, after); }
    const run = async opts => { const nid = must(await sb.rpc("convert_document", { p_src: id, p_type: to, p_opts: opts || {} })); await loadMaster(["stock"]); m.close(); toast(t("saved")); after(); viewDoc(nid, after); };
    const needWh = (to === "bl" || (to === "facture" && d.type !== "bl")) && !d.warehouse_id;
    try { if (needWh) { formModal({ title: t("convert") + " " + docTitle(to), fields: [{ k: "warehouse_id", label: t("warehouse") + " (sortie de stock)", type: "select", req: 1, options: whOptions }, { k: "with_stamp", label: t("with_stamp"), type: "checkbox", def: d.with_stamp }], onSave: async v => { await run({ warehouse_id: v.warehouse_id, with_stamp: v.with_stamp }); } }); } else await run(); }
    catch (e) { $("#ferr", el).textContent = e.message; }
  });
}

// ---------- list page ----------
export async function docsPage(el, type, st = {}) {
  st.kind = st.kind || "month"; if (!st.from) [st.from, st.to] = range(st.kind); st.f = st.f || "all";
  const load = async () => {
    el.innerHTML = `<div class="card">${t("loading")}</div>`;
    let rows = await fetchAll("v_documents", q => q.eq("type", type).gte("doc_date", st.from).lte("doc_date", st.to).order("doc_date", { ascending: false }).order("id", { ascending: false }));
    if (st.f === "unpaid") rows = rows.filter(r => r.status === "valide" && Number(r.due) > 0.005); if (st.f === "paid") rows = rows.filter(r => r.status === "valide" && Number(r.due) <= 0.005);
    const party = r => type === "achat" ? nameOf(M.suppliers, r.supplier_id) : type === "transfert" ? nameOf(M.warehouses, r.warehouse_id) + " → " + nameOf(M.warehouses, r.to_warehouse_id) : nameOf(M.customers, r.customer_id);
    const isPay = ["facture", "achat"].includes(type); const priced = type !== "transfert";
    const cols = [{ label: t("number"), get: r => r.number }, { label: t("date"), get: r => fdate(r.doc_date) }, { label: type === "achat" ? t("supplier") : type === "transfert" ? t("transfer") : t("client"), get: party },
      ...(priced ? [{ label: t("ht"), get: r => money(r.subtotal), right: 1 }, { label: t("ttc"), get: r => money(r.total), right: 1 }] : []),
      ...(isPay ? [{ label: t("paid"), get: r => money(r.paid), right: 1 }, { label: t("due"), get: r => money(r.due), right: 1 }] : []),
      { label: t("status"), get: r => r.status === "annule" ? t("void_status") : "OK", html: r => r.status === "annule" ? `<span class="badge bad">${t("void_status")}</span>` : isPay ? (Number(r.due) <= 0.005 ? `<span class="badge ok">${t("paid")}</span>` : r.due_date < today() ? `<span class="badge bad">${t("overdue")}</span>` : `<span class="badge warn">${t("due")}</span>`) : '<span class="badge ok">OK</span>' }];
    const tb = `<button class="pri" id="newdoc">${t("new")}</button>${rangeBar(st, null)}${isPay ? `<select id="pf"><option value="all">${t("all")}</option><option value="unpaid" ${st.f === "unpaid" ? "selected" : ""}>Impayés</option><option value="paid" ${st.f === "paid" ? "selected" : ""}>${t("paid")}</option></select>` : ""}`;
    const live = rows.filter(r => r.status === "valide");
    listView(el, { title: `${t(type)} (${fdate(st.from)} - ${fdate(st.to)})`, filename: type, cols, rows, toolbar: tb, search: r => r.number + " " + party(r), onRow: r => viewDoc(r.id, load), rowClass: r => r.status === "annule" ? "void" : "",
      footer: priced ? rs => { const l = rs.filter(r => r.status === "valide"); return cols.map((c, i) => i === 0 ? t("total") : c.label === t("ht") ? money(l.reduce((a, r) => a + Number(r.subtotal), 0)) : c.label === t("ttc") ? money(l.reduce((a, r) => a + Number(r.total), 0)) : c.label === t("paid") ? money(l.reduce((a, r) => a + Number(r.paid), 0)) : c.label === t("due") ? money(l.reduce((a, r) => a + Number(r.due), 0)) : ""); } : null });
    $("#newdoc", el).onclick = () => docForm(type, {}, load);
    bindRange(el, st, load, range); if ($("#pf", el)) $("#pf", el).onchange = e => { st.f = e.target.value; load(); };
  };
  await load();
}
