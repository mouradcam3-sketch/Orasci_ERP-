import { money, qty, fdate, amountWords, download, esc } from "./core.js";
const J = () => window.jspdf.jsPDF;
const imgCache = {};
async function loadImg(url) {
  if (!url) return null; if (imgCache[url] !== undefined) return imgCache[url];
  try {
    const r = await fetch(url); const b = await r.blob();
    const data = await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); });
    const dim = await new Promise(res => { const i = new Image(); i.onload = () => res([i.width, i.height]); i.onerror = () => res([1, 1]); i.src = data; });
    imgCache[url] = { data, fmt: /png/i.test(b.type) ? "PNG" : "JPEG", w: dim[0], h: dim[1] };
  } catch (e) { imgCache[url] = null; }
  return imgCache[url];
}
function fit(doc, im, x, y, maxW, maxH) { if (!im) return 0; const r = Math.min(maxW / im.w, maxH / im.h); const w = im.w * r, h = im.h * r; try { doc.addImage(im.data, im.fmt, x, y, w, h); } catch (e) { return 0; } return h; }
const TITLES = { devis: "DEVIS", bc: "BON DE COMMANDE", bl: "BON DE LIVRAISON", facture: "FACTURE", avoir: "AVOIR", transfert: "BON DE TRANSFERT", achat: "BON D'ACHAT" };
export const docTitle = ty => TITLES[ty] || ty.toUpperCase();
const legalLine = s => [s.ice && "ICE : " + s.ice, s.if_no && "IF : " + s.if_no, s.rc && "RC : " + s.rc + (s.tribunal ? " (" + s.tribunal + ")" : ""), s.tp_no && "TP : " + s.tp_no, s.cnss && "CNSS : " + s.cnss].filter(Boolean).join("  |  ");
function companyBlock(doc, s, x, y) {
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(s.company_name || "", x, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
  const lines = [s.address, s.city, s.phone && "Tél : " + s.phone, s.email, s.website].filter(Boolean);
  lines.forEach((l, i) => doc.text(String(l), x, y + 5 + i * 4)); return y + 5 + lines.length * 4;
}
function footer(doc, s) {
  const n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setDrawColor(150); doc.line(14, H - 18, W - 14, H - 18); doc.setFontSize(7.5); doc.setTextColor(80);
    const l = legalLine(s); if (l) doc.text(l, W / 2, H - 13, { align: "center" });
    if (s.footer_note) doc.text(String(s.footer_note).slice(0, 160), W / 2, H - 9.5, { align: "center" });
    doc.text(`Page ${i}/${n}`, W - 14, H - 5, { align: "right" }); doc.setTextColor(0);
  }
}
export async function buildDocPdf(d, lines, party, s, extra = {}) {
  const doc = new (J())({ unit: "mm", format: "a4" }); const W = doc.internal.pageSize.getWidth();
  const logo = await loadImg(s.logo_url); let y = 14, lh = 0;
  if (logo) lh = fit(doc, logo, 14, y, 42, 22);
  const cy = companyBlock(doc, s, 14, y + (lh ? lh + 5 : 4));
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text(docTitle(d.type), W - 14, y + 6, { align: "right" });
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text("N° " + d.number, W - 14, y + 13, { align: "right" }); doc.text("Date : " + fdate(d.doc_date), W - 14, y + 18, { align: "right" });
  if (d.due_date && ["facture", "achat"].includes(d.type)) doc.text("Échéance : " + fdate(d.due_date), W - 14, y + 23, { align: "right" });
  if (d.status === "annule") { doc.setTextColor(200, 0, 0); doc.setFont("helvetica", "bold"); doc.text("ANNULÉ", W - 14, y + 28, { align: "right" }); doc.setTextColor(0); doc.setFont("helvetica", "normal"); }
  let by = Math.max(cy, y + 34) + 4;
  // party box
  doc.setDrawColor(120); doc.roundedRect(W / 2 + 5, by, W / 2 - 19, 30, 1.5, 1.5);
  doc.setFontSize(8); doc.setTextColor(100);
  if (d.type === "transfert") { doc.text("TRANSFERT", W / 2 + 8, by + 5); doc.setTextColor(0); doc.setFontSize(10); doc.text("De : " + (extra.fromWh || ""), W / 2 + 8, by + 12); doc.text("Vers : " + (extra.toWh || ""), W / 2 + 8, by + 18); if (extra.refNumber) doc.text("Réf : " + extra.refNumber, W / 2 + 8, by + 24); }
  else {
    doc.text(d.type === "achat" ? "FOURNISSEUR" : "CLIENT", W / 2 + 8, by + 5); doc.setTextColor(0); doc.setFontSize(10); doc.setFont("helvetica", "bold");
    doc.text(String(party?.name || ""), W / 2 + 8, by + 11); doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
    const pl = [[party?.address, party?.city].filter(Boolean).join(", "), party?.ice && "ICE : " + party.ice, party?.if_no && "IF : " + party.if_no, party?.phone && "Tél : " + party.phone].filter(Boolean);
    pl.slice(0, 4).forEach((l, i) => doc.text(String(l), W / 2 + 8, by + 16 + i * 4));
    if (extra.refNumber) { doc.setFontSize(8); doc.text("Réf : " + extra.refNumber, 14, by + 6); }
  }
  const priced = d.type !== "transfert";
  const head = priced ? [["Désignation", "Qté", "Unité", "PU HT", "Rem.%", "TVA%", "Total HT"]] : [["Désignation", "Qté", "Unité"]];
  const body = lines.map(l => priced ? [l.description, qty(l.qty), l.unit || "", money(l.unit_price), l.discount_pct ? money(l.discount_pct) : "", money(l.vat_rate), money(l.line_ht)] : [l.description, qty(l.qty), l.unit || ""]);
  doc.autoTable({ head, body, startY: by + 36, theme: "grid", styles: { fontSize: 8.5, cellPadding: 1.8 }, headStyles: { fillColor: [20, 33, 61], textColor: 255 },
    columnStyles: priced ? { 1: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" } } : { 1: { halign: "right" } }, margin: { left: 14, right: 14, bottom: 24 } });
  let ey = doc.lastAutoTable.finalY + 6; const H = doc.internal.pageSize.getHeight();
  if (priced) {
    const byRate = {}; lines.forEach(l => { byRate[l.vat_rate] = (byRate[l.vat_rate] || 0) + Number(l.line_vat); });
    const rows = [["Total HT", money(d.subtotal)], ...Object.entries(byRate).map(([r, v]) => ["TVA " + money(r) + " %", money(v)]), ["Total TTC (" + (d.currency || "MAD") + ")", money(d.total)]];
    const need = rows.length * 6 + 40; if (ey + need > H - 22) { doc.addPage(); ey = 16; }
    doc.autoTable({ body: rows, startY: ey, theme: "grid", tableWidth: 70, margin: { left: W - 14 - 70 }, styles: { fontSize: 9, cellPadding: 1.8 }, columnStyles: { 1: { halign: "right" } },
      didParseCell: h => { if (h.row.index === rows.length - 1) { h.cell.styles.fontStyle = "bold"; h.cell.styles.fillColor = [230, 233, 240]; } } });
    ey = doc.lastAutoTable.finalY + 6;
    doc.setFontSize(8.5); doc.setFont("helvetica", "italic");
    const lab = d.type === "facture" ? "Arrêtée la présente facture" : d.type === "avoir" ? "Arrêté le présent avoir" : d.type === "devis" ? "Arrêté le présent devis" : "Arrêté le présent document";
    const wr = doc.splitTextToSize(`${lab} à la somme de : ${amountWords(Number(d.total))}.`, 110); doc.text(wr, 14, ey - 2); doc.setFont("helvetica", "normal");
    ey = Math.max(ey, ey - 2 + wr.length * 4) + 3;
    const info = [d.payment_method && "Mode de paiement : " + d.payment_method, ["facture", "achat"].includes(d.type) && s.bank_name && s.rib && "Banque : " + s.bank_name + " - RIB : " + s.rib, d.notes && "Notes : " + d.notes, d.type === "devis" && s.terms].filter(Boolean);
    info.forEach(l => { const w = doc.splitTextToSize(String(l), 110); if (ey + w.length * 4 > H - 60) { doc.addPage(); ey = 16; } doc.text(w, 14, ey); ey += w.length * 4 + 1; });
  } else if (d.notes) { doc.setFontSize(8.5); doc.text(doc.splitTextToSize("Notes : " + d.notes, 120), 14, ey); ey += 10; }
  // stamp / signature
  const sy = Math.min(Math.max(ey + 4, 0), H - 58); if (sy + 36 > H - 20) { doc.addPage(); }
  const sy2 = sy + 36 > H - 20 ? 20 : sy;
  doc.setFontSize(8.5); doc.setDrawColor(150); doc.rect(W - 14 - 62, sy2, 62, 34); doc.text("Cachet et signature", W - 14 - 31, sy2 + 4.5, { align: "center" });
  if (d.with_stamp && s.stamp_url) { const st = await loadImg(s.stamp_url); fit(doc, st, W - 14 - 58, sy2 + 7, 54, 25); }
  footer(doc, s); return doc;
}
export const savePdf = (doc, name) => doc.save(name + ".pdf");
export function openPdf(doc) { const u = doc.output("bloburl"); const w = window.open(u, "_blank"); if (!w) doc.save("document.pdf"); }
export async function buildTablePdf(title, sub, head, rows, s, opt = {}) {
  const doc = new (J())({ unit: "mm", format: "a4", orientation: opt.landscape || head.length > 7 ? "landscape" : "portrait" }); const W = doc.internal.pageSize.getWidth();
  const logo = await loadImg(s.logo_url); let x = 14; if (logo) { const h = fit(doc, logo, 14, 10, 30, 14); x = 14; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text(s.company_name || "", W - 14, 14, { align: "right" });
  doc.setFontSize(15); doc.text(title, 14, logo ? 32 : 20); doc.setFont("helvetica", "normal"); doc.setFontSize(9); if (sub) doc.text(sub, 14, logo ? 38 : 26);
  doc.autoTable({ head: [head], body: rows, foot: opt.foot ? [opt.foot] : undefined, startY: logo ? 42 : 30, theme: "grid", styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: [20, 33, 61], textColor: 255 }, footStyles: { fillColor: [230, 233, 240], textColor: 0, fontStyle: "bold" },
    columnStyles: Object.fromEntries((opt.right || []).map(i => [i, { halign: "right" }])), margin: { left: 14, right: 14, bottom: 20 } });
  footer(doc, s); return doc;
}
