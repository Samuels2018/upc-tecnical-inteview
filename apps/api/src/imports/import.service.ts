import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { LoadSummary } from '@upc/contracts';
import { DataSource, type EntityManager, In, type QueryDeepPartialEntity } from 'typeorm';
import { Category } from '../categories/category.entity';
import { SubCategory } from '../categories/sub-category.entity';
import type { ApiEnv } from '../config/env';
import { Product } from '../products/product.entity';
import { User, type UserRole } from '../users/user.entity';
import { assertCsvHeader, type NormalizedProduct, normalizeCsvRows } from './csv-normalizer';
import { parseCsvFile, resolveCsvPath } from './csv-reader';

/** Serializes concurrent imports without blocking unrelated database work. */
const IMPORT_LOCK_KEY = 728194;

const SEED_USERS: Array<{ username: string; password: string; role: UserRole }> = [
  { username: 'admin@prueba.local', password: 'Admin123!', role: 'admin' },
  { username: 'manager@prueba.local', password: 'Manager123!', role: 'manager' },
];

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService<ApiEnv, true>,
  ) {}

  async loadFromCsv(): Promise<LoadSummary> {
    const csvPath = resolveCsvPath(this.config.get('CSV_PATH', { infer: true }));
    const parsed = parseCsvFile(csvPath);

    assertCsvHeader(parsed.header);

    const normalized = normalizeCsvRows(parsed.rows);
    const summary = await this.persist(normalized);

    this.logger.log(
      `CSV import from ${csvPath}: ${summary.products.processed} rows, ` +
        `${summary.products.created} created, ${summary.products.updated} updated, ` +
        `${summary.products.unchanged} unchanged, ${summary.warnings.length} warnings`,
    );

    return summary;
  }

  private async persist(normalized: ReturnType<typeof normalizeCsvRows>): Promise<LoadSummary> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [IMPORT_LOCK_KEY]);

      const categories = await this.upsertCategories(manager, normalized.products);
      const subCategories = await this.upsertSubCategories(manager, normalized.products);
      const users = await this.ensureSeedUsers(manager);
      const products = await this.upsertProducts(manager, normalized.products);

      return {
        categories,
        subCategories,
        products: {
          processed: normalized.totalRows,
          ...products,
        },
        users,
        warnings: normalized.warnings,
      };
    });
  }

  private async upsertCategories(
    manager: EntityManager,
    products: NormalizedProduct[],
  ): Promise<{ created: number; existing: number }> {
    const repository = manager.getRepository(Category);
    const codes = [...new Set(products.map((product) => product.categoryCode))].sort();
    const existing = await repository.find({
      where: { code: In(codes) },
      select: { code: true },
    });
    const existingCodes = new Set(existing.map((category) => category.code));
    const toInsert = codes.filter((code) => !existingCodes.has(code));

    if (toInsert.length > 0) {
      await repository.insert(toInsert.map((code) => ({ code })));
    }

    return { created: toInsert.length, existing: existingCodes.size };
  }

  private async upsertSubCategories(
    manager: EntityManager,
    products: NormalizedProduct[],
  ): Promise<{ created: number; existing: number }> {
    const repository = manager.getRepository(SubCategory);
    const byCode = new Map<string, { code: string; categoryCode: string }>();

    for (const product of products) {
      byCode.set(product.subCategoryCode, {
        code: product.subCategoryCode,
        categoryCode: product.categoryCode,
      });
    }

    const subCategories = [...byCode.values()];
    const existing = await repository.find({
      where: { code: In(subCategories.map((subCategory) => subCategory.code)) },
    });
    const existingByCode = new Map(existing.map((subCategory) => [subCategory.code, subCategory]));
    const toInsert: Array<{ code: string; categoryCode: string }> = [];
    let existingCount = 0;

    for (const subCategory of subCategories) {
      const current = existingByCode.get(subCategory.code);

      if (!current) {
        toInsert.push(subCategory);
        continue;
      }

      if (current.categoryCode !== subCategory.categoryCode) {
        throw new Error(
          `Subcategory ${subCategory.code} already belongs to ${current.categoryCode}, ` +
            `but the CSV assigns it to ${subCategory.categoryCode}.`,
        );
      }

      existingCount += 1;
    }

    if (toInsert.length > 0) {
      await repository.insert(toInsert);
    }

    return { created: toInsert.length, existing: existingCount };
  }

  private async ensureSeedUsers(
    manager: EntityManager,
  ): Promise<{ created: number; updated: number }> {
    const repository = manager.getRepository(User);
    const existing = await repository.find({
      where: { username: In(SEED_USERS.map((user) => user.username)) },
    });
    const existingByUsername = new Map(existing.map((user) => [user.username, user]));
    let created = 0;
    let updated = 0;

    for (const seed of SEED_USERS) {
      const current = existingByUsername.get(seed.username);

      if (!current) {
        await repository.insert({ id: randomUUID(), ...seed });
        created += 1;
        continue;
      }

      if (current.password !== seed.password || current.role !== seed.role) {
        await repository.update({ id: current.id }, { password: seed.password, role: seed.role });
        updated += 1;
      }
    }

    return { created, updated };
  }

  private async upsertProducts(
    manager: EntityManager,
    products: NormalizedProduct[],
  ): Promise<{ created: number; updated: number; unchanged: number }> {
    const repository = manager.getRepository(Product);
    const existing = await repository.find({
      where: { upcCode: In(products.map((product) => product.upcCode)) },
    });
    const existingByUpc = new Map(
      existing.map((product) => [product.upcCode.padStart(12, '0'), product]),
    );
    const toInsert: QueryDeepPartialEntity<Product>[] = [];
    const toUpdate: QueryDeepPartialEntity<Product>[] = [];
    let unchanged = 0;

    for (const product of products) {
      const current = existingByUpc.get(product.upcCode);

      if (!current) {
        toInsert.push({ id: randomUUID(), ...toProductValues(product) });
        continue;
      }

      const changes = diffProduct(current, product);

      if (Object.keys(changes).length === 0) {
        unchanged += 1;
        continue;
      }

      toUpdate.push({
        id: current.id,
        ...toProductValues(product),
        updatedAt: new Date(),
      });
    }

    if (toInsert.length > 0) {
      await repository.insert(toInsert);
    }

    if (toUpdate.length > 0) {
      // One statement instead of one UPDATE per product: the importer must stay O(1) in queries.
      await repository.upsert(toUpdate, {
        conflictPaths: ['id'],
        skipUpdateIfNoValuesChanged: true,
      });
    }

    return {
      created: toInsert.length,
      updated: toUpdate.length,
      unchanged,
    };
  }
}

