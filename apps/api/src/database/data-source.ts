import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env';
import { createDataSourceOptions } from './data-source-options';

// The TypeORM CLI runs from apps/api, so both the package-level and the
// repository-level env files are supported.
loadEnv({ path: ['.env', '../../.env'], quiet: true });

const env = validateEnv(process.env);

const AppDataSource = new DataSource(createDataSourceOptions(env));

export default AppDataSource;
