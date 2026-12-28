# 06. Tesla Fleet API 레퍼런스

> 기준 시점 2026-12-08. 명령 목록과 서명 여부는 `teslamotors/vehicle-command@main` 프록시 소스를 직접 판독해 만들었고, 인증 엔드포인트는 Tesla OIDC discovery 실제 응답으로 확인했다. 엔드포인트 목록은 developer.tesla.com 문서와 그 미러에서 수집했다.

## 0. 검증 범위와 방법

| 출처 | 확인 방법 | 다룬 내용 |
| :--- | :--- | :--- |
| `teslamotors/vehicle-command@main` — `pkg/proxy/command.go`, `pkg/proxy/proxy.go` | 소스 판독 | 명령 74개, 서명/REST 위임 판정, 프록시 라우팅 규칙 |
| `https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/thirdparty/.well-known/openid-configuration` | 실제 응답 | issuer, authorize/token, `jwks_uri`, RS256, PKCE S256, 지원 스코프 |
| developer.tesla.com — authentication/overview, vehicle-endpoints, billing-and-limits, partner-endpoints, virtual-keys | 검색 추출본 | 스코프 설명, 엔드포인트 설명, 과금·한도 |
| context7 `developer_tesla` 미러 | HTML 판독 | `/api/1/*` 경로 57개 목록 |
| VoltFlow 저장소 | 소스 판독 | 구현 상태 |

## 1. 인증

### 1.1 OIDC 디스커버리 (실제 응답)

| 키 | 값 |
| :--- | :--- |
| `issuer` | `https://auth.tesla.com/oauth2/v3/nts` |
| `authorization_endpoint` | `https://auth.tesla.com/oauth2/v3/authorize` |
| `token_endpoint` | `https://auth.tesla.com/oauth2/v3/token` |
| `jwks_uri` | `https://auth.tesla.com/oauth2/v3/discovery/thirdparty/keys` |
| `userinfo_endpoint` | `https://auth.tesla.com/oauth2/v3/userinfo` |
| `response_types_supported` | `code` |
| `grant_types_supported` | `authorization_code`, `refresh_token` |
| `id_token_signing_alg_values_supported` | `RS256` |
| `code_challenge_methods_supported` | `S256` |
| `scopes_supported` | `email`, `profile`, `openid`, `offline_access`, `user_data`, `vehicle_device_data`, `vehicle_location`, `vehicle_cmds`, `vehicle_charging_cmds`, `energy_device_data`, `energy_cmds` |

> [!NOTE]
> discovery의 `token_endpoint`는 `auth.tesla.com`이지만, Tesla 문서(third-party-tokens)는 `/token` 호출에 `fleet-auth.prd.vn.cloud.tesla.com`을 쓰라고 명시한다(2026-12-23 확인). 저장소 기본값 `TESLA_TOKEN_URL`이 이 값이다. third-party가 아닌 일반 discovery(`/oauth2/v3/.well-known/...`)는 `issuer`와 `jwks_uri`가 다르므로 쓰지 않는다.

### 1.2 스코프

| 스코프 | 설명 (authentication/overview) |
| :--- | :--- |
| `openid` | 테슬라 계정으로 로그인 |
| `offline_access` | 재로그인 없이 refresh token 발급 |
| `user_data` | 연락처, 집 주소, 프로필, 추천 정보 |
| `vehicle_device_data` | 차량 실시간 데이터, 서비스 이력, 근처 슈퍼차저, 소유 정보 |
| `vehicle_location` | 정밀/대략 위치. `granular_access.hide_private=true` 인 공유 차량은 스코프가 있어도 위치를 받지 못한다 |
| `vehicle_cmds` | 운전자 추가/제거, Live Camera, 잠금 해제, 웨이크, 원격 시동, 소프트웨어 업데이트 예약 |
| `vehicle_charging_cmds` | 충전 이력, 청구 금액, 충전 위치, 충전 예약/시작/중지 명령 |
| `vehicle_specs` | 차량 제원. 파트너 토큰 전용 |
| `vehicle_pricing_info` | 차량 가격 정보. 파트너 토큰 전용 |
| `energy_device_data` / `energy_cmds` | 에너지 제품(Powerwall 등) 상태/명령 |
| `enterprise_management` | 기업 관리 기능 |

