import { sb, $, $$, esc, t, money, fetchAll, must, toast, exportCSV, exportXLS, printTable, today } from "./core.js";
import { buildTablePdf } from "./pdf.js";
export const M = { me: null, settings: {}, warehouses: [], customers: [], suppliers: [], products: [], opts: {}, stock: [] };
export const byId = (arr, id) => arr.find(x => String(x.id) === String(id));
export const nameOf = (arr, id) => byId(arr, id)?.name || "";
export async function loadMaster(which) {
  const all = !which; const w = a => all || which.includes(a);
  const jobs = [];
  if (w("settings")) jobs.push(sb.from("settings").select("*").eq("id", 1).single().then(r => { M.settings = must(r); }));
  if (w("warehouses")) jobs.push(fetchAll("warehouses", q => q.order("id")).then(r => { M.warehouses = r; }));
  if (w("customers")) jobs.push(fetchAll("customers", q => q.order("name")).then(r => { M.customers = r; }));
  if (w("suppliers")) jobs.push(fetchAll("suppliers", q => q.order("name")).then(r => { M.suppliers = r; }));
  if (w("products")) jobs.push(fetchAll("products", q => q.order("name")).then(r => { M.products = r; }));
  if (w("opts")) jobs.push(fetchAll("option_lists", q => q.order("id")).then(r => { M.opts = {}; r.forEach(o => (M.opts[o.kind] = M.opts[o.kind] || []).push(o)); }));
  if (w("stock")) jobs.push(fetchAll("stock_levels").then(r => { M.stock = r; }));
  await Promise.all(jobs);
}
export const optList = k => (M.opts[k] || []).map(o => o.label);
export const stockOf = (pid, wid) => M.stock.filter(s => s.product_id == pid && (wid == null || s.warehouse_id == wid)).reduce((a, s) => a + Number(s.qty), 0);

