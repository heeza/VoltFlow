# 05. Tesla live integration 런북

이 문서는 `docs/02`의 OAuth, Virtual Key, Fleet Telemetry 설계를 코드로 올린 **스캐폴딩**의 운영 절차다. 공개 키와 `/auth/callback`은 `voltflow.co.kr`에서 Cloudflare Worker(`infra/cloudflare`)가 제공하고, API는 `api.voltflow.co.kr`에 둔다. 호스트는 환경 변수로만 바꾸고, 기본값은 `voltflow.co.kr` / `telemetry.voltflow.co.kr`이다.

## 1. 지금 되는 것

| 조각 | 구현 | 기본 동작 |
| :--- | :--- | :--- |
| 공개 키 | `GET /.well-known/appspecific/com.tesla.3p.public-key.pem` | `TESLA_PUBLIC_KEY_PATH` 또는 `TESLA_PUBLIC_KEY_PEM`의 ECDSA P-256 공개 키만 제공. 개인 키 PEM은 거절 |
| OAuth 2.0 PKCE | `GET /api/v1/auth/tesla/authorize`, `GET`/`POST /api/v1/auth/tesla/callback` | 스코프 `openid offline_access vehicle_device_data vehicle_location vehicle_cmds vehicle_charging_cmds`. code_verifier는 서버에만 저장. 토큰은 AES-256-GCM |
| Virtual Key | `GET /api/v1/vehicles/:id/virtual-key` | 딥링크 `https://tesla.com/_ak/<TESLA_DOMAIN>`. `vin` 쿼리를 붙이지 않음 |
| Telemetry 설정 | `POST /api/v1/vehicles/:id/telemetry/enable` | 차주가 Tesla 앱에서 승인했다고 표시한 뒤에만 진행. `TESLA_FLEET_API_ENABLED=true`가 아니면 `POST /api/1/vehicles/fleet_telemetry_config`를 보내지 않음 |
| 수신 워커 | `TELEMETRY_WORKER_ENABLED=true` | 공식 `fleet-telemetry`의 Redis pub/sub(`voltflow_*`)를 `stream:telemetry:raw`로 옮기고 consumer group으로 읽어 `telemetry_samples` / `drives` / `charges` / `alert_events`에 기록 |

`TESLA_FLEET_API_ENABLED`의 기본값은 `false`다. 테스트와 CI는 이 값을 바꾸지 않는다.

## 2. 아직 하지 않은 것

