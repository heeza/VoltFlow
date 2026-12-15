# VoltFlow 서버 남은 작업 인계 (2026-12-15)

받는 쪽: Claude Duet. 이 문서만 읽고 시작할 수 있게 썼다. 막히면 아래 "읽을 문서"를 본다.

## 1. 현재 상태

- 저장소: `/Users/ts0997mac/source-code/VoltFlow`, 브랜치 `main`, 마지막 커밋은 이 문서를 넣은 커밋.
- `main`은 `origin/main`보다 40여 커밋 앞서 있다. **push하지 않는다** (사용자 승인 필요).
- 개인 프로젝트라 PR은 만들지 않는다. 기능 브랜치에서 작업하고, 끝나면 사용자 승인을 받아 `main`에 머지한다.
- 서버 기능은 모두 구현됐다. 기능 목록: `docs/08-server-feature-list.md` (§12가 출시 전 확인 사항).
- 기준선 (2026-12-08 머지 직후):
  - `npx tsc --noEmit -p .` 통과
  - `npm test` 407 passed / 71 skipped (skip은 통합 테스트 파일)
  - `npm run test:integration` 71 passed

## 2. 실행 방법

```bash
cd infra && docker compose up -d            # TimescaleDB+PostGIS, Redis
cd apps/backend
npx tsc --noEmit -p .
npm test
npm run test:integration                    # postgres://voltflow:voltflow_dev_pw@localhost:5432/voltflow, redis://localhost:6379
```

- 새 SQL은 `infra/db/init/NN-*.sql`에 추가하고, 로컬 DB에는 `psql`로 직접 한 번 적용한다 (init 스크립트는 새 볼륨에서만 돈다).
- 테스트 파일 타입 체크는 `tsconfig`에 test가 빠져 있으니 필요하면 `include: ["src","test"]`인 임시 tsconfig로 `tsc --noEmit -p <그 파일>`.

## 3. 코드 규칙 (어기면 리뷰에서 걸린다)

- NestJS 11 + TypeScript, vitest. 모듈은 `apps/backend/src/modules/<도메인>/`.
- 저장소는 인터페이스 + InMemory/Postgres 구현, SQL은 `*-sql.ts`에 둔다.
- 전역 가드: `AuthGuard`(JWT) → `VehicleOwnerGuard`(`:vehicleId` 라우트에서 소유자가 아니면 404). `:vehicleId`가 없는 라우트는 쿼리에서 직접 사용자로 거른다.
- **Sleep Guard**: 차를 암묵적으로 깨우지 않는다. 워커는 저장된 텔레메트리만 읽는다.
- 실제 Tesla 호출은 `TESLA_FLEET_API_ENABLED`, 워커는 `*_WORKER_ENABLED`로만 켠다. 기본은 모두 꺼짐. 테스트에서 켜지 않는다.
- 플랜 제한 응답은 402 `{error:'plan_limit', feature, limit}`. 플랜은 `EntitlementService.planFor(userId)`.
- 에러 로그는 `errorCode(error)`(`src/modules/common/log-error.ts`)로 코드만 남긴다. 토큰·VIN·좌표를 로그에 넣지 않는다.
- 알려진 한계는 `// shortcut: <한계>, <바꿀 시점>` 주석으로 남긴다 (현재 23곳).
- 커밋: `<type>: <설명>` (feat/fix/refactor/docs/test/chore/perf). 바꾼 파일을 경로로 지정해 `git add`. `git add -A`, `reset --hard`, `stash`, `clean` 금지.
- 비밀값을 파일·커밋에 남기지 않는다.

## 4. 할 일 (우선순위 순)

각 항목은 독립적이다. 항목마다 테스트를 먼저 쓰고, 끝나면 2절의 세 명령이 모두 통과해야 한다. 기능이 바뀌면 `docs/08`(해당 절과 §12)을 같이 고친다.

### T1. Tesla OAuth `id_token` 서명 검증 (보안, 출시 전 필수)
- 현재: `src/modules/tesla/crypto/jwt-sub.ts`의 `readJwtSub`가 서명 검증 없이 `sub`만 읽는다. 호출부는 `src/modules/tesla/oauth/tesla-oauth.service.ts:191`.
- 할 일: Tesla JWKS로 RS256 서명, `iss`, `aud`(= `TESLA_CLIENT_ID`), `exp`를 검증한 뒤 `sub`를 쓴다. 검증 실패면 연결을 거절한다.
- 재사용: `src/modules/users/oidc-jwks.ts`(`OidcJwks`, 미지의 kid는 60초에 한 번만 재조회)와 `src/modules/users/compact-jws.ts`, `social-identity.service.ts`의 `validClaims` 패턴.
- Tesla issuer·JWKS URL은 `docs/06-tesla-fleet-api-reference.md` 또는 `https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/.well-known/openid-configuration`의 값을 확인해서 쓴다. 추측하지 않는다.
- 수용: 잘못된 서명·다른 aud·만료 토큰이 거절되는 단위 테스트, 정상 토큰은 기존처럼 연결. `docs/05` §2의 "id_token 서명을 검증하지 않는다" 줄 삭제.

