import { GridColumn, toDate, toDay } from './columns';

export interface ExportRow {
  row: any;
  level: number;
}

const usesDecimalComma = (locale: string) =>
  new Intl.NumberFormat(locale, { numberingSystem: 'latn' }).format(1.5).includes(',');

/**
 * CSV that Excel opens correctly in the user's language: semicolon and decimal comma where appropriate.
 * Text starting with = + - @ gets an apostrophe, otherwise Excel runs it as a formula.
 */
export function toCsv(rows: readonly ExportRow[], columns: readonly GridColumn[], locale: string, separator?: string): string {
  const comma = usesDecimalComma(locale);
  const glue = separator ?? (comma ? ';' : ',');
  const quote = (text: string) => (/["\r\n]/.test(text) || text.includes(glue) ? `"${text.replaceAll('"', '""')}"` : text);
  const safe = (text: string) => quote(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
  const cell = (column: GridColumn, row: any): string => {
    const value = column.value(row);
    if (value == null) return '';
    if (typeof value === 'number' && column.type === 'number') {
      return quote(comma && glue !== ',' ? String(value).replace('.', ',') : String(value));
    }
    if (column.type === 'date') return toDay(value);
    return safe(column.type === 'image' ? String(value) : column.text(row));
  };
  const lines = [columns.map((c) => safe(c.header)), ...rows.map(({ row }) => columns.map((c) => cell(c, row)))];
  return '\ufeff' + lines.map((line) => line.join(glue)).join('\r\n') + '\r\n';
}

const escapeXml = (text: string) =>
  text
    .slice(0, 32767)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

/** Excel counts days from 1899-12-30. Through UTC, so that daylight saving time does not cause an hour's difference. */
const serialDay = (date: Date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000 + 25_569;

/** Real .xlsx file with numbers and dates as values, a frozen header, filter buttons and tree levels. */
export async function toXlsx(rows: readonly ExportRow[], columns: readonly GridColumn[], rtl = false): Promise<Blob> {
  if (rows.length >= 1_048_576) throw new Error('sg-grid: Excel supports at most 1,048,575 rows. Use CSV.');
  const names = columns.map((_, i) => columnName(i));
  const text = (ref: string, value: string, style = 0) =>
    `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
  const cell = (column: GridColumn, row: any, ref: string): string => {
    const value = column.value(row);
    if (value == null || value === '') return '';
    if (column.type === 'number' && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
    if (column.type === 'boolean') return `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`;
    const date = column.type === 'date' ? toDate(value) : null;
    if (date) return `<c r="${ref}" s="2"><v>${serialDay(date)}</v></c>`;
    return text(ref, column.type === 'image' ? String(value) : column.text(row));
  };
  const parts = [`<row r="1">${columns.map((c, i) => text(names[i] + 1, c.header, 1)).join('')}</row>`];
  rows.forEach(({ row, level }, i) => {
    const r = i + 2;
    const outline = level ? ` outlineLevel="${Math.min(level, 7)}"` : '';
    parts.push(`<row r="${r}"${outline}>${columns.map((c, j) => cell(c, row, names[j] + r)).join('')}</row>`);
  });

  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packages = 'http://schemas.openxmlformats.org/package/2006';
  const kind = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const widths = columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.round((c.width ?? 160) / 7)}" customWidth="1"/>`)
    .join('');
  return zip({
    '[Content_Types].xml': `${xml}<Types xmlns="${packages}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${kind}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${kind}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${kind}.styles+xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="${packages}/relationships"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${xml}<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${xml}<Relationships xmlns="${packages}/relationships"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${xml}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${xml}<worksheet xmlns="${main}"><sheetPr><outlinePr summaryBelow="0"/></sheetPr><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${parts.join('')}</sheetData><autoFilter ref="A1:${names[names.length - 1]}${rows.length + 1}"/></worksheet>`,
  });
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Small zip writer; the browser does the compression. */
async function zip(files: Record<string, string>): Promise<Blob> {
  const body: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = new TextEncoder().encode(path);
    const data = new TextEncoder().encode(content);
    const packed = await new Response(
      new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw')),
    ).arrayBuffer();
    const header = (central: boolean) => {
      const size = central ? 46 : 30;
      const view = new DataView(new ArrayBuffer(size));
      const shift = central ? 2 : 0;
      view.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
      if (central) view.setUint16(4, 20, true);
      view.setUint16(4 + shift, 20, true);
      view.setUint16(6 + shift, 0x0800, true);
      view.setUint16(8 + shift, 8, true);
      view.setUint16(12 + shift, 0x21, true);
      view.setUint32(14 + shift, crc32(data), true);
      view.setUint32(18 + shift, packed.byteLength, true);
      view.setUint32(22 + shift, data.length, true);
      view.setUint16(26 + shift, name.length, true);
      if (central) view.setUint32(42, offset, true);
      return view.buffer as ArrayBuffer;
    };
    body.push(header(false), name, packed);
    directory.push(header(true), name);
    directorySize += 46 + name.length;
    offset += 30 + name.length + packed.byteLength;
  }
  const end = new DataView(new ArrayBuffer(22));
  const count = Object.keys(files).length;
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...body, ...directory, end.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function download(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
