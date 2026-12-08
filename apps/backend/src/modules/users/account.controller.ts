import { Controller, Delete, Get, Header, HttpCode, HttpException, Inject } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { USERS_STORE, type UsersStore } from './users.store';

@Controller('me')
export class AccountController {
  constructor(
    @Inject(USERS_STORE) private readonly users: UsersStore,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async me(@CurrentUserId() userId: string) {
    const account = await this.users.find(userId);
    if (!account) throw new HttpException({ error: 'account_not_found' }, 404);
    return { ...account, plan: await this.entitlements.planFor(userId) };
  }

  @Delete()
  @HttpCode(204)
  async delete(@CurrentUserId() userId: string): Promise<void> {
    if (!(await this.users.delete(userId))) throw new HttpException({ error: 'account_not_found' }, 404);
  }
}
