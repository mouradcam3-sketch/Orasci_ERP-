import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
export const sb = window.__sbStub || window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { lock: async (n, t, fn) => await fn() } });
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nq = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
export const money = n => nf.format(Number(n) || 0).replace(/[\u202f\u00a0]/g, " ");
export const qty = n => nq.format(Number(n) || 0).replace(/[\u202f\u00a0]/g, " ");
export const num = v => { const n = parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return isNaN(n) ? 0 : n; };
const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
export const fdate = s => s ? String(s).slice(0, 10).split("-").reverse().join("/") : "";
export function range(kind, ref = today()) {
  const d = new Date(ref + "T12:00:00"); const y = d.getFullYear(), m = d.getMonth();
  if (kind === "day") return [ref, ref];
  if (kind === "week") { const wd = (d.getDay() + 6) % 7; const a = addDays(ref, -wd); return [a, addDays(a, 6)]; }
  if (kind === "month") return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))];
  if (kind === "year") return [`${y}-01-01`, `${y}-12-31`];
  return [ref, ref];
}
export function weekKey(s) { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const w1 = new Date(d.getFullYear(), 0, 4); const w = 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7); return `${d.getFullYear()}-S${pad(w)}`; }
export function periodKey(s, g) { s = String(s).slice(0, 10); return g === "day" ? s : g === "week" ? weekKey(s) : g === "month" ? s.slice(0, 7) : s.slice(0, 4); }

