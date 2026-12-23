# VoltFlow 서버 남은 작업 결과 (2026-12-23)

**T1–T6을 모두 끝냈다.** 브랜치는 `claude/project-thread-1eo6es`이고, **main 머지는 사용자 승인이 필요하다.**

## 항목별 상태

| 항목 | 상태 | 커밋 | 바뀐 동작 |
|---|---|---|---|
| T1 Tesla `id_token` 검증 | 완료 | fe8d1e6 | 서명(RS256), `iss`, `aud`, `exp`를 검증한다. 실패하면 401 `tesla_id_token_invalid`이고 아무것도 저장하지 않는다. |
| T2 푸시 토큰, 기기 수 | 완료 | 830ca98 | 다른 계정이 로그인 중이면 그 계정의 토큰을 가져올 수 없다(409 `push_token_in_use`). 계정당 10대까지. |
| T3 임시 키 깨우기 | 완료 | 0b9e336 | unlock, lock, trunk, frunk만 차를 깨운다. honk, flash_lights는 `vehicle_asleep`을 돌려준다. |
| T4 Redis 공유 제한 | 완료 (SSE 제외) | 301f8d3 | `REDIS_URL`이 있으면 IP 제한과 ID 토큰 재사용 방지를 인스턴스끼리 공유한다. Redis가 죽으면 로그인은 503으로 닫힌다. |
| T5 백업에 배터리 건강도 | 완료 | 8387b3d | `batteryHealth` 섹션, 최대 20,000건. |
| T6 운영 문서 | 완료 | e397784 | `docs/05` §8에는 이미 항목이 있어서 이유와 공유 링크(`/k/<token>`) 마스킹을 보충했다. |

추가로 고친 것:

- CI가 통합 테스트도 돌린다 (c7b0dd8).
- `.env.example`의 `TELEMETRY_PUBSUB_PATTERN`이 `voltflow_V_*`라서 그대로 쓰면 차량 경고 코드가 들어오지 않았다. `voltflow_*`로 고쳤다 (d3ce51e).

## 배포할 때 할 일

- 기존 DB 볼륨에 `infra/db/init/11-user-devices.sql`을 한 번 적용한다. 적용하지 않으면 기기 등록이 실패한다.
- 앱은 로그아웃하기 전에 `DELETE /devices/:deviceId`를 부르고, 409 `push_token_in_use`를 받으면 푸시 토큰을 새로 발급받아 등록한다.

## 검증

| 명령 | 결과 |
|---|---|
| `npx tsc --noEmit -p .` (테스트 파일 포함 검사도) | 통과 |
| `npm test` | 422 passed / 75 skipped |
| `npm run test:integration` (새 DB 볼륨) | 75 passed |
| `npm run build` 후 운영 모드 실행, 주요 API 호출 | 정상. 31번째 로그인 시도부터 429 |
| `infra/db/init/*.sql` 재실행 | 오류 없음 |
| `npm audit --omit=dev` | 취약점 0 |

CI 워크플로의 새 작업은 같은 순서를 로컬에서 실행해 확인했고, GitHub에서는 아직 돌지 않았다(main push나 PR에서만 돈다).

## 남은 문제

- T1은 만든 토큰으로만 확인했다. 실제 Tesla `id_token`의 `iss`, `aud`는 첫 계정 연결 때 확인한다. 값이 다르면 `TESLA_ID_TOKEN_ISSUER`, `TESLA_JWKS_URL`로 바꿀 수 있다.
- T2에서 원래 주인이 모든 기기에서 로그아웃한 상태면 토큰은 옮겨진다. 같은 폰을 다른 사람이 쓰게 된 경우를 위해서다.
- 저장소에 없는 것: Flutter 앱(`apps/mobile`), 임시 키 웹 화면(`/k/<token>` 링크를 열 페이지), 백엔드 Dockerfile과 배포 설정.

## 사용자에게 물을 것

- main 머지 승인.
- SSE 2초 폴링을 Redis pub/sub으로 바꿀지. 지금 규모에서는 그대로 두는 것을 권한다.
- 다음 단계로 무엇을 만들지 (위 "저장소에 없는 것").
