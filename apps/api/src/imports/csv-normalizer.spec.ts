import {
  assertCsvHeader,
  CsvNormalizationError,
  type CsvNormalizationResult,
  EXPECTED_CSV_HEADER,
  normalizeCsvRows,
} from './csv-normalizer';

interface RowOverrides {
  id?: string;
  description?: string;
  upc?: string;
  category?: string;
  subCategory?: string;
  dateAdded?: string;
  updatedDate?: string;
  addedBy?: string;
  modifiedBy?: string;
}

const BASE_ROW: Required<RowOverrides> = {
  id: '1',
  description: 'Producto de prueba',
  upc: '123456789012',
  category: 'BEB',
  subCategory: 'BEB-AGU',
  dateAdded: '2025-01-01T00:00:00Z',
  updatedDate: '2025-01-02T00:00:00Z',
  addedBy: 'tester',
  modifiedBy: 'tester',
};

function makeRow(overrides: RowOverrides = {}): string[] {
  const row = { ...BASE_ROW, ...overrides };

  return [
    row.id,
    row.description,
    row.upc,
    row.category,
    row.subCategory,
    row.dateAdded,
    row.updatedDate,
    row.addedBy,
    row.modifiedBy,
  ];
}

function warningCodes(result: CsvNormalizationResult): string[] {
  return result.warnings.map((warning) => warning.code);
}

describe('assertCsvHeader', () => {
  it('accepts the official header', () => {
    expect(() => assertCsvHeader([...EXPECTED_CSV_HEADER])).not.toThrow();
  });

  it('rejects a different header', () => {
    expect(() => assertCsvHeader(['Id', 'Name'])).toThrow(CsvNormalizationError);
  });
});

