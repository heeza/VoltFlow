# 04. API 명세 및 핵심 도메인 엔진 설계

## 1. REST API 및 실시간 스트림 개요

모든 클라이언트 API는 `/api/v1` 프리픽스를 사용하며 JWT Bearer 인증을 적용한다. (단, 임시 스마트키 엔드포인트는 발급된 단기 `access_token` 기반 검증)

### 1.0 인증 (구현됨)

전역 `AuthGuard`(`apps/backend/src/modules/auth/`)가 모든 라우트에 `Authorization: Bearer <JWT>`를 요구한다. 토큰은 HS256이며 서버 환경 변수 `VOLTFLOW_AUTH_SECRET`(32자 이상)으로 서명한다. 알고리즘은 서버가 HS256으로 고정하고 토큰 헤더 값을 따르지 않는다. 클레임은 `sub`(VoltFlow 사용자 ID, `[A-Za-z0-9_-]{1,64}`)와 `exp`(필수)이고, `VOLTFLOW_AUTH_ISSUER`를 설정하면 `iss`도 같아야 한다. 검증 실패는 이유를 구분하지 않고 `401 {"error":"unauthorized"}`로 답한다. 시크릿이 없으면 보호 라우트는 `503 {"error":"auth_not_configured"}`로 닫힌다(fail closed). `NODE_ENV=production`에서는 시크릿이 없으면 기동하지 않는다.

공개 라우트: `GET /api/v1/health`, `GET /k/:token`(임시 키 웹 화면), `GET`/`POST /api/v1/auth/tesla/callback`(Tesla가 브라우저를 되돌리는 경로이며 1회용 `state`로 보호), `POST /api/v1/auth/{apple,google,kakao,refresh}`(소셜 로그인), `GET /api/v1/public/temp-keys/:token`, `POST /api/v1/public/temp-keys/:token/command`(임시 키, 256비트 토큰과 속도 제한), `GET /.well-known/appspecific/com.tesla.3p.public-key.pem`. 라우트를 공개하려면 `@Public()`을 붙이고 이 목록을 갱신한다.

`GET /api/v1/auth/tesla/authorize`의 사용자 ID는 토큰의 `sub`에서만 가져온다. `userId` 쿼리는 무시한다. PostgreSQL 영속화(`TESLA_PERSISTENCE=postgres`)에서는 `tesla_accounts.user_id`가 UUID이므로 `sub`에 `users.id`(UUID)를 넣는다.

차량 소유권: 전역 `VehicleOwnerGuard`가 `AuthGuard` 다음에 돌며, `:vehicleId` 파라미터가 있는 모든 라우트에서 `vehicles → tesla_accounts.user_id = sub`를 확인한다. 남의 차량이나 없는 차량은 `404 {"error":"vehicle_not_found"}`, 운영 환경에서 DB가 없으면 503이다. `:vehicleId`가 없는 라우트(`PATCH /charges/:chargeId/tariff`, `/locations`, `/devices` 등)는 서비스가 직접 `user_id`로 거른다. 사용자 가입/로그인은 소셜 로그인(`POST /auth/{apple,google,kakao}`)이 이 토큰과 리프레시 토큰을 발급한다. 개발용 토큰은 `npm run auth:issue-token -- <userId> [ttlSeconds]`로 발급한다.

전체 엔드포인트, 워커, 환경 변수, 플랜별 제한은 [08. 서버 기능 목록](08-server-feature-list.md)에 있다. 아래 표는 핵심 흐름만 보인다.

