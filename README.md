# VoltFlow

**테슬라 오너를 위한 한국형 올인원 스마트 자동화 & 데이터 트래커 앱**

VoltFlow는 **Tesla Fleet Telemetry(실시간 스트리밍)**와 **BLE(저전력 블루투스) 다이렉트 제어**를 결합하여, 글로벌 유료 앱 대비 합리적인 가격과 한국 로컬 환경(국내 충전 사업자 요금 정산, 티맵/카카오내비 브릿지)에 최적화된 Android / iOS 크로스플랫폼 앱입니다.

---

## 설계 문서 목차 (Architecture & Planning Docs)

| 문서 | 핵심 내용 |
| :--- | :--- |
| [00. 서비스 기획서 및 수익화·인프라 비용 전략](docs/00-product-and-business-plan.md) | 타겟 페르소나, MoSCoW 기능 우선순위, 요금제(Free/Pro/Founders), **서버 임대 및 Tesla API 원가 시뮬레이션(BEP 분석)**, 한국 시장 GTM 전략 |
| [01. 시스템 아키텍처 설계서](docs/01-system-architecture.md) | 전체 시스템 구성도, 기술 스택(Flutter + NestJS + TimescaleDB/PostGIS + Redis), 모노레포 구조, **차량 슬립 보호(Sleep Guard) 및 API 비용 최적화** |
| [02. Tesla Fleet API, Telemetry 및 BLE 제어 설계](docs/02-tesla-integration-and-ble.md) | OAuth 2.0 & Virtual Key 온보딩, Fleet Telemetry 파이프라인, **0.5초 BLE 다이렉트 제어(Protobuf/ECDH)**, 기술적 리스크 및 제약 대응 |
| [03. 데이터베이스 스키마 설계서](docs/03-database-schema.md) | PostgreSQL 16 + TimescaleDB(압축/보관 정책) + PostGIS ERD 및 핵심 테이블 DDL |
| [04. API 명세 및 핵심 도메인 엔진 설계](docs/04-api-and-core-workflows.md) | REST/WebSocket API, **한국형 충전비 TOU 자동 정산 엔진**, SOH 열화·백분위, TMAP/카카오내비 브릿지, 복합 자동화 & 이상 징후 감지 |

---

## 기술 스택 요약
- **Mobile**: Flutter (iOS / Android) + Swift / Kotlin Native Bridge (BLE Protobuf, WidgetKit / Glance, Watch)
- **Backend**: Node.js (TypeScript, NestJS) + BullMQ + Tesla Official `fleet-telemetry` & `vehicle-command-proxy` (Go)
- **Database**: PostgreSQL 16 + TimescaleDB + PostGIS, Redis 7