describe('normalizeCsvRows', () => {
  it('converts scientific notation into a 12-digit UPC', () => {
    const result = normalizeCsvRows([makeRow({ upc: '4.24E+11' })]);

    expect(result.products).toHaveLength(1);
    expect(result.products[0]?.upcCode).toBe('424000000000');
    expect(warningCodes(result)).toContain('UPC_SCIENTIFIC_NOTATION');
  });

  it('replaces letter look-alikes in UPC codes', () => {
    const result = normalizeCsvRows([makeRow({ upc: '32871O122691' })]);

    expect(result.products[0]?.upcCode).toBe('328710122691');
    expect(warningCodes(result)).toContain('UPC_CHARACTERS_REPLACED');
  });

  it('left-pads short UPC codes', () => {
    const result = normalizeCsvRows([makeRow({ upc: '10433218194' })]);

    expect(result.products[0]?.upcCode).toBe('010433218194');
    expect(warningCodes(result)).toContain('UPC_PADDED');
  });

  it('keeps a 12-digit UPC that already has a leading zero', () => {
    const result = normalizeCsvRows([makeRow({ upc: '010433218194' })]);

    expect(result.products[0]?.upcCode).toBe('010433218194');
    expect(warningCodes(result)).not.toContain('UPC_PADDED');
  });

  it('uppercases category and subcategory codes', () => {
    const result = normalizeCsvRows([makeRow({ category: 'lac', subCategory: 'lac-yog' })]);

    expect(result.products[0]?.categoryCode).toBe('LAC');
    expect(result.products[0]?.subCategoryCode).toBe('LAC-YOG');
    expect(warningCodes(result)).toEqual(
      expect.arrayContaining(['CATEGORY_UPPERCASED', 'SUBCATEGORY_UPPERCASED']),
    );
  });

  it('infers a missing category from the subcategory prefix', () => {
    const result = normalizeCsvRows([makeRow({ category: '', subCategory: 'LIM-PAP' })]);

    expect(result.products[0]?.categoryCode).toBe('LIM');
    expect(warningCodes(result)).toContain('CATEGORY_INFERRED');
  });

  it('fixes a category that does not match the subcategory', () => {
    const result = normalizeCsvRows([makeRow({ category: 'BEB', subCategory: 'LAC-LEC' })]);

    expect(result.products[0]?.categoryCode).toBe('LAC');
    expect(warningCodes(result)).toContain('CATEGORY_MISMATCH_FIXED');
  });

  it('assigns a fallback subcategory when it is missing', () => {
    const result = normalizeCsvRows([makeRow({ category: 'SNK', subCategory: '' })]);

    expect(result.products[0]?.subCategoryCode).toBe('SNK-GEN');
    expect(warningCodes(result)).toContain('SUBCATEGORY_MISSING');
  });

  it('converts DD/MM/YYYY HH:mm dates to UTC ISO 8601', () => {
    const result = normalizeCsvRows([makeRow({ dateAdded: '15/03/2026 10:00' })]);

    expect(result.products[0]?.dateAdded).toBe('2026-03-15T10:00:00Z');
    expect(warningCodes(result)).toContain('DATE_REFORMATTED');
  });

  it('falls back to a descriptive placeholder when the description is empty', () => {
    const result = normalizeCsvRows([makeRow({ description: '' })]);

    expect(result.products[0]?.upcDescription).toBe('Product without description (123456789012)');
    expect(warningCodes(result)).toContain('DESCRIPTION_MISSING');
  });

  it('merges extra columns caused by an unquoted comma in the description', () => {
    const malformed = makeRow({
      description: 'Cereal Maíz Azucarado 500g',
      upc: '930103105183',
    });
    malformed.splice(2, 0, ' Pack 2');

    const result = normalizeCsvRows([malformed]);

    expect(result.products[0]?.upcDescription).toBe('Cereal Maíz Azucarado 500g, Pack 2');
    expect(result.products[0]?.upcCode).toBe('930103105183');
    expect(warningCodes(result)).toContain('EXTRA_COLUMNS_MERGED');
  });

  it('keeps only the last row for a duplicated UPC and reports it', () => {
    const result = normalizeCsvRows([
      makeRow({ description: 'Primero' }),
      makeRow({ description: 'Segundo' }),
    ]);

    expect(result.products).toHaveLength(1);
    expect(result.products[0]?.upcDescription).toBe('Segundo');
    expect(result.warnings).toEqual(
      expect.arrayContaining([expect.objectContaining({ row: 3, code: 'DUPLICATE_UPC' })]),
    );
  });

  it('reports every unrecoverable row together', () => {
    expect(() =>
      normalizeCsvRows([makeRow({ upc: 'ABC' }), makeRow({ dateAdded: '31/02/2026 10:00' })]),
    ).toThrow(CsvNormalizationError);

    try {
      normalizeCsvRows([makeRow({ upc: 'ABC' }), makeRow({ dateAdded: '31/13/2026 10:00' })]);
    } catch (error) {
      expect(error).toBeInstanceOf(CsvNormalizationError);
      expect((error as CsvNormalizationError).issues).toHaveLength(2);
      expect((error as CsvNormalizationError).issues.map((issue) => issue.row)).toEqual([2, 3]);
    }
  });

  it('rejects UPC codes with more than 12 digits', () => {
    expect(() => normalizeCsvRows([makeRow({ upc: '1234567890123' })])).toThrow(
      /more than 12 digits/,
    );
  });

  it('clamps an impossible day to the last day of the month', () => {
    const result = normalizeCsvRows([makeRow({ dateAdded: '31/02/2026 10:00' })]);

    expect(result.products[0]?.dateAdded).toBe('2026-02-28T10:00:00Z');
    expect(warningCodes(result)).toContain('DATE_DAY_CLAMPED');
  });

  it('rejects an invalid month or time instead of clamping it', () => {
    expect(() => normalizeCsvRows([makeRow({ dateAdded: '31/13/2026 10:00' })])).toThrow(
      /not a valid calendar date/,
    );
    expect(() => normalizeCsvRows([makeRow({ dateAdded: '15/03/2026 25:00' })])).toThrow(
      /not a valid time/,
    );
  });
});