| 도메인 | Method & Endpoint | 설명 |
| :--- | :--- | :--- |
| **인증 / 온보딩** | `POST /api/v1/auth/tesla/callback` | Tesla OAuth2 Code 교환 및 차량 목록 동기화 |
| | `POST /api/v1/vehicles/:id/telemetry/enable` | Virtual Key 확인 후 Fleet Telemetry 스트리밍 활성화 |
| **차량 상태/제어** | `GET /api/v1/vehicles/:id/state` | 최신 상태 조회 (**Sleep Guard 적용**, Wake-up 없음) |
| | `GET /api/v1/vehicles/:id/live` (SSE) | 앱 포그라운드 실행 시 실시간 상태 스트림 (2초 확인, 바뀐 값만 전송) |
| | `POST /api/v1/vehicles/:id/commands/:cmd` | Cloud Fallback 차량 제어 (`trunk`, `frunk`, `climate`, `charge_limit` 등) |
| | `GET /api/v1/vehicles/:id/controls` | 전체 제어 화면에 보일 차의 현재 설정 (Wake-up 없음) |
| **주행 & SOH** | `GET /api/v1/vehicles/:id/drives` | 주행 로그 목록 (기간 필터, 현실 전비, 경로 Polyline) |
| | `GET /api/v1/vehicles/:id/battery-health` | SOH 열화 추이 그래프 및 동일 차종군 내 백분위 조회 |
| **한국형 충전 정산** | `GET /api/v1/vehicles/:id/charges` | 충전 세션 및 자동 정산 내역 목록 |
| | `GET /api/v1/vehicles/:id/charges/monthly-summary` | 월간 충전비, kWh, 시간대별 요금 구간, 내연기관 대비 유류비 절감액 & 공유 카드 데이터 (Pro) |
| | `PATCH /api/v1/charges/:chargeId/tariff` | 충전 단가 수동 보정 및 해당 위치 프리셋 저장 |
| | `GET /api/v1/kr-charging/providers` | 국내 충전 사업자 목록 및 최신 요금표 조회 |
| **국내 내비 브릿지** | `POST /api/v1/vehicles/:id/nav/share` | TMAP / 카카오내비 / 카카오톡 공유 URL/텍스트 파싱 후 테슬라 내비 전송 |
| **스마트 자동화** | `GET/POST/PATCH/DELETE /api/v1/vehicles/:id/automations` | 복합 조건부 자동화 룰 CRUD |
| **임시 스마트키** | `POST /api/v1/vehicles/:id/temp-keys` | 시간제한 임시 스마트키 발급 및 공유 URL 생성 |
| | `POST /api/v1/public/temp-keys/:token/command` | 임시 키 웹에서 허용된 스코프(`unlock`, `trunk` 등)만 실행 |
| **알림** | `GET /api/v1/vehicles/:id/alerts` | 팬텀 드레인, 미연결, 서비스 모드 이동, 고장코드 평문 해석 내역 |

---

## 2. 핵심 도메인 엔진 상세 설계

### 2.1 한국형 충전비 자동 정산 엔진 (`ChargeCostEngine`)
충전 세션(`charges`)이 종료(`Complete` 또는 `Disconnected`)되는 즉시 비동기 워커가 실행된다.

1. **위치 & 사업자 매칭 우선순위**:
   - **1순위 (`user_saved_locations`)**: PostGIS `ST_DWithin(charge.location, loc.location, loc.radius_meters)`로 사용자 등록 위치(집, 회사 등) 매칭.
   - **2순위 (`kr_charging_stations`)**: 공공데이터포털(환경부 무공해차 통합누리집 API)에서 일 배치로 동기화한 국내 충전소 DB에서 반경 50m 내 가장 가까운 충전소 및 사업자(`MOE`, `KEPCO`, `POWERCUBE`, `CHARGEEV`, `EVERON` 등) 매칭.
   - **3순위 (슈퍼차저/기본값)**: `charge_type == 'SUPERCHARGER'`이면 테슬라 슈퍼차저 단가표 적용, 미매칭 시 국내 평균 완속/급속 단가 적용 후 "단가 확인 필요" 배지 표시.
2. **계절·시간대별(TOU) 구간 분할 정산**:
   - 심야 충전(예: 22:00 ~ 익일 07:00)처럼 중간부하(22~23시)와 경부하(23~07시)가 걸친 경우, `telemetry_samples`의 시간대별 `charge_energy_added_kwh` 증분을 1시간 단위로 쪼개어 각 시간대 단가를 곱한 뒤 합산한다.
3. **충전 손실 보정 (`energy_billed_kwh`)**:
   - 차량 배터리에 들어간 전력량(`energy_added_kwh`)과 실제 충전기 계량기 결제 전력량은 변환 손실로 차이가 난다.
   - AC 완속은 기본 효율 `90%` (`÷ 0.90`), DC 급속은 `95%` (`÷ 0.95`)를 적용(사용자 설정으로 미세 조정 가능)하여 실제 카드 청구액과의 오차를 최소화한다.
4. **내연기관 대비 유류비 절감액 계산**:
   - 기준 비교 모델(예: 동급 가솔린 중형 SUV 연비 11 km/L, 오피넷 전국 평균 휘발유가 주간 자동 갱신) 대비 동일 주행 가능 거리 환산 유류비와의 차액을 산출한다.

### 2.2 배터리 열화(SOH) 추적 및 백분위 엔진
- **SOH 추정 방식**:
  - 테슬라 차량은 직접적인 SOH(%) 필드를 제공하지 않으므로, 충전 완료 또는 안정화 시점의 `IdealBatteryRange` / `BatteryLevel` 비율과 실제 충전량(`ΔkWh / ΔSOC%`) 이동 평균을 결합하여 현재 사용 가능 용량(`estimated_capacity_kwh`)을 산출한다.
  - 이상치(극저온 겨울철 BMS 일시적 용량 감소 등)를 제거하기 위해 외부 기온 10°C 이상 구간의 30일 이동 중앙값(Median)을 보조 지표로 사용한다.
