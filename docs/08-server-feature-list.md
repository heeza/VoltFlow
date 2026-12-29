# 08. 서버 기능 목록

VoltFlow 백엔드(`apps/backend`, NestJS 11)의 기능, API, 워커, 환경 변수 전체 목록입니다.
API 경로는 모두 `/api/v1` 아래에 있습니다. 예외는 Tesla 공개 키(`/.well-known/...`)와 임시 키 웹 화면(`/k/:token`)입니다.

- 다이어그램
  - 구성도: `.archify/architecture-voltflow-backend-20261208-223221/voltflow-backend.html`
  - 시퀀스: 클라우드 명령, OAuth와 차량 동기화, 텔레메트리 → 안전 알림 → 푸시 (`.archify/sequence-*`)
- 공통 규칙
  - `@Public` 표시가 없는 경로는 모두 `Authorization: Bearer <JWT>`가 필요합니다. 토큰은 HS256이고 `sub`가 users.id입니다.
  - `:vehicleId`가 들어간 경로는 VehicleOwnerGuard가 소유권을 검사합니다. 남의 차량이면 404 `vehicle_not_found`를 돌려줍니다.
  - Sleep Guard: 조회, 워커, 알림은 차를 깨우지 않습니다. 차를 깨우는 경우는 앱이 `wakeIfAsleep`로 요청했을 때와 임시 키로 문·트렁크를 조작할 때(1회)뿐입니다.
  - 실제 Tesla 호출은 `TESLA_FLEET_API_ENABLED=true`일 때만 일어납니다. 꺼져 있으면 `NOT_SENT` 또는 `live_tesla_api_disabled`를 돌려줍니다.

## 1. 계정 · 인증 · 구독

| 기능 | API | 비고 |
|---|---|---|
| 소셜 로그인 | `POST /auth/apple`, `/auth/google`, `/auth/kakao` (@Public) | ID 토큰을 JWKS로 검증합니다(aud, iss, exp, nonce). Apple은 nonce가 필수이고, Apple·Google ID 토큰은 한 번만 세션으로 바꿀 수 있습니다. 성공하면 액세스 토큰과 리프레시 토큰을 발급합니다. |
| 토큰 갱신 · 로그아웃 | `POST /auth/refresh` (@Public), `POST /auth/logout` | 리프레시 토큰은 쓸 때마다 교체됩니다. |
| 내 계정 | `GET /me`, `DELETE /me` | 탈퇴하면 먼저 Tesla에 등록한 차의 텔레메트리 설정을 지우고, 구독, 세션, Tesla 계정, 차량 데이터, 장소를 함께 삭제합니다. 그때 Tesla가 응답하지 않으면 `pending_telemetry_disconnects`에 VIN과 암호화된 토큰만 최대 7일간 담아 두고 1시간마다 자동 재시도합니다. |
| 데이터 백업 (Pro) | `GET /me/export` | 내 계정 데이터를 JSON 파일(`voltflow-backup.json`)로 내려받습니다. 프로필, 차량(판 차는 `retired: true`), 주행 요약(경로 제외), 충전, 배터리 건강도(하루 1건), 장소, 자동화 규칙, 임시 키 정보, 알림, 알림 설정이 들어 있습니다. Tesla 토큰, 리프레시 토큰, 푸시 토큰, 임시 키 토큰, 게스트 사용 기록(IP)은 넣지 않습니다. 항목마다 최대 건수가 있고, 넘으면 최신 건만 넣고 `truncated`에 항목 이름을 적습니다. |
| 차 위치 동의 | `GET·PUT·DELETE /me/location-consent` | `PUT`의 `status`는 `AGREED`(동의, 다시 시작)나 `PAUSED`(잠시 멈춤)입니다. 동의하지 않은 계정은 차의 좌표를 저장하지 않고, 요금 계산, 자동화, 알림에서도 쓰지 않습니다. `DELETE`는 동의를 거두고 저장한 위치와 이용 기록을 지웁니다. 주행 거리, 충전 금액, 등록한 장소는 남습니다. |
| 위치 이용 기록 | `GET /me/location-records?before=` | 위치를 받고 쓰고 보낸 때와 목적, 얻은 곳과 방법, 보낸 곳입니다. 좌표는 없고 6개월 뒤 지웁니다. |
| 구독 상태 | `GET /me/subscription` | 플랜은 FREE, PRO, FOUNDERS 중 하나입니다. 14일 체험은 `plan: 'PRO'`에 `trial: true`이고, 아직 체험을 시작하지 않았으면 `trialAvailable: true`입니다. `usage`는 이번 달 조작과 깨우기의 사용량과 한도입니다. `stores`는 이 서버가 결제를 검증할 수 있는 스토어(`apple`, `google`)입니다. |
| 인앱 결제 검증 | `POST /me/subscription/apple`, `/google` | Apple JWS 인증서 체인과 Google Play subscriptionsv2로 검증합니다. 구매는 사용자 UUID에 묶입니다. 돈이 나가지 않는 시험 결제(TestFlight, 애플 심사, Play 라이선스 테스터)는 `STORE_TEST_PURCHASES_ENABLED=true`일 때만 받습니다. |
| 스토어 알림 | `POST /store-notifications/apple`, `/google` | 갱신, 만료, 환불을 앱 없이 반영합니다. 애플은 서명과 인증서 체인을, 구글은 Pub/Sub 토큰의 대상과 서비스 계정을 확인한 뒤 Google Play에 현재 상태를 다시 묻습니다. 늦게 온 알림과 지난 기간의 환불은 현재 구독을 바꾸지 않습니다. |
| 약관 · 개인정보 · 계정 삭제 · 지원 | `GET /terms`, `/privacy`, `/delete-account`, `/support` (`/api/v1` 밖) | 운영자 정보(`LEGAL_*`)가 비어 있으면 초안이라고 표시합니다. 공개 전에 할 일은 docs/10-legal.md에 있습니다. |
| Tesla 계정 연결 | `GET /auth/tesla/authorize` → `GET·POST /auth/tesla/callback` (@Public) | OAuth 2.0과 PKCE를 쓰고, `id_token`을 Tesla JWKS로 검증합니다(서명, iss, aud, exp). 1회용 state는 Redis에 둡니다. 토큰은 AES-256-GCM으로 암호화해 저장합니다. `TESLA_CONNECT_USER_IDS`를 채우면 적힌 사용자만 새로 연결할 수 있고, 나머지는 403 `tesla_connect_closed`를 받습니다. 이미 연결된 계정에는 영향이 없습니다. |
| Tesla 토큰 자동 갱신 | 워커 | 만료까지 60분 남은 계정의 토큰을 갱신합니다. |