VoltFlow가 요청하는 스코프는 `openid offline_access vehicle_device_data vehicle_location vehicle_cmds vehicle_charging_cmds` 로, 모두 `scopes_supported` 에 포함된다. `user_data` 를 요청하지 않으므로 `/api/1/users/me` 계열을 쓰려면 스코프 추가가 필요할 수 있다 → `미검증`.

### 1.3 토큰 종류

- **사용자 토큰**: `authorization_code` + PKCE(S256), `auth.tesla.com`. `id_token` 은 RS256.
- **파트너 토큰**: `client_credentials`, `fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/token`, `audience` = 지역 Fleet API 호스트. 공개키 등록과 `fleet_telemetry_errors` 조회에 사용.
- **M2M**: 자기 차량을 소유한 비즈니스 계정 전용(fleet-telemetry README).

### 1.4 id_token 검증

`jwks_uri`의 키로 RS256 서명을, 이어서 `iss`, `aud`, `exp`, `iat`를 검증하고 `sub`를 쓴다(`apps/backend/src/modules/tesla/oauth/tesla-id-token.verifier.ts`). 실제 Tesla 계정의 `id_token`으로는 아직 확인하지 못했다 → `미검증`.

### 1.5 리전

지역 호스트는 `fleet-api.prd.{na,eu,cn}.vn.cloud.tesla.com`. 프록시는 토큰 subject별 도메인을 캐시한다(`pkg/proxy/proxy.go`의 `fetchDomainForSubject`).

## 2. 차량 엔드포인트 (명령 제외)

| 메서드 & 경로 | 설명 | VoltFlow |
| :--- | :--- | :--- |
| `GET /api/1/vehicles` | 계정의 차량 목록. 기본 페이지 크기 100 | 미구현 (PR 본문이 "차량 목록 동기화"를 미완료로 명시) |
| `GET /api/1/vehicles/{vin}` | 차량 기본 정보 | 미구현 |
| `GET /api/1/vehicles/{vin}/vehicle_data` | 차량에 실시간 호출. "정기 폴링은 비권장이며 비싸다", 대신 Fleet Telemetry 사용 | 미구현 (Zero-Polling 원칙으로 의도적 미사용) |
| `vehicle_data_cached` | 문서에 섹션이 있으나 경로 미확인 | `미검증` |
| `POST /api/1/vehicles/{vin}/wake_up` | 슬립에서 깨움 | 미구현 (Sleep Guard 정책의 예외 경로) |
| `POST /api/1/vehicles/fleet_status` | 본문 `vehicle_command_protocol_required` 등. 차량이 명령 프로토콜을 요구하는지 판별 | 미구현 |
| `GET /api/1/vehicles/{vin}/fleet_telemetry_config` | 적용된 텔레메트리 설정과 `synced` | 미구현 |
| `POST /api/1/vehicles/fleet_telemetry_config` | 차량 측 설정. **vehicle-command 프록시 경유 필수**(프록시가 JWS로 서명) | 구현(`fleet/fleet-api.client.ts`, `TESLA_FLEET_API_ENABLED` 게이트) |
| `DELETE /api/1/vehicles/{vin}/fleet_telemetry_config` | 차의 텔레메트리 설정을 지워 스트림을 멈춤 | 구현(`fleet/fleet-api.client.ts`). 실제 Tesla에서 시험하지 않음 |
| `GET /api/1/vehicles/{vin}/fleet_telemetry_errors` | 차량별 텔레메트리 오류 | 미구현 |
| `GET /api/1/vehicles/{vin}/service_data` | 서비스 상태 | 미구현 |
| `GET /api/1/vehicles/{vin}/nearby_charging_sites` | 현재 위치 근처 충전소 | 미구현 (국내 사업자 DB와 병행 가능) |
| `GET /api/1/vehicles/{vin}/recent_alerts` | 최근 경고 목록 | 미구현. **고장코드 해석(`docs/04` §2.5.3)의 REST 대안** |
| `GET /api/1/vehicles/{vin}/release_notes` | 릴리스 노트 | 미구현 |
| `GET /api/1/vehicles/{vin}/specs` | 차량 제원 | 미구현 |
| `GET /api/1/vehicles/{vin}/drivers` | 운전자 목록 | 미구현 |
| `GET /api/1/vehicles/{vin}/invitations` | 초대 | 미구현 |
| `GET /api/1/vehicles/{vin}/mobile_enabled` | 모바일 키 활성 여부 | 미구현 |

