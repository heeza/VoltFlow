import { Body, Controller, Delete, Get, Header, HttpCode, HttpException, Inject, UseInterceptors } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { LocationViewInterceptor } from '../location-consent/location-view.interceptor';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { VirtualKeyService } from '../tesla/virtual-key/virtual-key.service';
import { errorCode } from '../common/log-error';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { ACCOUNT_EXPORT_STORE, type AccountExport, type AccountExportStore } from './account-export.store';
import { AppleRevokeService } from './apple-revoke.service';
import { USERS_STORE, UUID_PATTERN, type UsersStore } from './users.store';

@Controller('me')
export class AccountController {
  constructor(
    @Inject(USERS_STORE) private readonly users: UsersStore,
    private readonly entitlements: EntitlementService,
    @Inject(ACCOUNT_EXPORT_STORE) private readonly exports: AccountExportStore,
    private readonly virtualKeys: VirtualKeyService,
    private readonly apple: AppleRevokeService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async me(@CurrentUserId() userId: string) {
    const account = await this.users.find(userId);
    if (!account) throw new HttpException({ error: 'account_not_found' }, 404);
    return { ...account, plan: await this.entitlements.planFor(userId) };
  }

  /** Pro only (데이터 백업): the caller's own data as a JSON download, without any token or secret. */
  @UseInterceptors(LocationViewInterceptor)
  @Get('export')
  @Header('Cache-Control', 'no-store')
  @Header('Content-Type', 'application/json; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="voltflow-backup.json"')
  async export(@CurrentUserId() userId: string): Promise<AccountExport> {
    if (!UUID_PATTERN.test(userId)) throw new HttpException({ error: 'account_not_found' }, 404);
    if (!(await this.entitlements.can(userId, 'dataBackup'))) throw planLimitError('dataBackup', 0);
    const backup = await this.exports.exportAccount(userId);
    if (!backup) throw new HttpException({ error: 'account_not_found' }, 404);
    return { ...backup, profile: { ...backup.profile, plan: await this.entitlements.planFor(userId) } };
  }

  @Delete()
  @HttpCode(204)
  async delete(@CurrentUserId() userId: string, @Body() body?: { appleAuthorizationCode?: unknown }): Promise<void> {
    if (UUID_PATTERN.test(userId)) {
      // Deleting the account must not depend on Tesla answering.
      await this.virtualKeys.disconnectOwner(userId).catch((error) => console.error('telemetry_left_running', { error: errorCode(error) }));
    }
    if (!(await this.users.delete(userId))) throw new HttpException({ error: 'account_not_found' }, 404);
    if (body?.appleAuthorizationCode) await this.apple.revoke(body.appleAuthorizationCode);
  }
}