## 2. 차량 · 원격 제어

| 기능 | API | 비고 |
|---|---|---|
| 내 차량 목록 | `GET /vehicles` | |
| 차량 동기화 | `POST /vehicles/sync` | Tesla `/api/1/vehicles` 목록을 VIN 기준으로 UPSERT합니다. OAuth 연결 직후에도 자동 실행됩니다. 다른 사용자가 가진 VIN이면 중고 거래로 보고, 이전 소유자의 행은 이력을 남긴 채 보관합니다(규칙은 끄고 임시 키는 회수). |
| 차량 상태 (Sleep Guard) | `GET /vehicles/:vehicleId/state` | Redis 캐시를 먼저 보고, 없으면 DB에서 신호별 마지막 값을 읽습니다. `sleepGuard.wakeUpTriggered`는 항상 false입니다. |
| 실시간 상태 | `GET /vehicles/:vehicleId/live` (SSE) | 2초마다 확인하고 바뀐 값만 보냅니다. |
| 클라우드 명령 | `POST /vehicles/:vehicleId/commands/:command` | BLE 실패 시 쓰는 대안 경로입니다. 아래 허용 목록의 명령만 받습니다. 차가 자고 있으면 REJECTED를 돌려주고, `wakeIfAsleep=true`일 때만 차를 깨운 뒤 WAKING과 15초 후 재시도를 안내합니다. |
| 차 설정 읽기 | `GET /vehicles/:vehicleId/controls` | 앱의 전체 제어 화면이 열릴 때 한 번 부릅니다. 차를 깨우지 않으며, 자고 있으면 `read:false`, `vehicle_asleep`을 돌려줍니다. 위치는 요청하지 않습니다. |
| 가상 키 페어링 링크 | `GET /vehicles/:vehicleId/virtual-key` | |
| 텔레메트리 구독 설정 | `POST /vehicles/:vehicleId/telemetry/enable` | Fleet Telemetry 수신 설정을 차량에 등록합니다. |
| Tesla 공개 키 | `GET /.well-known/appspecific/com.tesla.3p.public-key.pem` | 파트너 도메인 검증에 씁니다. |

명령 허용 목록 (`tesla-command.catalog.ts`):

- 문: lock, unlock, trunk, frunk, windows_vent/close, sunroof_vent/close, tonneau_open/close/stop, flash_lights, honk, homelink, remote_start
- 공조: climate_on/off, set_temps, defrost_on/off, climate_keeper, bioweapon, overheat_protection, overheat_temp, seat_heater, seat_cooler, seat_auto, steering_wheel_heater
- 충전: charge_start/stop, charge_limit(50–100), charge_amps, charge_port_open/close, charge_schedule_add/remove, precondition_schedule_add/remove, low_power, accessory_power
- 보안: sentry_on/off, valet_on/off, valet_pin_reset, speed_limit_set/on/off/pin_clear, pin_to_drive_on/off, parental_on/off/setting/speed/pin_clear
- 그 밖: vehicle_name, media_toggle/next/previous/next_favorite/previous_favorite, volume_up/down, software_install/cancel, navigate_gps

