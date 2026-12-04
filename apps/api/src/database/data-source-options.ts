import type { DataSourceOptions } from 'typeorm';
import { Category } from '../categories/category.entity';
import { SubCategory } from '../categories/sub-category.entity';
import { Product } from '../products/product.entity';
import { User } from '../users/user.entity';
import { InitialSchema1790000000000 } from './migrations/1790000000000-InitialSchema';

export interface DatabaseEnv {
  DATABASE_URL: string;
  DB_LOGGING: boolean;
  DB_POOL_SIZE: number;
}

/**
 * Single source of truth for TypeORM options. It is shared by the Nest runtime
 * and by the TypeORM CLI, so migrations and the application never drift apart.
 */
export function createDataSourceOptions(env: DatabaseEnv): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    entities: [Category, SubCategory, Product, User],
    migrations: [InitialSchema1790000000000],
    migrationsTableName: 'migrations',
    synchronize: false,
    logging: env.DB_LOGGING ? ['query', 'error', 'schema'] : ['error'],
    extra: {
      max: env.DB_POOL_SIZE,
      application_name: 'upc-api',
    },
  };
}
