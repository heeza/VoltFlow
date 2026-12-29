import '../l10n/l10n.dart';
import 'api_client.dart';
import 'models.dart';

/// One sentence that says what happened and what to do next.
String messageFor(Object error) {
  if (error is! ApiError) return tr.errUnknown;
  final known = _known(error.code);
  if (known != null) return known;
  if (error.isPlanLimit) return planMessage(error.feature);
  return switch (error.status) {
    429 => tr.errTooMany,
    != null && >= 500 => tr.errServer,
    _ => tr.errRequest,
  };
}

String planMessage(String? feature) => switch (feature) {
      'automationRules' => tr.planAutomations,
      'temporaryKeysPerMonth' => tr.planTempKeys,
      'safetyAlertTypes' => tr.planSafetyAlerts,
      _ => tr.planOther,
    };

String? _known(String code) => switch (code) {
      'offline' => tr.errOffline,
      'signed_out' => tr.errSignedOut,
      'vehicle_not_found' => tr.errNoVehicle,
      'tesla_client_not_configured' => tr.errTeslaNotReady,
      'tesla_connect_closed' => tr.errTeslaClosed,
      'temp_key_limit_reached' => tr.errTempKeyLimit,
      'automation_rule_busy' => tr.errRuleBusy,
      'automation_rule_limit' => tr.errRuleLimit,
      'nav_destination_not_found' => tr.errNavNotFound,
      'nav_link_not_allowed' => tr.errNavLink,
      'nav_link_unresolvable' => tr.errNavUnresolvable,
      'nav_short_url_disabled' => tr.errNavShortUrl,
      'nav_geocoding_disabled' => tr.errNavGeocoding,
      'nav_coordinates_out_of_range' => tr.errNavRange,
      'location_in_use' => tr.errPlaceInUse,
      'too_many_faults' => tr.errFaultLimit,
      'sign_in_limiter_unavailable' => tr.errSignInLimiter,
      _ => null,
    };

/// Why a command did not run. The car may still have done it when the answer was lost.
String commandFailure(CommandResult result) => switch (result.reason) {
      'vehicle_asleep' => tr.cmdAsleep,
      'live_tesla_api_disabled' => tr.cmdDisabled,
      'tesla_token_expired' => tr.cmdTokenExpired,
      'vehicle_ref_not_stored' => tr.cmdNoVehicle,
      'plan_required' => tr.cmdPlan,
      'connection_unfinished' => tr.cmdUnfinished,
      'command_limit_reached' => tr.cmdLimit,
      'wake_limit_reached' => tr.cmdWakeLimit,
      'read_limit_reached' => tr.cmdReadLimit,
      'service_budget_reached' => tr.cmdBudget,
      'tesla_request_failed' => tr.cmdUnsure,
      final reason => _carsReason(reason?.toLowerCase().replaceAll('_', ' ') ?? ''),
    };

/// The car gives its reason in English words, which differ a little from model to model.
String _carsReason(String reason) => switch (reason) {
      _ when reason.contains('already') || reason == 'is charging' || reason == 'not charging' => tr.cmdAlready,
      _ when reason.contains('user') && reason.contains('present') => tr.cmdNoOneInside,
      _ when reason.contains('disconnected') => tr.cmdPlugFirst,
      _ when RegExp(r'\b(pin|password)\b').hasMatch(reason) => tr.cmdPinWrong,
      _ => tr.cmdRefused,
    };
