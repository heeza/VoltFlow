# 02. Tesla Fleet API, Telemetry 및 BLE 다이렉트 제어 설계

## 1. Tesla Developer 앱 등록 및 보안 인프라

Tesla의 최신 보안 정책(Vehicle Command Protocol)에 따라 2024년 이후 대부분의 차량 제어 명령은 **ECDSA(NIST P-256) 서명**과 차량 내 **Virtual Key(공개 키) 등록**이 필수이다.

### 1.1 필수 공개 키 및 도메인 설정
1. **키 페어 생성**: `prime256v1` (secp256r1) ECDSA 키 페어 생성.
   - 공개 키: `https://voltflow.co.kr/.well-known/appspecific/com.tesla.3p.public-key.pem` 경로에 HTTPS 정적 파일로 상시 호스팅.
   - 개인 키: AWS KMS / Secrets Manager에 보관하고, `vehicle-command-proxy` 컨테이너에서만 런타임에 로드.
2. **Partner Registration**:
   - Tesla Fleet API `/api/1/partner_accounts` 엔드포인트에 도메인(`voltflow.co.kr`) 등록 (지역별 엔드포인트: 한국/아시아는 `fleet-api.prd.na.vn.cloud.tesla.com` 또는 KR/APAC 리전 엔드포인트 확인 필요 — OAuth 토큰 발급 시 반환되는 region 기준 동적 라우팅).

### 1.2 OAuth 2.0 인증 스코프
최소 권한 원칙에 따라 다음 스코프를 요청한다.
- `openid offline_access`: Refresh Token 발급
- `vehicle_device_data`: 차량 상태 및 Telemetry 구성
- `vehicle_location`: GPS 기반 충전소 매칭, 지오펜싱, 주행 경로 로깅
- `vehicle_cmds`: 공조, 충전 한도, 잠금/해제, 트렁크, 내비게이션 전송
- `vehicle_charging_cmds`: 충전 시작/중지, 전류/한도 제어

---

## 2. Virtual Key 온보딩 및 Fleet Telemetry 구성 플로우

앱 설치 후 최초 1회 차량과 Virtual Key를 페어링하고, 서버로 Telemetry 스트리밍을 활성화하는 흐름이다.

```mermaid
sequenceDiagram
    actor User as 테슬라 오너
    participant App as VoltFlow 앱
    participant API as VoltFlow 백엔드
    participant Tesla as Tesla OAuth / Fleet API
    participant TeslaApp as Tesla 순정 앱 (차량 내)

    User->>App: "테슬라 계정 연결" 탭
    App->>Tesla: OAuth 2.0 Authorization (PKCE)
    Tesla-->>App: Authorization Code
    App->>API: Code 전달
    API->>Tesla: Access/Refresh Token 교환
    API->>API: 토큰 AES-256-GCM 암호화 저장
    API->>Tesla: GET /api/1/vehicles (차량 목록 조회)
    API-->>App: 차량 목록 및 Virtual Key 등록 필요 여부 반환

    Note over User,TeslaApp: Virtual Key 등록 (차량 근처에서 카드키 필요)
    User->>App: "Virtual Key 등록하기" 탭
    App->>TeslaApp: 딥링크 오픈\n(https://tesla.com/_ak/voltflow.co.kr)
    TeslaApp-->>User: 차량 키 등록 승인 화면 표시
    User->>TeslaApp: 승인 완료 (차량 센터콘솔 카드키 태깅)

    App->>API: 등록 완료 확인 요청
    API->>Tesla: POST /api/1/vehicles/fleet_telemetry_config\n(mTLS CA, 호스트, 구독 시그널 설정)
    Tesla-->>API: 200 OK (Synced)
    API-->>App: 온보딩 완료 & 실시간 Telemetry 활성화
```

---

## 3. Tesla Fleet Telemetry 스트리밍 파이프라인

차량은 설정된 `fleet-telemetry` 서버(`telemetry.voltflow.co.kr:443`)로 mTLS WebSocket 연결을 맺고 Protobuf 인코딩된 텔레메트리 데이터를 푸시한다.