비밀번호는 차에만 보내고 저장하거나 응답에 싣지 않습니다. 키 없이 운전, 보안 설정, 예약, 업데이트처럼 사람이 직접 눌러야 하는 명령은 자동화 규칙에 넣을 수 없습니다.

## 3. 충전

| 기능 | API | 비고 |
|---|---|---|
| 충전 이력 | `GET /vehicles/:vehicleId/charges` | 최신순으로, keyset 페이지네이션을 씁니다. |
| 월간 충전 리포트 (Pro) | `GET /vehicles/:vehicleId/charges/monthly-summary?month=` | 전력량, 비용, AC/DC, 충전사별 집계에 더해 시간대별 요금 구간(`touBands`: 경부하 light, 중간부하 mid, 최대부하 peak, 단일 요금 flat의 kWh와 비용), 휘발유 대비 절감액, 공유 카드(`shareCard`)를 돌려줍니다. |
| 충전 CSV 내보내기 (Pro) | `GET /vehicles/:vehicleId/charges/export.csv?from=&to=` | 아래 CSV 규칙을 따릅니다. |
| 요금 수동 보정 | `PATCH /charges/:chargeId/tariff` | 서비스 계층에서 소유권을 확인합니다. 직접 입력한 단가나 충전사 요금으로 다시 계산하고, 장소 프리셋으로 저장할 수 있습니다. |
| 국내 충전사 · 요금 | `GET /kr-charging/providers` | 파워큐브, 한전, 환경부, 차지비, 에버온, 슈퍼차저의 현재 요금표입니다. 공식 출처에서 확인한 회원가입니다(2026-12-08, 파워큐브 급속 제외). |
| 충전 비용 시뮬레이션 | `POST /charging/simulate-cost` | |
| 충전 정산 | 워커 | 끝난 충전 세션을 장소와 충전사로 매칭하고 비용을 계산합니다. |
| 즐겨찾는 장소 | `GET·POST /locations`, `PATCH·DELETE /locations/:locationId` | HOME은 사용자당 1개이며, 두 번째는 409로 거절합니다. |

## 4. 주행 · 배터리

| 기능 | API | 비고 |
|---|---|---|
| 주행 기록 | `GET /vehicles/:vehicleId/drives?from=&to=&limit=&cursor=` | |
| 주행 요약 | `GET /vehicles/:vehicleId/drives/summary` | |
| 주행 경로 | `GET /vehicles/:vehicleId/drives/:driveId/path` | Google polyline으로 인코딩합니다. |
| 주행 CSV 내보내기 (Pro) | `GET /vehicles/:vehicleId/drives/export.csv?from=&to=` | 아래 CSV 규칙을 따릅니다. |
| 배터리 SOH | `GET /vehicles/:vehicleId/battery-health?days=` | 현재 SOH, 추세, 같은 모델 대비 백분위를 돌려줍니다. |
| SOH 스냅샷 | 워커 | KST 기준 하루 1번 실행하며, 같은 날 다시 돌아도 결과가 같습니다. |

CSV 내보내기 규칙 (주행·충전 공통):

- `text/csv; charset=utf-8`에 BOM을 붙이고 첨부 파일로 내려줍니다. 엑셀에서 한글이 깨지지 않습니다.
- RFC 4180 따옴표 규칙과 CRLF 줄바꿈을 씁니다. `= + - @`(탭, CR 포함)로 시작하는 글자 값은 앞에 `'`를 붙여 수식으로 실행되지 않게 합니다. 숫자는 그대로 둡니다.
- 기간은 최대 366일입니다. `to`가 없으면 지금, `from`이 없으면 `to`의 366일 전입니다. 한 번에 최대 20,000행입니다.

## 5. 알림 · 푸시

