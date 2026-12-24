import { LocalizedText } from './types';

const nl = {
  previousRow: 'Vorige rij', nextRow: 'Volgende rij',
  selectKeys: 'Spatie: rij selecteren.', selectRow: 'Rij selecteren', selectAll: 'Alles selecteren', selected: 'Geselecteerd',
  keys: 'Pijltjestoetsen: bewegen. Enter: details openen. F2 of typen: cel bewerken. Escape: annuleren.',
  moveKeys: 'Alt met pijltjestoetsen: rij verplaatsen.',
  moveChoose: 'Kies de nieuwe plek voor de rij. Escape annuleert.',
  moveCancelled: 'Verplaatsen geannuleerd',
  columnBack: 'Kolom naar voren',
  columnForward: 'Kolom naar achteren',
  narrower: 'Smaller',
  wider: 'Breder',
  export: 'Exporteren', exportError: 'Exporteren is mislukt',
  search: 'Zoeken', clearSearch: 'Zoekopdracht wissen', fuzzy: 'Typefouten toestaan',
  rows: 'Rijen', of: 'van', empty: 'Geen rijen', noResults: 'Geen resultaten',
  loading: 'Laden', loadError: 'Laden is mislukt', retry: 'Opnieuw proberen',
  blank: '(leeg)', yes: 'Ja', no: 'Nee', total: 'Totaal', count: 'Aantal',
  details: 'Details', close: 'Sluiten', edit: 'Bewerken', invalid: 'Ongeldige waarde',
  expand: 'Uitklappen', collapse: 'Inklappen', move: 'Rij verplaatsen',
  moveDisabled: 'Verplaatsen kan niet tijdens zoeken, filteren of sorteren', moved: 'Rij verplaatst',
  sort: 'Sorteren', noSort: 'Niet gesorteerd', ascending: 'Oplopend', descending: 'Aflopend',
  filter: 'Filteren', apply: 'Toepassen', clear: 'Wissen', clearAll: 'Alle filters wissen',
  operator: 'Voorwaarde', value: 'Waarde', from: 'Van', to: 'Tot en met',
  page: 'Pagina', pageSize: 'Rijen per pagina', first: 'Eerste pagina', previous: 'Vorige pagina',
  next: 'Volgende pagina', last: 'Laatste pagina',
  contains: 'bevat', startsWith: 'begint met', eq: 'is', neq: 'is niet', lt: 'kleiner dan',
  lte: 'hoogstens', gt: 'groter dan', gte: 'minstens', between: 'tussen', in: 'is een van',
  isEmpty: 'is leeg', notEmpty: 'is niet leeg',
};

export type GridLabels = typeof nl;

const en: GridLabels = {
  previousRow: 'Previous row', nextRow: 'Next row',
  selectKeys: 'Space: select row.', selectRow: 'Select row', selectAll: 'Select all', selected: 'Selected',
  keys: 'Arrow keys: move. Enter: open details. F2 or typing: edit cell. Escape: cancel.',
  moveKeys: 'Alt with arrow keys: move row.',
  moveChoose: 'Choose the new position for the row. Escape cancels.',
  moveCancelled: 'Move cancelled',
  columnBack: 'Move column back',
  columnForward: 'Move column forward',
  narrower: 'Narrower',
  wider: 'Wider',
  export: 'Export', exportError: 'Export failed',
  search: 'Search', clearSearch: 'Clear search', fuzzy: 'Allow typos',
  rows: 'Rows', of: 'of', empty: 'No rows', noResults: 'No results',
  loading: 'Loading', loadError: 'Loading failed', retry: 'Try again',
  blank: '(blank)', yes: 'Yes', no: 'No', total: 'Total', count: 'Count',
  details: 'Details', close: 'Close', edit: 'Edit', invalid: 'Invalid value',
  expand: 'Expand', collapse: 'Collapse', move: 'Move row',
  moveDisabled: 'Rows cannot be moved while searching, filtering or sorting', moved: 'Row moved',
  sort: 'Sort', noSort: 'Not sorted', ascending: 'Ascending', descending: 'Descending',
  filter: 'Filter', apply: 'Apply', clear: 'Clear', clearAll: 'Clear all filters',
  operator: 'Condition', value: 'Value', from: 'From', to: 'To',
  page: 'Page', pageSize: 'Rows per page', first: 'First page', previous: 'Previous page',
  next: 'Next page', last: 'Last page',
  contains: 'contains', startsWith: 'starts with', eq: 'is', neq: 'is not', lt: 'less than',
  lte: 'at most', gt: 'greater than', gte: 'at least', between: 'between', in: 'is one of',
  isEmpty: 'is blank', notEmpty: 'is not blank',
};