엔드포인트별 필수 스코프는 문서에서 개별 확인하지 못했다 → `미검증`.

## 3. 차량 명령

### 3.1 프록시 규칙 (`pkg/proxy/proxy.go` 판독)

- 경로는 `/api/1/vehicles/{vin}/command/{command}` 이고 **VIN 17자**가 필수다. Fleet API 차량 ID를 쓰면 404.
- 명령은 POST만 받는다. VIN별로 직렬화한다(`lockVIN`).
- `ErrCommandUseRESTAPI` 인 명령은 Tesla REST로 위임한다(무서명): `set_managed_charge_current_request`, `set_managed_charger_location`, `set_managed_scheduled_charging_time`, `navigation_request`(서버 측 처리 필요).
- 그 밖의 오류와 미구현 명령은 400 `invalid_command` 로 끝난다. **프록시에 없는 명령은 프록시 경유 시 400** 이므로 Tesla REST를 직접 호출해야 한다.
- 세션 시작이 `ErrProtocolNotSupported` 면 해당 VIN을 미지원으로 표시하고 REST로 위임한다(레거시 S/X).
- `/api/1/vehicles/{vin}/fleet_telemetry_config` 은 프록시가 서명해 처리한다.
- 그 밖의 `/api/1/*` 는 GET/POST 모두 Tesla로 포워딩한다. `/health` 는 프록시 상태 확인용이다.

### 3.2 명령 74개