| 기능 | API | 비고 |
|---|---|---|
| 알림함 | `GET /vehicles/:vehicleId/alerts?unread=&type=&limit=&cursor=` | Tesla 경고 코드 20종에 한국어 안내가 붙습니다. 플랜과 관계없이 모든 알림이 이력으로 남습니다. |
| 안전 알림 분석 (Pro) | `GET /vehicles/:vehicleId/alerts/analysis?days=90` | 최대 365일입니다. 유형별 KST 월별 건수(`monthly`), 유형별 합계(`totals`), 방전 통계(`phantomDrain`: 건수, 평균·최대 시간당 감소율 %/h, 총 감소 %), 미충전 리마인더 건수, 유형별 마지막 알림 시각(`lastByType`)을 돌려줍니다. |
| 읽음 처리 | `POST /vehicles/:vehicleId/alerts/read` | |
| 안 읽은 개수 | `GET /alerts/unread-count` | |
| 기기 등록 · 해제 | `POST /devices`, `DELETE /devices/:deviceId` | FCM 또는 APNs 토큰을 등록합니다. `language`(ko, en, ja, zh, zh-Hant, de, fr, es, it, nl)를 함께 보내면 푸시가 그 언어로 갑니다. 만료된 토큰은 자동으로 지웁니다. 다른 계정이 쓰는 토큰은 그 계정이 어디서든 로그인 중이면 409 `push_token_in_use`로 거절합니다. 앱은 로그아웃하기 전에 `DELETE /devices/:deviceId`를 부르고, 409를 받으면 새 토큰을 발급받아 다시 등록해야 합니다. 계정당 기기는 10대까지이고, 넘으면 가장 오래전에 등록한 기기를 지웁니다. |
| 알림 설정 | `GET·PUT /notification-preferences` | 유형별로 끌 수 있고, 방해 금지 시간을 정할 수 있습니다(CRITICAL은 예외). FREE가 안전 알림 2종(방전, 미충전 리마인더)을 모두 `true`로 보내면 402입니다. |
| 안전 알림 | 워커 (60초) | 다음 세 가지를 감지합니다. 같은 알림은 `dedupe_key`로 한 번만 만듭니다. |
| 보증 지킴이 | `GET·PUT /vehicles/:vehicleId/warranty`, `POST /…/warranty/faults`, `PUT·DELETE /…/warranty/faults/:faultId`, `GET /…/warranty/faults/:faultId/document?kind=service\|notice` | 차 받은 날(`deliveredOn`)과 주행거리로 교환·환불(1년/2만 km), 기본 보증(4년/8만 km), 배터리·모터 보증(8년/16만~24만 km)이 끝날 날을 계산합니다. 차가 보낸 고장 코드(`signs`)와 차주가 적은 고장·수리 기록(`faults`)으로 다음에 할 일(`step`)을 알려 주고, 수리 요청 글과 하자재발통보서에 옮겨 적을 내용을 한국어로 만듭니다. 플랜과 관계없이 씁니다. |
| 보험료 지킴이 | `GET·PUT·DELETE /vehicles/:vehicleId/insurance`, `POST /…/insurance/check`, `POST /…/insurance/applied` | 보험 만기일과 내비 앱(`TMAP`, `NAVER`)을 적으면 안전운전 할인에 필요한 500 km까지 남은 거리, 지금 할 일(`phase`), 할인으로 줄일 수 있는 최대 금액을 계산합니다. 차에 목적지를 찍으면 3분 안에 폰으로 같은 목적지의 내비 링크(`openUrl`)를 보냅니다. 할인을 신청하면(`applied`) 다음 점수를 쌓을 때까지 쉽니다. 거리는 길 안내를 보낸 주행만 더한 추정치이고, 진짜 거리와 점수는 차주가 `check`로 적습니다. 플랜과 관계없이 씁니다. |
| 푸시 전송 | 워커 (10초) | FCM v1과 APNs HTTP/2로 보냅니다. 발송 전에 claim을 먼저 커밋해 같은 알림을 두 번 보내지 않습니다. 생성 후 6시간이 지난 알림은 알림함에만 남깁니다. FREE는 안전 알림 1종만 푸시합니다(아래 §8). |

안전 알림 워커가 감지하는 항목:

- **방전**: 4시간 이상 주차 중 배터리가 비정상적으로 줄어드는 경우입니다(뱀파이어 드레인).
- **집 도착 후 미충전 리마인더**: 매일 KST 21시에 확인합니다.
- **서비스 모드 중 차량 이동**

보증 지킴이 알림(`WARRANTY_GUARD`)은 하루 한 번, KST 10~20시에 만듭니다: 같은 고장이 90일 안에 3일 이상 나타났을 때, 기한이 끝나기 전(교환·환불 30일, 기본 60일, 배터리·모터 90일), 수리 기간이 모두 30일을 넘었을 때. 교환·환불 기한은 적어 둔 고장이 있을 때만 알립니다.

보험료 지킴이 알림(`INSURANCE_GUARD`)도 하루 한 번, KST 10~20시에 만듭니다: 거리를 채운 것 같을 때, 만기 30일 전. 목적지를 찍었을 때 보내는 길 안내는 알림함에 남기지 않고 바로 푸시합니다. 이 종류의 알림을 끄면 길 안내도 가지 않습니다.

