import { LooseColumn, resolveColumn, toDate, toDay } from './columns';
import { toCsv } from './export';
import { filterRows } from './filter';
import { labelsFor, localize } from './labels';
import { pivot } from './pivot';
import { sortRows } from './sort';
import { createMatcher, highlight, matchWord, normalize, searchCell } from './text';
import { buildForest, flatten, flattenTree, moveRow, withAncestors } from './tree';
import { Filter } from './types';

const cols = (columns: LooseColumn[], locale = 'en') => columns.map((c) => resolveColumn(c, locale, labelsFor(locale)));
const search = (query: string, texts: string[], fuzzy = true) => createMatcher(query, fuzzy)(texts.map(searchCell));

describe('search', () => {
  it.each([
    ['cafe', 'Café North'], ['munchen', 'München'], ['strasse', 'Hauptstraße'], ['CAFÉ', 'cafe'], ['istanbul', 'İstanbul'],
  ])('finds %s in %s despite accents and capitals', (query, text) => expect(search(query, [text], false)).toBeGreaterThan(0));

  it.each([
    ['amstrdam', 'Amsterdam'], ['amsterdma', 'Amsterdam'], ['utrehct', 'Utrecht'], ['eindhovn', 'Eindhoven'], ['hospitl', 'Hospital'], ['groning', 'Groningen'],
  ])('fuzzy finds %s in %s', (query, text) => expect(search(query, [text])).toBeGreaterThan(0));

  it('accepts no typo with fuzzy off', () => expect(search('amstrdam', ['Amsterdam'], false)).toBe(0));
  it('never allows a different digit in a invoice number', () => expect(search('INV100001', ['INV100002'])).toBe(0));
  it('is not too lenient with short words', () => expect(search('gas', ['Gent', 'Water'])).toBe(0));
  it('searches words across columns, every word must occur', () => {
    expect(search('swimming utrecht', ['Swimming North', 'Utrecht'])).toBeGreaterThan(0);
    expect(search('swimming gent', ['Swimming North', 'Utrecht'])).toBe(0);
  });
  it('ranks an exact match above a typo', () => expect(matchWord('north', 'north')).toBeGreaterThan(matchWord('north', 'noth')));
  it('works with Arabic, Chinese and punctuation', () => {
    expect(search('فاتورة', ['رقم فاتورة'])).toBeGreaterThan(0);
    expect(search('发票', ['电子发票'])).toBeGreaterThan(0);
    expect(search('++', ['C++'])).toBeGreaterThan(0);
    expect(search('++', ['Java'])).toBe(0);
  });
  it('highlights the right part of the text', () => {
    expect(highlight('Café North', 'cafe', true)).toEqual([{ text: 'Café', hit: true }, { text: ' North', hit: false }]);
    expect(highlight('in Amsterdam', 'amstrdam', true).at(-1)).toEqual({ text: 'Amsterdam', hit: true });
    expect(highlight('abc', '', true)).toEqual([{ text: 'abc', hit: false }]);
  });
  it('never changes the text by highlighting', () => {
    for (const text of ['Hauptstraße 5', 'İstanbul', '日本語 テスト', 'a  b'])
      expect(highlight(text, 'strasse 5 a b', true).map((s) => s.text).join('')).toBe(text);
  });
  it('normalises', () => expect(normalize('ÀÉÎ ßøł')).toBe('aei ssol'));
});

describe('sort', () => {
  const collator = new Intl.Collator('en', { numeric: true });
  const columns = cols([{ id: 'n', type: 'number' }, { id: 's' }]);
  const sort = (rows: any[], ...keys: [string, 'asc' | 'desc'][]) =>
    sortRows(rows, keys.map(([column, direction]) => ({ column, direction })), columns, collator);

  it('always puts blank values last', () => {
    const rows = [{ n: null }, { n: 2 }, { n: undefined }, { n: 10 }, { n: NaN }];
    expect(sort(rows, ['n', 'asc']).slice(0, 2)).toEqual([{ n: 2 }, { n: 10 }]);
    expect(sort(rows, ['n', 'desc']).slice(0, 2)).toEqual([{ n: 10 }, { n: 2 }]);
  });
  it('sorts numbers in text naturally and accents by language', () => {
    expect(sort(['Invoice 10', 'Invoice 2', 'Écluse', 'Zoo', 'Elm'].map((s) => ({ s })), ['s', 'asc']).map((r: any) => r.s))
      .toEqual(['Écluse', 'Elm', 'Invoice 2', 'Invoice 10', 'Zoo']);
  });
  it('is stable and sorts on multiple columns', () => {
    const rows = [{ n: 1, s: 'b', i: 0 }, { n: 1, s: 'a', i: 1 }, { n: 0, s: 'b', i: 2 }, { n: 1, s: 'b', i: 3 }];
    expect(sort(rows, ['n', 'desc'], ['s', 'asc']).map((r: any) => r.i)).toEqual([1, 0, 3, 2]);
  });
  it('does not change the input', () => {
    const rows = Object.freeze([{ n: 2 }, { n: 1 }]) as any[];
    sort(rows, ['n', 'asc']);
    expect(rows[0].n).toBe(2);
  });
});