| 명령 | 인증 | 파라미터 (`*`=필수) |
| :--- | :--- | :--- |
| `actuate_trunk` | 서명 | `which_trunk` |
| `add_charge_schedule` | 서명 | `lat`*, `lon`*, `start_time`, `start_enabled`*, `end_time`, `end_enabled`*, `days_of_week`*, `id`, `enabled`*, `one_time` |
| `add_precondition_schedule` | 서명 | `lat`*, `lon`*, `precondition_time`*, `one_time`, `days_of_week`*, `id`, `enabled`* |
| `adjust_volume` | 서명 | `volume`* |
| `auto_conditioning_start` | 서명 | — |
| `auto_conditioning_stop` | 서명 | — |
| `cancel_software_update` | 서명 | — |
| `charge_max_range` | 서명 | — |
| `charge_port_door_close` | 서명 | — |
| `charge_port_door_open` | 서명 | — |
| `charge_standard` | 서명 | — |
| `charge_start` | 서명 | — |
| `charge_stop` | 서명 | — |
| `clear_pin_to_drive_admin` | 서명 | — |
| `close_tonneau` | 서명 | — |
| `door_lock` | 서명 | — |
| `door_unlock` | 서명 | — |
| `erase_user_data` | 서명 | — |
| `flash_lights` | 서명 | — |
| `guest_mode` | 서명 | `enable`* |
| `honk_horn` | 서명 | — |
| `keep_accessory_power_mode` | 서명 | `enable`* |
| `media_next_fav` | 서명 | — |
| `media_next_track` | 서명 | — |
| `media_prev_fav` | 서명 | — |
| `media_prev_track` | 서명 | — |
| `media_toggle_playback` | 서명 | — |
| `media_volume_down` | 서명 | — |
| `media_volume_up` | 서명 | — |
| `navigation_request` | REST 위임 | — |
| `open_tonneau` | 서명 | — |
| `parental_controls_activate` | 서명 | `pin`* |
| `parental_controls_clear_pin_admin` | 서명 | — |
| `parental_controls_deactivate` | 서명 | `pin`* |
| `parental_controls_enable_setting` | 서명 | `setting`*, `enable`* |
| `parental_controls_set_speed_limit` | 서명 | `limit_mph`* |
| `remote_auto_seat_climate_request` | 서명 | — |
| `remote_boombox` | 미구현(400) | — |
| `remote_seat_cooler_request` | 서명 | — |
| `remote_seat_heater_request` | 서명 | — |
| `remote_start_drive` | 서명 | — |
| `remote_steering_wheel_heater_request` | 서명 | `on`* |
| `remove_charge_schedule` | 서명 | `id`* |
| `remove_precondition_schedule` | 서명 | `id`* |
| `reset_pin_to_drive_pin` | 서명 | — |
| `reset_valet_pin` | 서명 | — |
| `schedule_software_update` | 서명 | `offset_sec`* |
| `set_bioweapon_mode` | 서명 | `on`*, `manual_override`* |
| `set_cabin_overheat_protection` | 서명 | `on`*, `fan_only` |
| `set_charge_limit` | 서명 | `percent`* |
| `set_charging_amps` | 서명 | `charging_amps`* |
| `set_climate_keeper_mode` | 서명 | `climate_keeper_mode`*, `manual_override` |
| `set_cop_temp` | 서명 | `cop_temp`* |
| `set_low_power_mode` | 서명 | `enable`* |
| `set_managed_charge_current_request` | REST 위임 | — |
| `set_managed_charger_location` | REST 위임 | — |
| `set_managed_scheduled_charging_time` | REST 위임 | — |
| `set_pin_to_drive` | 서명 | `on`*, `password` |
| `set_preconditioning_max` | 서명 | `on`*, `manual_override` |
| `set_scheduled_charging` | 서명 | `enable`* |
| `set_scheduled_departure` | 서명 | `enable`* |
| `set_sentry_mode` | 서명 | `on`* |
| `set_temps` | 서명 | `driver_temp`, `passenger_temp` |
| `set_valet_mode` | 서명 | `on`*, `password` |
| `set_vehicle_name` | 서명 | `vehicle_name`* |
| `speed_limit_activate` | 서명 | `pin`* |
| `speed_limit_clear_pin` | 서명 | `pin`* |
| `speed_limit_clear_pin_admin` | 서명 | — |
| `speed_limit_deactivate` | 서명 | `pin`* |
| `speed_limit_set_limit` | 서명 | `limit_mph`* |
| `stop_tonneau` | 서명 | — |
| `trigger_homelink` | 서명 | `lat`*, `lon`* |
| `wake_up` | 서명 | — |
| `window_control` | 서명 | `command`* |

### 3.3 VoltFlow가 실제로 필요한 명령

| 기능 | 명령 |
| :--- | :--- |
| BLE 위젯의 Cloud fallback | `door_lock`, `door_unlock`, `actuate_trunk`, `charge_port_door_open`, `charge_port_door_close` |
| 충전 제어 | `charge_start`, `charge_stop`, `set_charge_limit`, `set_charging_amps`, `set_scheduled_charging`, `set_scheduled_departure` |
| 공조/열선 | `auto_conditioning_start`, `auto_conditioning_stop`, `set_temps`, `remote_seat_heater_request`, `remote_steering_wheel_heater_request` |
| 보안 | `set_sentry_mode`, `guest_mode`, `set_valet_mode` |
| 내비 전송 | `navigation_request`(프록시가 REST로 넘김). `navigation_gps_request` 는 프록시가 거부한다 |