- Tesla Developer 앱을 등록하지 않았다. 클라이언트 ID/시크릿은 placeholder다.
- 파트너 등록 API를 실제로 호출하지 않는다. 스크립트 기본값은 dry-run이다.
- 실제 차량과 Virtual Key를 페어링하지 않는다. 차량 명령(`wake_up`, `signed_command`, 문/트렁크/공조)을 보내지 않는다.
- 실제 VIN으로 `fleet_telemetry_config`를 보내지 않는다. 응답 본문에도 vehicle ref와 access token을 넣지 않는다.
- Fleet Telemetry mTLS 인증서를 발급하지 않았다. 차가 `telemetry.voltflow.co.kr`로 접속하는 단계는 인증서를 발급한 뒤다.
- 차량 목록 동기화(`GET /api/1/vehicles`)는 OAuth 연결 직후와 `POST /api/v1/vehicles/sync`에서 실행된다(라이브 플래그가 켜져 있을 때만). 다른 사용자 계정이 가진 VIN이 들어오면 중고 거래로 보고 이전 소유자의 행을 `VIN#retired:<id>`로 보관한다. 이때 규칙은 끄고 임시 키는 회수한다.
- access token 자동 갱신은 `TeslaTokenRefreshWorker`가 한다(`TESLA_TOKEN_REFRESH_WORKER_ENABLED`, 기본 꺼짐). 만료 60분 전 계정을 갱신한다.
- 한국형 요금 정산 워커(`ChargeSettlementWorker`)는 기본값이 꺼짐이다. `CHARGE_SETTLEMENT_WORKER_ENABLED=true`로 켜면 `CHARGE_SETTLEMENT_INTERVAL_MS`(기본 5000ms, 즉 5초)마다 `total_cost_krw`가 비어 있는 종료된 충전을 폴링해 정산한다. 세션 종료 이벤트에 반응하지 않고 폴링하므로 재시작·장애 중 끝난 충전도 다음 주기에 정산된다. 정산은 `TESLA_PERSISTENCE=postgres`일 때만 동작한다. 위치/요금표를 못 찾으면 전국 평균 placeholder 요금으로 계산하고 `needsReview`로 표시한다.
- MVP 안전 알림 워커(`SafetyAlertWorker`, `src/modules/alerts`)도 기본값이 꺼짐이다. `SAFETY_ALERT_WORKER_ENABLED=true`로 켜면 `SAFETY_ALERT_INTERVAL_MS`(기본 60초)마다 저장된 텔레메트리만 읽어 판정하고(차량을 깨우지 않음) `alert_events`에 기록한다. 푸시는 `PushDispatchWorker`(`PUSH_ENABLED`, `PUSH_WORKER_ENABLED`)가 FCM/APNs로 보내며, 생성 6시간 이내 알림만 보낸다. `TESLA_PERSISTENCE=postgres`일 때만 동작한다.
  - 팬텀 드레인(`PHANTOM_DRAIN`): 마지막으로 끝난 주행·충전 이후 4시간 이상 주차한 차량(`ASLEEP`/`ONLINE_IDLE`, 진행 중 세션 없음)이 대상이다. 최신 SOC와, 그보다 4시간 이상 앞선 마지막 SOC 기록(주차 시작보다 앞서면 주차 시작 시점)을 비교해 시간당 감소율을 낸다. 차량이 계속 보고 중이면 구간은 약 4시간이고, 잠들어 보고가 끊겼으면 구간이 길어져 감소율이 희석된다(주말 2% 손실을 4시간 급감으로 오판하지 않음). 센트리 최신 상태가 꺼짐이면 2%p 이상이면서 시간당 0.5%p 이상, 켜짐 또는 미확인이면 시간당 1.5%p 초과일 때 알린다. 주차 구간당 한 행(`dedupe_key = phantom_drain:<주차 시작>`)이고, 같은 내용의 반복 기록은 쓰지 않는다.
  - 충전 미연결(`UNPLUGGED_REMINDER`): KST `UNPLUGGED_REMINDER_KST_HOUR`(기본 21시) 한 시간 동안만 검사한다. 신호별 마지막 값(위치·SOC·충전 상태)으로 소유자의 `HOME` 저장 위치 반경 안, SOC 50% 이하, `Disconnected`이면 알린다. 값이 하나라도 없으면 알리지 않는다. 하루 한 행이다(`unplugged_reminder:<KST 날짜>`). 조건 필터는 SQL에서 먼저 걸러 배치 한도(500대)가 대상 차량에만 쓰이게 한다.
  - 충전 구역 한도(`CHARGING_BAY_LIMIT`): 마지막 주행이 시작된 뒤의 첫 충전부터 다음 주행까지를 한 번의 주차로 본다. 시간은 주차와 충전 시작 중 빠른 쪽부터 센다. 기준이 어느 쪽인지 안내문에 없기 때문이다. 기준 시간은 생활법령정보(2026-12-26 확인)이고, 0~6시 제외는 플러그인 하이브리드에만 적용된다.
- 워커를 재시작하면 진행 중인 `drives` / `charges` 행은 다시 불러와 같은 세션을 이어 간다. 주차 2분 타이머(`pendingParkSince`)만 메모리에 있어서 그 시점부터 다시 2분을 센다. 프로세스가 살아있는 동안 추가 샘플이 없어도 2분이 지나면 주행을 마감한다.
- 데모 상태 API는 없어졌다. `GET /api/v1/vehicles/:vehicleId/state`는 소유한 실제 차량만 답한다(남의 차량·없는 차량은 404).
- 나머지 워커(자동화, 배터리 SOH, 푸시)와 전체 환경 변수는 [08. 서버 기능 목록](08-server-feature-list.md) 9–10절에 있다.

## 3. 로컬에서 테스트

Tesla 자격 증명, 도메인, Docker, Redis, Postgres 없이 실행한다.

```bash
cd apps/backend
npm install
npm test
```

개발용 키 쌍은 저장소 밖에 둔다. 기본 출력 경로는 gitignore된 `infra/vehicle-command-proxy/certs/`다.

```bash
scripts/tesla/generate-dev-keypair.sh
```

개인 키 파일 내용을 출력하지 않는다. 공개 키만 `TESLA_PUBLIC_KEY_PATH`로 가리킨다.

### 통합 테스트 (실제 Postgres/Redis)

