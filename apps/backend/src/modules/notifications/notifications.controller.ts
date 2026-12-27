import { Body, Controller, Delete, Get, HttpCode, HttpException, Inject, Param, Post, Put } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { alertType, invalid, record, uuid } from '../alerts/alert-input';
import { isLanguage } from '../common/language';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { enablesEverySafetyType } from './free-safety-alert';
import { NOTIFICATIONS, type NotificationStore, type Preferences } from './notification.store';

function quietHours(value: unknown): Preferences['quietHours'] {
  if (value === null || value === undefined) return null;
  if (!record(value) || Object.keys(value).length !== 2) invalid('quiet_hours');
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const { start, end } = value;
  if (typeof start !== 'string' || typeof end !== 'string' || !clock.test(start) || !clock.test(end) || start === end) {
    invalid('quiet_hours');
  }
  return { start, end };
}

@Controller()
export class NotificationsController {
  constructor(@Inject(NOTIFICATIONS) private readonly db: NotificationStore,
    private readonly entitlements: EntitlementService) {}

  @Post('devices')
  register(@CurrentUserId() user: string, @Body() body: unknown) {
    const owner = uuid(user, 'user_id');
    if (!record(body) || Object.keys(body).some(k => !['platform','pushToken','appVersion','language'].includes(k))) invalid('device');
    const { platform, pushToken, appVersion, language } = body;
    if (platform !== 'ios' && platform !== 'android') invalid('platform');
    if (typeof pushToken !== 'string' || !/^[\x21-\x7e]{1,2048}$/.test(pushToken)) invalid('push_token');
    if (appVersion !== undefined && (typeof appVersion !== 'string' || !/^[\x20-\x7e]{1,64}$/.test(appVersion))) invalid('app_version');
    if (language !== undefined && !isLanguage(language)) invalid('language');
    return this.db.register(owner, { platform, pushToken, appVersion, language });
  }

  @Delete('devices/:deviceId')
  @HttpCode(204)
  async remove(@CurrentUserId() user: string, @Param('deviceId') id: string) {
    if (!await this.db.remove(uuid(user, 'user_id'), uuid(id, 'device_id'))) {
      throw new HttpException({ error: 'device_not_found' }, 404);
    }
  }

  @Get('notification-preferences')
  get(@CurrentUserId() user: string) { return this.db.preferences(uuid(user, 'user_id')); }

  @Put('notification-preferences')
  put(@CurrentUserId() user: string, @Body() body: unknown) {
    const owner = uuid(user, 'user_id');
    if (!record(body) || !record(body.types) || Object.keys(body).some(k => k !== 'types' && k !== 'quietHours')) {
      invalid('notification_preferences');
    }
    const types: Record<string, boolean> = {};
    for (const [key, enabled] of Object.entries(body.types)) {
      if (!alertType(key) || typeof enabled !== 'boolean') invalid('notification_preferences');
      types[key] = enabled;
    }
    return this.save(owner, { types, quietHours: quietHours(body.quietHours) });
  }

  /** Validation above throws synchronously; only the plan check needs the store. */
  private async save(owner: string, prefs: Preferences) {
    if (enablesEverySafetyType(prefs.types) && !await this.entitlements.can(owner, 'unlimitedSafetyAlerts')) {
      throw planLimitError('safetyAlertTypes', 1);
    }
    return this.db.put(owner, prefs);
  }
}
