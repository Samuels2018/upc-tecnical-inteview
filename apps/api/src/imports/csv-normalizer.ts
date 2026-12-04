import type { LoadWarning } from '@upc/contracts';

/**
 * Expected column order in the official CSV. Keeping the order explicit makes
 * the importer fail loudly if the source file changes shape.
 */
export const EXPECTED_CSV_HEADER = [
  'Id',
  'UpcDescription',
  'UpcCode',
  'CategoryCode',
  'SubCategoryCode',
  'DateAdded',
  'UpdatedDate',
  'AddedBy',
  'ModifiedBy',
] as const;

const COLUMN_COUNT = EXPECTED_CSV_HEADER.length;

const ISO_UTC_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
const DAY_FIRST_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const CODE_PATTERN = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const SCIENTIFIC_NOTATION_PATTERN = /^\d+(?:\.\d+)?e\+?\d+$/i;

export interface NormalizedProduct {
  sourceId: number | null;
  upcCode: string;
  upcDescription: string;
  categoryCode: string;
  subCategoryCode: string;
  dateAdded: string;
  updatedDate: string;
  addedBy: string;
  modifiedBy: string;
}

export interface CsvIssue {
  row: number;
  message: string;
}

export interface CsvNormalizationResult {
  products: NormalizedProduct[];
  warnings: LoadWarning[];
  totalRows: number;
}

export class CsvNormalizationError extends Error {
  readonly issues: CsvIssue[];

  constructor(issues: CsvIssue[]) {
    const details = issues.map((issue) => `row ${issue.row}: ${issue.message}`).join('; ');
    super(`CSV validation failed with ${issues.length} issue(s): ${details}`);
    this.name = 'CsvNormalizationError';
    this.issues = issues;
  }
}

/**
 * Validates the CSV header. The BOM, when present, is removed by the CSV parser
 * before this function runs.
 */
export function assertCsvHeader(header: string[]): void {
  const normalized = header.map((column) => column.trim());
  const expected = [...EXPECTED_CSV_HEADER];

  if (
    normalized.length !== expected.length ||
    normalized.some((column, index) => column !== expected[index])
  ) {
    throw new CsvNormalizationError([
      {
        row: 1,
        message: `Unexpected CSV header. Expected ${expected.join(', ')} but received ${normalized.join(', ')}.`,
      },
    ]);
  }
}

/**
 * Pure normalization layer. It repairs the known data-quality problems in the
 * official file while keeping every row accounted for. Unrecoverable rows are
 * reported together instead of being silently skipped.
 */
