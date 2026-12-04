import { Controller, Get, Param } from '@nestjs/common';
import type { Category as CategoryDto, SubCategory as SubCategoryDto } from '@upc/contracts';
import { CategoriesService } from './categories.service';

/** Read-only catalog taxonomy. Both roles may call these endpoints. */
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  findAll(): Promise<CategoryDto[]> {
    return this.categories.findAll();
  }

  @Get(':categoryCode/subcategories')
  findSubCategories(@Param('categoryCode') categoryCode: string): Promise<SubCategoryDto[]> {
    return this.categories.findSubCategories(categoryCode);
  }
}