2026-12-28부터는 앱에서 쓸 수 있는 차량 제어 명령을 모두 넣었다. 목록은 `docs/08` §2.

API로 할 수 없는 것: 차 호출(Summon, 엔드포인트 없음), 실시간 카메라와 블랙박스 영상, 앞 트렁크 닫기, 문 하나만 열기, 외부 스피커 소리(프록시 미구현), 핸들 열선 단계와 자동(프록시 미구현, 켜고 끄기만 가능), 라이트 쇼 예약.

`set_cop_temp` 의 `cop_temp` 는 Tesla 문서에 0~2로 적혀 있지만 프록시는 1(30도)·2(35도)·3(40도)을 받는다.

## 4. 파트너 엔드포인트

| 메서드 & 경로 | 설명 |
| :--- | :--- |
| `POST /api/1/partner_accounts` | 파트너 계정 등록. 본문 `domain`, `csr`. 파트너 토큰 필요. 도메인에 P-256 공개키가 호스팅돼 있어야 한다 |
| `GET /api/1/partner_accounts/public_key` | 도메인에 등록된 공개키 조회(등록 검증용) |
| `GET /api/1/partner_accounts/fleet_telemetry_errors` | 텔레메트리 오류 목록 |
| `GET /api/1/partner_accounts/fleet_telemetry_error_vins` | 오류가 있는 VIN 목록 |

## 5. 사용자·제품

`GET /api/1/users/me`, `GET /api/1/users/feature_config`, `GET /api/1/users/orders`, `GET /api/1/products`. 모두 미구현.

## 6. 충전 이력 (`dx`)

`GET /api/1/dx/charging/history`, `GET /api/1/dx/charging/sessions`, `GET /api/1/dx/charging/invoice/{id}`.

Tesla가 제공하는 충전 이력·청구 금액·인보이스다. VoltFlow 정산(`docs/04` §2.1)의 슈퍼차저 청구액 교차검증에 쓸 수 있다. 필요 스코프는 `미검증`.

## 7. 에너지 제품

`/api/1/energy_sites/{energy_site_id}/live_status`, `site_info`, `backup`, `calendar_history`, `telemetry_history`. VoltFlow 기획 범위 밖.

## 8. Virtual Key

- 공개키: `https://<domain>/.well-known/appspecific/com.tesla.3p.public-key.pem`, ECDSA P-256(prime256v1).
- 등록 링크: `https://tesla.com/_ak/<domain>`. Tesla 앱 4.27.3 이상, 차량이 온라인이고 폰과 페어링돼 있어야 한다.
- 개인키는 프록시 컨테이너에만 주입한다. VoltFlow는 공개키 라우트와 링크 생성까지 구현(`bootstrap.ts`, `virtual-key/virtual-key-link.ts`).

## 9. 과금과 한도

| 항목 | 단가 |
| :--- | :--- |
| 스트리밍 시그널 | 150,000 signals / $1 |
| 명령 | 1,000 requests / $1 |
| 데이터 요청 | 500 requests / $1 |
| 웨이크 | 50 requests / $1 |

- 계정당 월 $10 할인. 인증 호출과 5xx 응답은 과금되지 않는다. 5xx 미만은 모두 과금 대상이다.
- 기본 빌링 한도는 0이고, 결제수단 등록 후 올릴 수 있다. 한도 초과 시 API 사용이 중지되고 **차량에 적용된 Fleet Telemetry 스트리밍 설정이 제거되며 복구되지 않는다.**
- 레이트 리밋은 디바이스·계정 단위이고 같은 차량을 만지는 여러 앱이 공유한다: 실시간 데이터 60/분, 캐시 데이터 60/분, 웨이크 3/분, 명령 30/분.
- 문서 사례: `vehicle_data` 폴링에서 텔레메트리로 전환하면 94~97% 비용이 줄어든다.

## 10. VoltFlow 구현 상태

