import { sb, $, $$, esc, t, money, qty, fdate, today, range, must, toast } from "./core.js";
import { M, loadMaster, stockOf, rangeBar, bindRange } from "./ui.js";
import { checklist } from "./extras.js";
import { docForm, paymentForm, customerQuickAdd, productQuickAdd } from "./docs.js";
function chart(months) {
  const W = 640, H = 230, p = 30, n = months.length, max = Math.max(1, ...months.flatMap(m => [m.sales, m.purchases, m.expenses])); const bw = (W - p * 2) / n;
  const col = { sales: "#2a6df4", purchases: "#f59e0b", expenses: "#ef4444" };
  const bars = months.map((m, i) => ["sales", "purchases", "expenses"].map((k, j) => { const h = (m[k] / max) * (H - p * 2); const x = p + i * bw + j * (bw / 3.4) + 2; return `<rect x="${x}" y="${H - p - h}" width="${bw / 3.6}" height="${h}" fill="${col[k]}"><title>${m.month} ${k}: ${money(m[k])}</title></rect>`; }).join("") + `<text x="${p + i * bw + bw / 2}" y="${H - 10}" font-size="9" text-anchor="middle" fill="#666">${m.month.slice(5)}/${m.month.slice(2, 4)}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart"><line x1="${p}" y1="${H - p}" x2="${W - p}" y2="${H - p}" stroke="#ccc"/>${bars}<text x="${p}" y="12" font-size="10" fill="#666">max ${money(max)}</text></svg><div class="legend"><span><i style="background:${col.sales}"></i>${t("sales_ht")}</span><span><i style="background:${col.purchases}"></i>${t("purchases_ht")}</span><span><i style="background:${col.expenses}"></i>${t("expenses")}</span></div>`;
}
export async function dashPage(el, st = {}, nav) {
  st.kind = st.kind || "month"; if (!st.from) [st.from, st.to] = range(st.kind);
  const load = async () => {
    el.innerHTML = `<div class="tb">${rangeBar(st)}</div><div class="card">${t("loading")}</div>`; bindRange(el, st, load, range);
    await loadMaster(["products", "stock", "customers", "warehouses"]);
    const s = must(await sb.rpc("dashboard_stats", { p_from: st.from, p_to: st.to }));
    const k = (l, v, c = "") => `<div class="card kpi-card ${c}"><small>${l}</small><div class="kpi">${money(v)}</div></div>`;
    const low = M.products.filter(p => p.active !== false && Number(p.min_stock) > 0 && stockOf(p.id) <= Number(p.min_stock));
    const res = Number(s.sales_ht) - Number(s.purchases_ht) - Number(s.expenses) + Number(s.other_income);
    el.innerHTML = `<div class="tb">${rangeBar(st)}<span class="grow"></span><button class="pri" data-q="facture">+ ${t("facture_1")}</button><button class="sec" data-q="devis">+ ${t("devis_1")}</button><button class="sec" data-q="client">+ ${t("client")}</button><button class="sec" data-q="produit">+ ${t("product")}</button><button class="sec" data-q="paiement">+ ${t("pay")}</button></div>
     ${checklist()}<div class="cards">${k(t("sales_ht"), s.sales_ht)}${k(t("purchases_ht"), s.purchases_ht)}${k(t("expenses"), s.expenses)}${k(t("incomes"), s.other_income)}${k(t("cash_in"), s.cash_in, "pos")}${k(t("cash_out"), s.cash_out)}${k(t("balance_act"), res, res < 0 ? "neg" : "pos")}</div>
     <div class="cards">${k(t("receivables"), s.receivables)}${k(t("overdue"), s.overdue, Number(s.overdue) > 0 ? "neg" : "")}${k(t("payables"), s.payables)}${k(t("stock_value"), s.stock_value)}</div>
     <div class="card"><h3>${t("last12")}</h3>${chart(s.months)}</div>
     <div class="two"><div class="card"><h3>${t("top_customers")}</h3><table><tbody>${s.top_customers.map(c => `<tr><td>${esc(c.name)}</td><td class="r">${money(c.total)}</td></tr>`).join("") || `<tr><td class="empty">${t("none")}</td></tr>`}</tbody></table></div>
     <div class="card"><h3>${t("top_products")}</h3><table><tbody>${s.top_products.map(c => `<tr><td>${esc(c.name)}</td><td class="r">${qty(c.qty)}</td><td class="r">${money(c.total)}</td></tr>`).join("") || `<tr><td class="empty">${t("none")}</td></tr>`}</tbody></table></div></div>
     ${low.length ? `<div class="card warnbox"><h3>${t("low_stock")} (${low.length})</h3>${low.slice(0, 12).map(p => `<div>${esc(p.name)}: <b class="neg">${qty(stockOf(p.id))}</b> / min ${qty(p.min_stock)}</div>`).join("")}</div>` : ""}`;
    bindRange(el, st, load, range);
    $$("[data-q]", el).forEach(b => b.onclick = () => { const q = b.dataset.q; if (q === "facture" || q === "devis") docForm(q, {}, load); else if (q === "client") customerQuickAdd(); else if (q === "produit") productQuickAdd(); else paymentForm({}, load); });
  };
  await load();
}
