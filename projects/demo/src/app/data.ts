import { defineColumns, Option } from 'sig-grid';

export interface Invoice {
  id: number;
  number: string;
  icon: string;
  name: string;
  city: string;
  country: string;
  category: 'software' | 'consulting' | 'hardware' | 'travel';
  status: 'paid' | 'overdue' | 'open';
  amount: number | null;
  approved: boolean;
  due: string;
}

/** Fixed sequence, so that the demo and the tests always have the same data. */
export function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const svg = (color: string, shape: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="${color}" d="M0 0h40v40H0z"/><g fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shape}</g></svg>`,
  );
const ICONS: Record<Invoice['category'], string> = {
  software: svg('#1b78b5', '<path d="m15 13-7 7 7 7M25 13l7 7-7 7"/>'),
  consulting: svg('#a13670', '<path d="M20 19a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM10 31c1-6 5-8 10-8s9 2 10 8"/>'),
  hardware: svg('#4f6272', '<path d="M9 11h22v14H9zM15 31h10M20 25v6"/>'),
  travel: svg('#b0561b', '<path d="M10 15h20v15H10zM16 15v-5h8v5M16 15v15M24 15v15"/>'),
};

const CITIES: [string, string][] = [
  ['Amsterdam', 'NL'], ['Utrecht', 'NL'], ['Eindhoven', 'NL'], ['Groningen', 'NL'], ['Rotterdam', 'NL'],
  ['Köln', 'DE'], ['München', 'DE'], ['Düsseldorf', 'DE'], ['Liège', 'BE'], ['Gent', 'BE'], ['Orléans', 'FR'], ['Besançon', 'FR'],
];
const NAMES = ['Northwind', 'Van Dijk', 'Riverside', 'Bluestone', 'Anchor', 'Jansen', 'Müller', 'Dubois', 'Hillside', 'Café Central'];
const BUSINESSES = ['Logistics', 'Insurance', 'Bakery', 'Retail', 'Media', 'Foods', 'Hotels', 'Energy', 'Legal', 'Design'];
const CATEGORIES = Object.keys(ICONS) as Invoice['category'][];

export function createInvoices(count: number): Invoice[] {
  const next = random(42);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  return Array.from({ length: count }, (_, i) => {
    const [city, country] = pick(CITIES);
    const category = pick(CATEGORIES);
    return {
      id: i + 1,
      number: `INV${100000 + i}`,
      icon: ICONS[category],
      name: `${pick(NAMES)} ${pick(BUSINESSES)}`,
      city,
      country,
      category,
      status: next() < 0.55 ? 'paid' : next() < 0.4 ? 'overdue' : 'open',
      amount: next() < 0.03 ? null : Math.round(next() * 900_000) / 100,
      approved: next() < 0.93,
      due: `${2017 + Math.floor(next() * 10)}-${String(1 + Math.floor(next() * 12)).padStart(2, '0')}-${String(1 + Math.floor(next() * 28)).padStart(2, '0')}`,
    };
  });
}

export const categories: Option<Invoice['category']>[] = [
  { value: 'software', label: { en: 'Software', nl: 'Software', de: 'Software', fr: 'Logiciels', ar: 'برمجيات' } },
  { value: 'consulting', label: { en: 'Consulting', nl: 'Advies', de: 'Beratung', fr: 'Conseil', ar: 'استشارات' } },
  { value: 'hardware', label: { en: 'Hardware', nl: 'Hardware', de: 'Hardware', fr: 'Matériel', ar: 'أجهزة' } },
  { value: 'travel', label: { en: 'Travel', nl: 'Reizen', de: 'Reisen', fr: 'Voyages', ar: 'سفر' } },
];
export const statuses: Option<Invoice['status']>[] = [
  { value: 'paid', label: { en: 'Paid', nl: 'Betaald', de: 'Bezahlt', fr: 'Payée', ar: 'مدفوعة' } },
  { value: 'overdue', label: { en: 'Overdue', nl: 'Te laat', de: 'Überfällig', fr: 'En retard', ar: 'متأخرة' } },
  { value: 'open', label: { en: 'Open', nl: 'Open', de: 'Offen', fr: 'Ouverte', ar: 'مفتوحة' } },
];

export const invoiceColumns = defineColumns<Invoice>([
  {
    id: 'name', width: 230, editable: true, image: (i) => i.icon, mobile: true,
    header: { en: 'Customer', nl: 'Klant', de: 'Kunde', fr: 'Client', ar: 'العميل' },
    validate: (v) => (v.trim() ? null : { en: 'Name is required', nl: 'Naam is verplicht', de: 'Name ist erforderlich', fr: 'Le nom est obligatoire', ar: 'الاسم مطلوب' }),
  },
  { id: 'number', width: 150, header: { en: 'Invoice', nl: 'Factuur', de: 'Rechnung', fr: 'Facture', ar: 'الفاتورة' } },
  { id: 'category', width: 130, options: categories, editable: true, header: { en: 'Category', nl: 'Categorie', de: 'Kategorie', fr: 'Catégorie', ar: 'الفئة' } },
  { id: 'status', width: 120, options: statuses, editable: true, mobile: true, header: { en: 'Status', nl: 'Status', de: 'Status', fr: 'État', ar: 'الحالة' } },
  {
    id: 'amount', type: 'number', width: 170, editable: true, mobile: true,
    format: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
    header: { en: 'Amount (EUR)', nl: 'Bedrag (EUR)', de: 'Betrag (EUR)', fr: 'Montant (EUR)', ar: 'المبلغ (EUR)' },
    validate: (v) => (v !== null && v < 0 ? { en: 'Must be 0 or higher', nl: 'Moet 0 of hoger zijn', de: 'Muss mindestens 0 sein', fr: 'Doit être 0 ou plus', ar: 'يجب أن يكون 0 أو أكثر' } : null),
  },
  { id: 'city', width: 130, filter: 'set', mobile: true, header: { en: 'City', nl: 'Plaats', de: 'Ort', fr: 'Ville', ar: 'المدينة' } },
  { id: 'country', width: 120, filter: 'set', header: { en: 'Country', nl: 'Land', de: 'Land', fr: 'Pays', ar: 'البلد' } },
  { id: 'due', type: 'date', width: 130, editable: true, header: { en: 'Due date', nl: 'Vervaldatum', de: 'Fällig am', fr: 'Échéance', ar: 'تاريخ الاستحقاق' } },
  { id: 'approved', type: 'boolean', width: 110, editable: true, header: { en: 'Approved', nl: 'Akkoord', de: 'Freigegeben', fr: 'Approuvée', ar: 'معتمدة' } },
]);

export interface BusinessUnit {
  id: string;
  parentId: string | null;
  name: string;
  type: 'unit' | 'division' | 'department' | 'team';
  budget: number;
}

/** Teams have a budget of their own; every level above is the sum of what is below it. */
export function createBusinessUnits(count: number): BusinessUnit[] {
  const next = random(7);
  const result: BusinessUnit[] = [];
  const add = (id: string, parentId: string | null, name: string, type: BusinessUnit['type'], children: () => number) => {
    const row: BusinessUnit = { id, parentId, name, type, budget: 0 };
    result.push(row);
    row.budget = children();
    return row.budget;
  };
  const sum = (names: string[], each: (name: string, position: number) => number) =>
    names.reduce((total, name, i) => total + each(name, i + 1), 0);

  for (let u = 1; u <= count; u++) {
    add(`u${u}`, null, `Business unit ${u}`, 'unit', () =>
      sum(['Sales', 'Operations', 'Finance'], (division, d) =>
        add(`u${u}-d${d}`, `u${u}`, `${division} ${u}.${d}`, 'division', () =>
          sum(['Domestic', 'International'], (department, p) =>
            add(`u${u}-d${d}-p${p}`, `u${u}-d${d}`, `${department} ${u}.${d}.${p}`, 'department', () =>
              sum(['Planning', 'Controlling'], (team, t) =>
                add(`u${u}-d${d}-p${p}-t${t}`, `u${u}-d${d}-p${p}`, `${team} ${u}.${d}.${p}`, 'team', () => 50_000 + Math.round(next() * 450) * 1000),
              ),
            ),
          ),
        ),
      ),
    );
  }
  return result;
}

export interface Stock {
  id: number;
  name: string;
  symbol: string;
  exchange: string;
  open: number;
  price: number;
  volume: number;
}

/** Fictional companies and prices. */
export function createStocks(count: number): Stock[] {
  const next = random(11);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const letter = (n: number) => String.fromCharCode(65 + (n % 26));
  return Array.from({ length: count }, (_, i) => {
    const open = Math.round(500 + next() * 40_000) / 100;
    const start = pick(['Alder', 'Borealis', 'Cobalt', 'Delta', 'Ember', 'Fjord', 'Granite', 'Harbour', 'Indigo', 'Juniper']);
    return {
      id: i + 1,
      name: `${start} ${pick(['Robotics', 'Foods', 'Pharma', 'Shipping', 'Software', 'Materials', 'Airlines', 'Bank'])}`,
      symbol: start[0] + letter(Math.floor(i / 676)) + letter(Math.floor(i / 26)) + letter(i),
      exchange: pick(['Amsterdam', 'Frankfurt', 'London', 'New York', 'Tokyo']),
      open,
      price: open,
      volume: Math.round(next() * 900_000),
    };
  });
}

/** One trade: the price moves by at most half a percent. */
export function trade(stock: Stock, next: () => number): Stock {
  const price = Math.max(0.01, Math.round(stock.price * (1 + (next() - 0.5) / 100) * 100) / 100);
  return { ...stock, price, volume: stock.volume + Math.ceil(next() * 500) };
}

const twoDecimals = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
export const stockColumns = defineColumns<Stock>([
  { id: 'name', width: 230, editable: true, header: { en: 'Company', nl: 'Bedrijf', de: 'Unternehmen', fr: 'Société', ar: 'الشركة' } },
  { id: 'symbol', width: 110, header: { en: 'Symbol', nl: 'Symbool', de: 'Symbol', fr: 'Symbole', ar: 'الرمز' } },
  { id: 'price', type: 'number', width: 130, format: twoDecimals, header: { en: 'Price', nl: 'Koers', de: 'Kurs', fr: 'Cours', ar: 'السعر' } },
  {
    id: 'change', type: 'number', width: 130, value: (s) => (s.price / s.open - 1) * 100, format: { ...twoDecimals, signDisplay: 'exceptZero' },
    header: { en: 'Change (%)', nl: 'Verschil (%)', de: 'Änderung (%)', fr: 'Variation (%)', ar: 'التغير (%)' },
  },
  { id: 'volume', type: 'number', width: 140, header: { en: 'Volume', nl: 'Volume', de: 'Volumen', fr: 'Volume', ar: 'الحجم' } },
  { id: 'exchange', width: 140, filter: 'set', header: { en: 'Exchange', nl: 'Beurs', de: 'Börse', fr: 'Bourse', ar: 'البورصة' } },
]);
