import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ImportService } from '../imports/import.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const summary = await app.get(ImportService).loadFromCsv();
    Logger.log(JSON.stringify(summary, null, 2), 'Load');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  Logger.error(error instanceof Error ? error.stack : String(error), 'Load');
  process.exitCode = 1;
});