## 6. 스마트 기능

| 기능 | API | 비고 |
|---|---|---|
| 자동화 규칙 | `GET·POST /vehicles/:vehicleId/automations`, `GET·PATCH·DELETE …/:ruleId` | 트리거는 일정(cron), 지오펜스 진입·이탈, 차량 이벤트(충전 시작·완료, 주행 시작, 주차)입니다. 조건(배터리, 날씨 등, 날씨는 MET Norway CC BY 4.0)을 추가할 수 있습니다. 동작은 푸시 알림이나 허용 목록의 Tesla 명령입니다. |
| 자동화 실행 이력 | `GET …/automations/:ruleId/runs` | 전송이 중간에 끊긴 명령은 `uncertain`으로 남기고 다시 보내지 않습니다. |
| 자동화 엔진 | 워커 (60초) | |
| 임시 스마트 키 발급 · 회수 | `POST·GET /vehicles/:vehicleId/temp-keys`, `DELETE …/:keyId` | 공유 링크를 만들고, 기간과 명령 범위를 제한합니다. |
| 임시 키 사용 이력 | `GET …/temp-keys/:keyId/usage` | |
| 임시 키 웹 화면 | `GET /k/:token` (@Public, `/api/v1` 밖) | 공유 링크를 연 사람이 보는 화면입니다. 허용된 기능만 버튼으로 나오고, 남은 시간과 실행 결과를 알려 줍니다. 앱 설치나 로그인이 필요 없습니다. |
| 임시 키 사용 (게스트) | `GET /public/temp-keys/:token`, `POST …/command` (@Public) | 토큰당 10회, IP당 분당 30회로 제한합니다. 잠금 해제·잠금·트렁크·프렁크는 필요하면 차를 1번 깨우고 1번 재시도합니다. 경적과 라이트는 차를 깨우지 않고 `vehicle_asleep`을 돌려줍니다. |

## 7. 내비게이션 · 충전소

| 기능 | API | 비고 |
|---|---|---|
| 내비 공유 브리지 | `POST /vehicles/:vehicleId/nav/share` `{sharedText, dryRun}` | 카카오맵, 네이버 지도, TMAP의 공유 문구나 단축 링크를 해석합니다. 허용 호스트만 따라가며 SSRF를 막습니다. 해석한 결과는 Kakao 지오코딩을 거쳐 Tesla `navigate_gps`로 보냅니다. |
| 충전소 동기화 | 워커 (매일 04:00 KST) | 공공데이터포털 환경부 충전소 API(`getChargerInfo`)의 충전소를 UPSERT합니다. 운영사(busiId)를 국내 충전사와 매칭해 정산할 때 요금표를 찾게 합니다. 최대 100페이지까지 읽습니다. |
| 유가 동기화 | 워커 (매일) | 오피넷 전국 평균 휘발유 가격을 저장합니다. 충전 정산의 "내연기관 대비 절감액"에 씁니다. 값이 없으면 1,680원/L를 씁니다. |
| 동기화 상태 | `GET /public-data/status` | 마지막 실행 결과, 충전소 수, 최신 유가 날짜를 돌려줍니다. |

## 8. 플랜별 제한 (Free / Pro)

`src/modules/subscriptions/entitlements.ts`에 정의되어 있고, 각 모듈이 `EntitlementService`로 적용합니다. 구독이 없으면 FREE입니다.

### 8.1 14일 체험

- 차의 첫 텔레메트리 설정을 Tesla가 받아들인 때 시작합니다. 결제 정보가 필요 없고 자동 결제도 없습니다. 구독 표에 `pro_trial`로 남습니다.
- 한 사람에 한 번, 차 한 대에 한 번입니다. 차대번호의 해시를 `trial_vehicles`에 남겨 새로 가입해도 다시 시작되지 않습니다. 구독한 적이 있으면 체험이 없습니다.
- 끝나면 한 시간마다 도는 점검이 Tesla에서 텔레메트리 설정을 지웁니다. 구독하면 바로 다시 등록합니다.

### 8.2 Tesla 사용 한도

한 사람의 모든 차가 함께 쓰고, 한국 시간으로 매달 1일에 다시 셉니다. 조작은 `{status:'NOT_SENT', reason}`으로 거절합니다.

