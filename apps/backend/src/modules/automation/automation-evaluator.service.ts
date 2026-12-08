import { Injectable } from '@nestjs/common';

export type ComparisonOp = '==' | '!=' | '<' | '<=' | '>' | '>=';

export interface AutomationCondition {
  field: 'soc' | 'outsideTempC' | 'chargeState' | 'locationType' | 'sentryMode' | 'weatherTempC';
  op: ComparisonOp;
  value: number | string | boolean;
}

export interface VehicleEvaluationContext {
  soc?: number | null;
  outsideTempC?: number | null;
  chargeState?: string | null;
  locationType?: string | null;
  sentryMode?: boolean | null;
  weatherTempC?: number | null;
}

@Injectable()
export class AutomationEvaluatorService {
  /**
   * 복합 조건(AND 결합)을 평가하여 자동화 액션 실행 여부를 결정한다.
   * 차량을 깨우지 않고 캐시된 Telemetry + 외부 기온 데이터로 먼저 평가한다.
   */
  evaluateAll(
    conditions: AutomationCondition[],
    context: VehicleEvaluationContext,
  ): boolean {
    return conditions.every((cond) => this.evaluateSingle(cond, context));
  }

  private evaluateSingle(
    cond: AutomationCondition,
    context: VehicleEvaluationContext,
  ): boolean {
    const actual = context[cond.field];
    if (actual == null) return false;
    const target = cond.value;

    switch (cond.op) {
      case '==':
        return actual === target;
      case '!=':
        return actual !== target;
      case '<':
        return typeof actual === 'number' && typeof target === 'number' && actual < target;
      case '<=':
        return typeof actual === 'number' && typeof target === 'number' && actual <= target;
      case '>':
        return typeof actual === 'number' && typeof target === 'number' && actual > target;
      case '>=':
        return typeof actual === 'number' && typeof target === 'number' && actual >= target;
      default:
        return false;
    }
  }
}
