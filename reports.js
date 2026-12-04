import { sb, $, $$, esc, t, money, qty, fdate, today, range, periodKey, fetchAll, chunkedIn, must, toast } from "./core.js";
import { M, byId, nameOf, listView, loadMaster, rangeBar, bindRange } from "./ui.js";
const SG = { facture: 1, avoir: -1 };
const sum = (a, f) => a.reduce((s, x) => s + Number(f(x) || 0), 0);
function groupRows(items, keyFn, cols, sort = "key") {
  const m = new Map(); for (const it of items) { const k = keyFn(it); const o = m.get(k) || { key: k, n: 0, v: cols.map(() => 0) }; o.n++; cols.forEach((c, i) => o.v[i] += c(it)); m.set(k, o); }
  const arr = [...m.values()]; arr.sort(sort === "key" ? (a, b) => String(a.key).localeCompare(String(b.key)) : (a, b) => b.v[0] - a.v[0]); return arr;
}
const GL = { day: "Jour", week: "Semaine", month: "Mois", year: "Année" };
export const REPORTS = [["synth", "Synthèse par période"], ["sales", "Ventes"], ["purchases", "Achats"], ["cash", "Encaissements / décaissements"], ["expenses", "Dépenses"], ["income", "Revenus"], ["profit", "Bénéfice (marge estimée)"], ["stock", "Stock valorisé"], ["unpaid", "Impayés clients"], ["payables", "Dettes fournisseurs"]];
const BYOPT = { sales: [["period", "Par période"], ["customer", "Par client"], ["product", "Par produit"], ["warehouse", "Par dépôt"]], purchases: [["period", "Par période"], ["supplier", "Par fournisseur"], ["product", "Par produit"], ["warehouse", "Par dépôt"]], cash: [["period", "Par période"], ["method", "Par mode de paiement"]], expenses: [["category", "Par catégorie"], ["period", "Par période"], ["supplier", "Par fournisseur"]], income: [["period", "Par période"]], stock: [["warehouse", "Par dépôt"], ["product", "Par produit"]], unpaid: [["detail", "Détail des factures"], ["customer", "Âge des créances par client"]], payables: [["detail", "Détail"], ["supplier", "Par fournisseur"]], synth: [["period", "Par période"]], profit: [["period", "Par période"]] };

async function docsInRange(types, st) { return fetchAll("v_documents", q => q.in("type", types).eq("status", "valide").gte("doc_date", st.from).lte("doc_date", st.to)); }
async function linesOf(docs) { return docs.length ? chunkedIn("document_lines", "doc_id", docs.map(d => d.id)) : []; }
const R = (head, rows, foot, right, note) => ({ head, rows, foot, right: right || head.map((_, i) => i).filter(i => i > 0), note });