- **동일 차종군 백분위(Percentile)**:
  - 일일 배치 쿼리에서 `model_code + trim_badging + model_year + 주행거리 구간(2만 km 단위)` 코호트별로 `PERCENT_RANK()`를 계산하여 `battery_health_snapshots.peer_percentile`에 저장한다. (익명 통계 집계)

### 2.3 국내 내비게이션 브릿지 (`NavBridgeService`)
한국 오너들이 가장 불편해하는 **"티맵/카카오맵/카카오톡 장소 공유 → 테슬라 내비 입력"** 과정을 1탭으로 해결한다.

- **iOS Share Extension / Android Intent Filter**:
  - 사용자가 TMAP, 카카오맵, 네이버지도, 카카오톡에서 **"공유하기 → VoltFlow로 보내기"**를 선택.
- **URL/텍스트 파서 파이프라인**:
  1. 단축 URL(`kko.to`, `naver.me`, `tmap.life` 등)의 `HTTP 302 Redirect` 최종 URL 추적.
  2. 최종 URL에서 위경도(`lat`, `lng`) 또는 장소명/도로명 주소 추출.
  3. 좌표가 없고 장소명/주소만 있는 경우 카카오 로컬 API(지오코딩)로 좌표 변환.
  4. Tesla Fleet API `navigation_request`에 좌표를 글자로 담아(한글 주소 인식 오류 방지) 호출하여 차량 화면에 즉시 목적지 띄우기.

### 2.4 복합 조건부 자동화 엔진 (`AutomationEngine`)
- **하이브리드 트리거 구조**:
  - **Event-Driven**: Telemetry Ingestion Worker가 지오펜스 진입/이탈(`HOME` 진입 → 충전 한도 80% 설정, 이탈 → 100% 설정) 또는 기어/충전 상태 변화 이벤트를 발행하면 즉시 룰 평가.
  - **Schedule-Driven (BullMQ Repeatable Jobs)**: 사용자 설정 시각(예: 평일 07:50 출근 루틴, 매일 21:00 미연결 체크)에 워커 실행.
- **기온·캘린더 연동 출퇴근 루틴 예시**:
  - 07:50 잡 실행 → 기상청 단기예보/OpenWeather API로 차량 위치 현재 기온 조회(차량을 깨우지 않음!) → 기온 ≤ 5°C일 때만 `wake_up` → 공조기 + 운전석/핸들 열선 가동.
  - 캘린더 연동: 앱이 로컬 캘린더의 당일 일정 중 위치 정보가 있는 항목을 백엔드(또는 로컬 스케줄러)에 동기화 → 출발 15분 전 자동 내비게이션 전송.

### 2.5 이상 징후 감지 워커 (`AlertWorker`)
> 구현 현황: 1·2번은 `SafetyAlertWorker`(`apps/backend/src/modules/alerts`)가 `alert_events`에 기록한다(푸시 미연동). 두 기준 모두 시간당 감소율로 판정하며, 차량이 잠들어 보고가 끊긴 구간은 감소율이 희석되도록 실제 기록 간격으로 나눈다. 세부 판정은 docs/05 참조.

1. **팬텀 드레인(대기 전력 누수) 감지**:
   - 주차(`ASLEEP` 또는 `ONLINE_IDLE`, 미충전) 구간에서 시간당 SOC 감소율을 추적.
   - `SentryMode == false`인데 4시간 동안 2% 이상 감소하거나, `SentryMode == true`인데 비정상적 급감(시간당 1.5% 초과) 감지 시 즉시 경고 푸시 + 원인 추정(센트리 모드, 실내 과열 방지, 앱 폴링 등) 안내.
2. **충전 플러그 미연결 알림**:
   - 지정 시각(예: 21:00)에 **차량을 깨우지 않고** Redis/DB 최신 스냅샷을 조회.
   - `위치 == HOME` AND `SOC <= 50%` AND `ChargeState == Disconnected`이면 푸시 발송.
3. **고장 코드(Alert Code) 평문 해석**:
   - Telemetry `VehicleAlerts` 시그널(예: `BMS_a066`, `VCFRONT_a192` 등) 수신 시 내부 한국어 고장코드 사전 DB(`vehicle_alert_dictionary`)와 매칭하여 심각도(즉시 정차 / 서비스 예약 권장 / 단순 일시 오류) 및 조치 가이드를 한국어 푸시로 발송.
