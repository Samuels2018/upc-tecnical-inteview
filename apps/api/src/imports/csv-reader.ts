import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'csv-parse/sync';

export interface ParsedCsv {
  header: string[];
  rows: string[][];
}

/**
 * Resolves the configured CSV path against the current working directory and a
 * couple of sensible fallbacks (npm workspace and repository root layouts).
 */
export function resolveCsvPath(configuredPath: string): string {
  const candidates = [
    resolve(process.cwd(), configuredPath),
    resolve(process.cwd(), '../../data/productos.csv'),
    resolve(process.cwd(), 'data/productos.csv'),
  ];

  const found = candidates.find((candidate) => existsSync(candidate));

  if (!found) {
    throw new Error(
      `CSV file not found. Tried:\n${candidates.map((candidate) => `  - ${candidate}`).join('\n')}`,
    );
  }

  return found;
}

/**
 * Reads and parses the official CSV. Column count is intentionally relaxed so
 * the normalization layer can repair rows with an unquoted comma in the
 * description instead of losing them.
 */
export function parseCsvFile(filePath: string): ParsedCsv {
  const content = readFileSync(filePath, 'utf8');
  const records = parse(content, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    trim: false,
  }) as string[][];

  const [header, ...rows] = records;

  if (!header) {
    throw new Error(`CSV file is empty: ${filePath}`);
  }

  return { header, rows };
}