// ---------- i18n ----------
const D = {
  app: ["ORASCI ERP", "ORASCI ERP"], logout: ["Sortir", "خروج"], lang: ["عربي", "Français"], login: ["Connexion", "تسجيل الدخول"], email: ["Email", "البريد الإلكتروني"],
  password: ["Mot de passe", "كلمة المرور"], enter: ["Entrer", "دخول"], bad_login: ["Email ou mot de passe incorrect", "البريد أو كلمة المرور غير صحيحة"],
  pending: ["Compte en attente d'activation par l'administrateur.", "الحساب في انتظار تفعيله من طرف الأدمين."],
  loading: ["Chargement...", "جاري التحميل..."],
  dash: ["Tableau de bord", "لوحة التحكم"], sales: ["Ventes", "المبيعات"], purchases: ["Achats", "المشتريات"], customers: ["Clients", "الزبناء"], suppliers: ["Fournisseurs", "الموردون"],
  products: ["Produits", "المنتجات"], stock: ["Stock", "المخزون"], payments: ["Paiements", "الأداءات"], expenses: ["Dépenses", "المصاريف"], incomes: ["Autres revenus", "مداخيل أخرى"],
  bank: ["Banque", "البنك"], customs: ["Douane", "الجمارك"], reports: ["Rapports", "التقارير"], settings: ["Paramètres", "الإعدادات"], users: ["Utilisateurs", "المستخدمون"],
  devis: ["Devis", "عروض الأثمان"], bc: ["Bons de commande", "طلبيات"], bl: ["Bons de livraison", "سندات التسليم"], facture: ["Factures", "الفواتير"], avoir: ["Avoirs", "الإشعارات الدائنة"],
  transfert: ["Bons de transfert", "سندات التحويل"], achat: ["Bons d'achat", "سندات الشراء"],
  devis_1: ["Devis", "عرض ثمن"], bc_1: ["Bon de commande", "طلبية"], bl_1: ["Bon de livraison", "سند تسليم"], facture_1: ["Facture", "فاتورة"], avoir_1: ["Avoir", "إشعار دائن"], transfert_1: ["Bon de transfert", "سند تحويل"], achat_1: ["Bon d'achat", "سند شراء"],
  top_customers: ["Meilleurs clients", "أفضل الزبناء"], top_products: ["Meilleurs produits", "أفضل المنتجات"], last12: ["12 derniers mois", "آخر 12 شهرا"], balance_act: ["Solde d'activité", "رصيد النشاط"], migrate_title: ["Mise à jour de la base de données requise", "مطلوب تحديث قاعدة البيانات"], recheck: ["Revérifier", "إعادة الفحص"],
  help: ["Aide", "مساعدة"],
  add: ["Ajouter", "إضافة"], new: ["Nouveau", "جديد"], save: ["Enregistrer", "حفظ"], cancel: ["Annuler", "إلغاء"], close: ["Fermer", "إغلاق"], delete: ["Supprimer", "حذف"], edit: ["Modifier", "تعديل"],
  search: ["Rechercher...", "بحث..."], total: ["Total", "المجموع"], actions: ["Actions", "إجراءات"], yes_confirm: ["Confirmer ?", "تأكيد؟"], saved: ["Enregistré", "تم الحفظ"],
  csv: ["CSV", "CSV"], excel: ["Excel", "Excel"], pdf: ["PDF", "PDF"], print: ["Imprimer", "طباعة"], download: ["Télécharger", "تحميل"], export: ["Exporter", "تصدير"],
  name: ["Nom", "الاسم"], phone: ["Téléphone", "الهاتف"], address: ["Adresse", "العنوان"], city: ["Ville", "المدينة"], notes: ["Notes", "ملاحظات"], date: ["Date", "التاريخ"],
  number: ["N°", "الرقم"], status: ["Statut", "الحالة"], client: ["Client", "الزبون"], supplier: ["Fournisseur", "المورد"], warehouse: ["Dépôt", "المخزن"], product: ["Produit", "المنتج"],
  sku: ["Référence", "المرجع"], unit: ["Unité", "الوحدة"], category: ["Catégorie", "الفئة"], brand: ["Marque", "العلامة"], buy_price: ["Prix d'achat", "ثمن الشراء"], sell_price: ["Prix de vente", "ثمن البيع"],
  min_stock: ["Stock minimum", "أدنى مخزون"], barcode: ["Code-barres", "الرمز الشريطي"], description: ["Description", "الوصف"], vat: ["TVA %", "TVA %"], qty: ["Qté", "الكمية"],
  price: ["Prix unitaire HT", "الثمن HT"], discount: ["Remise %", "التخفيض %"], ht: ["Total HT", "المجموع HT"], tva: ["TVA", "TVA"], ttc: ["Total TTC", "المجموع TTC"],
  paid: ["Payé", "المؤدى"], due: ["Reste", "المتبقي"], balance: ["Solde", "الرصيد"], amount: ["Montant", "المبلغ"], method: ["Mode", "الطريقة"], reference: ["Référence", "المرجع"],
  stock_value: ["Valeur du stock", "قيمة المخزون"], low_stock: ["Stock bas", "مخزون منخفض"], overdue: ["En retard", "متأخر"], receivables: ["Créances clients", "ديون الزبناء"], payables: ["Dettes fournisseurs", "ديون الموردين"],
  sales_ht: ["Ventes HT", "المبيعات HT"], purchases_ht: ["Achats HT", "المشتريات HT"], profit: ["Résultat", "النتيجة"], cash_in: ["Encaissé", "المقبوض"], cash_out: ["Décaissé", "المدفوع"],
  today: ["Aujourd'hui", "اليوم"], week: ["Semaine", "الأسبوع"], month: ["Mois", "الشهر"], year: ["Année", "السنة"], custom: ["Période", "فترة"], from: ["Du", "من"], to: ["Au", "إلى"], day: ["Jour", "اليوم"],
  company: ["Société", "الشركة"], logo: ["Logo", "الشعار"], stamp: ["Cachet", "الختم"], with_stamp: ["Avec cachet", "مع الختم"], pay_methods: ["Modes de paiement", "طرق الأداء"],
  warehouses: ["Dépôts", "المخازن"], convert: ["Convertir en", "تحويل إلى"], void: ["Annuler le document", "إلغاء الوثيقة"], void_status: ["Annulé", "ملغى"], pay: ["Enregistrer un paiement", "تسجيل أداء"],
  quick_add: ["+ Nouveau", "+ جديد"], lines: ["Lignes", "الأسطر"], add_line: ["+ Ligne", "+ سطر"], affect_stock: ["Mouvement de stock", "حركة المخزون"], due_date: ["Échéance", "الأجل"],
  transfer: ["Transfert entre dépôts", "تحويل بين المخازن"], adjust: ["Ajuster le stock", "تعديل المخزون"], moves: ["Mouvements", "الحركات"], from_wh: ["Dépôt source", "المخزن المصدر"], to_wh: ["Dépôt destination", "المخزن الوجهة"],
  none: ["Aucun résultat", "لا توجد نتائج"], role: ["Rôle", "الدور"], active: ["Actif", "نشط"], admin: ["Admin", "أدمين"], user: ["Utilisateur", "مستخدم"],
  err_generic: ["Erreur", "خطأ"], print_hint: ["Document PDF prêt", "الوثيقة جاهزة"], all: ["Tous", "الكل"], profit_note: ["Résultat estimé : ventes HT - coût d'achat des articles vendus - dépenses + autres revenus", "النتيجة التقريبية"],
};
let lang = localStorage.getItem("lang") || "fr";
export const getLang = () => lang;
export const t = k => (D[k] ? D[k][lang === "ar" ? 1 : 0] : k);
export const addDict = o => Object.assign(D, o);
export function setLang(l) { lang = l; localStorage.setItem("lang", l); document.documentElement.lang = l; document.documentElement.dir = l === "ar" ? "rtl" : "ltr"; }
setLang(lang);