const de: GridLabels = {
  previousRow: 'Vorherige Zeile', nextRow: 'Nächste Zeile',
  selectKeys: 'Leertaste: Zeile auswählen.', selectRow: 'Zeile auswählen', selectAll: 'Alle auswählen', selected: 'Ausgewählt',
  keys: 'Pfeiltasten: bewegen. Enter: Details öffnen. F2 oder Tippen: Zelle bearbeiten. Escape: abbrechen.',
  moveKeys: 'Alt mit Pfeiltasten: Zeile verschieben.',
  moveChoose: 'Neue Position für die Zeile wählen. Escape bricht ab.',
  moveCancelled: 'Verschieben abgebrochen',
  columnBack: 'Spalte nach vorne',
  columnForward: 'Spalte nach hinten',
  narrower: 'Schmaler',
  wider: 'Breiter',
  export: 'Exportieren', exportError: 'Export fehlgeschlagen',
  search: 'Suchen', clearSearch: 'Suche löschen', fuzzy: 'Tippfehler zulassen',
  rows: 'Zeilen', of: 'von', empty: 'Keine Zeilen', noResults: 'Keine Ergebnisse',
  loading: 'Wird geladen', loadError: 'Laden fehlgeschlagen', retry: 'Erneut versuchen',
  blank: '(leer)', yes: 'Ja', no: 'Nein', total: 'Gesamt', count: 'Anzahl',
  details: 'Details', close: 'Schließen', edit: 'Bearbeiten', invalid: 'Ungültiger Wert',
  expand: 'Aufklappen', collapse: 'Zuklappen', move: 'Zeile verschieben',
  moveDisabled: 'Verschieben ist beim Suchen, Filtern oder Sortieren nicht möglich', moved: 'Zeile verschoben',
  sort: 'Sortieren', noSort: 'Nicht sortiert', ascending: 'Aufsteigend', descending: 'Absteigend',
  filter: 'Filtern', apply: 'Anwenden', clear: 'Löschen', clearAll: 'Alle Filter löschen',
  operator: 'Bedingung', value: 'Wert', from: 'Von', to: 'Bis',
  page: 'Seite', pageSize: 'Zeilen pro Seite', first: 'Erste Seite', previous: 'Vorherige Seite',
  next: 'Nächste Seite', last: 'Letzte Seite',
  contains: 'enthält', startsWith: 'beginnt mit', eq: 'ist', neq: 'ist nicht', lt: 'kleiner als',
  lte: 'höchstens', gt: 'größer als', gte: 'mindestens', between: 'zwischen', in: 'ist eines von',
  isEmpty: 'ist leer', notEmpty: 'ist nicht leer',
};

const fr: GridLabels = {
  previousRow: 'Ligne précédente', nextRow: 'Ligne suivante',
  selectKeys: 'Espace : sélectionner la ligne.', selectRow: 'Sélectionner la ligne', selectAll: 'Tout sélectionner', selected: 'Sélection',
  keys: 'Touches fléchées : se déplacer. Entrée : ouvrir les détails. F2 ou saisie : modifier la cellule. Échap : annuler.',
  moveKeys: 'Alt et touches fléchées : déplacer la ligne.',
  moveChoose: 'Choisissez la nouvelle position de la ligne. Échap pour annuler.',
  moveCancelled: 'Déplacement annulé',
  columnBack: 'Avancer la colonne',
  columnForward: 'Reculer la colonne',
  narrower: 'Plus étroit',
  wider: 'Plus large',
  export: 'Exporter', exportError: "Échec de l'exportation",
  search: 'Rechercher', clearSearch: 'Effacer la recherche', fuzzy: 'Tolérer les fautes de frappe',
  rows: 'Lignes', of: 'sur', empty: 'Aucune ligne', noResults: 'Aucun résultat',
  loading: 'Chargement', loadError: 'Échec du chargement', retry: 'Réessayer',
  blank: '(vide)', yes: 'Oui', no: 'Non', total: 'Total', count: 'Nombre',
  details: 'Détails', close: 'Fermer', edit: 'Modifier', invalid: 'Valeur non valide',
  expand: 'Développer', collapse: 'Réduire', move: 'Déplacer la ligne',
  moveDisabled: 'Déplacement impossible pendant une recherche, un filtre ou un tri', moved: 'Ligne déplacée',
  sort: 'Trier', noSort: 'Non trié', ascending: 'Croissant', descending: 'Décroissant',
  filter: 'Filtrer', apply: 'Appliquer', clear: 'Effacer', clearAll: 'Effacer tous les filtres',
  operator: 'Condition', value: 'Valeur', from: 'De', to: 'À',
  page: 'Page', pageSize: 'Lignes par page', first: 'Première page', previous: 'Page précédente',
  next: 'Page suivante', last: 'Dernière page',
  contains: 'contient', startsWith: 'commence par', eq: 'est', neq: "n'est pas", lt: 'inférieur à',
  lte: 'au plus', gt: 'supérieur à', gte: 'au moins', between: 'entre', in: 'est parmi',
  isEmpty: 'est vide', notEmpty: "n'est pas vide",
};