`apps/backend/test/integration/`의 테스트는 `infra/docker-compose.yml`의 TimescaleDB와 Redis에 실제로 붙는다. 스키마와 unique index, Tesla 계정 upsert, 텔레메트리 배치(주행·충전·알림) 적재, 충전 정산, Redis `GETDEL`·OAuth state 1회성을 확인한다. `npm test`에는 포함되지만 `INTEGRATION_DATABASE_URL` / `INTEGRATION_REDIS_URL`이 없거나 접속이 안 되면 자동으로 skip된다.

```bash
cd infra && docker compose up -d                # postgres, redis (tesla 프로필은 필요 없음)
cd ../apps/backend
npm run test:integration                        # compose 기본 접속값 사용, 서비스가 없으면 skip이 아니라 실패
```

- 테스트는 고유한 UUID/VIN 접두사(`ITEST...`)의 사용자를 만들고 끝나면 `DELETE FROM users`(CASCADE)로 지운다. 다른 행은 건드리지 않는다.
- `localhost`가 아닌 호스트는 거절한다(`INTEGRATION_ALLOW_REMOTE=1`로만 해제, 버려도 되는 DB에만).
- 기존 DB 볼륨에 `uq_alert_events_dedupe` 인덱스가 없으면 첫 테스트가 실패한다. 7절 마지막 문단의 `02-tesla-live.sql` 적용 방법을 본다.
- CI(`.github/workflows/ci.yml`)도 같은 compose 파일로 Postgres와 Redis를 띄워 통합 테스트를 돌린다.

### API 인증 토큰

`/api/v1/health`, Tesla OAuth 콜백, `.well-known` 공개 키를 뺀 모든 라우트는 `Authorization: Bearer <JWT>`가 필요하다. `apps/backend/.env`에 `VOLTFLOW_AUTH_SECRET`(`openssl rand -hex 32`)을 넣고 개발용 토큰을 만든다. 시크릿이 없으면 보호 라우트는 503으로 닫힌다.

```bash
cd apps/backend
npm run build                                   # dist/ 생성 (gitignore)
npm run auth:issue-token -- demo-user 3600      # 1시간짜리 토큰을 stdout으로 출력
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/vehicles/demo-1/state
```

토큰은 자격 증명이다. 티켓·채팅·git에 붙이지 않는다.

## 4. 공개 키와 파트너 등록

1. `openssl ecparam -name prime256v1`로 만든 공개 키를 `https://<TESLA_DOMAIN>/.well-known/appspecific/com.tesla.3p.public-key.pem`에서 HTTPS로 제공한다. 개인 키는 AWS KMS 또는 Secrets Manager에 두고 `vehicle-command-proxy`의 `-key-file`로만 마운트한다.
2. Tesla Developer Portal에서 앱을 만들고 Redirect URI를 `TESLA_REDIRECT_URI`와 같게 맞춘다. 기본값은 `https://voltflow.co.kr/auth/callback`이다.
3. 파트너 등록은 사람이 직접 실행한다.

```bash
set -a
source apps/backend/.env
set +a
scripts/tesla/register-partner.sh                 # dry-run. 시크릿은 set(len=N)으로만 보인다
TESLA_PARTNER_REGISTER_CONFIRM=yes scripts/tesla/register-partner.sh --execute
```

`--execute`는 `CI=true` 또는 `GITHUB_ACTIONS=true`이면 종료 코드 2로 거절한다. 호출은 다음 두 단계다.

- `POST https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/token` (`grant_type=client_credentials`)
- `POST <TESLA_FLEET_API_BASE_URL>/api/1/partner_accounts` body `{"domain":"<TESLA_DOMAIN>"}`

한국 오너 트래픽의 기본 Fleet API 베이스는 설계서와 같이 `https://fleet-api.prd.na.vn.cloud.tesla.com`이다. EU 차량을 받을 경우 그 리전 베이스로 파트너 등록을 한 번 더 해야 한다. 등록 확인은 `GET /api/1/partner_accounts/public_key?domain=<TESLA_DOMAIN>`이다. 스크립트의 `--execute`가 상태 코드만 출력한다.

## 5. OAuth

앱은 `GET /api/v1/auth/tesla/authorize?userId=<voltflow-user-id>`로 받은 `authorizationUrl`을 연다. PKCE S256 verifier는 10분 동안 서버(기본 메모리, 다중 인스턴스는 `TESLA_OAUTH_STATE_STORE=redis`)에만 있다. 콜백은 state로 verifier를 찾고, 토큰 URL로만 교환한다.

