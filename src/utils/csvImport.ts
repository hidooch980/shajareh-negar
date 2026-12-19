import { Gender, Person } from '../types/family';
import { createBlankPerson } from './treeOps';

export const CSV_HEADERS = [
  'نام و نام خانوادگی',
  'جنسیت',
  'تاریخ تولد',
  'محل تولد',
  'وضعیت حیات',
  'تاریخ وفات',
  'شغل',
  'نام پدر',
  'نام مادر',
  'نام همسر',
  'زندگی‌نامه',
];

export function generateSampleCsv(): string {
  const rows = [
    CSV_HEADERS,
    ['علی رضایی', 'مرد', '۱۳۲۰/۰۱/۱۰', 'شیراز', 'درگذشته', '۱۳۹۵/۰۵/۱۲', 'معلم', '', '', 'فاطمه کریمی', 'بزرگ خاندان رضایی'],
    ['فاطمه کریمی', 'زن', '۱۳۲۵/۰۳/۱۸', 'شیراز', 'زنده', '', 'خانه‌دار', '', '', 'علی رضایی', 'مادربزرگ مهربان خانواده'],
    ['محمد رضایی', 'مرد', '۱۳۵۰/۰۷/۲۲', 'شیراز', 'زنده', '', 'مهندس عمران', 'علی رضایی', 'فاطمه کریمی', '', 'فرزند ارشد خانواده'],
  ];
  const csvBody = rows
    .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  // UTF-8 BOM so Microsoft Excel opens Persian cleanly
  return '\uFEFF' + csvBody;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseGender(val: string): Gender {
  const v = val.trim().toLowerCase();
  if (v === 'زن' || v === 'female' || v === 'f' || v === 'خانم') return 'female';
  return 'male';
}

function parseIsAlive(val: string, deathDate?: string): boolean {
  const v = val.trim().toLowerCase();
  if (v === 'درگذشته' || v === 'فوت شده' || v === 'مرحوم' || v === 'deceased' || v === 'false' || v === 'خیر') {
    return false;
  }
  if (v === 'زنده' || v === 'در قید حیات' || v === 'alive' || v === 'true' || v === 'بله') {
    return true;
  }
  return !deathDate?.trim();
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export interface CsvImportResult {
  mergedPeople: Person[];
  addedCount: number;
  skippedCount: number;
  warnings: string[];
}

export function parseCsvToPeople(
  csvText: string,
  existingPeople: Person[]
): CsvImportResult {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) {
    return {
      mergedPeople: existingPeople,
      addedCount: 0,
      skippedCount: 0,
      warnings: ['متن CSV خالی است.'],
    };
  }

  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { mergedPeople: existingPeople, addedCount: 0, skippedCount: 0, warnings: [] };
  }

  // Auto-detect delimiter (comma or semicolon)
  const firstLine = lines[0];
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ';'
      : ',';

  const firstCells = parseCsvLine(firstLine, delimiter);
  const looksLikeHeader =
    firstCells[0]?.includes('نام') || firstCells[0]?.toLowerCase().includes('name');
  const dataLines = looksLikeHeader ? lines.slice(1) : lines;

  const existingByName = new Map<string, Person>();
  for (const p of existingPeople) {
    existingByName.set(normalizeName(p.fullName), p);
  }

  interface PendingRow {
    person: Person;
    fatherName: string;
    motherName: string;
    spouseName: string;
  }

  const pending: PendingRow[] = [];
  const warnings: string[] = [];
  let skippedCount = 0;

  for (let i = 0; i < dataLines.length; i++) {
    const cells = parseCsvLine(dataLines[i], delimiter);
    const fullName = normalizeName(cells[0] ?? '');
    if (!fullName) {
      warnings.push(`ردیف ${i + 1}: نام خالی بود و نادیده گرفته شد.`);
      continue;
    }

    if (
      existingByName.has(fullName) ||
      pending.some((item) => normalizeName(item.person.fullName) === fullName)
    ) {
      skippedCount += 1;
      continue;
    }

    const gender = parseGender(cells[1] ?? '');
    const birthDate = cells[2] ?? '';
    const birthPlace = cells[3] ?? '';
    const deathDate = cells[5] ?? '';
    const isAlive = parseIsAlive(cells[4] ?? '', deathDate);
    const occupation = cells[6] ?? '';
    const fatherName = normalizeName(cells[7] ?? '');
    const motherName = normalizeName(cells[8] ?? '');
    const spouseName = normalizeName(cells[9] ?? '');
    const biography = cells[10] ?? '';

    const person = createBlankPerson({
      fullName,
      gender,
      birthDate: birthDate || undefined,
      birthPlace: birthPlace || undefined,
      isAlive,
      deathDate: isAlive ? undefined : deathDate || undefined,
      occupation: occupation || undefined,
      biography: biography || undefined,
    });

    pending.push({ person, fatherName, motherName, spouseName });
  }

  // Clone existing so we don't mutate input
  const allPeople: Person[] = [
    ...existingPeople.map((p) => ({
      ...p,
      parentIds: [...p.parentIds],
      spouseIds: [...p.spouseIds],
    })),
    ...pending.map((r) => r.person),
  ];

  const byName = new Map<string, Person>();
  for (const p of allPeople) {
    byName.set(normalizeName(p.fullName), p);
  }

  // Second pass: resolve parent and spouse references
  for (const row of pending) {
    const target = byName.get(normalizeName(row.person.fullName));
    if (!target) continue;

    for (const pName of [row.fatherName, row.motherName]) {
      if (!pName) continue;
      const parent = byName.get(pName);
      if (parent && parent.id !== target.id && !target.parentIds.includes(parent.id)) {
        target.parentIds.push(parent.id);
      }
    }

    if (row.spouseName) {
      const spouse = byName.get(row.spouseName);
      if (spouse && spouse.id !== target.id) {
        if (!target.spouseIds.includes(spouse.id)) target.spouseIds.push(spouse.id);
        if (!spouse.spouseIds.includes(target.id)) spouse.spouseIds.push(target.id);
      }
    }
  }

  return {
    mergedPeople: allPeople,
    addedCount: pending.length,
    skippedCount,
    warnings,
  };
}
