# 01. VoltFlow 시스템 아키텍처 설계서

## 1. 아키텍처 목표 및 설계 원칙

VoltFlow는 **Tesla Fleet Telemetry(실시간 스트리밍)**와 **BLE(저전력 블루투스) 다이렉트 제어**를 결합하여, 글로벌 경쟁 앱 대비 **압도적인 유지비 절감(API 과금 최소화)**, **차량 슬립(Sleep) 보호**, **한국 로컬 충전·내비게이션 환경 최적화**를 달성하는 것을 목표로 한다.

### 핵심 설계 원칙
1. **Zero-Polling 원칙 (비용 및 슬립 보호)**
   - 주기적인 `vehicle_data` Polling을 금지한다.
   - 차량이 깨어 있을 때(주행/충전/공조 중)만 **Tesla Fleet Telemetry**가 서버로 데이터를 스트리밍(Push)하도록 구성한다.
   - 차량이 슬립 상태일 때는 캐시된 마지막 상태를 앱에 제공하고, 사용자가 명시적으로 요청하거나 자동화 실행이 반드시 필요한 경우에만 `wake_up`을 수행한다.
2. **BLE First, Cloud Fallback 제어 전략**
   - 트렁크/프렁크/도어/충전구 개방 등 근거리 제어는 **스마트폰 ↔ 차량 간 BLE 직접 통신**을 최우선으로 시도한다. (응답 속도 < 0.5초, API 비용 0원, 지하 주차장 음영 지역 대응)
   - 차량이 BLE 반경 밖일 때만 서버의 **Vehicle Command Proxy**를 통해 Tesla Fleet API로 명령을 전송한다.
3. **시계열 데이터 최적화 (TimescaleDB)**
   - 초~분 단위로 유입되는 차량 텔레메트리 스트림은 TimescaleDB Hypertable에 적재하고, 자동 압축(Compression) 및 세션 집계(Drive / Charge / Sleep)를 통해 스토리지 비용을 최소화한다.
4. **한국 로컬 환경 네이티브 대응**
   - 국내 충전 사업자(환경부, 한전, 파워큐브, 차지비, 에버온 등)의 계절·시간대별 요금제 DB와 GPS 매칭 엔진을 백엔드 코어에 내장한다.

---

## 2. 전체 시스템 아키텍처

```mermaid
flowchart TB
    subgraph Client["클라이언트 (Flutter + Native Bridges)"]
        App["VoltFlow 모바일 앱\n(iOS / Android)"]
        Widget["홈 위젯 / Live Activities\n(SwiftUI / Jetpack Glance)"]
        Watch["스마트워치 앱\n(watchOS / Wear OS)"]
        BLEBridge["BLE Native Bridge\n(CoreBluetooth / Android BLE\n+ Tesla Protobuf/ECDH)"]
        TempWeb["임시 스마트키 웹\n(Next.js / Lightweight Web)"]
    end

    subgraph TeslaEdge["차량 및 Tesla 인프라"]
        Car["Tesla 차량\n(BLE / Telemetry Client)"]
        TeslaAPI["Tesla Fleet API\n(OAuth / Commands)"]
    end

    subgraph Cloud["VoltFlow 백엔드 (Node.js / TypeScript)"]
        Gateway["API Gateway / NestJS API Server\n(REST + WebSocket/SSE)"]
        TelemetryServer["Tesla Fleet Telemetry Server\n(Official Go Binary, mTLS)"]
        CmdProxy["Tesla Vehicle Command Proxy\n(Official Go Proxy, ECDSA 서명)"]
        
        subgraph Workers["비동기 워커 (NestJS + BullMQ)"]
            IngestWorker["Telemetry Ingestion Worker\n(세션 감지 / 상태 머신)"]
            ChargeWorker["한국형 충전비 정산 엔진\n(GPS + 시간대 요금 매칭)"]
            AutoWorker["자동화 룰 엔진\n(If-This-Then-That + Cron)"]
            AlertWorker["이상 징후 감지 워커\n(팬텀 드레인 / 서비스 모드 / 고장코드)"]
        end
    end

    subgraph Data["데이터 스토어 & 외부 연동"]
        PG[("PostgreSQL + PostGIS\n+ TimescaleDB")]
        Redis[("Redis\n(상태 캐시 / Streams / BullMQ)")]
        Push["FCM / APNs\n(푸시 알림)"]
        ExtAPI["외부 API\n(기상청/OpenWeather,\n카카오/TMAP 좌표 파싱)"]
    end

    %% BLE 직접 통신
    App --> BLEBridge
    Widget --> BLEBridge
    Watch --> BLEBridge
    BLEBridge <-->|"BLE 직접 제어 (<0.5s, 과금 0원)"| Car

    %% Telemetry 스트리밍
    Car -->|"mTLS WebSocket\n(실시간 텔레메트리)"| TelemetryServer
    TelemetryServer -->|"Redis Streams / PubSub"| IngestWorker
    IngestWorker --> PG
    IngestWorker --> Redis

    %% API & 명령 제어
    App <-->|"HTTPS / WSS"| Gateway
    TempWeb <-->|"HTTPS (단기 토큰)"| Gateway
    Gateway --> Redis
    Gateway --> PG
    Gateway -->|"명령 요청"| CmdProxy
    CmdProxy -->|"서명된 명령 (Protobuf)"| TeslaAPI
    TeslaAPI --> Car

    %% 워커 연동
    IngestWorker -->|"이벤트 발행"| ChargeWorker
    IngestWorker -->|"이벤트 발행"| AutoWorker
    IngestWorker -->|"이벤트 발행"| AlertWorker
    AutoWorker -->|"조건 충족 시 명령"| CmdProxy
    AutoWorker --> ExtAPI
    ChargeWorker --> PG
    AlertWorker --> Push
    AutoWorker --> Push
    Push --> App
```

