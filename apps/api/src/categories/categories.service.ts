import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Category as CategoryDto, SubCategory as SubCategoryDto } from '@upc/contracts';
import { DataSource } from 'typeorm';
import { Category } from './category.entity';

/**
 * Read-only category/subcategory queries.
 * Categories are loaded with their subcategories in a single joined query (no N+1).
 */
@Injectable()
export class CategoriesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(): Promise<CategoryDto[]> {
    const categories = await this.dataSource.getRepository(Category).find({
      relations: { subCategories: true },
      order: { code: 'ASC', subCategories: { code: 'ASC' } },
    });

    return categories.map((category) => this.toDto(category));
  }

  async findSubCategories(categoryCode: string): Promise<SubCategoryDto[]> {
    const category = await this.dataSource.getRepository(Category).findOne({
      where: { code: categoryCode },
      relations: { subCategories: true },
      order: { subCategories: { code: 'ASC' } },
    });

    if (!category) {
      throw new NotFoundException(`Category ${categoryCode} does not exist`);
    }

    return (category.subCategories ?? []).map((subCategory) => ({
      code: subCategory.code,
      categoryCode: subCategory.categoryCode,
    }));
  }

  private toDto(category: Category): CategoryDto {
    return {
      code: category.code,
      subCategories: (category.subCategories ?? []).map((subCategory) => ({
        code: subCategory.code,
        categoryCode: subCategory.categoryCode,
      })),
    };
  }
}