// ---------- modal ----------
export function modal(html, { wide = false, onClose } = {}) {
  const ov = document.createElement("div"); ov.className = "ov"; ov.innerHTML = `<div class="mod ${wide ? "wide" : ""}"><button class="x" data-close>×</button>${html}</div>`;
  document.body.appendChild(ov); document.body.classList.add("noscroll");
  const close = () => { ov.remove(); if (!$(".ov")) document.body.classList.remove("noscroll"); onClose && onClose(); };
  ov.addEventListener("mousedown", e => { if (e.target === ov) close(); });
  ov.querySelector("[data-close]").onclick = close;
  return { el: ov.firstElementChild, ov, close };
}
export const confirmBox = msg => window.confirm(msg);
export function fieldHtml(f, v) {
  const val = v ?? f.def ?? ""; const id = `f_${f.k}`; const req = f.req ? "required" : "";
  const lab = `<label for="${id}">${esc(f.label)}${f.req ? " *" : ""}</label>`;
  if (f.type === "select") { const opts = typeof f.options === "function" ? f.options() : f.options; return `<div class="fld ${f.full ? "full" : ""}">${lab}<select id="${id}" data-k="${f.k}" ${req}>${f.blank !== false ? '<option value=""></option>' : ""}${opts.map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(val) ? "selected" : ""}>${esc(o.l)}</option>`).join("")}</select></div>`; }
  if (f.type === "textarea") return `<div class="fld full">${lab}<textarea id="${id}" data-k="${f.k}" rows="3">${esc(val)}</textarea></div>`;
  if (f.type === "checkbox") return `<div class="fld chk"><label><input type="checkbox" id="${id}" data-k="${f.k}" ${val === true || val === "true" ? "checked" : ""}> ${esc(f.label)}</label></div>`;
  const ty = f.type === "number" ? "text" : f.type || "text"; const im = f.type === "number" ? 'inputmode="decimal"' : "";
  return `<div class="fld ${f.full ? "full" : ""}">${lab}<input id="${id}" data-k="${f.k}" data-type="${f.type || "text"}" type="${ty}" ${im} value="${esc(val)}" ${req} ${f.ph ? `placeholder="${esc(f.ph)}"` : ""} ${f.readonly ? "readonly" : ""}></div>`;
}
export function readFields(root, fields) {
  const o = {};
  for (const f of fields) { const el = root.querySelector(`[data-k="${f.k}"]`); if (!el) continue; let v = f.type === "checkbox" ? el.checked : el.value.trim();
    if (f.type === "number") v = v === "" ? null : parseFloat(String(v).replace(/\s/g, "").replace(",", ".")); else if (v === "") v = null; o[f.k] = v; }
  return o;
}
// generic form modal; onSave(values) may throw -> shown inline
export function formModal({ title, fields, values = {}, onSave, saveLabel, extraHtml = "" }) {
  const m = modal(`<h3>${esc(title)}</h3><form class="fgrid">${fields.map(f => fieldHtml(f, values[f.k])).join("")}${extraHtml}<p class="err full" id="ferr"></p><div class="full row"><button type="submit" class="pri">${esc(saveLabel || t("save"))}</button> <button type="button" class="sec" data-close2>${t("cancel")}</button></div></form>`);
  m.el.querySelector("[data-close2]").onclick = m.close;
  m.el.querySelector("form").onsubmit = async e => {
    e.preventDefault(); const btn = e.submitter; btn && (btn.disabled = true);
    try { const v = readFields(m.el, fields); for (const f of fields) if (f.req && (v[f.k] === null || v[f.k] === "")) throw new Error(f.label + " requis"); await onSave(v, m); m.close(); }
    catch (err) { $("#ferr", m.el).textContent = err.message || String(err); btn && (btn.disabled = false); }
  };
  return m;
}

// ---------- generic list ----------
// cols: {label, get(r) -> text, html?(r) -> html, right?, num?}
export function listView(el, o) {
  const id = "lv" + Math.random().toString(36).slice(2, 7);
  const { cols, rows } = o; let q = "";
  const filtered = () => !q ? rows : rows.filter(r => (o.search ? o.search(r) : cols.map(c => c.get(r)).join(" ")).toLowerCase().includes(q));
  const exportData = () => { const rs = filtered(); const body = rs.map(r => cols.map(c => c.get(r))); const head = cols.map(c => c.label); return { head, body, rs }; };
  el.innerHTML = `<div class="tb">${o.toolbar || ""}<input class="srch" placeholder="${t("search")}" id="${id}s"><span class="exp"><button class="sec" data-e="csv">${t("csv")}</button><button class="sec" data-e="xls">${t("excel")}</button><button class="sec" data-e="pdf">${t("pdf")}</button><button class="sec" data-e="print">${t("print")}</button></span></div><div class="tw"><table id="${id}t"></table></div>`;
  const draw = () => {
    const rs = filtered();
    const foot = o.footer ? o.footer(rs) : null;
    $(`#${id}t`, el).innerHTML = `<thead><tr>${cols.map(c => `<th class="${c.right ? "r" : ""}">${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${rs.length ? rs.map((r, i) => `<tr data-i="${i}" class="${o.onRow ? "click" : ""} ${o.rowClass ? o.rowClass(r) : ""}">${cols.map(c => `<td class="${c.right ? "r" : ""}">${c.html ? c.html(r) : esc(c.get(r))}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${cols.length}" class="empty">${t("none")}</td></tr>`}</tbody>${foot ? `<tfoot><tr>${foot.map((c, i) => `<td class="${cols[i]?.right ? "r" : ""}">${esc(c)}</td>`).join("")}</tr></tfoot>` : ""}`;
    if (o.onRow) $$("tbody tr[data-i]", el).forEach(tr => tr.onclick = ev => { if (ev.target.closest("button,a,input")) return; o.onRow(rs[+tr.dataset.i]); });
    if (o.onDraw) o.onDraw(el, rs);
  };
  draw();
  $(`#${id}s`, el).oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  $$("[data-e]", el).forEach(b => b.onclick = async () => {
    const { head, body, rs } = exportData(); const name = (o.filename || "export") + "_" + today(); const foot = o.footer ? o.footer(rs) : null;
    try {
      if (b.dataset.e === "csv") exportCSV(name, head, foot ? [...body, foot] : body);
      else if (b.dataset.e === "xls") exportXLS(name, head, foot ? [...body, foot] : body);
      else if (b.dataset.e === "print") printTable(o.title || "", head, foot ? [...body, foot] : body, (M.settings.company_name || "") + " - " + new Date().toLocaleDateString("fr-FR"));
      else { const doc = await buildTablePdf(o.title || "", new Date().toLocaleDateString("fr-FR"), head, body, M.settings, { foot, right: cols.map((c, i) => c.right ? i : -1).filter(i => i >= 0) }); doc.save(name + ".pdf"); }
    } catch (e) { toast(e.message, true); }
  });
  return { redraw: draw };
}
export const optSel = list => list.map(l => ({ v: l, l }));
export const idSel = (arr, f = x => x.name) => arr.map(x => ({ v: x.id, l: f(x) }));
export const whOptions = () => idSel(M.warehouses);
export function rangeBar(state, onChange, kinds = ["day", "week", "month", "year"]) {
  return `<span class="rb">${kinds.map(k => `<button class="sec ${state.kind === k ? "on" : ""}" data-rk="${k}">${t(k === "day" ? "today" : k)}</button>`).join("")}<input type="date" data-rf value="${state.from}"><input type="date" data-rt value="${state.to}"></span>`;
}
export function bindRange(el, state, onChange, rangeFn) {
  $$("[data-rk]", el).forEach(b => b.onclick = () => { state.kind = b.dataset.rk; [state.from, state.to] = rangeFn(state.kind); onChange(); });
  const f = $("[data-rf]", el), tt = $("[data-rt]", el);
  f.onchange = () => { state.kind = "custom"; state.from = f.value; onChange(); }; tt.onchange = () => { state.kind = "custom"; state.to = tt.value; onChange(); };
}
