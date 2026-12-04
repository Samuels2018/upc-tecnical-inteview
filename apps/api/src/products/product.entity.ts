import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from '../categories/category.entity';
import { SubCategory } from '../categories/sub-category.entity';

/**
 * Catalog product. UPC codes are stored as BIGINT and exposed as strings so a
 * leading zero is never lost (for example 010433218194).
 */
@Entity({ name: 'products' })
@Unique('uq_products_upc_code', ['upcCode'])
@Index('ix_products_category_code', ['categoryCode'])
@Index('ix_products_sub_category_code', ['subCategoryCode'])
@Index('ix_products_date_added', ['dateAdded'])
@Index('ix_products_updated_date', ['updatedDate'])
export class Product {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ name: 'upc_code', type: 'bigint' })
  upcCode!: string;

  @Column({ name: 'upc_description', type: 'varchar', length: 255 })
  upcDescription!: string;

  @Column({ name: 'category_code', type: 'varchar', length: 8 })
  categoryCode!: string;

  @Column({ name: 'sub_category_code', type: 'varchar', length: 16 })
  subCategoryCode!: string;

  @ManyToOne(() => Category, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'category_code', foreignKeyConstraintName: 'fk_products_category' })
  category!: Category;

  /**
   * Composite relation: the database only accepts a subcategory whose code and
   * category match the product row. The scalar `subCategoryCode` column is
   * reused by the relation, so it is not duplicated in the schema.
   */
  @ManyToOne(
    () => SubCategory,
    (subCategory) => subCategory.products,
    {
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
  )
  @JoinColumn([
    {
      name: 'sub_category_code',
      referencedColumnName: 'code',
      foreignKeyConstraintName: 'fk_products_sub_category_category',
    },
    { name: 'category_code', referencedColumnName: 'categoryCode' },
  ])
  subCategory!: SubCategory;

  @Column({ name: 'date_added', type: 'timestamptz' })
  dateAdded!: Date;

  @Column({ name: 'updated_date', type: 'timestamptz' })
  updatedDate!: Date;

  @Column({ name: 'added_by', type: 'varchar', length: 120 })
  addedBy!: string;

  @Column({ name: 'modified_by', type: 'varchar', length: 120 })
  modifiedBy!: string;

  @Column({ name: 'source_id', type: 'int', nullable: true })
  sourceId!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
