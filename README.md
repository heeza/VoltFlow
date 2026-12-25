# VoltFlow

**테슬라 오너를 위한 한국형 올인원 스마트 자동화 & 데이터 트래커 앱**

VoltFlow는 **Tesla Fleet Telemetry(실시간 스트리밍)**와 **BLE(저전력 블루투스) 다이렉트 제어**를 결합하여, 글로벌 유료 앱 대비 합리적인 가격과 한국 로컬 환경(국내 충전 사업자 요금 정산, 티맵/카카오내비 브릿지)에 최적화된 Android / iOS 크로스플랫폼 앱입니다.

---

## 1. 설계 문서 목차 (Architecture & Planning Docs)

| 문서 | 핵심 내용 |
| :--- | :--- |
| [00. 서비스 기획서 및 수익화·인프라 비용 전략](docs/00-product-and-business-plan.md) | 타겟 페르소나, MoSCoW 기능 우선순위, 요금제(Free/Pro/Founders), **서버 임대 및 Tesla API 원가 시뮬레이션(BEP 분석)**, 한국 시장 GTM 전략 |
| [01. 시스템 아키텍처 설계서](docs/01-system-architecture.md) | 전체 시스템 구성도, 기술 스택(Flutter + NestJS + TimescaleDB/PostGIS + Redis), 모노레포 구조, **차량 슬립 보호(Sleep Guard) 및 API 비용 최적화** |
| [02. Tesla Fleet API, Telemetry 및 BLE 제어 설계](docs/02-tesla-integration-and-ble.md) | OAuth 2.0 & Virtual Key 온보딩, Fleet Telemetry 파이프라인, **0.5초 BLE 다이렉트 제어(Protobuf/ECDH)**, 기술적 리스크 및 제약 대응 |
| [03. 데이터베이스 스키마 설계서](docs/03-database-schema.md) | PostgreSQL 16 + TimescaleDB(압축/보관 정책) + PostGIS ERD 및 핵심 테이블 DDL |
| [04. API 명세 및 핵심 도메인 엔진 설계](docs/04-api-and-core-workflows.md) | REST/SSE API, **한국형 충전비 TOU 자동 정산 엔진**, SOH 열화·백분위, TMAP/카카오내비 브릿지, 복합 자동화 & 이상 징후 감지 |
| [05. Tesla live integration 런북](docs/05-tesla-live-integration-runbook.md) | 공개 키·OAuth·Virtual Key·Fleet Telemetry 실연동 절차와 출시 체크리스트 |
| [08. 서버 기능 목록](docs/08-server-feature-list.md) | 전체 API, 워커, 환경 변수, Free/Pro 제한, 마이그레이션 |
| [09. 배포](docs/09-deployment.md) | 서버 한 대에 HTTPS로 띄우기, 업데이트, 백업과 복원, Tesla 연동 켜기 |
| 다이어그램 (`.archify/`) | 시스템 구성도, 시퀀스(클라우드 명령, OAuth·차량 동기화, 텔레메트리→알림→푸시) |

---

## 2. 앱과 디자인 시안

- 앱: [`apps/mobile`](apps/mobile/README.md) (Flutter, iOS/Android)
- 디자인 시안: [`prototype/v2/index.html`](prototype/v2/index.html)을 브라우저에서 열면 됩니다. 이전 시안은 [`prototype/index.html`](prototype/index.html)입니다.

---

## 3. Phase 1 로컬 개발 환경 실행

### 인프라 실행 (TimescaleDB + PostGIS + Redis)
```bash
cd infra
docker compose up -d
# Tesla 공식 Fleet Telemetry & Command Proxy까지 함께 실행 시 (인증서 배치 후):
# docker compose --profile tesla up -d
```

### 백엔드 API 실행 및 테스트 (NestJS)
```bash
cd apps/backend
cp .env.example .env
npm install
npm test        # 단위 테스트 (DB/Redis 접속값이 없으면 통합 테스트는 자동 skip)
npm run test:integration   # docker compose의 실제 Postgres/Redis 대상 통합 테스트
npm run start:dev
```
- 인증: `.env`의 `VOLTFLOW_AUTH_SECRET`(32자 이상)을 채우고 `npm run build && npm run auth:issue-token -- demo-user`로 Bearer 토큰을 발급한다. 자세한 내용은 [docs/05](docs/05-tesla-live-integration-runbook.md) 3절.
- 헬스 체크(공개): `GET http://localhost:3000/api/v1/health`
- 내 차량 목록 (토큰 필요): `GET http://localhost:3000/api/v1/vehicles` → 차량 상태(Sleep Guard): `GET /api/v1/vehicles/{vehicleId}/state`
- 한국 충전 사업자와 현재 요금표 (토큰 필요): `GET http://localhost:3000/api/v1/kr-charging/providers`

## 4. Tesla live integration scaffolding

Tesla 계정 연결, Virtual Key 딥링크, Fleet Telemetry 수신 워커의 뼈대입니다. 도메인은 `voltflow.co.kr`이고(공개 키와 `/auth/callback`은 `infra/cloudflare`의 Worker가 제공), 테스트는 Tesla 자격 증명과 실차 없이 통과합니다. 실제 등록·페어링·텔레메트리 수신 절차는 [docs/05-tesla-live-integration-runbook.md](docs/05-tesla-live-integration-runbook.md)에 있습니다.

```bash
cd apps/backend
npm test
```

공개 키 경로: `GET /.well-known/appspecific/com.tesla.3p.public-key.pem`  
OAuth 시작: `GET /api/v1/auth/tesla/authorize` (사용자는 Bearer 토큰에서 결정, Tesla가 `GET /api/v1/auth/tesla/callback` 으로 돌아옵니다)  
Virtual Key: `GET /api/v1/vehicles/{id}/virtual-key` → `https://tesla.com/_ak/<TESLA_DOMAIN>`