| 항목 | 한도 | 넘으면 |
|---|---|---|
| 조작 (앱, 자동화, 임시 키, 길 보내기) | 월 500번 | `command_limit_reached` |
| 차 설정 읽기 | 월 200번 | `read_limit_reached` |
| 깨우기 | 월 40번 | `wake_limit_reached`. 90초 안에 다시 깨우는 요청은 세지 않고 보내지도 않습니다 |
| 텔레메트리 시그널 | 월 12만 개 | 다음 달까지 가벼운 설정으로 바꿉니다. 기록은 이어집니다 |
| 차 목록, 설정 요청 | 월 300번 | `request_limit_reached` |
| 서비스 전체 | `TESLA_MONTHLY_BUDGET_USD`의 90% | `service_budget_reached` |
| 구독과 체험이 없는 차 | 0 | `plan_required`, 연결 전이면 `connection_unfinished` |

조작이 들어 있는 자동화는 같은 규칙을 30분에 한 번까지만 실행합니다.

### 8.3 기능 제한

| 적용 위치 | FREE 사용자가 받는 응답 |
|---|---|
| 자동화 규칙 생성 | 402 `{error:'plan_limit', feature:'automationRules', limit:0}` |
| 임시 키 생성 | 402 `{error:'plan_limit', feature:'temporaryKeysPerMonth', limit:0}` |
| 주행과 충전 기록 | 제한 없이 볼 수 있습니다. 새 기록은 쌓이지 않습니다. |
| 배터리 SOH | 최신 값만 주고(`series: null`, 백분위 없음) `upgradeRequired: true`를 붙입니다. |
| 알림함 | 경고 코드 안내(`guide`)를 빼고 보냅니다. |
| 서비스 모드 이동 감지 | 안전 알림 워커가 유료 플랜 차량만 검사합니다. FREE 차량에는 알림을 만들지 않습니다. |
| 안전 알림 푸시 | 방전(`PHANTOM_DRAIN`)과 미충전 리마인더(`UNPLUGGED_REMINDER`) 중 1종만 보냅니다. 기본은 방전이고, 알림 설정에서 방전을 끄면 미충전 리마인더를 보냅니다. 나머지 1종은 푸시 워커가 `suppressed`로 끝내고 알림함에는 남깁니다. 두 종류를 모두 켜는 `PUT /notification-preferences`는 402 `{error:'plan_limit', feature:'safetyAlertTypes', limit:1}`입니다. |
| 충전 구역 과태료 알림(`CHARGING_BAY_LIMIT`) | 급속은 1시간 한도 10분 전, 완속은 14시간 한도 1시간 전에 알리고(밤 10시~아침 8시에 걸리면 전날 밤 9시 30분), 한도를 넘기면 한 번 더 알립니다. 위 1종 제한에 들지 않습니다. `GET /vehicles/:id/charging-bay`가 남은 시간의 근거를 주고, 저장 장소의 `chargingLimitApplies: false`는 과태료 대상이 아닌 곳을 뜻합니다. DB에 `14-charging-bay.sql`이 필요합니다. |
| 안전 알림 분석 | 402 `{error:'plan_limit', feature:'safetyAlertAnalysis', limit:0}` |
| 월간 충전 리포트 | 402 `{error:'plan_limit', feature:'monthlyChargeReport', limit:0}`. 충전 목록은 열려 있습니다. |
| CSV 내보내기 | 402 `{error:'plan_limit', feature:'csvExport', limit:0}` |
| 데이터 백업 | 402 `{error:'plan_limit', feature:'dataBackup', limit:0}` |

| 항목 | FREE | PRO / FOUNDERS | 서버 적용 |
|---|---|---|---|
| 테슬라 연결 | 없음 (체험 14일) | 있음 | 적용 |
| 충전 · 주행 이력 | 쌓인 기록 전체 | 전체 | 적용 |
| 자동화 규칙 | 0개 | 무제한 (차마다 20개) | 적용 |
| 임시 키 | 0개 | 무제한 | 적용 |
| SOH | 현재 값만 | 추세와 백분위 포함 | 적용 |
| 경고 코드 해설 | — | 제공 | 적용 |
| 서비스 모드 감지 | — | 제공 | 적용 |
| 안전 알림 유형 | 1종 (방전, 방전을 끄면 미충전 리마인더) | 전체 | 적용 |
| 안전 알림 분석 | — | 제공 | 적용 |
| 월간 리포트(공유 카드) | — | 제공 | 적용 |
| CSV 내보내기 (주행·충전) | — | 제공 | 적용 |
| 데이터 백업 | — | 제공 | 적용 |
| BLE 위젯, 워치 앱, 얼리 액세스 | 앱 쪽 기능 | | 서버 할 일 없음. 앱은 `GET /me/subscription`의 플랜으로 판단합니다 |

## 9. 백그라운드 워커

모든 워커는 기본으로 꺼져 있습니다. 대부분 `TESLA_PERSISTENCE=postgres`가 필요합니다.