describe('filter', () => {
  const columns = cols([{ id: 'n', type: 'number' }, { id: 'd', type: 'date' }, { id: 's' }, { id: 'c', filter: 'set' }]);
  const rows = [
    { n: 0, d: '2024-01-01', s: 'Café', c: 'a' }, { n: 5, d: new Date(2024, 5, 15, 23, 59), s: 'Bar', c: null },
    { n: null, d: null, s: '', c: 'b' }, { n: 10, d: '2025-01-01', s: 'Barista', c: undefined },
  ];
  const run = (...filters: Filter[]) => filterRows(rows, filters, columns).map((r) => rows.indexOf(r));
  it.each<[Filter, number[]]>([
    [{ column: 'n', operator: 'eq', value: 0 }, [0]],
    [{ column: 'n', operator: 'between', value: [5, null] }, [1, 3]],
    [{ column: 'n', operator: 'lt', value: 5 }, [0]],
    [{ column: 'n', operator: 'empty' }, [2]],
    [{ column: 'n', operator: 'neq', value: 5 }, [0, 2, 3]],
    [{ column: 'd', operator: 'between', value: ['2024-01-01', '2024-06-15'] }, [0, 1]],
    [{ column: 's', operator: 'contains', value: 'CAFE' }, [0]],
    [{ column: 's', operator: 'startsWith', value: 'bar' }, [1, 3]],
    [{ column: 's', operator: 'notEmpty' }, [0, 1, 3]],
    [{ column: 'c', operator: 'in', value: ['a', null] }, [0, 1, 3]],
    [{ column: 'does-not-exist', operator: 'eq', value: 1 }, [0, 1, 2, 3]],
  ])('%j', (filter, expected) => expect(run(filter)).toEqual(expected));
  it('combines filters with AND', () =>
    expect(run({ column: 'n', operator: 'gte', value: 5 }, { column: 's', operator: 'eq', value: 'bar' })).toEqual([1]));
});

describe('tree', () => {
  const id = (r: any) => r.id;
  const parent = (r: any) => r.p;
  const tree = { parentId: parent, withParent: (r: any, p: any) => ({ ...r, p }) };
  const rows = [{ id: 1, p: null }, { id: 2, p: 1 }, { id: 3, p: 2 }, { id: 4, p: null }, { id: 5, p: 1 }];
  const show = (list: any[]) => flatten(buildForest(list, id, parent), id, () => true, null).map((v) => `${v.id}@${v.level}`);

  it('builds levels', () => expect(show(rows)).toEqual(['1@0', '2@1', '3@2', '5@1', '4@0']));
  it('loses no orphans or cycles', () => {
    expect(show([{ id: 1, p: 99 }])).toEqual(['1@0']);
    expect(show([{ id: 1, p: 1 }])).toEqual(['1@0']);
    expect(show([{ id: 1, p: 3 }, { id: 2, p: 1 }, { id: 3, p: 2 }])).toEqual(['1@0', '2@1', '3@2']);
  });
  it('handles 50,000 levels', () => {
    const deep = Array.from({ length: 50_000 }, (_, i) => ({ id: i, p: i ? i - 1 : null }));
    expect(show(deep)).toHaveLength(50_000);
  });
  it('shows the ancestors of a match', () =>
    expect([...withAncestors([rows[2]], id, parent, new Map(rows.map((r) => [r.id, r])))].sort()).toEqual([1, 2, 3]));
  it('converts nested data', () =>
    expect(flattenTree([{ id: 1, kids: [{ id: 2 }, { id: 3 }] }] as any[], (r) => r.kids, id).map((r) => [r.id, r.parentId]))
      .toEqual([[1, null], [2, 1], [3, 1]]));

  const move = (s: number, t: number, position: any) => moveRow<any>(rows, id, tree, s, t, position);
  it('moves before, after and into a row', () => {
    expect(show(move(5, 2, 'before')!.rows)).toEqual(['1@0', '5@1', '2@1', '3@2', '4@0']);
    expect(show(move(4, 2, 'after')!.rows)).toEqual(['1@0', '2@1', '3@2', '4@1', '5@1']);
    expect(show(move(4, 1, 'inside')!.rows)).toEqual(['1@0', '2@1', '3@2', '5@1', '4@1']);
    expect(show(move(2, 1, 'after')!.rows)).toEqual(['1@0', '5@1', '2@0', '3@1', '4@0']);
  });
  it('refuses to move to itself or a descendant', () => {
    expect(move(1, 3, 'inside')).toBeNull();
    expect(move(1, 2, 'before')).toBeNull();
    expect(move(1, 1, 'after')).toBeNull();
    expect(moveRow(rows, id, null, 1, 2, 'inside')).toBeNull();
  });
});

