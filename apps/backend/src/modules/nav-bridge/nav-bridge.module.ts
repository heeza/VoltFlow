import { Module } from '@nestjs/common';
import { TeslaModule } from '../tesla/tesla.module';
import { FetchRedirectTransport, NAV_REDIRECT_TRANSPORT } from './manual-redirect.transport';
import { NAV_BRIDGE_CONFIG, loadNavBridgeConfig } from './nav-bridge.config';
import { NavBridgeController } from './nav-bridge.controller';
import { NavBridgeService } from './nav-bridge.service';

@Module({
  imports: [TeslaModule],
  controllers: [NavBridgeController],
  providers: [
    { provide: NAV_BRIDGE_CONFIG, useFactory: () => loadNavBridgeConfig(process.env) },
    { provide: NAV_REDIRECT_TRANSPORT, useClass: FetchRedirectTransport },
    NavBridgeService,
  ],
  exports: [NavBridgeService],
})
export class NavBridgeModule {}
