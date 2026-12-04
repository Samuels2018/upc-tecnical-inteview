import { Module } from '@nestjs/common';
import { ImportService } from './import.service';
import { LoadController } from './load.controller';

@Module({
  controllers: [LoadController],
  providers: [ImportService],
  exports: [ImportService],
})
export class ImportsModule {}
