import { sb, $, $$, esc, t, getLang, addDict, money } from "./core.js";
import { M } from "./ui.js";
import { viewDoc } from "./docs.js";
addDict({
  help: ["Aide", "مساعدة"], setup: ["Mise en route", "الإعداد الأولي"], setup_sub: ["Complétez ces points pour que vos documents soient conformes.", "أكمل هذه النقاط لتكون وثائقك مطابقة."],
  search_ph: ["Rechercher (client, produit, n° de document)…  /", "بحث (زبون، منتج، رقم وثيقة)…  /"], no_result: ["Aucun résultat", "لا توجد نتائج"], done: ["Fait", "تم"], todo: ["À faire", "ناقص"]
});
const L = (fr, ar) => getLang() === "ar" ? ar : fr;
export function checklist() {
  const s = M.settings || {};
  const items = [
    [!!s.company_name, L("Nom de la société", "اسم الشركة"), "settings"], [!!s.ice, "ICE", "settings"], [!!s.if_no, L("Identifiant fiscal (IF)", "التعريف الجبائي (IF)"), "settings"],
    [!!s.rc, L("RC et tribunal", "السجل التجاري والمحكمة"), "settings"], [!!s.address, L("Adresse", "العنوان"), "settings"], [!!s.logo_url, "Logo", "settings"], [!!s.stamp_url, L("Cachet (image)", "الطابع (صورة)"), "settings"],
    [!!s.bank_name || !!s.rib, L("Banque / RIB", "البنك / RIB"), "settings"], [(M.warehouses || []).length > 0, L("Dépôts (Casablanca, Atlas…)", "المستودعات"), "settings"],
    [s.vat_rate != null, L("TVA par défaut confirmée", "الضريبة الافتراضية"), "settings"], [(M.products || []).length > 0, L("Premier produit", "أول منتج"), "products"], [(M.customers || []).length > 0, L("Premier client", "أول زبون"), "customers"]
  ];
  const left = items.filter(i => !i[0]).length; if (!left) return "";
  return `<div class="card warnbox"><h3>${t("setup")} (${items.length - left}/${items.length})</h3><small>${t("setup_sub")}</small><div class="chk-list">${items.map(([ok, l, h]) => `<a href="#/${h}" class="${ok ? "ok" : "ko"}">${ok ? "✔" : "○"} ${esc(l)}</a>`).join("")}</div></div>`;
}
export function helpPage(el) {
  const fr = getLang() !== "ar";
  const S = fr ? [
    ["1. Premiers pas", "Allez dans Paramètres : renseignez société, ICE, IF, RC, adresse, banque, logo et cachet. Créez vos dépôts (ex. Casablanca, Atlas). Le taux de TVA par défaut est 20 % et reste modifiable ligne par ligne."],
    ["2. Produits et stock", "Produits : ajoutez référence, prix d'achat et de vente, stock minimum. Stock : voir les niveaux par dépôt, faire un transfert entre dépôts (bon de transfert PDF) ou un ajustement. Un achat augmente le stock, un BL ou une facture le diminue (jamais deux fois pour une facture issue d'un BL)."],
    ["3. Ventes", "Ventes : devis, bon de commande, BL, facture, avoir. Utilisez « Convertir » pour passer d'un document au suivant. La numérotation est continue. Une facture ne se supprime pas : on l'annule ou on fait un avoir."],
    ["4. Paiements", "Depuis un document, « Enregistrer un paiement » (espèces, chèque, virement, effet). Les modes sont modifiables dans Paramètres. Les soldes clients et fournisseurs et les retards apparaissent dans Rapports > Impayés."],
    ["5. Documents PDF", "Chaque document a Télécharger PDF et Imprimer, avec ou sans cachet (case « Avec cachet »). Les documents sont toujours en français."],
    ["6. Rapports et exports", "Rapports : jour, semaine, mois, année, par client, produit ou dépôt. Chaque liste et chaque rapport a CSV, Excel, PDF et Imprimer."],
    ["7. Raccourcis", "Touche / : recherche rapide. Boutons « + » du tableau de bord : facture, devis, client, produit."],
    ["8. Utilisateurs", "L'administrateur crée les comptes dans Utilisateurs et choisit le rôle. Un compte désactivé ne voit plus rien."]
  ] : [
    ["1. البداية", "من الإعدادات: أدخل الشركة، ICE، IF، RC، العنوان، البنك، الشعار والطابع. أنشئ المستودعات (الدار البيضاء، الأطلس). الضريبة الافتراضية 20% وقابلة للتعديل لكل سطر."],
    ["2. المنتجات والمخزون", "المنتجات: المرجع وسعر الشراء والبيع والحد الأدنى. المخزون: المستويات حسب المستودع، تحويل بين المستودعات (وصل تحويل PDF) أو تعديل. الشراء يزيد المخزون والتسليم أو الفاتورة ينقصه."],
    ["3. المبيعات", "عرض ثمن، طلب شراء، وصل تسليم، فاتورة، فاتورة دائنة. استعمل «تحويل» للانتقال للوثيقة التالية. الترقيم متسلسل. الفاتورة لا تُحذف: تُلغى أو تُصحح بفاتورة دائنة."],
    ["4. الأداءات", "من الوثيقة: «تسجيل أداء» (نقدا، شيك، تحويل، كمبيالة). الطرق قابلة للتعديل في الإعدادات. الديون والتأخيرات في التقارير > غير المؤدى."],
    ["5. وثائق PDF", "كل وثيقة لها تنزيل PDF وطباعة، مع الطابع أو بدونه. الوثائق دائما بالفرنسية."],
    ["6. التقارير والتصدير", "التقارير: يوم، أسبوع، شهر، سنة، حسب الزبون أو المنتج أو المستودع. كل لائحة وتقرير فيه CSV وExcel وPDF وطباعة."],
    ["7. اختصارات", "زر / للبحث السريع. أزرار + في لوحة التحكم: فاتورة، عرض ثمن، زبون، منتج."],
    ["8. المستخدمون", "المدير ينشئ الحسابات ويحدد الدور. الحساب المعطل لا يرى شيئا."]
  ];
  el.innerHTML = `<div class="card help">${S.map(([h, p]) => `<h3>${h}</h3><p>${p}</p>`).join("")}</div>`;
}
export function initSearch() {
  const box = $("#gs"); if (!box) return; const res = $("#gsr");
  document.addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); box.focus(); } if (e.key === "Escape") { res.innerHTML = ""; box.blur(); } });
  let tm; box.oninput = () => { clearTimeout(tm); tm = setTimeout(run, 200); };
  const run = async () => {
    const q = box.value.trim().toLowerCase(); if (q.length < 2) { res.innerHTML = ""; return; }
    const has = (...v) => v.some(x => String(x || "").toLowerCase().includes(q));
    const out = [];
    (M.customers || []).filter(c => has(c.name, c.ice, c.phone, c.city)).slice(0, 5).forEach(c => out.push([L("Client", "زبون"), c.name, "#/customers"]));
    (M.suppliers || []).filter(c => has(c.name, c.ice, c.phone)).slice(0, 5).forEach(c => out.push([L("Fournisseur", "مورد"), c.name, "#/suppliers"]));
    (M.products || []).filter(p => has(p.name, p.sku, p.barcode)).slice(0, 6).forEach(p => out.push([L("Produit", "منتج"), (p.sku ? p.sku + " - " : "") + p.name, "#/products"]));
    const r = await sb.from("v_documents").select("id,number,type,total,customer_id,supplier_id").ilike("number", "%" + q + "%").limit(6);
    (r.data || []).forEach(d => out.push([d.type, `${d.number} ${(M.customers.find(c => c.id == d.customer_id) || M.suppliers.find(c => c.id == d.supplier_id) || {}).name || ""} ${money(d.total)}`, "doc:" + d.id]));
    res.innerHTML = out.length ? out.map((o, i) => `<a data-i="${i}"><small>${esc(o[0])}</small> ${esc(o[1])}</a>`).join("") : `<div class="none">${t("no_result")}</div>`;
    $$("a", res).forEach(a => a.onclick = () => { const o = out[a.dataset.i]; res.innerHTML = ""; box.value = ""; if (o[2].startsWith("doc:")) viewDoc(o[2].slice(4)); else location.hash = o[2]; });
  };
}
