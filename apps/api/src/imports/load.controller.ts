import {
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { LoadSummary } from '@upc/contracts';
import { Public } from '../common/decorators/public.decorator';
import { CsvNormalizationError } from './csv-normalizer';
import { ImportService } from './import.service';

/**
 * Initial load endpoint. It is intentionally public because it bootstraps the
 * catalog before any user can authenticate.
 */
@Controller('load')
export class LoadController {
  private readonly logger = new Logger(LoadController.name);

  constructor(private readonly importService: ImportService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  async load(): Promise<LoadSummary> {
    try {
      return await this.importService.loadFromCsv();
    } catch (error) {
      if (error instanceof CsvNormalizationError) {
        throw new UnprocessableEntityException({
          message: 'CSV validation failed',
          details: error.issues,
        });
      }

      this.logger.error(error instanceof Error ? error.stack : String(error));
      throw error;
    }
  }
}