### T2. 푸시 토큰 가로채기 + 기기 수 제한 (보안 LOW)
- 현재: `POST /devices`(`src/modules/notifications/notifications.controller.ts:25`)에서 다른 사용자가 등록한 푸시 토큰을 보내면 자기 계정으로 옮겨진다. 사용자당 기기 수 제한이 없다.
- 할 일: 다른 사용자 소유 토큰은 옮기지 말고 무시(또는 기존 소유자 행 삭제 후 새 행) — 어느 쪽이든 남의 알림을 받을 수 없게 한다. 사용자당 기기 수 상한(예: 10, 넘으면 가장 오래된 기기 제거)을 둔다.
- 수용: 두 사용자 시나리오 통합 테스트(남의 토큰 등록 후 원래 사용자 알림이 공격자에게 가지 않음), 상한 테스트.

### T3. 임시 키로 차 깨우기 제한 (보안 LOW)
- 현재: `src/modules/temp-keys/temp-keys.service.ts:98` `dispatch`가 scope와 무관하게 `vehicle_asleep`이면 `wakeUp`한다. 경적만 허용된 키로도 차가 깨어난다.
- 할 일: 깨우기를 허용할 scope를 명시(예: unlock/trunk/climate 등 실제로 차가 깨어 있어야 하는 명령)하고, 나머지 scope는 `vehicle_asleep`을 그대로 돌려준다. 어떤 scope가 그런지는 `docs/02`, `docs/06`과 `tesla-command.catalog.ts`를 보고 정한다.
- 수용: honk 키 + 잠든 차 → wakeUp 호출 없음, unlock 키 + 잠든 차 → 기존 동작.

### T4. 다중 API 인스턴스 대비 (Redis로 이동)
- `src/modules/users/social-auth.controller.ts`의 `SocialRateLimiter`: IP 카운터와 ID 토큰 재사용 방지 맵이 프로세스 메모리에 있다. `REDIS_URL`이 있으면 Redis(`INCR`+`EXPIRE`, `SET NX PX 3600000`)를 쓰고, 없으면 지금 메모리 구현을 유지한다. 실패 시 `releaseIdToken` 동작 유지.
- `src/modules/vehicles/vehicles.controller.ts:10` SSE가 2초 폴링이다. 바꿀지 사용자에게 먼저 묻는다 (지금 규모에선 필요 없을 수 있음).
- 수용: Redis 통합 테스트로 두 인스턴스(두 limiter 객체)가 같은 토큰 재사용을 막는지 확인.

### T5. 데이터 보완
- 백업(`GET /me/export`, `src/modules/users/account-export-sql.ts`)에 배터리 건강도 스냅숏 섹션 추가. 컬럼을 명시적으로 나열하고 cap을 둔다 (`EXPORT_CAPS`).
- 수용: `test/integration/pro-features.int.spec.ts`의 백업 테스트에 섹션 확인 추가, 비밀값 미포함 검사는 그대로 통과.

### T6. 운영 메모 (코드 아님, 문서만)
- `TRUST_PROXY_HOPS`와 접근 로그에서 임시 키 토큰 경로 마스킹을 `docs/05` 배포 체크리스트에 넣는다 (이미 `docs/08` §12에 있음 → `docs/05` §8 체크리스트에도 반영).

### 하지 않을 것 (사용자 결정 또는 외부 준비가 필요)
- Tesla 개발자 앱 등록, 도메인·DNS·TLS, 파트너 등록 실행, Virtual Key 페어링, mTLS 인증서 — 사용자가 직접 한다. 절차는 `docs/05` §4–§8.
- FCM/APNs, 소셜 로그인, 스토어 결제, 공공데이터·오피넷·카카오 키 발급.
- 요금 미확인 항목(파워큐브 급속, 계절·시간대 요금, 슈퍼차저 충전소별 차이, 급속 출력 구간) — 공식 출처 없이 숫자를 바꾸지 않는다.
- `shortcut:` 주석의 확장성 항목(스트리밍 export, 워커 페이징, HTTP abort) — 규모가 생기기 전엔 손대지 않는다.
- push, 배포, `TESLA_FLEET_API_ENABLED=true`로 실제 호출.

## 5. 읽을 문서

| 문서 | 내용 |
|---|---|
| `docs/08-server-feature-list.md` | 전체 API·워커·환경 변수·마이그레이션·출시 전 확인 |
| `docs/05-tesla-live-integration-runbook.md` | Tesla 실연동 절차, 아직 안 한 것 |
| `docs/04-api-and-core-workflows.md` | API 규약, 가드, 공개 라우트 |
| `docs/02`, `docs/06`, `docs/07` | Tesla OAuth·BLE·Fleet API·텔레메트리 레퍼런스 |
| `.archify/*/*.html` | 구성도, 시퀀스 다이어그램 3종 |

## 6. 끝낼 때 남길 것

- 이 폴더에 `RESULT.md`: 항목별 상태(완료/부분/보류), 커밋 해시, 실행한 검증 명령과 결과(테스트 수), 남은 문제, 사용자에게 물을 것.
- 브랜치 이름과 "main 머지·push 승인 필요" 한 줄.
