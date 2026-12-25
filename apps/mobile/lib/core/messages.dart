import 'api_client.dart';
import 'models.dart';

/// One sentence that says what happened and what to do next.
String messageFor(Object error) {
  if (error is! ApiError) return '문제가 생겼습니다. 다시 시도해 주세요.';
  final known = _errors[error.code];
  if (known != null) return known;
  if (error.isPlanLimit) return planMessage(error.feature);
  return switch (error.status) {
    429 => '요청이 많습니다. 1분 뒤에 다시 시도해 주세요.',
    != null && >= 500 => '서버가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.',
    _ => '요청을 처리하지 못했습니다. 다시 시도해 주세요.',
  };
}

String planMessage(String? feature) => switch (feature) {
      'automationRules' => '자동화는 체험 기간이나 Pro에서 만들 수 있습니다.',
      'temporaryKeysPerMonth' => '키는 체험 기간이나 Pro에서 빌려줄 수 있습니다.',
      'safetyAlertTypes' => '체험 기간이나 Pro가 아니면 안전 알림을 하나만 켤 수 있습니다.',
      _ => 'Pro 요금제에서 쓸 수 있는 기능입니다.',
    };

const _errors = {
  'offline': '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  'signed_out': '로그인이 끝났습니다. 다시 로그인해 주세요.',
  'vehicle_not_found': '차를 찾지 못했습니다. 테슬라 계정을 다시 연결해 주세요.',
  'tesla_client_not_configured': '테슬라 연결을 아직 준비하고 있습니다. 준비가 끝나면 연결할 수 있습니다.',
  'temp_key_limit_reached': '사용 중인 키가 너무 많습니다. 안 쓰는 키를 먼저 회수해 주세요.',
  'automation_rule_busy': '지금 실행 중인 자동화입니다. 잠시 후 다시 시도해 주세요.',
  'automation_rule_limit': '자동화는 차 한 대에 20개까지 만들 수 있습니다.',
  'nav_destination_not_found': '장소를 찾지 못했습니다. 지도 앱에서 공유한 글을 그대로 붙여 넣어 주세요.',
  'nav_link_not_allowed': '지원하지 않는 링크입니다. 티맵, 카카오맵, 네이버 지도 링크를 써 주세요.',
  'nav_link_unresolvable': '링크를 열지 못했습니다. 장소 이름과 함께 공유한 글을 붙여 넣어 주세요.',
  'nav_short_url_disabled': '짧은 링크는 아직 열 수 없습니다. 장소 이름이 들어 있는 글을 붙여 넣어 주세요.',
  'nav_geocoding_disabled': '장소 이름으로 찾는 기능이 아직 꺼져 있습니다.',
  'nav_coordinates_out_of_range': '국내에서 갈 수 있는 위치가 아닙니다.',
  'location_in_use': '이 장소로 정산한 충전 기록이 있어 지울 수 없습니다.',
  'sign_in_limiter_unavailable': '지금은 로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
};

/// Why a command did not run. The car may still have done it when the answer was lost.
String commandFailure(CommandResult result) => switch (result.reason) {
      'vehicle_asleep' => '차가 자고 있어 실행되지 않았습니다.',
      'live_tesla_api_disabled' => '서버에서 차 조작이 꺼져 있습니다.',
      'tesla_token_expired' => '테슬라 연결이 끊겼습니다. 설정에서 다시 연결해 주세요.',
      'vehicle_ref_not_stored' => '차 정보를 찾지 못했습니다. 설정에서 테슬라 계정을 다시 연결해 주세요.',
      'plan_required' => '테슬라 연결이 멈춰 있습니다. Pro를 시작하면 다시 조작할 수 있습니다.',
      'connection_unfinished' => '차 연결을 아직 마치지 않았습니다. 테슬라 앱에서 승인을 마쳐 주세요.',
      'command_limit_reached' => '이번 달에 쓸 수 있는 조작을 모두 썼습니다. 다음 달 1일에 다시 쓸 수 있습니다.',
      'wake_limit_reached' => '이번 달에 차를 깨울 수 있는 횟수를 모두 썼습니다. 차가 깨어 있을 때는 계속 조작할 수 있습니다.',
      'service_budget_reached' => '지금은 VoltFlow에서 차를 조작할 수 없습니다. 급하면 테슬라 앱을 써 주세요.',
      'tesla_request_failed' => '실행됐는지 확인하지 못했습니다. 차를 직접 확인해 주세요.',
      _ => '차가 요청을 거절했습니다. 차 상태를 확인하고 다시 눌러 주세요.',
    };