function toProductValues(product: NormalizedProduct): QueryDeepPartialEntity<Product> {
  return {
    upcCode: product.upcCode,
    upcDescription: product.upcDescription,
    categoryCode: product.categoryCode,
    subCategoryCode: product.subCategoryCode,
    dateAdded: new Date(product.dateAdded),
    updatedDate: new Date(product.updatedDate),
    addedBy: product.addedBy,
    modifiedBy: product.modifiedBy,
    sourceId: product.sourceId,
  };
}

function diffProduct(current: Product, next: NormalizedProduct): QueryDeepPartialEntity<Product> {
  const changes: QueryDeepPartialEntity<Product> = {};

  if (current.upcDescription !== next.upcDescription) {
    changes.upcDescription = next.upcDescription;
  }
  if (current.categoryCode !== next.categoryCode) {
    changes.categoryCode = next.categoryCode;
  }
  if (current.subCategoryCode !== next.subCategoryCode) {
    changes.subCategoryCode = next.subCategoryCode;
  }
  if (toIsoSeconds(current.dateAdded) !== next.dateAdded) {
    changes.dateAdded = new Date(next.dateAdded);
  }
  if (toIsoSeconds(current.updatedDate) !== next.updatedDate) {
    changes.updatedDate = new Date(next.updatedDate);
  }
  if (current.addedBy !== next.addedBy) {
    changes.addedBy = next.addedBy;
  }
  if (current.modifiedBy !== next.modifiedBy) {
    changes.modifiedBy = next.modifiedBy;
  }
  if (current.sourceId !== next.sourceId) {
    changes.sourceId = next.sourceId;
  }

  return changes;
}

function toIsoSeconds(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