| 워커 | 켜는 변수 | 주기 |
|---|---|---|
| 텔레메트리 수집 | `TELEMETRY_WORKER_ENABLED` | Redis Stream을 블로킹으로 읽습니다. |
| 충전 정산 | `CHARGE_SETTLEMENT_WORKER_ENABLED` | `CHARGE_SETTLEMENT_INTERVAL_MS` |
| 안전 알림 | `SAFETY_ALERT_WORKER_ENABLED` | `SAFETY_ALERT_INTERVAL_MS` (60초) |
| 보증 지킴이 | `SAFETY_ALERT_WORKER_ENABLED` | 하루 1번 (KST 10~20시) |
| 보험료 지킴이 | `SAFETY_ALERT_WORKER_ENABLED` | 하루 1번 (KST 10~20시) |
| 푸시 전송 | `PUSH_ENABLED` + `PUSH_WORKER_ENABLED` | 10초 |
| 자동화 | `AUTOMATION_WORKER_ENABLED` | 60초 |
| 배터리 SOH | `BATTERY_HEALTH_WORKER_ENABLED` | `BATTERY_HEALTH_INTERVAL_MS`, 하루 1번 반영 |
| Tesla 토큰 갱신 | `TESLA_TOKEN_REFRESH_WORKER_ENABLED` | `TESLA_TOKEN_REFRESH_INTERVAL_MS` |
| 충전소 동기화 | `STATION_SYNC_WORKER_ENABLED` | 매일 04:00 KST |
| 유가 동기화 | `FUEL_PRICE_WORKER_ENABLED` | 하루 1번 |

## 10. 기능 플래그 · 외부 연동 환경 변수

전체 목록과 기본값은 `apps/backend/.env.example`에 있습니다.

| 영역 | 변수 |
|---|---|
| 공통 | `PORT`, `DATABASE_URL`, `REDIS_URL`, `TESLA_PERSISTENCE`, `VOLTFLOW_AUTH_SECRET`, `VOLTFLOW_AUTH_ISSUER`, `TOKEN_ENCRYPTION_KEY` |
| Tesla | `TESLA_FLEET_API_ENABLED`, `TESLA_CONNECT_USER_IDS`, `TESLA_CLIENT_ID/SECRET`, `TESLA_REDIRECT_URI`, `TESLA_ID_TOKEN_ISSUER`, `TESLA_JWKS_URL`, `TESLA_FLEET_API_BASE_URL`, `TESLA_COMMAND_PROXY_URL`, `TESLA_DOMAIN`, `TESLA_PUBLIC_KEY_*`, `TESLA_TELEMETRY_*`, `TELEMETRY_*` |
| 소셜 로그인 | `SOCIAL_LOGIN_{APPLE,GOOGLE,KAKAO}_ENABLED`, `APPLE_CLIENT_IDS`, `GOOGLE_CLIENT_IDS`, `KAKAO_APP_ID` |
| 결제 | `STORE_PURCHASE_{APPLE,GOOGLE}_ENABLED`, `STORE_TEST_PURCHASES_ENABLED`, `APPLE_*`, `GOOGLE_PLAY_*` |
| 푸시 | `PUSH_ENABLED`, `FCM_*`, `APNS_*` |
| 내비 | `NAV_SHORT_URL_ENABLED`, `NAV_GEOCODING_ENABLED`, `KAKAO_REST_API_KEY` |
| 공공데이터 | `STATION_SYNC_WORKER_ENABLED`, `STATION_SYNC_API_URL`, `DATA_GO_KR_SERVICE_KEY`, `FUEL_PRICE_WORKER_ENABLED`, `OPINET_API_KEY` |
| 기타 | `AUTOMATION_WEATHER_ENABLED`, `TEMP_KEY_PUBLIC_BASE_URL`, `UNPLUGGED_REMINDER_KST_HOUR`, `TRUST_PROXY_HOPS`(리버스 프록시 홉 수) |

## 11. DB 마이그레이션

`infra/db/init/`의 SQL은 번호 순서대로 적용합니다. 모든 파일은 다시 실행해도 안전합니다.
이미 있는 볼륨에는 `psql "$DATABASE_URL" -f <file>`로 적용합니다.