---

## 3. 기술 스택 상세 선정

| 레이어 | 선정 기술 | 선정 사유 및 역할 |
| :--- | :--- | :--- |
| **모바일 앱** | **Flutter 3.x (Dart)** | iOS/Android 단일 코드베이스, Riverpod 상태 관리, 차트/대시보드 UI 구현 생산성 우수 |
| **네이티브 모듈** | **Swift (iOS) / Kotlin (Android)** | BLE 다이렉트 제어(Tesla Vehicle Command Protobuf), 홈 위젯(WidgetKit / Glance), Live Activities, Watch 연동 |
| **백엔드 API & 워커** | **Node.js 22 + NestJS (TypeScript)** | 모듈화 아키텍처, BullMQ 기반 비동기 워커/스케줄러, 빠른 도메인 로직 개발 및 타입 안정성 |
| **Tesla 전용 인프라** | **Tesla Official `fleet-telemetry` & `vehicle-command` HTTP Proxy (Go)** | 테슬라 공식 오픈소스 바이너리를 사이드카/컨테이너로 배포하여 mTLS Telemetry 수신 및 차량 명령 ECDSA 서명 프로토콜의 유지보수 리스크 제거 |
| **메인 DB / 시계열** | **PostgreSQL 16 + TimescaleDB + PostGIS** | 관계형 도메인 데이터 + 시계열 텔레메트리(Hypertable) + GPS 지오펜싱/충전소 반경 매칭(PostGIS)을 단일 DB 클러스터로 통합 운영 |
| **캐시 & 메시지 브로커** | **Redis 7 (Streams + Cache + BullMQ)** | 차량 최신 상태 캐싱(슬립 보호), Telemetry 이벤트 버퍼링, 자동화 예약 작업 및 알림 쿨다운 관리 |
| **임시 스마트키 웹** | **Next.js (또는 경량 React SPA)** | 앱 설치 없이 대리운전/발렛 기사가 모바일 웹 링크로 제한된 차량 제어(잠금 해제, 트렁크) 수행 |
| **인프라 / 배포** | **Docker + AWS ECS (또는 Kubernetes) + Cloudflare** | `/.well-known` 공개 키 정적 호스팅, mTLS 종단용 NLB(Network Load Balancer) 구성 |

---

## 4. 권장 모노레포 디렉토리 구조