### 3.1 권장 구독 시그널 목록 (`fleet_telemetry_config`)
| 카테고리 | Tesla Telemetry 필드 | 수집 주기 / 조건 | 활용 기능 |
| :--- | :--- | :--- | :--- |
| **배터리/충전** | `BatteryLevel`, `Soc`, `EstBatteryRange`, `IdealBatteryRange`, `RatedRange`, `ChargeState`, `ChargerPower`, `ChargerVoltage`, `ChargerActualCurrent`, `ACChargingPower`, `DCChargingPower`, `ACChargingEnergyIn`, `DCChargingEnergyIn`, `ChargeLimitSoc`, `ChargePortDoorOpen` | 변화 감지(Delta) 또는 10~30초 | SOH 추적, 충전비 자동 정산, 미연결 알림, 충전 한도 자동 제어 |
| **주행/위치** | `Location`, `VehicleSpeed`, `Gear`, `Odometer`, `PedalPosition`(미구독 권장) | 주행 중 5~10초 (정차 시 전송 안 함) | 주행 로그, 경로 기록, 현실 전비(Wh/km), 지오펜싱 |
| **공조/기온** | `InsideTemp`, `OutsideTemp`, `HvacPower`, `SeatHeaterLeft`, `DefrostMode` | 30~60초 | 기온 연동 출퇴근 루틴, 겨울철 전비 분석 |
| **보안/상태** | `Locked`, `SentryMode`, `DoorState`, `ServiceMode`, `TpmsPressureFl/Fr/Rl/Rr`, `VehicleAlerts` | 상태 변경 시 즉시 (Event) | 팬텀 드레인 감지, 서비스 모드 이동 감지, 고장코드 해석 |

### 3.2 데이터 유입 처리 파이프라인
1. **Tesla `fleet-telemetry` (Go)**: mTLS 종단 및 Protobuf 디코딩 후 **Redis Streams** (`stream:telemetry:raw`)로 JSON/MessagePack 메시지 발행.
2. **Telemetry Ingestion Worker (NestJS)**:
   - Consumer Group으로 스트림을 병렬 소비.
   - `Redis`의 차량 최신 상태 캐시(`vehicle:state:{vin}`)를 원자적으로 업데이트.
   - **세션 상태 머신(Drive / Charge / Park)** 전이 판단:
     - `Gear`가 `P → D/R` 전환 시 `drives` 세션 시작, `P`로 전환 후 2분 유지 시 세션 종료 및 전비/경로 확정.
     - `ChargeState`가 `Charging` 진입 시 `charges` 세션 시작, `Complete`/`Disconnected` 시 종료 후 **한국형 충전비 정산 워커** 트리거.
   - 배치 버퍼링(예: 1초 또는 200건 단위 `COPY`/Bulk Insert)으로 **TimescaleDB `telemetry_samples`**에 적재하여 DB I/O 부하 최소화.

---

## 4. BLE 다이렉트 제어 아키텍처 (0.5초 초고속 제어)

지하 주차장 등 셀룰러 음영 지역에서도 서버와 Fleet API를 거치지 않고 **스마트폰/워치 ↔ 차량 간 BLE 직접 통신**으로 트렁크, 프렁크, 도어, 충전구를 0.5초 내 제어한다.

### 4.1 프로토콜 스택
Tesla 차량은 BLE GATT Service (`00000211-b2d1-43f0-9b88-960cebf8b91e`)를 통해 **Tesla Vehicle Command Protocol (Protobuf)** 메시지를 주고받는다.
- **Tx Characteristic**: `00000212-b2d1-43f0-9b88-960cebf8b91e` (앱 → 차량 명령 쓰기)
- **Rx Characteristic**: `00000213-b2d1-43f0-9b88-960cebf8b91e` (차량 → 앱 응답 Notify)
- **암호화/인증**:
  - 앱 기기 내부의 **iOS Secure Enclave / Android Keystore**에 기기 전용 ECDSA P-256 키 페어를 생성.
  - 이 기기 공개 키를 차량에 BLE로 직접 페어링(또는 Virtual Key와 동일하게 카드키 태깅으로 등록).
  - BLE 연결 시 차량의 공개 키와 **ECDH 공유 비밀 키**를 생성하고, `SessionInfo` (epoch, counter, expires_at) 기반 **AES-128-GCM / HMAC-SHA256**으로 명령 프레임을 서명.

### 4.2 0.5초 응답을 위한 네이티브 최적화 전략
1. **VIN 기반 BLE Advertising Name 사전 계산**:
   - 테슬라 차량의 BLE 로컬 이름은 `S<SHA1(VIN) 앞 16자리 hex>C` 형식이다.
   - 스캔 시 전체 BLE 장치를 뒤지지 않고 해당 Local Name과 Service UUID로 필터링하여 탐색 시간을 100~200ms로 단축.
2. **세션 정보(SessionInfo) 로컬 캐싱**:
   - 직전에 교환한 차량 공개 키 및 `epoch` 정보를 로컬에 캐시하여, 다음 위젯 클릭 시 Handshake 왕복(RTT)을 생략하고 즉시 카운터를 증가시켜 명령 프레임 전송.
