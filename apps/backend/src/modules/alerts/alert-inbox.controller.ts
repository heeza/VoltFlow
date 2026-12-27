import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { analyzeAlerts, parseAnalysisDays, type AlertAnalysis } from './alert-analysis';
import { CurrentUserId } from '../auth/current-user.decorator';
import { languageOf } from '../common/language';
import { inLanguage } from './alert-language';
import { ALERT_INBOX, type AlertInbox, type InboxQuery } from './alert-inbox.store';
import { alertType, invalid, record, uuid } from './alert-input';

function cursor(raw: unknown): [string, string] | undefined {
  if (raw === undefined) return;
  if (typeof raw !== 'string' || raw.length > 128 || !/^[A-Za-z0-9_-]+$/.test(raw)) invalid('cursor');
  const [ts, id, ...extra] = Buffer.from(raw, 'base64url').toString().split('|');
  if (extra.length || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}(?:\d{3})?Z$/.test(ts)
    || ts.startsWith('0000') || !Number.isFinite(Date.parse(ts))
    || new Date(ts).toISOString().slice(0, 23) !== ts.slice(0, 23)) invalid('cursor');
  return [ts, uuid(id, 'cursor')];
}

@Controller()
export class AlertInboxController {
  constructor(
    @Inject(ALERT_INBOX) private readonly inbox: AlertInbox,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get('vehicles/:vehicleId/alerts')
  async list(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicle: string,
    @Query() query: Record<string, unknown>,
    @Headers('accept-language') accepted?: string,
  ) {
    const id = uuid(vehicle, 'vehicle_id');
    const { unread, type, limit = '30' } = query;
    if (unread !== undefined && unread !== 'true' && unread !== 'false') invalid('unread');
    if (type !== undefined && !alertType(type)) invalid('type');
    if (typeof limit !== 'string' || !/^(?:[1-9]\d?|100)$/.test(limit)) invalid('limit');
    const options: InboxQuery = { type, limit: Number(limit) + 1, before: cursor(query.cursor),
      unread: unread === undefined ? undefined : unread === 'true' };
    const includeGuide = await this.entitlements.can(userId, 'faultCodeInterpretation');
    const rows = await this.inbox.list(id, options);
    const more = rows.length === options.limit;
    if (more) rows.pop();
    const last = rows.at(-1);
    const language = languageOf(accepted);
    const items = rows.map(row => inLanguage(row, language));
    return {
      items: includeGuide ? items : items.map(({ guide, ...item }) => item),
      nextCursor: more && last ? Buffer.from(last.createdAt + '|' + last.id).toString('base64url') : null,
    };
  }

  /** Pro only (안전 알림 분석). The owner guard has checked the vehicle. */
  @Get('vehicles/:vehicleId/alerts/analysis')
  async analysis(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicle: string,
    @Query('days') rawDays: unknown,
  ): Promise<AlertAnalysis> {
    const id = uuid(vehicle, 'vehicle_id');
    const days = parseAnalysisDays(rawDays);
    if (!await this.entitlements.can(userId, 'safetyAlertAnalysis')) throw planLimitError('safetyAlertAnalysis', 0);
    const to = new Date();
    const from = new Date(to.getTime() - days * 86_400_000).toISOString();
    return analyzeAlerts(await this.inbox.analysisRows(id, from), days, from, to.toISOString());
  }

  @Post('vehicles/:vehicleId/alerts/read')
  @HttpCode(200)
  read(@Param('vehicleId') vehicle: string, @Body() body: unknown) {
    const id = uuid(vehicle, 'vehicle_id');
    if (!record(body) || Object.keys(body).length !== 1) invalid('read_selector');
    if (body.all === true) return this.inbox.read(id, null).then(updated => ({ updated }));
    if (!Array.isArray(body.ids)) invalid('ids');
    return this.inbox.read(id, body.ids.map(i => uuid(i, 'ids'))).then(updated => ({ updated }));
  }

  @Get('alerts/unread-count')
  count(@CurrentUserId() user: string) {
    return this.inbox.count(uuid(user, 'user_id')).then(count => ({ count }));
  }
}
