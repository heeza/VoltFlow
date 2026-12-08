import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { ENTITLEMENTS } from '../subscriptions/entitlements';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { CurrentUserId } from '../auth/current-user.decorator';
import { AUTOMATION_STORE, type AutomationStore } from './automation.repository';
import type { RuleSpec } from './automation.types';
import { apiError, parseRule, ruleBody, runPage, uuid } from './automation-validation';

@Controller('vehicles/:vehicleId/automations')
export class AutomationController {
  constructor(
    @Inject(AUTOMATION_STORE) private readonly store: AutomationStore,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get()
  async list(@Param('vehicleId') vehicleId: string) {
    return this.store.list(uuid(vehicleId, 'vehicle_not_found', 404));
  }

  @Post()
  async create(@CurrentUserId() userId: string, @Param('vehicleId') vehicleId: string, @Body() body: unknown) {
    const vehicle = uuid(vehicleId, 'vehicle_not_found', 404);
    const spec = parseRule(ruleBody(body));
    await this.checkLocation(this.store, userId, spec);
    const limit = ENTITLEMENTS[await this.entitlements.planFor(userId)].automationRules;
    const created = await this.store.create(userId, vehicle, spec, limit);
    if (created === 'plan_limit') throw planLimitError('automationRules', limit);
    return created ?? apiError('automation_rule_limit', 409);
  }

  @Get(':ruleId')
  async get(@Param('vehicleId') vehicleId: string, @Param('ruleId') ruleId: string) {
    return this.find(this.store, vehicleId, ruleId);
  }

  @Patch(':ruleId')
  async patch(
    @CurrentUserId() userId: string,
    @Param('vehicleId') vehicleId: string,
    @Param('ruleId') ruleId: string,
    @Body() body: unknown,
  ) {
    const existing = await this.find(this.store, vehicleId, ruleId);
    const rule = await this.store.withRuleLock(existing.id, async (store) => {
      const current = await this.find(store, vehicleId, existing.id);
      const patch = ruleBody(body);
      if (Object.keys(patch).length === 0) apiError('invalid_automation_rule');
      const spec = parseRule({ ...current, ...patch });
      await this.checkLocation(store, userId, spec);
      return (await store.update(current, spec)) ?? apiError('automation_rule_not_found', 404);
    });
    return rule ?? apiError('automation_rule_busy', 409);
  }

  @Delete(':ruleId')
  @HttpCode(204)
  async remove(@Param('vehicleId') vehicleId: string, @Param('ruleId') ruleId: string): Promise<void> {
    const rule = await this.find(this.store, vehicleId, ruleId);
    const removed = await this.store.withRuleLock(rule.id, (store) => store.remove(rule.vehicle_id, rule.id));
    if (removed === undefined) apiError('automation_rule_busy', 409);
    if (!removed) apiError('automation_rule_not_found', 404);
  }

  @Get(':ruleId/runs')
  async runs(@Param('vehicleId') vehicleId: string, @Param('ruleId') ruleId: string, @Query() query: unknown) {
    const rule = await this.find(this.store, vehicleId, ruleId);
    const page = runPage(query);
    return { ...page, items: await this.store.listRuns(rule.id, page.limit, page.offset) };
  }

  private async find(store: AutomationStore, vehicleId: string, ruleId: string) {
    const vehicle = uuid(vehicleId, 'vehicle_not_found', 404);
    const id = uuid(ruleId, 'automation_rule_not_found', 404);
    return (await store.find(id, vehicle)) ?? apiError('automation_rule_not_found', 404);
  }

  private async checkLocation(store: AutomationStore, userId: string, spec: RuleSpec): Promise<void> {
    if (spec.trigger_type !== 'GEOFENCE_ENTER' && spec.trigger_type !== 'GEOFENCE_EXIT') return;
    if (!(await store.ownsLocation(uuid(userId, 'automation_location_not_found', 404), spec.trigger_config.location_id))) {
      apiError('automation_location_not_found', 404);
    }
  }
}
