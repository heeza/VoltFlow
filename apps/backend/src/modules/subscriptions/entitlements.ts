// Unlimited values are internal limits for the domain modules that enforce quotas.
export const ENTITLEMENTS = {
  FREE: {
    bleWidgets: true,
    navBridge: true,
    // Stored records cost nothing to show, and no new ones arrive without a plan.
    chargeHistoryDays: Infinity,
    driveHistoryDays: Infinity,
    fullChargeHistory: false,
    monthlyChargeReport: false,
    fullDriveHistory: false,
    csvExport: false,
    dataBackup: false,
    currentBatteryHealth: true,
    batteryHealthTrend: false,
    batteryHealthPercentile: false,
    automationRules: 0,
    unlimitedAutomations: false,
    temporaryKeysPerMonth: 0,
    unlimitedTemporaryKeys: false,
    safetyAlertTypes: 1,
    unlimitedSafetyAlerts: false,
    safetyAlertAnalysis: false,
    watchApp: false,
    serviceModeDetection: false,
    faultCodeInterpretation: false,
    earlyAccess: false,
    // Tesla bills these to VoltFlow, so only a trial or a paid plan has them.
    teslaCommandsPerMonth: 0,
    teslaWakesPerMonth: 0,
    teslaSignalsPerMonth: 0,
  },
  PRO: {
    bleWidgets: true,
    navBridge: true,
    chargeHistoryDays: Infinity,
    driveHistoryDays: Infinity,
    fullChargeHistory: true,
    monthlyChargeReport: true,
    fullDriveHistory: true,
    csvExport: true,
    dataBackup: true,
    currentBatteryHealth: true,
    batteryHealthTrend: true,
    batteryHealthPercentile: true,
    automationRules: Infinity,
    unlimitedAutomations: true,
    temporaryKeysPerMonth: Infinity,
    unlimitedTemporaryKeys: true,
    safetyAlertTypes: Infinity,
    unlimitedSafetyAlerts: true,
    safetyAlertAnalysis: true,
    watchApp: true,
    serviceModeDetection: true,
    faultCodeInterpretation: true,
    earlyAccess: false,
    // Per person, shared by all their cars. Used up, they cost about 2,820 won; a yearly plan brings in about 3,100 a month.
    teslaCommandsPerMonth: 500,
    teslaWakesPerMonth: 40,
    // Past this the cars send the light set until the month ends.
    teslaSignalsPerMonth: 120_000,
  },
  get FOUNDERS() {
    return { ...this.PRO, earlyAccess: true } as const;
  },
} as const;

export type Plan = keyof typeof ENTITLEMENTS;
export type Feature = keyof typeof ENTITLEMENTS.FREE;