const ar: GridLabels = {
  previousRow: 'الصف السابق', nextRow: 'الصف التالي',
  selectKeys: 'مفتاح المسافة: تحديد الصف.', selectRow: 'تحديد الصف', selectAll: 'تحديد الكل', selected: 'المحدد',
  keys: 'مفاتيح الأسهم: التنقل. Enter: فتح التفاصيل. F2 أو الكتابة: تعديل الخلية. Escape: إلغاء.',
  moveKeys: 'Alt مع مفاتيح الأسهم: نقل الصف.',
  moveChoose: 'اختر الموضع الجديد للصف. Escape للإلغاء.',
  moveCancelled: 'تم إلغاء النقل',
  columnBack: 'تقديم العمود',
  columnForward: 'تأخير العمود',
  narrower: 'أضيق',
  wider: 'أعرض',
  export: 'تصدير', exportError: 'فشل التصدير',
  search: 'بحث', clearSearch: 'مسح البحث', fuzzy: 'السماح بالأخطاء الإملائية',
  rows: 'الصفوف', of: 'من', empty: 'لا توجد صفوف', noResults: 'لا توجد نتائج',
  loading: 'جارٍ التحميل', loadError: 'فشل التحميل', retry: 'إعادة المحاولة',
  blank: '(فارغ)', yes: 'نعم', no: 'لا', total: 'الإجمالي', count: 'العدد',
  details: 'التفاصيل', close: 'إغلاق', edit: 'تعديل', invalid: 'قيمة غير صالحة',
  expand: 'توسيع', collapse: 'طي', move: 'نقل الصف',
  moveDisabled: 'لا يمكن النقل أثناء البحث أو التصفية أو الفرز', moved: 'تم نقل الصف',
  sort: 'فرز', noSort: 'بدون فرز', ascending: 'تصاعدي', descending: 'تنازلي',
  filter: 'تصفية', apply: 'تطبيق', clear: 'مسح', clearAll: 'مسح كل عوامل التصفية',
  operator: 'الشرط', value: 'القيمة', from: 'من', to: 'إلى',
  page: 'صفحة', pageSize: 'صفوف لكل صفحة', first: 'الصفحة الأولى', previous: 'الصفحة السابقة',
  next: 'الصفحة التالية', last: 'الصفحة الأخيرة',
  contains: 'يحتوي على', startsWith: 'يبدأ بـ', eq: 'يساوي', neq: 'لا يساوي', lt: 'أصغر من',
  lte: 'على الأكثر', gt: 'أكبر من', gte: 'على الأقل', between: 'بين', in: 'واحد من',
  isEmpty: 'فارغ', notEmpty: 'غير فارغ',
};

const BUILT_IN: Record<string, GridLabels> = { nl, en, de, fr, ar };
export type LabelOverrides = Readonly<Record<string, Partial<GridLabels>>>;

const language = (locale: string) => locale.split('-')[0].toLowerCase();

/** Texts for a language: built in, extended with `extra[language]`, falling back to English. */
export function labelsFor(locale: string, extra: LabelOverrides = {}): GridLabels {
  const lang = language(locale);
  return { ...(BUILT_IN[lang] ?? en), ...extra[lang], ...extra[locale] };
}

export function localize(text: LocalizedText, locale: string): string {
  if (typeof text === 'string') return text;
  if (typeof text === 'function') return text(locale);
  return text[locale] ?? text[language(locale)] ?? text['en'] ?? Object.values(text)[0] ?? '';
}

export const isRtl = (locale: string) => ['ar', 'he', 'fa', 'ur'].includes(language(locale));
