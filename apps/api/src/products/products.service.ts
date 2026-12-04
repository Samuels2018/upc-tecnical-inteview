import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Product as ProductDto, ProductWrite } from '@upc/contracts';
import { DataSource, type FindOptionsWhere, Not } from 'typeorm';
import { Category } from '../categories/category.entity';
import { SubCategory } from '../categories/sub-category.entity';
import { Product } from './product.entity';

export interface ProductListQuery {
  limit?: number;
  offset?: number;
  categoryCode?: string;
  subCategoryCode?: string;
  search?: string;
}

/**
 * Product CRUD business rules.
 *
 * - UPC is unique (409 on conflict).
 * - The subcategory must exist and belong to the given category (400).
 * - Reads resolve relations with joins (no N+1).
 * - Dates are always exposed as UTC ISO 8601 strings.
 */
@Injectable()
export class ProductsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(query: ProductListQuery = {}): Promise<ProductDto[]> {
    const qb = this.dataSource
      .getRepository(Product)
      .createQueryBuilder('product')
      // Single query: category and subcategory are joined, not fetched per row.
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.subCategory', 'subCategory')
      .orderBy('product.dateAdded', 'DESC')
      .addOrderBy('product.upcCode', 'ASC');

    if (query.categoryCode) {
      qb.andWhere('product.categoryCode = :categoryCode', {
        categoryCode: query.categoryCode,
      });
    }

    if (query.subCategoryCode) {
      qb.andWhere('product.subCategoryCode = :subCategoryCode', {
        subCategoryCode: query.subCategoryCode,
      });
    }

    if (query.search) {
      qb.andWhere('product.upcDescription ILIKE :search', {
        search: `%${query.search}%`,
      });
    }

    if (query.limit !== undefined) {
      qb.take(query.limit);
    }

    if (query.offset !== undefined) {
      qb.skip(query.offset);
    }

    const products = await qb.getMany();

    return products.map((product) => this.toDto(product));
  }

  async findOne(id: string): Promise<ProductDto> {
    const product = await this.findOneEntity(id);

    return this.toDto(product);
  }

  async create(input: ProductWrite): Promise<ProductDto> {
    await this.assertUpcIsFree(input.upcCode);
    await this.assertCategoryConsistency(input.categoryCode, input.subCategoryCode);

    const now = new Date();
    const entity = this.dataSource.getRepository(Product).create({
      id: crypto.randomUUID(),
      upcCode: input.upcCode,
      upcDescription: input.upcDescription,
      categoryCode: input.categoryCode,
      subCategoryCode: input.subCategoryCode,
      dateAdded: new Date(input.dateAdded),
      updatedDate: new Date(input.updatedDate),
      addedBy: input.addedBy,
      modifiedBy: input.modifiedBy,
      sourceId: null,
      createdAt: now,
      updatedAt: now,
    });

    const saved = await this.dataSource.getRepository(Product).save(entity);

    return this.toDto(saved);
  }

  async update(id: string, input: ProductWrite): Promise<ProductDto> {
    const existing = await this.findOneEntity(id);

    if (existing.upcCode !== input.upcCode) {
      await this.assertUpcIsFree(input.upcCode, id);
    }

    await this.assertCategoryConsistency(input.categoryCode, input.subCategoryCode);

    existing.upcCode = input.upcCode;
    existing.upcDescription = input.upcDescription;
    existing.categoryCode = input.categoryCode;
    existing.subCategoryCode = input.subCategoryCode;
    existing.dateAdded = new Date(input.dateAdded);
    existing.updatedDate = new Date(input.updatedDate);
    existing.addedBy = input.addedBy;
    existing.modifiedBy = input.modifiedBy;
    existing.updatedAt = new Date();

    const saved = await this.dataSource.getRepository(Product).save(existing);

    return this.toDto(saved);
  }

  async patch(id: string, input: Partial<ProductWrite>): Promise<ProductDto> {
    const existing = await this.findOneEntity(id);

    const nextUpc = input.upcCode ?? existing.upcCode;
    const nextCategory = input.categoryCode ?? existing.categoryCode;
    const nextSubCategory = input.subCategoryCode ?? existing.subCategoryCode;

    if (nextUpc !== existing.upcCode) {
      await this.assertUpcIsFree(nextUpc, id);
    }

    await this.assertCategoryConsistency(nextCategory, nextSubCategory);

    if (input.upcCode !== undefined) existing.upcCode = input.upcCode;
    if (input.upcDescription !== undefined) existing.upcDescription = input.upcDescription;
    if (input.categoryCode !== undefined) existing.categoryCode = input.categoryCode;
    if (input.subCategoryCode !== undefined) existing.subCategoryCode = input.subCategoryCode;
    if (input.dateAdded !== undefined) existing.dateAdded = new Date(input.dateAdded);
    if (input.updatedDate !== undefined) existing.updatedDate = new Date(input.updatedDate);
    if (input.addedBy !== undefined) existing.addedBy = input.addedBy;
    if (input.modifiedBy !== undefined) existing.modifiedBy = input.modifiedBy;
    existing.updatedAt = new Date();

    const saved = await this.dataSource.getRepository(Product).save(existing);

    return this.toDto(saved);
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const existing = await this.findOneEntity(id);

    await this.dataSource.getRepository(Product).delete({ id: existing.id });

    return { id: existing.id, deleted: true };
  }

  private async findOneEntity(id: string): Promise<Product> {
    const product = await this.dataSource.getRepository(Product).findOne({
      where: { id },
      relations: { category: true, subCategory: true },
    });

    if (!product) {
      throw new NotFoundException(`Producto con id ${id} no existe`);
    }

    return product;
  }

  private async assertUpcIsFree(upcCode: string, excludeId?: string): Promise<void> {
    const where: FindOptionsWhere<Product> = { upcCode };

    if (excludeId) {
      where.id = Not(excludeId);
    }

    const conflict = await this.dataSource.getRepository(Product).findOne({ where });

    if (conflict) {
      throw new ConflictException(`El UPC ${upcCode} ya está registrado (id ${conflict.id})`);
    }
  }

  private async assertCategoryConsistency(
    categoryCode: string,
    subCategoryCode: string,
  ): Promise<void> {
    const category = await this.dataSource.getRepository(Category).findOne({
      where: { code: categoryCode },
    });

    if (!category) {
      throw new BadRequestException(
        `La categoría ${categoryCode} no existe; no se puede guardar el producto`,
      );
    }

    const subCategory = await this.dataSource.getRepository(SubCategory).findOne({
      where: { code: subCategoryCode },
      // One query: subcategory + its category are joined.
      relations: { category: true },
    });

    if (!subCategory) {
      throw new BadRequestException(
        `La subcategoría ${subCategoryCode} no existe; no se puede guardar el producto`,
      );
    }

    if (subCategory.categoryCode !== categoryCode) {
      throw new BadRequestException(
        `La subcategoría ${subCategoryCode} pertenece a ${subCategory.categoryCode}, ` +
          `no a ${categoryCode}`,
      );
    }
  }

  private toDto(product: Product): ProductDto {
    return {
      id: product.id,
      // BIGINT comes back from pg as a string; pad so 12 digits are preserved.
      upcCode: String(product.upcCode).padStart(12, '0'),
      upcDescription: product.upcDescription,
      categoryCode: product.categoryCode,
      subCategoryCode: product.subCategoryCode,
      dateAdded: toIso(product.dateAdded),
      updatedDate: toIso(product.updatedDate),
      addedBy: product.addedBy,
      modifiedBy: product.modifiedBy,
    };
  }
}

function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);

  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