async function build(st) {
  const g = st.gran, by = st.by;
  const pk = d => { const k = periodKey(d, g); return g === "day" ? fdate(k) : g === "month" ? k.slice(5) + "/" + k.slice(0, 4) : k; };
  if (st.rep === "sales" || st.rep === "purchases") {
    const types = st.rep === "sales" ? ["facture", "avoir"] : ["achat"]; const sg = d => SG[d.type] || 1; const docs = await docsInRange(types, st);
    if (by === "product") { const ls = await linesOf(docs); const dm = {}; docs.forEach(d => dm[d.id] = d); const rows = groupRows(ls, l => l.description, [l => Number(l.qty) * sg(dm[l.doc_id]), l => Number(l.line_ht) * sg(dm[l.doc_id])], "val"); return R(["Produit", "Quantité", "Total HT"], rows.map(r => [r.key, qty(r.v[0]), money(r.v[1])]), ["Total", qty(sum(rows, r => r.v[0])), money(sum(rows, r => r.v[1]))]); }
    const keyFn = by === "customer" ? d => nameOf(M.customers, d.customer_id) || "-" : by === "supplier" ? d => nameOf(M.suppliers, d.supplier_id) || "-" : by === "warehouse" ? d => nameOf(M.warehouses, d.warehouse_id) || "Sans dépôt" : d => pk(d.doc_date);
    const rows = groupRows(docs, keyFn, [d => Number(d.subtotal) * sg(d), d => Number(d.vat_total) * sg(d), d => Number(d.total) * sg(d)], by === "period" ? "key" : "val");
    return R([by === "period" ? GL[g] : by === "customer" ? "Client" : by === "supplier" ? "Fournisseur" : "Dépôt", "Documents", "Total HT", "TVA", "Total TTC"], rows.map(r => [r.key, r.n, money(r.v[0]), money(r.v[1]), money(r.v[2])]), ["Total", sum(rows, r => r.n), money(sum(rows, r => r.v[0])), money(sum(rows, r => r.v[1])), money(sum(rows, r => r.v[2]))]);
  }
  if (st.rep === "cash") {
    const p = await fetchAll("payments", q => q.gte("pay_date", st.from).lte("pay_date", st.to).eq("cleared", true)); const sgn = x => x.direction === "in" ? 1 : -1;
    const rows = groupRows(p, by === "method" ? x => x.method || "-" : x => pk(x.pay_date), [x => x.direction === "in" ? Number(x.amount) : 0, x => x.direction === "out" ? Number(x.amount) : 0], by === "method" ? "val" : "key");
    return R([by === "method" ? "Mode" : GL[g], "Encaissé", "Décaissé", "Net"], rows.map(r => [r.key, money(r.v[0]), money(r.v[1]), money(r.v[0] - r.v[1])]), ["Total", money(sum(rows, r => r.v[0])), money(sum(rows, r => r.v[1])), money(sum(rows, r => r.v[0] - r.v[1]))]);
  }
  if (st.rep === "expenses") {
    const e = await fetchAll("expenses", q => q.gte("exp_date", st.from).lte("exp_date", st.to)); const kf = by === "period" ? x => pk(x.exp_date) : by === "supplier" ? x => nameOf(M.suppliers, x.supplier_id) || "-" : x => x.category || "Non classé";
    const rows = groupRows(e, kf, [x => Number(x.amount), x => Number(x.vat_amount || 0)], by === "period" ? "key" : "val");
    return R([by === "period" ? GL[g] : by === "supplier" ? "Fournisseur" : "Catégorie", "Nombre", "Montant TTC", "dont TVA"], rows.map(r => [r.key, r.n, money(r.v[0]), money(r.v[1])]), ["Total", sum(rows, r => r.n), money(sum(rows, r => r.v[0])), money(sum(rows, r => r.v[1]))]);
  }
  if (st.rep === "income") {
    const p = await fetchAll("payments", q => q.gte("pay_date", st.from).lte("pay_date", st.to).eq("direction", "in").eq("cleared", true)); const inc = await fetchAll("incomes", q => q.gte("inc_date", st.from).lte("inc_date", st.to));
    const items = [...p.map(x => ({ d: x.pay_date, a: Number(x.amount), c: 0 })), ...inc.map(x => ({ d: x.inc_date, a: 0, c: Number(x.amount) }))]; const rows = groupRows(items, x => pk(x.d), [x => x.a, x => x.c]);
    return R([GL[g], "Encaissements clients", "Autres revenus", "Total"], rows.map(r => [r.key, money(r.v[0]), money(r.v[1]), money(r.v[0] + r.v[1])]), ["Total", money(sum(rows, r => r.v[0])), money(sum(rows, r => r.v[1])), money(sum(rows, r => r.v[0] + r.v[1]))]);
  }
  if (st.rep === "synth" || st.rep === "profit") {
    const docs = await docsInRange(["facture", "avoir", "achat"], st); const e = await fetchAll("expenses", q => q.gte("exp_date", st.from).lte("exp_date", st.to)); const inc = await fetchAll("incomes", q => q.gte("inc_date", st.from).lte("inc_date", st.to)); const p = await fetchAll("payments", q => q.gte("pay_date", st.from).lte("pay_date", st.to).eq("cleared", true));
    const keys = new Set(); const mk = () => ({ s: 0, a: 0, ex: 0, oi: 0, ci: 0, co: 0, cogs: 0 }); const o = {}; const get = d => { const k = pk(d); keys.add(k); return o[k] = o[k] || mk(); };
    docs.forEach(d => { const x = get(d.doc_date); if (d.type === "achat") x.a += Number(d.subtotal); else x.s += Number(d.subtotal) * SG[d.type]; }); e.forEach(r => get(r.exp_date).ex += Number(r.amount)); inc.forEach(r => get(r.inc_date).oi += Number(r.amount)); p.forEach(r => { const x = get(r.pay_date); if (r.direction === "in") x.ci += Number(r.amount); else x.co += Number(r.amount); });
    if (st.rep === "profit") { const sd = docs.filter(d => d.type !== "achat"); const ls = await linesOf(sd); const dm = {}; sd.forEach(d => dm[d.id] = d); ls.forEach(l => { const d = dm[l.doc_id]; const pr = byId(M.products, l.product_id); get(d.doc_date).cogs += Number(l.qty) * Number(pr?.buy_price || 0) * SG[d.type]; }); }
    const ks = [...keys].sort();
    if (st.rep === "synth") return R([GL[g], "Ventes HT", "Achats HT", "Dépenses", "Autres revenus", "Encaissé", "Décaissé", "Solde d'activité"], ks.map(k => { const x = o[k]; return [k, money(x.s), money(x.a), money(x.ex), money(x.oi), money(x.ci), money(x.co), money(x.s - x.a - x.ex + x.oi)]; }), ["Total", ...["s", "a", "ex", "oi", "ci", "co"].map(f => money(sum(ks, k => o[k][f]))), money(sum(ks, k => o[k].s - o[k].a - o[k].ex + o[k].oi))], null, "Solde d'activité = ventes HT - achats HT - dépenses + autres revenus (flux simple, hors variation de stock).");
    return R([GL[g], "Ventes HT", "Coût d'achat des ventes", "Marge brute", "Dépenses", "Autres revenus", "Résultat estimé"], ks.map(k => { const x = o[k]; return [k, money(x.s), money(x.cogs), money(x.s - x.cogs), money(x.ex), money(x.oi), money(x.s - x.cogs - x.ex + x.oi)]; }), ["Total", money(sum(ks, k => o[k].s)), money(sum(ks, k => o[k].cogs)), money(sum(ks, k => o[k].s - o[k].cogs)), money(sum(ks, k => o[k].ex)), money(sum(ks, k => o[k].oi)), money(sum(ks, k => o[k].s - o[k].cogs - o[k].ex + o[k].oi))], null, "Estimation : le coût d'achat utilise le prix d'achat actuel de chaque produit. À vérifier avec votre comptable.");
  }
  if (st.rep === "stock") {
    await loadMaster(["stock", "products", "warehouses"]);
    if (by === "product") { const rows = M.products.map(p => { const q = M.warehouses.map(w => Number(M.stock.find(s => s.product_id == p.id && s.warehouse_id == w.id)?.qty || 0)); const tot = sum(q, x => x); return [p.sku || "", p.name, ...q.map(qty), qty(tot), money(Number(p.buy_price || 0)), money(tot * Number(p.buy_price || 0)), tot]; }); return R(["Réf.", "Produit", ...M.warehouses.map(w => w.name), "Total", "PA unitaire", "Valeur"], rows.map(r => r.slice(0, -1)), ["", "Total", ...M.warehouses.map(() => ""), "", "", money(sum(M.products, p => stockTotal(p) * Number(p.buy_price || 0)))], [2 + 0, ...M.warehouses.map((_, i) => 2 + i), 2 + M.warehouses.length, 3 + M.warehouses.length, 4 + M.warehouses.length].slice(0)); }
    const rows = M.warehouses.map(w => { const ss = M.stock.filter(s => s.warehouse_id == w.id); const val = sum(ss, s => Number(s.qty) * Number(byId(M.products, s.product_id)?.buy_price || 0)); return [w.name, ss.filter(s => Number(s.qty) > 0).length, qty(sum(ss, s => s.qty)), money(val), val]; });
    return R(["Dépôt", "Références en stock", "Quantité totale", "Valeur (prix d'achat)"], rows.map(r => r.slice(0, 4)), ["Total", "", "", money(sum(rows, r => r[4]))]);
  }
  if (st.rep === "unpaid" || st.rep === "payables") {
    const pay = st.rep === "payables"; const rows0 = (await fetchAll("v_documents", q => q.eq("type", pay ? "achat" : "facture").eq("status", "valide").lte("doc_date", st.to))).filter(d => Number(d.due) > 0.005); const td = today();
    const late = d => Math.max(0, Math.round((new Date(td) - new Date(d.due_date || d.doc_date)) / 864e5)); const pn = d => pay ? nameOf(M.suppliers, d.supplier_id) : nameOf(M.customers, d.customer_id);
    if (by === "detail") { const s = rows0.sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))); return R([pay ? "Fournisseur" : "Client", "Document", "Date", "Échéance", "Total TTC", "Payé", "Reste", "Retard (j)"], s.map(d => [pn(d), d.number, fdate(d.doc_date), fdate(d.due_date), money(d.total), money(d.paid), money(d.due), late(d)]), ["Total", "", "", "", money(sum(s, d => d.total)), money(sum(s, d => d.paid)), money(sum(s, d => d.due)), ""], [4, 5, 6, 7]); }
    const b = [0, 0, 0, 0, 0]; const m = {}; rows0.forEach(d => { const l = late(d); const i = l <= 0 ? 0 : l <= 30 ? 1 : l <= 60 ? 2 : l <= 90 ? 3 : 4; const k = pn(d) || "-"; m[k] = m[k] || [0, 0, 0, 0, 0]; m[k][i] += Number(d.due); b[i] += Number(d.due); });
    const arr = Object.entries(m).sort((a, c) => sum(c[1], x => x) - sum(a[1], x => x)); return R([pay ? "Fournisseur" : "Client", "Non échu", "1-30 j", "31-60 j", "61-90 j", "+90 j", "Total"], arr.map(([k, v]) => [k, ...v.map(money), money(sum(v, x => x))]), ["Total", ...b.map(money), money(sum(b, x => x))]);
  }
  return R(["-"], [], null);
}
const stockTotal = p => M.stock.filter(s => s.product_id == p.id).reduce((a, s) => a + Number(s.qty), 0);