| 파일 | 내용 |
|---|---|
| `01-schema.sql`, `02-tesla-live.sql` | 기본 스키마와 Tesla 실연동 (텔레메트리 하이퍼테이블 포함) |
| `03-automations.sql` | 자동화 |
| `04-temp-keys.sql` | 임시 키 |
| `05-drives-battery.sql` | 주행과 SOH |
| `06-charging-api.sql` | 충전 API, 충전사 요금 시드, 장소 |
| `07-public-data.sql` | 동기화 실행 기록, 유가 |
| `09-alerts-push.sql` | 알림, 푸시, 경고 코드 사전 |
| `10-users-subscriptions.sql` | 소셜 계정, 세션, 구독 |
| `11-user-devices.sql` | 푸시 기기 등록 시각 (기기 수 제한용) |
| `12-location-consent.sql` | 차 위치 동의 상태, 동의 이력, 위치 이용 기록 |
| `13-tesla-usage.sql` | Tesla 월별 사용량, 14일 체험 VIN 해시, 텔레메트리 모드 |
| `14-charging-bay.sql` | 충전 구역 과태료 알림 여부 |
| `15-alert-words.sql` | 차량 경고 코드 쉬운 한국어 안내 |
| `16-languages.sql` | 기기별 푸시 언어 설정 |
| `17-warranty-guard.sql` | 차 받은 날, 고장·수리 기록, 고장으로 볼 경고 코드 표시 |
| `18-insurance-guard.sql` | 보험 만기와 내비 앱, 길 안내를 보낸 시각, 차에 목적지를 달라고 할지 |
| `19-telemetry-disconnect-retry.sql` | 계정 삭제 시 실패한 Tesla 텔레메트리 해제 재시도 큐 (최대 7일) |
| `20-location-use-source.sql` | 위치 이용 기록의 취득 경로, 방법, 받는 자 |

## 12. 출시 전 확인할 점

- 충전사 회원 요금 시드는 2026-12-08에 공식 출처로 확인했습니다. 환경부·한국전력·에버온·파워큐브(완속)는 무공해차 통합누리집 사업자별 요금 매트릭스, 차지비는 GS차지비 요금 안내, 테슬라 슈퍼차저는 Tesla 동탄 충전소 페이지(339원/kWh)가 출처입니다. 확인한 출처에는 계절·시간대 요금이 없어 모두 단일 요금입니다.
- 아직 확인하지 못한 것: 파워큐브 급속 요금(공시 없음, 이전 값 320원 유지), 슈퍼차저 요금이 충전소마다 같은지, 혼잡 수수료, 한국전력·에버온·파워큐브·테슬라 자체 사이트의 계절·시간대 요금 여부. 시드의 적용일은 요금표 갱신일이라 실제 요금 시작일과 다를 수 있고, 기존 DB에서는 그 날짜 이전 충전이 예전 임시 요금(2025-01-01)으로 정산됩니다. 급속은 100~199kW 구간 요금 하나만 씁니다. 50~99kW와 200kW 이상 구간은 요금이 달라도 반영되지 않습니다. 요금표를 못 찾을 때 쓰는 정산 대체 요금은 환경부 공시가(완속 295, 급속 348.4원)와 슈퍼차저 339원으로 맞췄고, 이 경우 정산에 `needsReview`가 붙습니다. 예전 하드코딩 프리셋 API(`GET /charging/kr-providers`)는 지웠습니다.
- 실제 Tesla 차량, 실제 단말 푸시, 실제 스토어 결제, Naver와 TMAP 링크 형식, 공공데이터·오피넷 API는 가짜 응답으로만 검증했습니다.
- 환경부 충전기 타입 코드와 운영사(busiId) 매핑은 공공데이터포털 OpenAPI 활용가이드 v1.25(2026-07-01)로 2026-12-08에 확인했습니다. 한국전력은 KP, 차지비는 PI이고 환경부(ME)와 테슬라(TE)를 추가했습니다. 코드 09(NACS)의 충전 속도는 가이드에 없어 급속으로 보았습니다. 피드에서 빠진 충전소는 지우지 않습니다. 동기화 워커는 인스턴스 하나에서만 켜야 합니다.
- 리버스 프록시 뒤에서는 `TRUST_PROXY_HOPS`를 실제 홉 수로 두고, 접근 로그에서 임시 키 토큰 경로를 마스킹해야 합니다.
- API 인스턴스를 여러 개 띄우려면 `REDIS_URL`과 `TESLA_OAUTH_STATE_STORE=redis`를 넣어야 합니다. 소셜 로그인 IP 제한, ID 토큰 재사용 방지, 임시 키 제한이 Redis로 공유됩니다. `REDIS_URL`이 없으면 프로세스 메모리를 씁니다. `REDIS_URL`을 넣었는데 Redis가 응답하지 않으면 로그인은 503 `sign_in_limiter_unavailable`로 닫힙니다.
- Tesla `id_token` 검증은 만든 토큰으로만 확인했습니다. 첫 실제 계정 연결 때 401 `tesla_id_token_invalid`가 나오면 토큰의 `iss`와 `aud`를 먼저 확인합니다.
- SSE 실시간 상태는 2초 폴링 방식입니다. 차량 수가 늘면 Redis pub/sub으로 바꿉니다.