연결할 때 `id_token`의 RS256 서명(Tesla third-party JWKS), `iss`, `aud`(= `TESLA_CLIENT_ID`), `exp`를 검증한 뒤 `sub`를 쓴다. 검증에 실패하면 401 `tesla_id_token_invalid`, Tesla 공개 키를 받지 못하면 502 `tesla_keys_unavailable`로 끝나고 아무것도 저장하지 않는다. 발급자와 키 주소는 `TESLA_ID_TOKEN_ISSUER`, `TESLA_JWKS_URL`이며 기본값은 Tesla OIDC discovery 값이다.

토큰 저장 형식은 `version(1) || iv(12) || tag(16) || ciphertext`이고 AAD는 `voltflow-tesla-token-v1`이다. `TESLA_PERSISTENCE=postgres`일 때 `tesla_accounts.access_token_enc` / `refresh_token_enc`에 암호문을 넣는다. 평문 토큰은 응답과 로그에 넣지 않는다.

프로덕션(`NODE_ENV=production`)에서는 `.env.example`의 0으로 채운 `TOKEN_ENCRYPTION_KEY`를 거절한다. 키는 `openssl rand -hex 32`로 만든다.

`authorize`의 사용자 ID는 Bearer 토큰의 `sub`에서만 읽는다(`userId` 쿼리는 무시). 콜백에서 클라이언트가 보낸 userId는 받지 않는다. 토큰 형식과 공개 라우트는 `docs/04` 1.0절, 로컬 토큰 발급은 이 문서 3절을 본다.

차량 목록 조회는 라이브 플래그가 켜져 있어도 콜백에서 호출하지 않는다 (`vehiclesSync.attempted: false`).

## 6. Virtual Key

`GET /api/v1/vehicles/<id>/virtual-key`가 딥링크를 준다. 차주가 차 근처에서 Tesla 앱으로 링크를 열고, 필요하면 카드키를 태그해 승인한다. 이 API는 그 승인을 대신하지 않고 차량 명령을 보내지 않는다.

승인을 마친 뒤:

```http
POST /api/v1/vehicles/<id>/telemetry/enable
Content-Type: application/json

{"ownerApprovedInTeslaApp": true}
```

`ownerApprovedInTeslaApp`이 true가 아니면 설정 요청을 만들지 않는다. true여도 기본 설정에서는 `telemetryDispatched: false`, `reason: "live_tesla_api_disabled"`다.

라이브 플래그를 켠 뒤에만, 그리고 `vehicles` 행과 만료되지 않은 access token이 있을 때만 vehicle-command proxy로 다음을 보낸다.

```http
POST {TESLA_COMMAND_PROXY_URL}/api/1/vehicles/fleet_telemetry_config
```

프록시가 개인 키로 설정에 서명하고 Fleet API로 전달한다. 직접 `fleet_telemetry_config_jws`를 만들지 않는다. 구독 필드는 `docs/02`의 배터리, 주행, 위치, 공조, 보안 시그널이고 `PedalPosition`은 넣지 않는다. `prefer_typed`는 2025-08 이후 차량이 무시하고 항상 typed 값을 보내므로 요청에 넣지 않는다.

## 7. Fleet Telemetry 수신

`infra/docker-compose.yml`의 `tesla` 프로필이 공식 `tesla/fleet-telemetry`와 `tesla/vehicle-command`를 그대로 쓴다. 현재 공식 서버는 Redis Streams가 아니라 pub/sub 채널 `voltflow_V_{...}`, `voltflow_alerts_{...}`로 JSON을 발행한다 (`transmit_decoded_records: true`, `publish_vin_topics: true`). `transmit_decoded_records`가 `false`이면 페이로드가 프로토버프 바이너리라 JSON 매퍼가 전부 `invalid`로 처리하므로 반드시 `true`여야 한다. 설계서의 consumer group을 유지하기 위해 워커가 그 메시지를 `stream:telemetry:raw`에 `XADD`하고 그룹 `voltflow-telemetry`로 소비한다. 채널 이름은 로그에 남기지 않는다. 워커 기본 구독 패턴은 `voltflow_*`이고, 브리지는 `V`와 `alerts`만 통과시킨다(`errors`/`connectivity`는 폐기).

```bash
cd infra
docker compose --profile tesla up -d
cd ../apps/backend
TELEMETRY_WORKER_ENABLED=true TESLA_PERSISTENCE=postgres npm run start:telemetry-worker
```

`telemetry.samples`에 쓰기 전에 `vehicles.vin`으로 차량을 찾는다. 행이 없으면 메시지는 집계만 하고 ack한다. 거리/속도는 Tesla 신호 단위(마일, mph)를 km / km/h로 바꿔 저장한다. `TELEMETRY_DISTANCE_UNIT=km`이면 변환하지 않는다.

