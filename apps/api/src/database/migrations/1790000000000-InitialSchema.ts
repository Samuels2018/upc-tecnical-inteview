import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Initial catalog schema.
 *
 * The composite foreign key on products guarantees at database level that a
 * product's subcategory belongs to the category selected for that product.
 */
export class InitialSchema1790000000000 implements MigrationInterface {
  name = 'InitialSchema1790000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "categories" (
        "code" varchar(8) NOT NULL,
        CONSTRAINT "pk_categories" PRIMARY KEY ("code")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "sub_categories" (
        "code" varchar(16) NOT NULL,
        "category_code" varchar(8) NOT NULL,
        CONSTRAINT "pk_sub_categories" PRIMARY KEY ("code"),
        CONSTRAINT "uq_sub_categories_code_category" UNIQUE ("code", "category_code"),
        CONSTRAINT "fk_sub_categories_category"
          FOREIGN KEY ("category_code") REFERENCES "categories" ("code")
          ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "products" (
        "id" uuid NOT NULL,
        "upc_code" bigint NOT NULL,
        "upc_description" varchar(255) NOT NULL,
        "category_code" varchar(8) NOT NULL,
        "sub_category_code" varchar(16) NOT NULL,
        "date_added" timestamptz NOT NULL,
        "updated_date" timestamptz NOT NULL,
        "added_by" varchar(120) NOT NULL,
        "modified_by" varchar(120) NOT NULL,
        "source_id" integer,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_products" PRIMARY KEY ("id"),
        CONSTRAINT "uq_products_upc_code" UNIQUE ("upc_code"),
        CONSTRAINT "fk_products_category"
          FOREIGN KEY ("category_code") REFERENCES "categories" ("code")
          ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT "fk_products_sub_category_category"
          FOREIGN KEY ("sub_category_code", "category_code")
          REFERENCES "sub_categories" ("code", "category_code")
          ON DELETE RESTRICT ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "ix_products_category_code" ON "products" ("category_code")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_products_sub_category_code" ON "products" ("sub_category_code")`,
    );
    await queryRunner.query(`CREATE INDEX "ix_products_date_added" ON "products" ("date_added")`);
    await queryRunner.query(
      `CREATE INDEX "ix_products_updated_date" ON "products" ("updated_date")`,
    );

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL,
        "username" varchar(255) NOT NULL,
        "password" varchar(255) NOT NULL,
        "role" varchar(16) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_users" PRIMARY KEY ("id"),
        CONSTRAINT "uq_users_username" UNIQUE ("username"),
        CONSTRAINT "ck_users_role" CHECK ("role" IN ('admin', 'manager'))
      )
    `);

    // Deterministic seed users. Passwords are plain text because the brief
    // requires the catalog editor to read them.
    await queryRunner.query(`
      INSERT INTO "users" ("id", "username", "password", "role") VALUES
        ('11111111-1111-4111-8111-111111111111', 'admin@prueba.local', 'Admin123!', 'admin'),
        ('22222222-2222-4222-8222-222222222222', 'manager@prueba.local', 'Manager123!', 'manager')
      ON CONFLICT ("username") DO UPDATE SET
        "password" = EXCLUDED."password",
        "role" = EXCLUDED."role"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP TABLE "sub_categories"`);
    await queryRunner.query(`DROP TABLE "categories"`);
  }
}