| 영역 | 상태 | 위치 |
| :--- | :--- | :--- |
| OAuth authorize/callback (PKCE) | 구현. `id_token` 서명 검증, 사용자는 Bearer 토큰에서 결정 | `oauth/tesla-oauth.controller.ts`, `oauth/tesla-oauth.service.ts` |
| 토큰 AES-256-GCM 저장 | 구현 | `crypto/token-cipher.ts`, `oauth/tesla-account.repository.ts` |
| 토큰 갱신 | 서비스 메서드만, 라우트·스케줄러 없음 | `oauth/tesla-oauth.service.ts` |
| 공개키 호스팅 | 구현 | `bootstrap.ts`, `public-key/tesla-public-key.service.ts` |
| Virtual Key 링크 | 구현 | `virtual-key/virtual-key-link.ts` |
| 텔레메트리 설정 전송 | 구현(프록시 경유, 라이브 게이트) | `fleet/fleet-api.client.ts`, `fleet/fleet-telemetry-config.ts` |
| 파트너 등록 | 드라이런 스크립트 | `partner/partner-registration.ts`, `scripts/tesla/register-partner.sh` |
| 텔레메트리 수집 워커 | 구현 | `telemetry/*` |
| 차량 목록 동기화 | 미구현 | — |
| 차량 명령(서명) | 구현(실차 미확인) | `commands/*`, `controls/*` |
| 내비 전송 | 구현(`navigation_request`, 실차 미확인) | `modules/nav-bridge/nav-bridge.service.ts` |
| `recent_alerts` / 고장코드 해석 | 미구현 | — |
| 충전 정산 | 구현(한국형 TOU) | `modules/charging/charge-settlement.service.ts` |

## 11. 설계 문서와 다른 점

| 위치 | 차이 |
| :--- | :--- |
| `docs/04` §1 | 경로 변수를 `{id}` 로 적었지만 실제 문서와 프록시는 `{vin}` 을 쓰고, 프록시는 17자 VIN이 아니면 404를 반환한다 |
| `docs/02` §1.2 | 스코프를 5개로 적었지만 실제로는 11개 이상이며 `user_data`, `energy_*`, 파트너 전용 스코프가 있다. `vehicle_location` 은 `hide_private` 공유 차량에서 위치가 오지 않는 조건이 붙는다 |
| `docs/02` §2 | 웨이크는 `POST /api/1/vehicles/{vin}/wake_up`(REST, 프록시 포워딩)와 `/command/wake_up`(서명) 두 경로가 있다 |
| `docs/02` §3.1 | `VehicleAlerts` 는 시그널이 아니라 `alerts` 레코드 타입이다(`docs/07` §3.3). 고장코드 해석은 `GET /api/1/vehicles/{vin}/recent_alerts` 로도 가능하다 |
| `infra/fleet-telemetry/config.example.json` | `reliable_ack` 는 upstream에 없는 키다(`docs/07` G1) |

## 12. 미검증

- 좌표를 글자(`위도,경도`)로 보낸 `navigation_request` 를 차가 목적지로 읽는지.
- `vehicle_data` 의 설정 값 이름(특히 Model Y L의 3열 좌석)과 차량 제어 명령의 실차 동작.
- 엔드포인트별 필수 스코프.
- `vehicle_data_cached` 의 정확한 경로.
- `dx/charging/*` 의 스코프와 응답 형태.
- 레이트 리밋이 계정·디바이스 중 무엇에 정확히 귀속되는지.

## 13. 변경 이력

| 날짜 | 내용 |
| :--- | :--- |
| 2026-12-08 | 최초 작성. `vehicle-command@main` 프록시 소스, Tesla OIDC discovery, developer.tesla.com 문서 추출본, context7 미러 기준 |
| 2026-12-23 | `id_token` 검증 구현 반영, 사용자 토큰 교환 호스트를 Tesla 문서로 확정 |
| 2026-12-28 | 차량 제어 명령 전체와 설정 읽기 구현 반영, API로 할 수 없는 기능 정리 |