// ---------- data helpers ----------
export async function fetchAll(table, build = q => q, cols = "*") {
  const out = []; const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await build(sb.from(table).select(cols)).range(from, from + size - 1);
    if (error) throw error; out.push(...data); if (data.length < size) break;
  }
  return out;
}
export async function chunkedIn(table, col, ids, cols = "*") {
  const out = []; for (let i = 0; i < ids.length; i += 150) { const { data, error } = await sb.from(table).select(cols).in(col, ids.slice(i, i + 150)); if (error) throw error; out.push(...data); } return out;
}
export const must = r => { if (r.error) throw r.error; return r.data; };

// ---------- export helpers ----------
export function download(name, blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
const cell = v => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function exportCSV(name, head, rows) { const body = [head, ...rows].map(r => r.map(cell).join(";")).join("\r\n"); download(name + ".csv", new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" })); }
export function exportXLS(name, head, rows) { const tr = r => "<tr>" + r.map(c => `<td>${esc(c)}</td>`).join("") + "</tr>"; const html = `<html><head><meta charset="utf-8"></head><body><table>${tr(head)}${rows.map(tr).join("")}</table></body></html>`; download(name + ".xls", new Blob([html], { type: "application/vnd.ms-excel" })); }
export function printTable(title, head, rows, sub = "") {
  const w = window.open("", "_blank"); if (!w) { toast("Autorisez les fenêtres pop-up pour imprimer", true); return; }
  w.document.write(`<html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial;font-size:12px;margin:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 6px;text-align:left}th{background:#eee}h2{margin:0}</style></head><body><h2>${esc(title)}</h2><p>${esc(sub)}</p><table><tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table><script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`); w.document.close();
}
export function toast(msg, bad = false) { let el = $("#toast"); if (!el) { el = document.createElement("div"); el.id = "toast"; document.body.appendChild(el); } el.textContent = msg; el.className = bad ? "bad show" : "show"; clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), bad ? 6000 : 2500); }

// ---------- number to French words ----------
const U = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const T = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];
function below100(n) { if (n < 20) return U[n]; if (n < 70) { const d = Math.floor(n / 10), u = n % 10; return T[d] + (u === 1 ? " et un" : u ? "-" + U[u] : ""); } if (n < 80) { const u = n - 60; return "soixante" + (u === 11 ? " et onze" : "-" + U[u]); } const u = n - 80; return "quatre-vingt" + (u === 0 ? "s" : "-" + U[u]); }
function below1000(n) { const c = Math.floor(n / 100), r = n % 100; let s = ""; if (c) s = (c === 1 ? "cent" : U[c] + " cent") + (c > 1 && r === 0 ? "s" : ""); if (r) s += (s ? " " : "") + below100(r); return s || ""; }
export function frWords(n) {
  n = Math.floor(n); if (n === 0) return "zéro"; const parts = []; const b = Math.floor(n / 1e9), m = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1000) % 1000, r = n % 1000;
  if (b) parts.push(below1000(b) + (b > 1 ? " milliards" : " milliard")); if (m) parts.push(below1000(m) + (m > 1 ? " millions" : " million"));
  if (k) parts.push(k === 1 ? "mille" : below1000(k).replace(/quatre-vingts$/, "quatre-vingt").replace(/cents$/, "cent") + " mille"); if (r) parts.push(below1000(r)); return parts.join(" ");
}
export function amountWords(total, cur = "dirhams") { const e = Math.floor(total + 1e-9), c = Math.round((total - e) * 100); return frWords(e) + " " + (e > 1 ? cur : cur.replace(/s$/, "")) + (c ? " et " + frWords(c) + " centimes" : ""); }
