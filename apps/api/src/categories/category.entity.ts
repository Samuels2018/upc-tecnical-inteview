import { Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { SubCategory } from './sub-category.entity';

/**
 * Product category. The business code is the natural primary key because the
 * official CSV already uses it as the category identifier.
 */
@Entity({ name: 'categories' })
export class Category {
  @PrimaryColumn({ type: 'varchar', length: 8 })
  code!: string;

  @OneToMany(
    () => SubCategory,
    (subCategory) => subCategory.category,
  )
  subCategories!: SubCategory[];
}
