import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, Unique } from 'typeorm';
import { Product } from '../products/product.entity';
import { Category } from './category.entity';

/**
 * Product subcategory. The official CSV uses globally unique subcategory codes
 * (they start with the category code), so `code` is the natural primary key.
 * The unique pair `(code, category_code)` allows products to enforce, through a
 * composite foreign key, that the selected subcategory belongs to the selected
 * category.
 */
@Entity({ name: 'sub_categories' })
@Unique('uq_sub_categories_code_category', ['code', 'categoryCode'])
export class SubCategory {
  @PrimaryColumn({ type: 'varchar', length: 16 })
  code!: string;

  @Column({ name: 'category_code', type: 'varchar', length: 8 })
  categoryCode!: string;

  @ManyToOne(
    () => Category,
    (category) => category.subCategories,
    {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
  )
  @JoinColumn({ name: 'category_code', foreignKeyConstraintName: 'fk_sub_categories_category' })
  category!: Category;

  @OneToMany(
    () => Product,
    (product) => product.subCategory,
  )
  products!: Product[];
}