describe('pivot', () => {
  const columns = cols([{ id: 'country' }, { id: 'city' }, { id: 'kind' }, { id: 'amount', type: 'number' }]);
  const rows = [
    { country: 'NL', city: 'Utrecht', kind: 'rent', amount: 10 }, { country: 'NL', city: 'Utrecht', kind: 'sales', amount: 20 },
    { country: 'NL', city: 'Gouda', kind: 'rent', amount: 90 }, { country: 'BE', city: 'Gent', kind: 'rent', amount: null }, { country: null, city: 'X', kind: 'rent', amount: 1 },
  ];
  const run = (aggregate: any, split: string[] = ['kind']) =>
    pivot(rows, { rows: ['country', 'city'], columns: split, values: [{ column: 'amount', aggregate }] }, columns, 'en', labelsFor('en'));
  const grid = (result: ReturnType<typeof run>) => result.rows.map((r) => result.columns.map((c) => c.value(r)));

  it('sums per group, column and total', () => {
    const result = run('sum');
    expect(result.columns.map((c) => c.header)).toEqual(['country / city', 'rent', 'sales', 'Total']);
    expect(grid(result)).toEqual([
      ['BE', null, null, null], ['Gent', null, null, null], ['NL', 100, 20, 120], ['Gouda', 90, null, 90],
      ['Utrecht', 10, 20, 30], ['(blank)', 1, null, 1], ['X', 1, null, 1],
    ]);
    expect(result.columns.map((c) => c.value(result.total))).toEqual(['Total', 101, 20, 121]);
  });
  it('calculates an average from the source rows, not from averages', () => {
    const result = run('avg', []);
    expect(result.columns[1].value(result.rows.find((r) => r.label === 'NL'))).toBe(40);
  });
  it('supports count, minimum, maximum and a custom function', () => {
    const inNl = (how: any) => { const r = run(how, []); return r.columns[1].value(r.rows.find((x) => x.label === 'NL')); };
    expect([inNl('count'), inNl('min'), inNl('max'), inNl((v: number[]) => v.length * 2)]).toEqual([3, 10, 90, 6]);
  });
  it('reports an unknown column clearly', () =>
    expect(() => pivot(rows, { rows: ['wrong'], values: [] }, columns, 'en', labelsFor('en'))).toThrow('unknown column "wrong"'));
});

describe('language and dates', () => {
  it('picks region, language, English and then the first', () => {
    expect(localize({ nl: 'a', 'nl-BE': 'b' }, 'nl-BE')).toBe('b');
    expect(localize({ nl: 'a', en: 'c' }, 'nl-NL')).toBe('a');
    expect(localize({ nl: 'a', en: 'c' }, 'es')).toBe('c');
    expect(localize({ nl: 'a' }, 'es')).toBe('a');
    expect(labelsFor('es', { es: { search: 'Buscar' } })).toMatchObject({ search: 'Buscar', close: 'Close' });
  });
  it('formats numbers per language', () => {
    const text = (locale: string) => cols([{ id: 'n', type: 'number' }], locale)[0].text({ n: 1234.5 });
    expect([text('nl'), text('en')]).toEqual(['1.234,5', '1,234.5']);
  });
  it('does not shift a date without a time', () => {
    expect(toDate('2024-03-31')!.getDate()).toBe(31);
    expect(toDay('2024-03-31')).toBe('2024-03-31');
    expect(toDate('nonsense')).toBeNull();
  });
});

describe('csv', () => {
  const columns = cols([{ id: 's' }, { id: 'n', type: 'number' }, { id: 'd', type: 'date' }]);
  const csv = (rows: any[], locale = 'nl') => toCsv(rows.map((row) => ({ row, level: 0 })), columns, locale);
  it('uses semicolon and decimal comma in Dutch, comma and decimal point in English', () => {
    const rows = [{ s: 'a', n: -1234.5, d: '2024-02-01' }];
    expect(csv(rows)).toBe('\ufeffs;n;d\r\na;-1234,5;2024-02-01\r\n');
    expect(csv(rows, 'en')).toContain('a,-1234.5,2024-02-01');
  });
  it('quotes difficult text and makes formulas harmless', () => {
    expect(csv([{ s: 'a;"b"\nc' }])).toContain('"a;""b""\nc";;');
    expect(csv([{ s: '=HYPERLINK("x")' }])).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