`alerts` 레코드는 `telemetry_samples`에 쓰지 않고 `alert_events`에 upsert한다(`alert_type = 'VEHICLE_ALERT_CODE'`, `metadata`에 `alert_name`/`audiences`/`started_at`/`ended_at`/`dedupe_key`). `alerts` 레코드는 "최근 알림 모음"이라 같은 알림이 반복 전송되므로 `dedupe_key`(`이름|시작시각`)로 한 행만 유지하고, `ended_at`이 채워지면 그 행을 갱신한다. 차량이 알림을 보내게 하려면 차량 측 config에 `alert_types`가 있어야 하며, VoltFlow는 `customer`/`service`/`service-fix`를 보낸다.

주행은 기어 D/R에서 시작하고, P가 2분 유지되면 `drives`를 마감한다. 충전은 `Charging`/`Starting`에서 시작하고 `Complete`/`Disconnected`/`Stopped`/`NoPower`에서 마감한다. 충전 전력량은 샘플을 합산하지 않고 차량이 보고한 세션 누적값의 마지막 값을 쓴다.

워커는 폴 1회(최대 200건)를 **트랜잭션 1개**로 쓴다. 차량별 세션 축약은 메모리에서 순서대로 끝내고, 샘플은 다중 행 INSERT 한 번, 차량 상태 갱신은 차량당 마지막 1회만 보낸다. 배치가 실패하면 아무것도 커밋되지 않으므로 ack하지 않고, 같은 폴을 **건별 트랜잭션으로 다시** 써서 나쁜 레코드 하나가 폴 전체를 막지 않게 한다. 실패한 레코드 이후 엔트리는 pending으로 남아 다음 폴에서 다시 읽힌다.

기존 DB 볼륨은 `infra/db/init/02-tesla-live.sql`의 unique index를 한 번 적용해야 `tesla_accounts` upsert와 `alert_events` upsert(`uq_alert_events_dedupe`)가 동작한다. 인덱스가 없으면 alerts 적재가 실패해 워커가 그 배치를 계속 재시도한다.

## 8. 출시 체크리스트

서버를 띄우는 명령은 [09. 배포](09-deployment.md)에 있다. 그 구성을 쓰면 아래 1·2·7·9·10번의 서버 쪽 설정은 자동으로 된다.

1. 도메인과 TLS (API 호스트, telemetry 호스트)를 준비한다.
2. `.well-known` 공개 키가 차량과 Tesla 등록 서버에서 열린다.
3. Developer Portal Redirect URI, 클라이언트 ID/시크릿, `TOKEN_ENCRYPTION_KEY`, `VOLTFLOW_AUTH_SECRET`을 시크릿 매니저에 둔다. `NODE_ENV=production` (시크릿이 없으면 기동하지 않는다).
4. 파트너 등록을 NA(필요하면 EU)에 대해 `--execute`로 한 번 실행하고 public key 확인 상태 코드를 본다.
5. 차주 OAuth 후, 차 옆에서 Virtual Key를 승인한다.
6. `TESLA_FLEET_API_ENABLED=true`로 telemetry config를 command proxy를 통해 보낸다.
7. mTLS 서버 인증서와 CA를 `TESLA_TELEMETRY_CA_*` 및 `infra/fleet-telemetry/certs/`에 둔다. 개인 키 파일은 커밋하지 않는다.
8. 워커 로그에 `telemetry_worker_retry`가 없고 `telemetry_samples`에 행이 쌓이는지 확인한다.
9. `infra/db/init/03`–`12` SQL을 기존 볼륨에 순서대로 적용한다(모두 재실행 안전).
10. 리버스 프록시 뒤라면 `TRUST_PROXY_HOPS`를 실제 홉 수로 둔다(틀리면 IP별 요청 제한이 모든 사용자를 한 IP로 묶거나 우회된다). 접근 로그에서는 `/api/v1/public/temp-keys/<token>`과 공유 링크 `/k/<token>`의 토큰을 마스킹한다. 토큰이 곧 키이기 때문이다.
11. 소셜 로그인(Apple/Google/Kakao), 스토어 결제, FCM/APNs 자격 증명을 넣고 각 `*_ENABLED` 플래그를 켠다.
12. `06-charging-api.sql`의 충전사 요금 시드(임시 값)를 운영사 공시 요금으로 바꾼다.

어떤 단계에서도 VIN, 개인 키, 클라이언트 시크릿, 토큰 평문을 git에 넣지 않는다.