```text
VoltFlow/
├── docs/                           # 아키텍처, API, DB, 프로토콜 설계 문서
├── apps/
│   ├── mobile/                     # Flutter 크로스플랫폼 앱
│   │   ├── lib/
│   │   │   ├── core/               # DI, 네트워크, 로컬 저장소, 테마
│   │   │   ├── features/           # dashboard, charging, drives, automation, ble, nav_bridge
│   │   │   └── native_bridge/      # MethodChannel / EventChannel 인터페이스
│   │   ├── ios/                    # Swift BLE 모듈, WidgetKit, WatchOS 타겟
│   │   └── android/                # Kotlin BLE 모듈, Glance Widget, WearOS 타겟
│   ├── backend/                    # NestJS 모놀리식 모듈러 백엔드 (API + Worker 분리 실행 가능)
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── auth/           # 사용자 인증 & Tesla OAuth2
│   │   │   │   ├── vehicles/       # 차량 상태, Virtual Key, 슬립 상태 관리
│   │   │   │   ├── telemetry/      # Fleet Telemetry Consumer & 세션 상태 머신
│   │   │   │   ├── charging/       # 한국 충전 사업자 DB & 충전비 자동 정산
│   │   │   │   ├── drives/         # 주행 로그, 현실 전비, SOH 열화 분석
│   │   │   │   ├── automation/     # If-This-Then-That 룰 엔진
│   │   │   │   ├── alerts/         # 팬텀 드레인, 미연결 알림, 서비스 모드, 고장코드
│   │   │   │   ├── nav-bridge/     # TMAP/카카오내비/카카오톡 URL 좌표 파싱 & 전송
│   │   │   │   └── temp-keys/      # 시간제한 임시 스마트키
│   │   │   └── prisma/ (or drizzle/) # DB 스키마 & 마이그레이션
│   └── temp-key-web/               # 임시 스마트키 경량 웹 앱
├── infra/
│   ├── fleet-telemetry/            # Tesla fleet-telemetry 설정 (config.json, mTLS 인증서 템플릿)
│   ├── vehicle-command-proxy/      # Tesla vehicle-command HTTP Proxy 설정
│   └── docker-compose.yml          # 로컬 개발 환경 (PG+Timescale+PostGIS, Redis, Proxy)
└── packages/
    └── shared-types/               # API DTO, 이벤트 스키마, 한국 충전 사업자 상수 공유
```

---

## 5. 차량 슬립(Sleep) 보호 및 API 비용 최적화 전략

Tesla Fleet API는 호출 유형(Signals, Commands, Data Requests, Wake-ups)에 따라 사용량 기반 과금이 적용된다. VoltFlow는 다음과 같은 4단계 방어 전략으로 **차량 배터리(12V/고전압) 보호**와 **서버 API 과금 최소화**를 동시에 달성한다.

### 5.1 차량 상태 머신 (Redis 캐시 기반)
백엔드는 각 차량의 상태를 Redis에 실시간 유지한다.
- `ASLEEP`: 마지막 Telemetry 수신 후 일정 시간(예: 15분) 이상 무응답 또는 `VehicleState = asleep` 수신.
- `ONLINE_IDLE`: 차량은 깨어 있으나 주행/충전 중이 아님 (기어 `P`, 충전 상태 `Disconnected`/`Complete`).
- `DRIVING`: 기어 `D` / `R` / `N` 또는 속도 > 0.
- `CHARGING`: 충전 상태 `Charging` / `Starting`.
- `SERVICE_MODE`: 차량이 서비스 모드 진입 상태.

### 5.2 API 호출 차단 정책 (Sleep Guard)
| 요청 유형 | `ASLEEP` 상태일 때 동작 | `ONLINE` 상태일 때 동작 |
| :--- | :--- | :--- |
| **앱 대시보드 조회** | **Wake-up 금지.** Redis/DB의 마지막 스냅샷 반환 + "수면 중 (마지막 갱신 N분 전)" 배지 표시 | Redis 최신 Telemetry 스냅샷 즉시 반환 (Fleet API 호출 0회) |
| **근거리 차량 제어** | **BLE 직접 제어 시도.** (BLE는 차량을 깨우지 않고도 언락/트렁크 개방 가능하거나 최소 전력 소모) | BLE 우선 시도, 실패 시 Cloud Command Proxy 호출 |
| **원격 자동화 실행** | 조건이 충족되었을 때만 선별적으로 `wake_up` 후 명령 실행 (예: 출근 10분 전 공조기 가동) | `wake_up` 없이 즉시 명령 전송 |
| **충전 미연결 알림** | **Wake-up 금지.** 마지막 주차 시점의 GPS, SOC, 충전기 연결 상태(DB 캐시)로 판단하여 푸시 발송 | 현재 Telemetry 상태 기준으로 판단 |

### 5.3 Fleet Telemetry 필드 최적화
- 차량에 설정하는 Telemetry 구독 필드(`fleet_telemetry_config`)를 **주행/충전/안전 분석에 필수적인 25~30개 시그널**로 엄선하고, `interval_seconds` 및 `minimum_delta`를 조정한다.
  - 예: `Location`은 주행 중 5~10초 간격 또는 최소 변화량 기준, `BatteryLevel`은 변화 시(minimum_delta: 0.5%)만 전송, `Odometer`는 0.1km 변화 시 전송.
- 불필요한 고빈도 시그널(예: 100ms 단위 페달 각도 등)을 제외하여 Tesla 과금 단가(Signal count)를 월 차량당 수십~수백 원 수준으로 억제한다.
