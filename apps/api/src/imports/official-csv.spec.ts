import { assertCsvHeader, normalizeCsvRows } from './csv-normalizer';
import { parseCsvFile, resolveCsvPath } from './csv-reader';

describe('official CSV normalization', () => {
  const filePath = resolveCsvPath('../../data/productos.csv');
  const parsed = parseCsvFile(filePath);

  beforeAll(() => {
    assertCsvHeader(parsed.header);
  });

  it('processes every data row and keeps unique UPC codes', () => {
    const result = normalizeCsvRows(parsed.rows);

    expect(result.totalRows).toBe(120);
    expect(result.products).toHaveLength(117);
    expect(result.warnings.filter((warning) => warning.code === 'DUPLICATE_UPC')).toHaveLength(3);
  });

  it('derives the expected categories and subcategories', () => {
    const result = normalizeCsvRows(parsed.rows);

    expect(new Set(result.products.map((product) => product.categoryCode))).toEqual(
      new Set(['BEB', 'LAC', 'LIM', 'PAN', 'SNK']),
    );
    expect(new Set(result.products.map((product) => product.subCategoryCode)).size).toBe(18);
  });

  it('repairs the known anomalous rows', () => {
    const result = normalizeCsvRows(parsed.rows);
    const byUpc = new Map(result.products.map((product) => [product.upcCode, product]));

    expect(byUpc.get('424000000000')?.upcDescription).toBe('Queso Crema 200g');
    expect(byUpc.get('328710122691')?.upcDescription).toBe('Detergente Líquido 3L');
    expect(byUpc.get('010433218194')?.upcDescription).toBe('Agua Mineral 1.5L Pack 6');

    expect(byUpc.get('731135748917')?.upcDescription).toBe('Jugo de Naranja Natural 1L');
    expect(byUpc.get('930103105183')?.upcDescription).toBe('Cereal Maíz Azucarado 500g, Pack 2');
    expect(byUpc.get('276483503059')?.upcDescription).toBe(
      'Product without description (276483503059)',
    );

    expect(byUpc.get('489638346573')?.dateAdded).toBe('2026-03-15T10:00:00Z');
    expect(byUpc.get('166978480180')?.categoryCode).toBe('LAC');
    expect(byUpc.get('451462704829')?.categoryCode).toBe('LIM');
    expect(byUpc.get('814893252886')?.subCategoryCode).toBe('SNK-GEN');
    expect(byUpc.get('235116155942')?.categoryCode).toBe('LAC');
    expect(byUpc.get('235116155942')?.subCategoryCode).toBe('LAC-YOG');
  });

  it('reports every repaired issue as a warning', () => {
    const result = normalizeCsvRows(parsed.rows);
    const codes = new Set(result.warnings.map((warning) => warning.code));

    const expectedCodes = [
      'UPC_SCIENTIFIC_NOTATION',
      'UPC_CHARACTERS_REPLACED',
      'UPC_PADDED',
      'DATE_REFORMATTED',
      'DATE_DAY_CLAMPED',
      'CATEGORY_UPPERCASED',
      'SUBCATEGORY_UPPERCASED',
      'CATEGORY_INFERRED',
      'CATEGORY_MISMATCH_FIXED',
      'SUBCATEGORY_MISSING',
      'DESCRIPTION_MISSING',
      'EXTRA_COLUMNS_MERGED',
      'DUPLICATE_UPC',
    ];

    for (const code of expectedCodes) {
      expect(codes.has(code)).toBe(true);
    }
  });
});