3. **홈 위젯 / 워치 실행 경로**:
   - **iOS**: WidgetKit `AppIntent` 실행 → 앱 프로세스 백그라운드 깨움 → Swift `CoreBluetooth` 매니저가 캐시된 `CBPeripheral` UUID로 직접 `retrievePeripherals` 호출(스캔 생략) → 명령 전송.
   - **Android**: Jetpack Glance `ActionCallback` → `ForegroundService`(단기 실행) → Kotlin `BluetoothGatt` 연결 → 명령 전송.
4. **자동 Fallback (BLE → Cloud)**:
   - BLE 연결/전송이 **2.5초 이내**에 실패하거나 차량이 블루투스 반경 밖(RSSI 없음)으로 판단되면, 사용자 설정에 따라 자동으로 Cloud Command Proxy API로 Fallback한다.

```mermaid
flowchart LR
    Trigger["위젯 / 워치 / 앱 버튼 탭\n(예: 프렁크 열기)"] --> CheckBLE{"BLE 활성화 &\n차량 근접?"}
    CheckBLE -->|"Yes"| DirectBLE["Native BLE Bridge\n(Protobuf + ECDH/AES-GCM)"]
    DirectBLE --> BLEWait{"2.5초 내 ACK?"}
    BLEWait -->|"Success (<0.5s)"| Done["완료 피드백 (햅틱/UI)"]
    BLEWait -->|"Timeout / 실패"| Fallback{"Cloud Fallback\n허용?"}
    CheckBLE -->|"No"| Fallback
    Fallback -->|"Yes"| CloudAPI["VoltFlow API →\nVehicle Command Proxy →\nTesla Fleet API"]
    CloudAPI --> Done
    Fallback -->|"No"| Fail["오프라인 실패 안내"]
```

---

## 5. 기술적 제약 사항 및 현실적 리스크 대응

기획서의 모든 기능이 실제 테슬라 차량 환경에서 안정적으로 동작하도록 다음 제약을 설계 단계부터 반영한다.

| 리스크 / 제약 사항 | 원인 및 현상 | VoltFlow 대응 설계 |
| :--- | :--- | :--- |
| **서비스 모드(Service Mode) 중 데이터 제약** | 차량이 공식 서비스센터에 입고되어 'Service Mode'에 진입하면 Tesla 순정 앱 원격 제어가 잠기며, 일부 펌웨어/상태에서는 Fleet API 접근이 제한되거나 Telemetry 전송이 중단될 수 있음. | 1) `ServiceMode` 시그널 전환 시점을 즉시 감지해 오너에게 알림.<br>2) 서비스 모드 중에도 Telemetry 스트림이 유지되는 동안 `Location` / `VehicleSpeed` / `Gear` 변화를 감지해 시운전 알림 발송.<br>3) 만약 서비스 모드 진입 직후 스트림이 끊기면 "서비스 모드 진입으로 원격 추적 일시 중단(종료 시 재개)" 상태를 투명하게 안내하고, 해제 직후 주행거리(`Odometer`) 증분을 비교해 시운전 거리를 리포트. |
| **구형 모델(레거시 S/X, Intel MCU) 지원 차이** | 2021년 이전 레거시 Model S/X는 BLE Phone Key 및 일부 Fleet Telemetry 시그널을 지원하지 않음. | 온보딩 시 차량 VIN/펌웨어/capabilities를 조회하여 `supports_ble`, `supports_telemetry` 플래그를 저장. 미지원 차량은 BLE 위젯 대신 Cloud 위젯을 기본 제공하고, 저빈도 폴링 모드로 우회. |
| **iOS 백그라운드 BLE 제약** | iOS는 백그라운드에서 Service UUID 없이 스캔하거나 장시간 연결 유지를 제한함. | `retrievePeripherals(withIdentifiers:)` 기반 직접 재연결 방식을 사용하고, 위젯 클릭 시 `AppIntent`의 짧은 실행 시간(최대 ~30초) 내에 연결→전송→해제를 완료하도록 설계. |
| **Tesla API 과금 변동 리스크** | Tesla Fleet API는 사용량(Signal/Command/Wake) 단가 정책이 변경될 수 있음. | 1) 14일 체험이 끝난 비구독 차량은 텔레메트리 설정을 지워 원가를 0원으로 만든다.<br>2) Pro는 한 달 조작 500번, 깨우기 40번, 시그널 12만 개로 제한하고, 시그널을 다 쓰면 가벼운 설정으로 바꾼다.<br>3) 서비스 전체 예산(`TESLA_MONTHLY_BUDGET_USD`)에 가까워지면 조작을 멈춘다. |