export async function reportsPage(el, st = {}) {
  st.kind = st.kind || "month"; if (!st.from) [st.from, st.to] = range(st.kind); st.rep = st.rep || "synth"; st.gran = st.gran || "day"; st.by = BYOPT[st.rep].some(x => x[0] === st.by) ? st.by : BYOPT[st.rep][0][0];
  const load = async () => {
    st.by = BYOPT[st.rep].some(x => x[0] === st.by) ? st.by : BYOPT[st.rep][0][0];
    const needG = (st.by === "period" || ["synth", "profit", "income"].includes(st.rep));
    const noRange = ["stock"].includes(st.rep);
    el.innerHTML = `<div class="tb rep"><select id="rr">${REPORTS.map(([k, l]) => `<option value="${k}" ${k === st.rep ? "selected" : ""}>${l}</option>`).join("")}</select><select id="rb">${BYOPT[st.rep].map(([k, l]) => `<option value="${k}" ${k === st.by ? "selected" : ""}>${l}</option>`).join("")}</select>${needG ? `<select id="rg">${Object.entries(GL).map(([k, l]) => `<option value="${k}" ${k === st.gran ? "selected" : ""}>${l}</option>`).join("")}</select>` : ""}${noRange ? "" : rangeBar(st)}</div><div id="rc"><div class="card">${t("loading")}</div></div>`;
    $("#rr", el).onchange = e => { st.rep = e.target.value; load(); }; $("#rb", el).onchange = e => { st.by = e.target.value; load(); }; if ($("#rg", el)) $("#rg", el).onchange = e => { st.gran = e.target.value; load(); };
    if (!noRange) bindRange(el, st, load, range);
    try {
      await loadMaster(["customers", "suppliers", "products", "warehouses", "stock"]); const r = await build(st); const box = $("#rc", el); const title = (REPORTS.find(x => x[0] === st.rep)[1]) + (noRange ? "" : ` (${fdate(st.from)} - ${fdate(st.to)})`);
      listView(box, { title, filename: "rapport_" + st.rep, rows: r.rows, cols: r.head.map((h, i) => ({ label: h, right: r.right.includes(i), get: row => row[i] })), footer: r.foot ? () => r.foot : null });
      if (r.note) box.insertAdjacentHTML("beforeend", `<p class="hint">${esc(r.note)}</p>`);
    } catch (e) { $("#rc", el).innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
  };
  await load();
}
