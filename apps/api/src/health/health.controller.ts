import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { HealthResponse } from '@upc/contracts';
import { DataSource } from 'typeorm';
import { Public } from '../common/decorators/public.decorator';

/**
 * Liveness/readiness probe (HU-E2).
 *
 * - `api` is always ok once the HTTP server answers.
 * - `database` runs `SELECT 1` so a broken pool or wrong credentials is visible
 *   to Docker Compose healthchecks and to operators.
 */
@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  async getHealth(): Promise<HealthResponse> {
    const info: HealthResponse['info'] = {
      api: { status: 'ok' },
    };
    const error: HealthResponse['error'] = {};
    const details: HealthResponse['details'] = {};

    try {
      await this.dataSource.query('SELECT 1');
      info.database = { status: 'ok' };
      details.database = { status: 'ok' };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      error.database = { status: 'error', message };
      details.database = { status: 'error', message };
    }

    const status: HealthResponse['status'] = Object.keys(error).length === 0 ? 'ok' : 'error';

    return { status, info, error, details };
  }
}