export function normalizeCsvRows(rawRows: string[][], firstDataLine = 2): CsvNormalizationResult {
  const warnings: LoadWarning[] = [];
  const issues: CsvIssue[] = [];
  const productsByUpc = new Map<string, { product: NormalizedProduct; row: number }>();
  let totalRows = 0;

  rawRows.forEach((rawRow, index) => {
    const row = firstDataLine + index;
    totalRows += 1;

    try {
      const fields = repairColumns(rawRow, row, warnings);
      const product = normalizeRow(fields, row, warnings);
      const previous = productsByUpc.get(product.upcCode);

      if (previous) {
        warnings.push({
          row,
          code: 'DUPLICATE_UPC',
          message: `UPC ${product.upcCode} already appeared in row ${previous.row}; the last row wins.`,
        });
      }

      productsByUpc.set(product.upcCode, { product, row });
    } catch (error) {
      issues.push({
        row,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });

  if (issues.length > 0) {
    throw new CsvNormalizationError(issues);
  }

  return {
    products: [...productsByUpc.values()].map(({ product }) => product),
    warnings,
    totalRows,
  };
}

function repairColumns(rawRow: string[], row: number, warnings: LoadWarning[]): string[] {
  if (rawRow.length === COLUMN_COUNT) {
    return rawRow;
  }

  if (rawRow.length > COLUMN_COUNT) {
    // The description is the only free-text field. When it contains an
    // unquoted comma, the parser creates extra columns; merge them back.
    const extraColumns = rawRow.length - COLUMN_COUNT;
    const description = [rawRow[1] ?? '', ...rawRow.slice(2, 2 + extraColumns)].join(',');
    const repaired = [rawRow[0] ?? '', description, ...rawRow.slice(2 + extraColumns)];

    warnings.push({
      row,
      code: 'EXTRA_COLUMNS_MERGED',
      message: `Row had ${rawRow.length} columns instead of ${COLUMN_COUNT}; extra comma(s) were merged into UpcDescription.`,
    });

    return repaired;
  }

  throw new Error(
    `Row has ${rawRow.length} columns instead of ${COLUMN_COUNT}; the row cannot be normalized safely.`,
  );
}

function normalizeRow(fields: string[], row: number, warnings: LoadWarning[]): NormalizedProduct {
  const [
    sourceIdRaw = '',
    descriptionRaw = '',
    upcRaw = '',
    categoryRaw = '',
    subCategoryRaw = '',
    dateAddedRaw = '',
    updatedDateRaw = '',
    addedByRaw = '',
    modifiedByRaw = '',
  ] = fields.map((field) => field.trim());

  const upcCode = normalizeUpc(upcRaw, row, warnings);
  const sourceId = normalizeSourceId(sourceIdRaw, row, warnings);
  const { categoryCode, subCategoryCode } = normalizeCodes(
    categoryRaw,
    subCategoryRaw,
    row,
    warnings,
  );

  const upcDescription = normalizeDescription(descriptionRaw, upcCode, row, warnings);
  const dateAdded = normalizeDate(dateAddedRaw, 'DateAdded', row, warnings);
  const updatedDate = normalizeDate(updatedDateRaw, 'UpdatedDate', row, warnings);
  const addedBy = normalizeAuditUser(addedByRaw, 'AddedBy', row, warnings);
  const modifiedBy = normalizeAuditUser(modifiedByRaw, 'ModifiedBy', row, warnings);

  return {
    sourceId,
    upcCode,
    upcDescription,
    categoryCode,
    subCategoryCode,
    dateAdded,
    updatedDate,
    addedBy,
    modifiedBy,
  };
}

function normalizeUpc(value: string, row: number, warnings: LoadWarning[]): string {
  if (!value) {
    throw new Error('UpcCode is empty.');
  }

  let normalized = value;

  if (SCIENTIFIC_NOTATION_PATTERN.test(normalized)) {
    const numeric = Number(normalized);
    if (!Number.isSafeInteger(numeric)) {
      throw new Error(`UpcCode "${value}" cannot be converted safely from scientific notation.`);
    }
    normalized = String(numeric);
    warnings.push({
      row,
      code: 'UPC_SCIENTIFIC_NOTATION',
      message: `UpcCode "${value}" was converted from scientific notation to ${normalized}.`,
    });
  }

  const replaced = normalized.replace(/[Oo]/g, '0').replace(/[IiLl]/g, '1');
  if (replaced !== normalized) {
    warnings.push({
      row,
      code: 'UPC_CHARACTERS_REPLACED',
      message: `UpcCode "${value}" contained letter/digit look-alikes; normalized to ${replaced}.`,
    });
    normalized = replaced;
  }

  const digits = normalized.replace(/[\s-]/g, '');

  if (!/^\d+$/.test(digits)) {
    throw new Error(`UpcCode "${value}" contains characters that cannot be normalized to digits.`);
  }

  if (digits.length > 12) {
    throw new Error(`UpcCode "${value}" has more than 12 digits.`);
  }

  if (digits.length < 12) {
    const padded = digits.padStart(12, '0');
    warnings.push({
      row,
      code: 'UPC_PADDED',
      message: `UpcCode "${value}" had ${digits.length} digits; left-padded to ${padded}.`,
    });
    return padded;
  }

  return digits;
}

function normalizeSourceId(value: string, row: number, warnings: LoadWarning[]): number | null {
  if (!value) {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    warnings.push({
      row,
      code: 'SOURCE_ID_INVALID',
      message: `Id "${value}" is not a positive integer; the product keeps a null source id.`,
    });
    return null;
  }

  return parsed;
}

function normalizeCodes(
  categoryRaw: string,
  subCategoryRaw: string,
  row: number,
  warnings: LoadWarning[],
): { categoryCode: string; subCategoryCode: string } {
  let categoryCode = categoryRaw.toUpperCase();
  let subCategoryCode = subCategoryRaw.toUpperCase();

  if (categoryRaw && categoryRaw !== categoryCode) {
    warnings.push({
      row,
      code: 'CATEGORY_UPPERCASED',
      message: `CategoryCode "${categoryRaw}" was normalized to ${categoryCode}.`,
    });
  }

  if (subCategoryRaw && subCategoryRaw !== subCategoryCode) {
    warnings.push({
      row,
      code: 'SUBCATEGORY_UPPERCASED',
      message: `SubCategoryCode "${subCategoryRaw}" was normalized to ${subCategoryCode}.`,
    });
  }

  if (!subCategoryCode) {
    if (!categoryCode) {
      throw new Error('CategoryCode and SubCategoryCode are both empty.');
    }
    subCategoryCode = `${categoryCode}-GEN`;
    warnings.push({
      row,
      code: 'SUBCATEGORY_MISSING',
      message: `SubCategoryCode is empty; assigned fallback code ${subCategoryCode}.`,
    });
  }

  const derivedCategory = deriveCategoryFromSubCategory(subCategoryCode);

  if (!categoryCode) {
    categoryCode = derivedCategory;
    warnings.push({
      row,
      code: 'CATEGORY_INFERRED',
      message: `CategoryCode is empty; inferred ${categoryCode} from subcategory ${subCategoryCode}.`,
    });
  } else if (categoryCode !== derivedCategory) {
    warnings.push({
      row,
      code: 'CATEGORY_MISMATCH_FIXED',
      message: `CategoryCode ${categoryCode} does not match subcategory ${subCategoryCode}; using ${derivedCategory}.`,
    });
    categoryCode = derivedCategory;
  }

  if (categoryCode.length > 8 || !CODE_PATTERN.test(categoryCode)) {
    throw new Error(`CategoryCode "${categoryCode}" has an invalid format.`);
  }

  if (subCategoryCode.length > 16 || !CODE_PATTERN.test(subCategoryCode)) {
    throw new Error(`SubCategoryCode "${subCategoryCode}" has an invalid format.`);
  }

  return { categoryCode, subCategoryCode };
}

function deriveCategoryFromSubCategory(subCategoryCode: string): string {
  const separatorIndex = subCategoryCode.indexOf('-');
  return separatorIndex === -1 ? subCategoryCode : subCategoryCode.slice(0, separatorIndex);
}

function normalizeDescription(
  value: string,
  upcCode: string,
  row: number,
  warnings: LoadWarning[],
): string {
  const description = value || `Product without description (${upcCode})`;

  if (!value) {
    warnings.push({
      row,
      code: 'DESCRIPTION_MISSING',
      message: `UpcDescription is empty; using "${description}".`,
    });
  }

  if (description.length > 255) {
    throw new Error('UpcDescription is longer than 255 characters.');
  }

  return description;
}

function normalizeDate(value: string, label: string, row: number, warnings: LoadWarning[]): string {
  if (!value) {
    throw new Error(`${label} is empty.`);
  }

  const isoMatch = ISO_UTC_PATTERN.exec(value);
  if (isoMatch) {
    const [, year = '', month = '', day = '', hour = '', minute = '', second = ''] = isoMatch;
    const parts = coerceUtcDate(
      {
        year: Number(year),
        month: Number(month),
        day: Number(day),
        hour: Number(hour),
        minute: Number(minute),
        second: Number(second),
      },
      value,
      label,
    );

    if (parts.clamped) {
      warnings.push({
        row,
        code: 'DATE_DAY_CLAMPED',
        message: `${label} "${value}" had an impossible day; clamped to ${formatUtc(parts.value)}.`,
      });
    }

    return formatUtc(parts.value);
  }

  const dayFirstMatch = DAY_FIRST_PATTERN.exec(value);
  if (dayFirstMatch) {
    const [, day = '', month = '', year = '', hour = '', minute = '', second = '00'] =
      dayFirstMatch;
    const parts = coerceUtcDate(
      {
        year: Number(year),
        month: Number(month),
        day: Number(day),
        hour: Number(hour),
        minute: Number(minute),
        second: Number(second),
      },
      value,
      label,
    );
    const normalized = formatUtc(parts.value);

    if (parts.clamped) {
      warnings.push({
        row,
        code: 'DATE_DAY_CLAMPED',
        message: `${label} "${value}" had an impossible day; clamped to ${normalized}.`,
      });
    }

    warnings.push({
      row,
      code: 'DATE_REFORMATTED',
      message: `${label} "${value}" was converted to ${normalized}.`,
    });

    return normalized;
  }

  throw new Error(`${label} "${value}" is not a supported UTC ISO 8601 or DD/MM/YYYY HH:mm date.`);
}

interface UtcDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/**
 * Validates the date parts and clamps an impossible day (for example
 * 2026-02-30) to the last day of that month. Other invalid parts are errors.
 */
function coerceUtcDate(
  parts: UtcDateParts,
  original: string,
  label: string,
): { value: UtcDateParts; clamped: boolean } {
  const { year, month, day, hour, minute, second } = parts;

  if (year < 1 || year > 9999 || month < 1 || month > 12) {
    throw new Error(`${label} "${original}" is not a valid calendar date.`);
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    throw new Error(`${label} "${original}" is not a valid time.`);
  }

  if (day < 1) {
    throw new Error(`${label} "${original}" is not a valid calendar date.`);
  }

  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const normalizedDay = Math.min(day, lastDayOfMonth);
  const normalized = { ...parts, day: normalizedDay };

  const date = new Date(Date.UTC(year, month - 1, normalizedDay, hour, minute, second));

  const isValid =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === normalizedDay &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second;

  if (!isValid) {
    throw new Error(`${label} "${original}" is not a valid calendar date.`);
  }

  return { value: normalized, clamped: normalizedDay !== day };
}

function formatUtc(parts: UtcDateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${pad(parts.month)}-${pad(parts.day)}T${pad(
    parts.hour,
  )}:${pad(parts.minute)}:${pad(parts.second)}Z`;
}

function normalizeAuditUser(
  value: string,
  label: string,
  row: number,
  warnings: LoadWarning[],
): string {
  const user = value || 'system';

  if (!value) {
    warnings.push({
      row,
      code: 'AUDIT_USER_MISSING',
      message: `${label} is empty; using "system".`,
    });
  }

  if (user.length > 120) {
    throw new Error(`${label} is longer than 120 characters.`);
  }

  return user;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
