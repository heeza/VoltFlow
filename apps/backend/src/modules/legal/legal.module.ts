import { Module } from '@nestjs/common';
import { LEGAL_CONFIG, loadLegalConfig } from './legal.config';
import { LegalController } from './legal.controller';

@Module({
  controllers: [LegalController],
  providers: [{ provide: LEGAL_CONFIG, useFactory: () => loadLegalConfig(process.env) }],
})
export class LegalModule {}
