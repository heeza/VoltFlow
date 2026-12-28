# 07. Tesla Fleet Telemetry 레퍼런스

VoltFlow가 사용하는 Tesla Fleet Telemetry의 **서버 설정(schema)**, **레코드 타입**, **가용 시그널**, **`fleet_telemetry_config` 페이로드**, **호환성 제약**, 그리고 **현재 저장소 대비 갭**을 정리한 레퍼런스다. 본 문서의 모든 upstream 사실은 출처 URL을 붙였으며, 확인하지 못한 항목은 `미검증`으로 표기했다.

## 0. 검증 범위와 방법

| 항목 | 값 |
| :--- | :--- |
| upstream 소스 | `teslamotors/fleet-telemetry` @ `012d543829d47f28ed1c3bedeef25bd2c1a3cd8d` (2026-11-30) |
| upstream URL base | `https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/` |
| proto 소스 | `protos/vehicle_data.proto`, `protos/vehicle_alert.proto`, `protos/vehicle_error.proto`, `protos/vehicle_connectivity.proto` (동일 커밋) |
| 확보 시각 | 2026-12-07 (KST) |
|Tesla 크리덴셜 / 차량 | 없음. Tesla API 호출·`scripts/tesla/*` 실행·컨테이너 기동 **없음** |

- `developer.tesla.com`는 Gatsby SPA이고, HTML의 `window.___chunkMapping`이 가리키는 컴포넌트 chunk(`/component---...-mdx-<hash>.js`)는 현재 **HTTP 307 → OAuth 로그인 리다이렉트**로 반환되어 본문을 직접 페치할 수 없다(2026-12-07 확인). 따라서 developer.tesla.com 계열 문장은 검색엔진이 색인한 본문 추출본(`검색추출` 표기)으로만 인용하고, 사실관계의 근거는 upstream 코드/README를 우선한다.
- 본 문서의 분류(§3.1 카테고리)는 문서 편의를 위한 묶음이며 upstream의 공식 카테고리 정의가 아니다. 시그널 **이름**만 upstream proto를 그대로 옮겼다.
- Tesla 크리덴셜이 없어 실제 응답 샘플은 없다. JSON 예시는 proto 정의와 upstream 직렬화 코드로 도출한 **예상 형태**다(`예상 형태` 표기).

---

## 1. 서버 설정 레퍼런스 (`fleet-telemetry` config.json)

스키마는 `config/config.go`의 `Config` 구조체다. JSON 디코딩은 `json.NewDecoder(...).Decode(&config)`이며 **미지의 키는 오류 없이 조용히 무시된다**([`config/config_initializer.go#L50-L68`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config_initializer.go#L50-L68)). 따라서 존재하지 않는 키를 넣어도 시작은 성공하지만 아무 효과가 없다.

### 1.1 최상위 필드

| 키 | 타입 | 의미 | 출처 |
| :--- | :--- | :--- | :--- |
| `host` | string | 바인드 주소 | [`config.go#L48-L50`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L48-L50) |
| `port` | int | mTLS 리스닝 포트(기본 443) | [`config.go#L52-L54`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L52-L54) |
| `status_port` | int | 상태 확인용 포트 | [`config.go#L56-L58`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L56-L58) |
| `tls` | object | 서버 mTLS 인증서 (→ §1.8) | [`config.go#L60-L62`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L60-L62) |
| `use_default_eng_ca` | bool | true면 내장 eng CA, 아니면 prod CA | [`config.go#L64-L66`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L64-L66) |
| `rate_limit` | object | (→ §1.6) | [`config.go#L58-L59`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L58-L59) |
| `reliable_ack_sources` | map[string]string | (→ §1.4) | [`config.go#L61-L62`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L61-L62) |
| `kafka` / `kinesis` / `pubsub` / `zmq` / `mqtt` | object | 각 디스패처 설정 | [`config.go#L68-L80`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L68-L80) |
| `redis` | object | Redis pub/sub 디스패처 (→ §1.2) | [`config.go#L82-L84`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L82-L84) |
| `namespace` | string | 토픽/채널 네임스페이스 접두사 | [`config.go#L86-L88`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L86-L88) |
| `monitoring` | object | (→ §1.7) | [`config.go#L85-L86`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bed8c1a3cd8d/config/config.go#L85-L86) |
| `logger` | object | `{"verbose": bool}`. `verbose`는 `V` 레코드 로그에 값 타입을 함께 찍는다 | [`datastore/simple/logger.go#L13-L17`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/simple/logger.go#L13-L17) |
| `log_level` | string | `trace`/`debug`/`info`/`warn`/`error` | [`config.go#L94-L96`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L94-L96) |
| `json_log_enable` | bool | JSON 로그 포맷 | [`config.go#L98-L100`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L98-L100) |
| `records` | map[string][]string | 레코드 타입 → 디스패처 목록 (→ §1.3) | [`config.go#L96-L98`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L96-L98) |
| `transmit_decoded_records` | bool | (→ §1.5) | [`config.go#L100-L102`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L100-L102) |
| `vins_signal_tracking_enabled` | []string | VIN 단위 신호 사용량 추적. **고유 VIN 최대 20개** | [`config.go#L103-L104`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L103-L104), [`config_initializer.go#L70-L75`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config_initializer.go#L70-L75) |
| `airbrake` | object | Airbrake 에러 수집(`host`,`project_key`,`environment`,`project_id`) | [`config.go#L106-L108`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L106-L108) |

### 1.2 Redis 디스패처 (`redis`)

구조체: [`config/config.go#L159-L179`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L159-L179), 구현: [`datastore/redis/redis.go`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go)

| 키 | 타입 | 의미 |
| :--- | :--- | :--- |
| `addrs` | []string | Redis 주소 1개 이상. 클러스터/센티널 지원. **빈 배열이면 기동 실패** |
| `username` / `password` | string | 인증. `password`는 환경변수 `REDIS_PASSWORD`가 있으면 그 값으로 덮어써진다 |
| `db` | int | 사용할 DB 번호 |
| `tls` | object | Redis 접속용 클라이언트 TLS (`ca_file`,`server_cert`,`server_key`) — §1.8의 서버 TLS와 의미가 다르다 |
| `override_tls_server_name` | bool | true면 `addrs[0]`의 호스트명을 SNI/검증용 서버명으로 강제 |
| `pool` | object | 커넥션 풀 (아래 표) |
| `publish_timeout` | duration | 1회 publish 타임아웃. 0이면 기본 5초 |
| `cluster_mode` | bool | true면 `go-redis` UniversalOptions의 `IsClusterMode` 활성화 |
| `publish_vin_topics` | bool | true면 VIN 채널에도 publish |
| `subscriber_set_prefix` | string | 비어 있지 않으면 VIN별 구독자 정렬집합을 조회 |

`pool` 하위 키: `pool_size`, `min_idle_conns`, `max_idle_conns`, `max_active_conns`, `read_timeout`, `write_timeout`, `pool_timeout`, `conn_max_idle_time`, `conn_max_lifetime`([`config.go#L181-L192`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L181-L192)). **README가 나열한 `pool` 키 3개만은 구버전 문서다**(README는 `pool_size`,`min_idle_conns`,`conn_max_lifetime`만 언급 — [`README.md#L76`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L76)).

**필수 조건 — `subscriber_set_prefix` 또는 `publish_vin_topics` 중 하나 이상 반드시 설정:**

```go
if !publishVINTopics && subscriberSetPrefix == "" {
    return nil, errors.New("redis requires publish_vin_topics or subscriber_set_prefix to be set, otherwise no records are published")
}
```
([`datastore/redis/redis.go#L60`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L60)). 이 에러는 `NewProducer`에서 그대로 전파되어 **서버가 기동 실패**한다([`config.go#L446-L459`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L446-L459)). README도 동일 조건을 서술한다([`README.md#L177`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L177)).

### 1.3 `records` 라우팅

- `records`는 `레코드타입 → 디스패처 이름 배열`이다. 처리되는 레코드 타입은 **4종**뿐이다: `V`(차량 데이터), `alerts`, `errors`, `connectivity`([`telemetry/record.go#L153-L197`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L153-L197)).
- 유효한 디스패처 이름: `pubsub`, `kafka`, `kinesis`, `logger`, `zmq`, `mqtt`, `redis`([`telemetry/producer.go#L13-L27`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/producer.go#L13-L27)).
- 디스패처 이름 검증은 **없다**. `records`에 모르는 디스패처 문자열이 들어가면 `producers[dispatchRule]`이 nil이 되고, 배열 길이가 0이 아니어서 에러 없이 통과한다([`config.go#L462-L475`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L462-L475)) → 첫 레코드 dispatch 시 nil 호출로 런타임 오류가 난다(코드 판독 결론).
- 레코드 타입 이름에 대한 검증도 없다. 차량이 보내는 토픽은 4종뿐이라 모르는 타입은 영원히 데이터가 오지 않는다.

### 1.4 `reliable_ack` vs `reliable_ack_sources`

- **`reliable_ack` (bool) 는 현재 upstream `Config`에 존재하지 않는다.** `Config` 구조체에는 `ReliableAckSources map[string]telemetry.Dispatcher \`json:"reliable_ack_sources,omitempty"\`` 만 있다([`config.go#L61-L62`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L61-L62)). `reliable_ack` 문자열은 upstream 저장소에서 다음 두 곳에만 남아 있다: upstream 자신의 예시 파일 [`examples/server_config.json#L7`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/examples/server_config.json#L7), 그리고 레거시 테스트 픽스처 [`config/test_configs_test.go#L177`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/test_configs_test.go#L177). **둘 다 no-op**이며, README의 `reliable_ack` 설명은 stale하다([`README.md#L39`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L39)).
- **`reliable_ack_sources`**: `레코드타입 → 디스패처` 1:1 매핑. 검증 규칙([`config.go#L492-L520`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L492-L520)):
  1. `connectivity`는 reliable ack 대상 불가 → `reliable ack not needed for txType: connectivity`.
  2. `logger`는 reliable ack 대상 불가 → `logger cannot be configured as reliable ack for record: ...`.
  3. 해당 레코드 타입이 `records`에 없으면 불가 → `... since no record mapping exists`.
  4. 그 레코드의 디스패처 목록에 해당 디스패처가 실제로 포함되어 있어야 함.
  5. 레코드타입당 reliable ack 디스패처는 1개만 허용.
- **동작**: reliable ack 로 지정된 디스패처가 publish에 성공하면 레코드를 `AckChan`으로 밀고([`datastore/redis/redis.go#L133-L138`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L133-L138)), 서버가 차량으로 `StreamAckMessage` 응답을 돌려준다([`server/streaming/server.go#L89-L103`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/server/streaming/server.go#L89-L103)). 미설정 시 차량은 레코드별 ack를 받지 못한다.
- upstream 샘플: [`test/integration/config.json#L8-L11`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/test/integration/config.json#L8-L11) (`{"V":"kafka","errors":"mqtt"}`).

### 1.5 `transmit_decoded_records`

- `false`(기본): `PayloadBytes`는 **프로토버프 바이너리**가 그대로 Redis/Kafka로 publish된다([`telemetry/record.go#L175-L187`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L175-L187)).
- `true`: `applyRecordTransforms`가 `PayloadBytes`를 protojson 직렬화 결과로 교체한다([`record.go#L203-L212`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L203-L212)). 직렬화 옵션은 `UseEnumNumbers: false`, `EmitUnpopulated: true`, `Indent: ""`([`record.go#L26-L29`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L26-L29)).
- 결과: enum은 **문자열 이름**(`"BatteryLevel"`, `"ShiftStateP"`), 필드명은 **camelCase**(`createdAt`, `isResend`, `locationValue`, `shiftStateValue`), 모든 필드가 항상 출력된다.
- 서버 전처리: `vin` 주입, `Location` 문자열(`"(37.4 N, 127.1 W)"` 형태) → `LocationValue` 구조체 변환, 과학적 표기 문자열 float 보정, 레거시 AEB enum 보정([`record.go#L175-L187`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L175-L187), [`record.go#L232-L272`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L232-L272)).

### 1.6 `rate_limit`

| 키 | 타입 | 의미 |
| :--- | :--- | :--- |
| `enabled` | bool | 소켓별 레이트리밋 활성화 |
| `message_limit` | int | 버스트 한도 |
| `message_interval_time` | int | 리필 간격(초) — **단, 아래 참조** |

구조체: [`config.go#L128-L141`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L128-L141), 적용: [`server/streaming/socket.go#L187-L228`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/server/streaming/socket.go#L187-L228).

- **upstream 구현 결함(코드 판독)**: 리미터는 `rate.New(MessageLimit, MessageIntervalTimeSecond)`로 만들어지는데(`socket.go#L190`), `MessageIntervalTimeSecond`는 JSON에서 채워지지 않는다(`message_interval_time`는 int 필드 `MessageInterval`로만 매핑된다, `config.go#L136-L140`). 프로덕션 config에서는 리필 속도가 0이 되어 사실상 **버스트 한도만 적용**된다. 테스트 코드에서만 duration 필드가 직접 설정된다([`server/streaming/server_test.go#L75`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/server/streaming/server_test.go#L75)).
- `enabled: true`면 한도 초과 메시지는 **드롭**된다(`continue`, `socket.go#L215-L218`). `false`(비활성)일 때의 기본 리미터는 `rate.New(100, 60s)`이고, 초과해도 로깅만 하고 **메시지는 계속 처리된다**(`socket.go#L192-L195`, `socket.go#L219-L228`).

### 1.7 `monitoring`

| 키 | 타입 | 의미 |
| :--- | :--- | :--- |
| `prometheus_metrics_port` | int | 0보다 크면 Prometheus 활성화 |
| `prometheus_metrics_host` | string | 바인드 주소(기본 `127.0.0.1`) |
| `statsd.host` | string | statsd `host:port` |
| `statsd.prefix` | string | metrics 접두사 |
| `statsd.flush_period` | int | flush 주기(ms) |
| `profiler_port` / `profiler_host` / `profiling_path` | int/string | Go execution profiler |

출처: [`metrics/metrics.go#L17-L51`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/metrics/metrics.go#L17-L51). Prometheus가 statsd보다 우선하고, 둘 다 없으면 noop 컬렉터가 쓰인다([`metrics/metrics.go#L63-L80`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/metrics/metrics.go#L63-L80)). README 예시의 `statsd.sample_rate` 키는 구조체에 **존재하지 않는다**(stale).

### 1.8 `tls`

동일한 `TLS` 구조체가 두 곳에서 재사용된다: [`config.go#L255-L259`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L255-L259)

| 키 | 타입 | 서버 TLS(`tls`) | Redis 클라이언트 TLS(`redis.tls`) |
| :--- | :--- | :--- | :--- |
| `ca_file` | string | Tesla CA 풀에 **추가**되는 사용자 CA | 서버 검증용 루트 CA |
| `server_cert` | string | 서버 인증서 경로 | mTLS 클라이언트 인증서 경로 |
| `server_key` | string | 서버 개인키 경로 | mTLS 클라이언트 개인키 경로 |

- 서버 TLS는 **필수**: `tls`가 없으면 `tls config is empty - telemetry server is mTLS only` 에러로 기동 실패한다([`config.go#L268-L272`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L268-L272)).
- 서버는 `ClientCAs`에 내장 prod CA(또는 `use_default_eng_ca: true`면 eng CA)를 넣고 `ca_file`이 있으면 추가하고, `ClientAuth: tls.RequireAndVerifyClientCert`로 **쌍방향 인증을 강제**한다([`config.go#L274-L320`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L274-L320)). 즉 `ca_file`은 "우리 CA를 쓴다"가 아니라 "추가 신뢰 CA를 넣는다"다.
- Redis 쪽 TLS는 클라이언트 설정이며 `ca_file`이 없으면 시스템 루트 CA를 쓴다([`config.go#L261-L293`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L261-L293)).

---

## 2. 레코드 타입과 페이로드

차량은 txType(= 토픽 이름)으로 레코드를 구분하고, 서버는 txType별로 proto를 해석한다([`telemetry/record.go#L153-L197`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L153-L197)).

### 2.1 `V` (차량 데이터)

- proto: `telemetry.vehicle_data.Payload` = `repeated Datum data = 1; google.protobuf.Timestamp created_at = 2; string vin = 3; bool is_resend = 4;` / `Datum { Field key = 1; Value value = 2; }` / `Value`는 `oneof value`로 47개 타입 가진다([`protos/vehicle_data.proto#L761-L835`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L761-L835)).
- 서버는 `vin`을 기록에 강제로 주입하고, `Location` 문자열을 구조체로 변환하며, 과학적 표기 문자열을 보정한다.
- `is_resend`은 차량이 재전송한 레코드임을 나타낸다.

### 2.2 `alerts`

- proto: `VehicleAlerts { repeated VehicleAlert alerts = 1; Timestamp created_at = 2; string vin = 3; }`, `VehicleAlert { string name = 1; repeated Audience audiences = 2; Timestamp started_at = 3; Timestamp ended_at = 4; }`, `Audience = Unknown|Customer|Service|ServiceFix`([`protos/vehicle_alert.proto`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_alert.proto)). `ended_at`이 nil이면 활성 알림이다.
- 서버는 `started_at`/`ended_at`의 밀리초 단위 이상 타임스탬프를 정규화한다([`telemetry/record.go#L274-L283`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L274-L283)).

### 2.3 `errors`

- proto: `VehicleErrors { repeated VehicleError errors = 1; Timestamp created_at = 2; string vin = 3; }`, `VehicleError { Timestamp created_at = 1; string name = 2; map<string,string> tags = 3; string body = 4; }`([`protos/vehicle_error.proto`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_error.proto)).

### 2.4 `connectivity`

- proto: `VehicleConnectivity { string vin = 1; string connection_id = 2; ConnectivityEvent status = 3; Timestamp created_at = 4; string network_interface = 5; }`, `ConnectivityEvent = UNKNOWN|CONNECTED|DISCONNECTED`([`protos/vehicle_connectivity.proto`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_connectivity.proto)). 차량 온라인 상태의 대리 지표로 쓴다([`README.md#L186-L196`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L186-L196)).

### 2.5 `transmit_decoded_records: true`일 때 JSON 형태 (예상 형태)

protojson 옵션(`EmitUnpopulated`, enum=이름)에 따른 예상 형태다. 실제 페이로드는 차량에 연결해서만 확인할 수 있다(`예상 형태`).

```json
{
  "data": [
    { "key": "BatteryLevel", "value": { "doubleValue": 72 } },
    { "key": "Gear",        "value": { "shiftStateValue": "ShiftStateP" } },
    { "key": "Location",    "value": { "locationValue": { "latitude": 37.4, "longitude": 127.1 } } }
  ],
  "createdAt": "2026-12-07T09:00:00Z",
  "vin": "5YJ3E1EA7HF000000",
  "isResend": false
}
```

`alerts`/`errors`/`connectivity`도 동일 규칙((protojson of 해당 message))으로 직렬화된다.

### 2.6 Redis 채널 네이밍

| 대상 | 채널/키 이름 | 출처 |
| :--- | :--- | :--- |
| 토픽 기본 이름 | `<namespace>_<recordType>` (예: `voltflow_V`, `voltflow_alerts`) | [`telemetry/producer.go#L29-L32`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/producer.go#L29-L32) |
| VIN 채널 (`publish_vin_topics: true`) | `<namespace>_<recordType>_{<VIN>}` — **중괄호가 리터럴로 포함**된다 | [`datastore/redis/redis.go#L174-L176`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L174-L176) |
| 구독자 정렬집합 키 (`subscriber_set_prefix` 설정 시) | `<subscriber_set_prefix>_<namespace>_<recordType>_{<VIN>}` | [`datastore/redis/redis.go#L162-L163`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L162-L163) |

- 정렬집합의 **score는 구독자 리스 만료 epoch 초**이고, publish 직전에 score < 현재 시각인 항목이 제거(`ZRemRangeByScore`)된 뒤 살아남은 멤버 채널로 payload가 publish된다([`redis.go#L165-L172`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L165-L172), [`redis.go#L104-L118`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L104-L118)). 즉 `subscriber_set_prefix` 방식은 **구독자별 채널 이름을 앱이 직접 등록**해야 동작한다.
- `publish_vin_topics`와 `subscriber_set_prefix`가 **둘 다** 설정되면 멤버 채널과 VIN 채널 **양쪽에** publish된다([`redis.go#L141-L159`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L141-L159)).
- **중요**: upstream Redis 디스패처는 **Pub/Sub 전용**이다. Redis Stream(`XADD`)에 쓰는 코드는 upstream에 없다(전체 저장소 `XADD` 참조 없음 — `datastore/redis/redis.go`의 publish는 `client.Publish`뿐, [`redis.go#L110`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L110)). VoltFlow의 Stream은 **자체 브리지**다(§6).

---

## 3. 사용 가능한 시그널

### 3.1 `vehicle_data.proto`의 `Field` enum (281개, 0..280)

출처: [`protos/vehicle_data.proto#L9-L290`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L9-L290). 아래 카테고리 묶음은 문서 편의상 구분이다.

**배터리·전원(23)**: `DriveRail`, `BmsFullchargecomplete`, `PackVoltage`, `PackCurrent`, `Soc`, `BatteryLevel`, `ChargeLimitSoc`, `RatedRange`, `EstBatteryRange`, `IdealBatteryRange`, `EnergyRemaining`, `DCDCEnable`, `NominalFullPackEnergyKwh`, `BrickSocMinPercent`, `LifetimeEnergyUsed`, `LifetimeEnergyUsedDrive`, `LifetimeEnergyGainedRegen`, `LifetimeDcChargeEnergyKwh`, `LifetimeEnergyChargedKwh`, `IsolationResistance`, `BMSState`, `Hvil`, `GradeEstimatePercent`

**충전·충전기(40)**: `ChargeState`, `DetailedChargeState`, `ACChargingPower`, `DCChargingPower`, `ACChargingEnergyIn`, `DCChargingEnergyIn`, `ChargeAmps`, `ChargeCurrentRequest`, `ChargeCurrentRequestMax`, `ChargeEnableRequest`, `ChargerPhases`, `ChargerVoltage`, `ChargingCableType`, `FastChargerPresent`, `FastChargerType`, `ChargePortColdWeatherMode`, `BatteryHeaterOn`, `NotEnoughPowerToHeat`, `TimeToFullCharge`, `ScheduledChargingStartTime`, `ScheduledChargingPending`, `ScheduledDepartureTime`, `PreconditioningEnabled`, `ScheduledChargingMode`, `SuperchargerSessionTripPlanner`, `EstimatedHoursToChargeTermination`, `ExpectedEnergyPercentAtTripArrival`, `ChargePort`, `ChargePortLatch`, `ChargePortDoorOpen`, `ChargeRateMilePerHour`, `PowershareHoursLeft`, `PowershareInstantaneousPowerKW`, `PowershareStatus`, `PowershareStopReason`, `PowershareType`, `PowerTransferStatus`, `AccessoryRail`, `AutomaticEmergencyBrakingState`, `AutomaticEmergencyBrakingOff`

**주행·동력계(44)**: `VehicleSpeed`, `Odometer`, `Gear`, `PedalPosition`, `BrakePedal`, `BrakePedalPos`, `CruiseSetSpeed`, `CruiseFollowDistance`, `LateralAcceleration`, `LongitudinalAcceleration`, `DiStateR`, `DiStateF`, `DiStateREL`, `DiStateRER`, `DiTorquemotor`, `DiAxleSpeedR`, `DiAxleSpeedF`, `DiAxleSpeedREL`, `DiAxleSpeedRER`, `DiStatorTempR`, `DiStatorTempF`, `DiStatorTempREL`, `DiStatorTempRER`, `DiHeatsinkTR`, `DiHeatsinkTF`, `DiHeatsinkTREL`, `DiHeatsinkTRER`, `DiMotorCurrentR`, `DiMotorCurrentF`, `DiMotorCurrentREL`, `DiMotorCurrentRER`, `DiVBatR`, `DiVBatF`, `DiVBatREL`, `DiVBatRER`, `DiSlaveTorqueCmd`, `DiTorqueActualR`, `DiTorqueActualF`, `DiTorqueActualREL`, `DiTorqueActualRER`, `DiInverterTR`, `DiInverterTF`, `DiInverterTREL`, `DiInverterTRER`

**위치·내비게이션(16)**: `Location`, `GpsState`, `GpsHeading`, `GpsAccuracyMeters`, `OriginLocation`, `DestinationLocation`, `DestinationName`, `RouteLastUpdated`, `RouteLine`, `MilesToArrival`, `MinutesToArrival`, `RouteTrafficMinutesDelay`, `LocatedAtHome`, `LocatedAtWork`, `LocatedAtFavorite`, `MaxSpeedToReachDestinationMph`

**공조·실내(34)**: `InsideTemp`, `OutsideTemp`, `HvacPower`, `HvacACEnabled`, `HvacAutoMode`, `HvacFanSpeed`, `HvacFanStatus`, `HvacLeftTemperatureRequest`, `HvacRightTemperatureRequest`, `HvacSteeringWheelHeatAuto`, `HvacSteeringWheelHeatLevel`, `DefrostMode`, `DefrostForPreconditioning`, `CabinOverheatProtectionMode`, `CabinOverheatProtectionTemperatureLimit`, `ClimateKeeperMode`, `SeatHeaterLeft`, `SeatHeaterRight`, `SeatHeaterRearLeft`, `SeatHeaterRearRight`, `SeatHeaterRearCenter`, `SeatVentEnabled`, `AutoSeatClimateLeft`, `AutoSeatClimateRight`, `ClimateSeatCoolingFrontLeft`, `ClimateSeatCoolingFrontRight`, `RearSeatHeaters`, `RearDisplayHvacEnabled`, `WiperHeatEnabled`, `TonneauOpenPercent`, `TonneauPosition`, `TonneauTentMode`, `SunroofInstalled`

**미디어·조명(14)**: `MediaPlaybackStatus`, `MediaPlaybackSource`, `MediaAudioVolume`, `MediaNowPlayingDuration`, `MediaNowPlayingElapsed`, `MediaNowPlayingArtist`, `MediaNowPlayingTitle`, `MediaNowPlayingAlbum`, `MediaNowPlayingStation`, `MediaAudioVolumeIncrement`, `MediaAudioVolumeMax`, `LightsHazardsActive`, `LightsTurnSignal`, `LightsHighBeams`

**보안·차량상태(43)**: `Locked`, `SentryMode`, `DoorState`, `ServiceMode`, `SpeedLimitMode`, `CurrentLimitMph`, `SpeedLimitWarning`, `ValetModeEnabled`, `GuestModeEnabled`, `PinToDriveEnabled`, `GuestModeMobileAccessState`, `TpmsPressureFl`, `TpmsPressureFr`, `TpmsPressureRl`, `TpmsPressureRr`, `TpmsLastSeenPressureTimeFl`, `TpmsLastSeenPressureTimeFr`, `TpmsLastSeenPressureTimeRl`, `TpmsLastSeenPressureTimeRr`, `TpmsHardWarnings`, `TpmsSoftWarnings`, `AutomaticBlindSpotCamera`, `BlindSpotCollisionWarningChime`, `LaneDepartureAvoidance`, `EmergencyLaneDepartureAvoidance`, `ForwardCollisionWarning`, `FdWindow`, `FpWindow`, `RdWindow`, `RpWindow`, `DriverSeatBelt`, `PassengerSeatBelt`, `DriverSeatOccupied`, `HomelinkDeviceCount`, `HomelinkNearby`, `OffroadLightbarPresent`, `Cabin12vPortKeepOn`, `Cabin48vPortKeepOn`, `RollingResistanceCoefficient`, `SemiCruiseSpeedLimitMph`, `SemiCruiseActive`, `SelfDrivingSoftwareVersion`, `SelfDrivingMilesSinceReset`

**차량 구성·설정·SW(67)**: `VehicleName`, `Trim`, `ExteriorColor`, `RoofColor`, `CarType`, `WheelType`, `EfficiencyPackage`, `EuropeVehicle`, `RightHandDrive`, `SettingDistanceUnit`, `SettingTemperatureUnit`, `Setting24HourTime`, `SettingTirePressureUnit`, `SettingChargeUnit`, `Version`, `SoftwareUpdateDownloadPercentComplete`, `SoftwareUpdateExpectedDurationMinutes`, `SoftwareUpdateInstallationPercentComplete`, `SoftwareUpdateScheduledStartTime`, `SoftwareUpdateVersion`, `SoftwareUpdateAvailable`, `SoftwareUpdateInProgress`, `MilesSinceReset`, `PairedPhoneKeyAndKeyFobQty`, `SemiVehicleMassKg`, `SemiTrailerLatched`, `SemitruckPassengerSeatFoldPosition`, `SemitruckTractorParkBrakeStatus`, `SemitruckTrailerParkBrakeStatus`, `SemitruckTpmsPressureRe1L0`, `SemitruckTpmsPressureRe1L1`, `SemitruckTpmsPressureRe1R0`, `SemitruckTpmsPressureRe1R1`, `SemitruckTpmsPressureRe2L0`, `SemitruckTpmsPressureRe2L1`, `SemitruckTpmsPressureRe2R0`, `SemitruckTpmsPressureRe2R1`, `CenterDisplay`, `RearDefrostEnabled`, `RemoteStartActive`, `RemoteStartEnabled`, `Experimental_1`~`Experimental_15`, `Deprecated_1`~`Deprecated_3`, `Unknown`

**기타**: `NumBrickVoltageMax`, `BrickVoltageMax`, `NumBrickVoltageMin`, `BrickVoltageMin`, `NumModuleTempMax`, `ModuleTempMax`, `NumModuleTempMin`, `ModuleTempMin`

> `Doors`, `Time`, `TireLocation`, `LocationValue`는 `Field` 값이 아니라 **메시지**다([`protos/vehicle_data.proto#L356-L360`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L356-L360), [`#L482-L492`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L482-L492), [`#L738-L760`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L738-L760)). 따라서 `fields` 키로 구독할 수 없다.

### 3.2 VoltFlow가 구독하는 시그널 (31개)

출처: `apps/backend/src/modules/tesla/fleet/fleet-telemetry-config.ts:20-52`

| 카테고리 | VoltFlow 구독 필드 | 펌웨어 최소 요건(proto 주석 기준) |
| :--- | :--- | :--- |
| 배터리/충전 | `BatteryLevel`, `Soc`, `EstBatteryRange`, `IdealBatteryRange`, `RatedRange`, `ChargeState`, `ACChargingPower`, `DCChargingPower`, `ACChargingEnergyIn`, `DCChargingEnergyIn`, `ChargeLimitSoc`, `ChargePortDoorOpen`, `ChargerVoltage` | 기본(2023.20.6+) / `ChargePortDoorOpen`=183 → **2024.44.25+**, `ChargerVoltage`=184 → **2024.44.32+**, `DetailedChargeState`=179 → **2024.38+** |
| 주행/위치 | `Location`, `VehicleSpeed`, `Gear`, `Odometer` | 기본 |
| 내비 목적지 | `DestinationLocation`, `DestinationName` (보험료 지킴이의 길 안내를 켠 차만) | 기본 |
| 공조/기온 | `InsideTemp`, `OutsideTemp`, `HvacPower`, `SeatHeaterLeft`, `DefrostMode` | `HvacPower`=201, `DefrostMode`=188 → **2024.44.25+** |
| 보안/상태 | `Locked`, `SentryMode`, `DoorState`, `ServiceMode`, `TpmsPressureFl/Fr/Rl/Rr` | 기본 |

펌웨어 요건 근거: [`protos/vehicle_data.proto#L175-L228`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L175-L228).

**VoltFlow가 구독하지 않는 시그널**: 위 281개 중 나머지 전부. 특히 미구독이지만 활용 가치가 있는 것: `EnergyRemaining`, `ChargeAmps`, `ChargeCurrentRequest`, `ChargeCurrentRequestMax`, `TimeToFullCharge`, `FastChargerPresent`, `ChargePort`, `ChargePortLatch`, `VehicleName`, `TpmsLastSeenPressureTime*`, `TpmsHardWarnings`, `TpmsSoftWarnings`, `VehicleSpeed` 외 주행계, `DriverSeatBelt`, `DriverSeatOccupied`, `BMSState`, `Hvil`, `IsolationResistance`, `SoftwareUpdate*`, `SettingDistanceUnit`/`SettingTemperatureUnit`(차량 거리·온도 단위 직접 판독 가능), `MilesSinceReset`, `LifetimeEnergyUsed`.

### 3.3 `VehicleAlerts` 는 시그널이 아니다

- `VehicleAlerts`는 `vehicle_data.proto`의 `Field` enum에 **존재하지 않는다**. `Field`는 `Unknown`(=0) ~ `SemiCruiseActive`(=280) 281개 값이며 `VehicleAlerts`/`VehicleErrors`/`VehicleConnectivity`는 포함되지 않는다([`protos/vehicle_data.proto#L9-L290`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L9-L290)).
- `VehicleAlerts`는 **별도 proto 파일의 메시지**이자 **별도 레코드 타입(`alerts`)** 이다([`protos/vehicle_alert.proto`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_alert.proto)).
- 따라서 `fleet_telemetry_config`의 `fields`에 `VehicleAlerts`를 넣을 수 없다. 알림은 **차량 측 config의 `alert_types`** 로 필터링되고(`customer`/`service`/`service-fix` audience — developer.tesla.com `검색추출`), 서버 측에서는 `records.alerts`로 받아 `alerts` 레코드 타입으로 수신한다.
- 같은 이유로 `ChargerPower`, `ChargerActualCurrent` 또한 `Field` enum에 **없다**(대체는 `ACChargingPower`/`DCChargingPower`/`ChargerVoltage`/`ChargeAmps`/`ChargeCurrentRequest`).

---

## 4. `fleet_telemetry_config` 페이로드

### 4.1 호출 경로

1. 앱/서버 → **vehicle-command proxy**: `POST /api/1/vehicles/fleet_telemetry_config`, body = `{"vins":[...], "config":{...}}`.
2. proxy는 `config`를 JWT claim으로 서명(`aud`/`iss`는 덮어씀)하고, `{"vins":[...], "token":"<jwt>"}`로 변환해 Tesla의 `POST /api/1/vehicles/fleet_telemetry_config_jws`로 전달한다([`teslamotors/vehicle-command` `pkg/proxy/proxy.go#L399-L470`](https://github.com/teslamotors/vehicle-command/blob/main/pkg/proxy/proxy.go#L399-L470)).
3. 차량은 설정된 서버로 mTLS WebSocket을 열어 스트리밍을 시작한다.
4. 확인: `GET /api/1/vehicles/{vin}/fleet_telemetry_config` → `{"synced": true, "config": {...}, "update_available": false}` 형태(developer.tesla.com `검색추출` + third-party API 미러). upstream README도 "`synced`가 true가 될 때까지 기다린다"를 절차 12번으로 명시한다([`README.md#L60`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L60)).

### 4.2 VoltFlow가 만드는 요청 본문

`apps/backend/src/modules/tesla/fleet/fleet-api.client.ts:46-50`:

```json
{
  "vins": ["<VIN>"],
  "config": {
    "hostname": "telemetry.voltflow.co.kr",
    "port": 443,
    "ca": "<PEM 전체 체인>",
    "fields": { "<FieldName>": { "interval_seconds": 30, "minimum_delta": 0.5 } }
  }
}
```

- `hostname`/`port`/`ca` 의미: upstream이 배포 전 검증 스크립트 `tools/check_server_cert.sh`에 요구하는 `validate_server.json`과 동일하다 — `hostname`(서버 호스트), `port`(기본 443), `ca`(서버 TLS 인증서를 만든 **전체 인증서 체인**)([`README.md#L36-L44`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L36-L44)). 스크립트는 `ca` 값을 **그대로 PEM 파일로 덮어써** `openssl verify -CAfile`을 수행하므로 **base64가 아니라 PEM 텍스트**여야 한다([`tools/check_server_cert.sh#L30-L48`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/tools/check_server_cert.sh#L30-L48)). `ca`의 base64 인코딩 여부는 Tesla 측 스펙에서 `미검증`(upstream 도구는 PEM 기대).
- `fields` 키는 `vehicle_data.proto`의 `Field` **이름**과 정확히 일치해야 한다.
- `exp`(config 만료 epoch)와 `alert_types`(알림 audience 목록)는 **차량 측 config** 개념이며 upstream **서버** config에는 존재하지 않는다(저장소 전체에 `alert_types`/`"exp"` 키 없음). VoltFlow는 `alert_types`만 보낸다(`exp`는 미전송, §6).

### 4.3 `interval_seconds` / `minimum_delta` 의미

- upstream README: "By configuring `fleet_telemetry_config`, individual owners and fleet operators can control the selected fields and minimum intervals for data transmission. **All signals are transmitted on change, but not more frequently than the configured interval.**"([`README.md#L12`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L12))
- developer.tesla.com overview(`검색추출`): "Each field's value is only sent to the event collector once two conditions are met: `interval_seconds` has elapsed since the field was last emitted **and** the field's value has changed." → **변화 감지 AND 최소 주기**의 AND 조건.
- `minimum_delta`: 같은 문서(`검색추출`)는 "Location fields now support `minimum_delta`. Changes in distance are measured in **meters**."라고 기술한다. 즉 `minimum_delta`의 **단위는 필드 종류별로 달라질 수 있으며**, `Location`은 미터다. `Location` 이외 필드에 `minimum_delta`를 쓸 수 있는지와 각 필드의 단위 정의는 **`미검증`**(Tesla developer 문서의 Available Data 표를 직접 확인 필요).
- 따라서 VoltFlow의 `minimum_delta` 값(예: `BatteryLevel: 0.5`, `Odometer: 0.1`, `TpmsPressure*: 0.1`)은 **단위 미정의 상태**다. `Odometer`는 마일, `TpmsPressure`는 psi인 반면 `Location`은 미터라 값의 의미가 필드마다 다르다.

### 4.4 `synced`

- `synced`는 **차량이 서버 설정 수신·적용을 완료했는지**를 나타내는 응답 전용 플래그다. 설정 생성 요청 본문에는 포함하지 않는다.
- upstream README 절차: config 설정 후 "`synced`가 true가 될 때까지" 대기([`README.md#L60`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L60)). `synced`가 false인 동안 차량은 스트리밍하지 않는다.
- VoltFlow의 `FleetTelemetryClient.configure()`은 2xx 여부만 판정하고 `synced`를 조회·재시도하지 않는다(`apps/backend/src/modules/tesla/fleet/fleet-api.client.ts:58-79`).

---

## 5. 호환성 및 제약

| 항목 | 내용 | 출처 |
| :--- | :--- | :--- |
| 최소 펌웨어 | **2023.20.6 이상**. 그보다 오래된 일부 Model S/X는 미지원 | [`README.md#L157-L159`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L157-L159) |
| 필드별 펌웨어 | proto 주석에 필드 단위 최소 펌웨어가 명시(§3.2 표). 예: `DetailedChargeState` 2024.38, `ChargePortDoorOpen`/`DefrostMode`/`HvacPower` 2024.44.25, `ChargerVoltage` 2024.44.32, `Route*` 2024.26, 미디어·조명 2025.2.6, `GpsAccuracyMeters` 등 2026.32 | [`protos/vehicle_data.proto#L175-L290`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L175-L290) |
| 인바운드 페이로드 크기 | 1,000,000 바이트 초과 시 `ErrMessageTooBig` | [`telemetry/record.go#L21-L22`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L21-L22) |
| 레코드 타입 | 4종(`V`,`alerts`,`errors`,`connectivity`)만 처리 | [`telemetry/record.go#L153-L197`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L153-L197) |
| Redis | `subscriber_set_prefix` 또는 `publish_vin_topics` 중 하나 필수(둘 다 없으면 기동 실패) | [`datastore/redis/redis.go#L60`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L60) |
| 신호 추적 | `vins_signal_tracking_enabled`는 고유 VIN 20개까지 | [`config/config_initializer.go#L17`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config_initializer.go#L17) |
| mTLS | 서버 TLS 설정 필수, 클라이언트 인증서 검증 강제 | [`config/config.go#L268-L320`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L268-L320) |
| 레코드 전달 방식 | upstream Redis 디스패처는 Pub/Sub 전용(Stream 미지원) | [`datastore/redis/redis.go#L104-L118`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L104-L118) |
| 차량이 항상 443으로 접속한다는 서술 | third-party 문서 주장이며 upstream README/코드 근거 없음 → `미검증` | — |
| 신호당 과금 단가 | upstream은 신호 추적 지표로 "대략적인 과금량 추정"에 쓸 수 있다고만 함. 단가표는 `미검증` | [`README.md#L198`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L198) |

---

## 6. VoltFlow 갭 분석

### 6.1 `infra/fleet-telemetry/config.example.json` 대비 upstream

| # | 위치 | 문제 | 근거 |
| :--- | :--- | :--- | :--- |
| G1 | `infra/fleet-telemetry/config.example.json:7` | `"reliable_ack": true` 는 upstream `Config`에 **없는 키**다. 미지의 JSON 키는 조용히 무시되므로 **무효(no-op)**이며, reliable ack가 전혀 동작하지 않는다. 정식 키는 `reliable_ack_sources`(예: `{"V":"redis"}`)이고, 레코드별 1개·`connectivity`/`logger` 불가·`records`에 존재하는 디스패처여야 한다 | [`config/config.go#L61-L62`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L61-L62), [`#L492-L520`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L492-L520), [`config/config_initializer.go#L50-L68`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config_initializer.go#L50-L68) |
| G2 | `infra/fleet-telemetry/config.example.json:9-14` | `records`에 `alerts`/`errors`/`connectivity`를 등록한다. `alerts`는 **소비된다**(파서 `alerts-record.mapper.ts`, `alert_events` upsert, 브리지 기본 패턴 `<ns>_*`). `errors`/`connectivity`는 여전히 **조용히 폐기**된다 — 브리지가 `V`/`alerts` 레코드 타입만 통과시킨다(`telemetry-stream.ts`의 `fleetTelemetryChannelRecordType`) | [`telemetry/record.go#L153-L197`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/telemetry/record.go#L153-L197) |
| G3 | `infra/fleet-telemetry/config.example.json:18` | `publish_vin_topics: true` + `subscriber_set_prefix` 없음 → 기동 조건은 만족. 다만 upstream VIN 채널은 `voltflow_V_{VIN}` 형태로 **중괄호가 리터럴**이고(`datastore/redis/redis.go#L174-L176`), 저장소 패턴 `voltflow_V_*`/prefix 판정은 이에 우연히 맞는다. `subscriber_set_prefix`를 쓰려면 앱이 `<prefix>_voltflow_V_{VIN}` 정렬집합에 리스 만료 score로 멤버 채널을 등록해야 하는데 그 코드가 없다 | [`datastore/redis/redis.go#L162-L176`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L162-L176) |
| G4 | `infra/fleet-telemetry/config.example.json:20-23` | 서버 `tls`에 `ca_file`이 없다 → upstream은 내장 prod CA만 신뢰한다(`use_default_eng_ca`가 false). 자체 CA를 쓰는 사내 인증서 체인이면 `ca_file`이 필요하다. `ca_file`은 "대체 CA"가 아니라 "추가 신뢰 CA"이므로 prod CA 대체가 아님 | [`config/config.go#L274-L320`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/config/config.go#L274-L320) |
| G5 | `infra/fleet-telemetry/config.example.json` 전체 | `rate_limit`, `monitoring`, `status_port`, `logger`, `vins_signal_tracking_enabled` 없음. 필수는 아니지만 `redis_err`/`redis_publish_total`/`redis_reliable_ack_total` 메트릭을 잃어 간헐적 publish 실패를 감지할 수 없다 | [`datastore/redis/redis.go#L180-L215`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L180-L215), [`metrics/metrics.go#L17-L51`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/metrics/metrics.go#L17-L51) |
| G6 | `infra/docker-compose.yml:46` vs `infra/fleet-telemetry/config.example.json:3` | compose는 `4443:443`으로 호스트 443을 노출하고 서버는 `port 443`으로 컨테이너에서 listen한다. 차량은 **공개 443**으로 접속해야 하므로 실제 배포에는 LB/ingress가 필요하고, 현재 compose 설정은 차량 직접 접속용이 아니다 | [`README.md#L46-L49`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L46-L49) |

### 6.2 구독 목록 · 매퍼 · SQL 대비 upstream

> 2026-12-25에 구독 목록을 줄였다(G7, G8은 해결). 지금 목록은 `fleet-telemetry-config.ts`의 `VOLTFLOW_TELEMETRY_FIELDS`와 `LIGHT_TELEMETRY_FIELDS`를 본다.

| # | 위치 | 문제 | 근거 |
| :--- | :--- | :--- | :--- |
| G7 | `apps/backend/src/modules/tesla/fleet/fleet-telemetry-config.ts:30` | `ChargerVoltage` 를 구독하지만 **매퍼가 읽지 않는다**(`telemetry-record.mapper.ts`에 `ChargerVoltage` 문자열 0건). 신호 비용만 늘고 버려진다. 매핑하거나 구독에서 제거해야 한다 | [`protos/vehicle_data.proto#L184`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L184) |
| G8 | `apps/backend/src/modules/tesla/telemetry/telemetry-record.mapper.ts:54` | `FastChargerPresent` 를 읽는데 **구독 목록에 없다**(`fleet-telemetry-config.ts:20-52`). 따라서 `dcCharging` 판정의 이 조건은 항상 false이며, DC 충전 판정은 전력/에너지 값에만 의존한다 | [`protos/vehicle_data.proto#L39`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L39) |
| G9 | `apps/backend/src/modules/tesla/telemetry/telemetry-record.mapper.ts:136-157` | `unwrapValue` 우선 목록에 proto oneof 이름인 `doorValue`/`hvacPowerValue`/`defrostModeValue`/`tireLocationValue` 등이 없다. `DoorState`는 `Doors` 메시지가 통째로 `raw_extra.door_state`에 map으로 들어가고, `HvacPower`/`DefrostMode`는 enum 문자열이 그대로 저장된다. `docs/03-database-schema.md:114` 의 "TPMS, 좌석 열선, 기타 확장 필드" 기대와 타입이 어긋난다 | [`protos/vehicle_data.proto#L761-L822`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/protos/vehicle_data.proto#L761-L822) |
| G10 | `apps/backend/src/modules/tesla/fleet/fleet-telemetry-config.ts` | 차량 측 config에 `alert_types`(`customer`/`service`/`service-fix`)는 이제 포함된다. `exp`(config 만료 epoch)는 여전히 없다. 수신된 알림은 `alert_events`에 `alert_type = 'VEHICLE_ALERT_CODE'`로 저장되며, 이름별 심각도·한국어 조치 가이드는 `vehicle_alert_dictionary`(docs/04 §2.5.3)가 없어서 아직 `WARNING` 고정이다 | developer.tesla.com `검색추출`(`available-data`: "Vehicles only stream alerts matching `alert_types` in the Fleet Telemetry configuration"), developer.tesla.cn 동일 문장, Tessie `GET telemetry config` 응답 예시 `"alert_types": ["service"]` |
| G11 | `apps/backend/src/modules/tesla/fleet/fleet-telemetry-config.ts:37,44,45,46,47` | `Gear`/`Locked`/`SentryMode`/`DoorState`/`ServiceMode` 의 `interval_seconds: 1` 은 "변화 시에만, 최소 1초 간격"으로 해석된다. 1초 간격은 실질적으로 상시 전송에 가까워 신호 사용량(과금) 대비 이득이 작다. 최소 주기를 제품 요구에 맞춰 재검토할 것 | [`README.md#L12`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/README.md#L12) |
| G12 | `apps/backend/src/modules/tesla/fleet/fleet-telemetry-config.ts:21-25,28-32` | `minimum_delta` 는 upstream 문서상 **Location 전용(미터 단위)**으로 기술된다. VoltFlow는 `BatteryLevel`(0.5), `Odometer`(0.1), `TpmsPressure*`(0.1) 등 단위가 다른 필드에 적용하고 있어 임계값 의미가 불명확하다. 필드별 최소 변화량 지원 여부와 단위는 `미검증` | developer.tesla.com `검색추출`(overview) |
| G13 | `apps/backend/src/modules/tesla/fleet/fleet-telemetry-config.ts:27` + `apps/backend/src/modules/tesla/telemetry/telemetry-record.mapper.ts:74` | `DetailedChargeState`(proto 179)는 **펌웨어 2024.38+** 전용인데, 저장소에는 차량 펌웨어 조회·`supports_telemetry` 같은 capability 플래그가 없다. `docs/02-tesla-integration-and-ble.md:130` 은 `supports_telemetry` 플래그 저장을 설계했으나 `infra/db/init/01-schema.sql` 의 `vehicles` 테이블에는 `supports_ble`만 있다(`docs/03-database-schema.md:85`). 구형 차량에서는 해당 필드가 조용히 오지 않는다 | [`protos/vehicle_data.proto#L175-L179`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bed8d/protos/vehicle_data.proto#L175-L179) — 본 문서 인용은 동일 커밋 `012d543…` 기준 |
| G14 | `apps/backend/src/modules/tesla/telemetry/telemetry-sql.ts:8-38` | `telemetry_samples` INSERT는 19개 컬럼(`ts`…`raw_extra`)을 쓰고 `location`은 `ST_MakePoint` 식으로 계산한다. 스키마(`infra/db/init/01-schema.sql:63-83`, `docs/03-database-schema.md:104-115`)와 정합한다. 다만 **`charger_power_kw` 는 AC/DC를 구분하지 않고** `activeNumber(dcPower, acPower)`로 병합된다(`telemetry-record.mapper.ts:81-82`) → DC/AC 충전 정산·费率 분기를 위해 두 값을 분리 저장할 필요가 있다 | `apps/backend/src/modules/tesla/telemetry/telemetry-record.mapper.ts:81-82` |
| G15 | `apps/backend/src/modules/tesla/telemetry/redis-telemetry.ts:79-88` | upstream은 Redis **Pub/Sub**에만 publish한다(§2.6). 저장소는 Pub/Sub 구독 후 `XADD`로 Stream에 브리지한다(설계 의도는 `docs/01-system-architecture.md:67` 의 "Redis Streams / PubSub"). 브리지는 **at-most-once**이고, Pub/Sub 구독이 끊기면 그 구간의 데이터는 영구 손실된다. `reliable_ack_sources`를 `redis`로 지정해 차량 ack를 켜더라도 ack는 publish 성공 기준이라 Stream 적재 성공을 보장하지 않는다 | [`datastore/redis/redis.go#L104-L118`](https://github.com/teslamotors/fleet-telemetry/blob/012d543829d47f28ed1c3bedeef25bd2c1a3cd8d/datastore/redis/redis.go#L104-L118) |

### 6.3 설계 문서 대비 upstream

| # | 위치 | 문제 |
| :--- | :--- | :--- |
| G16 | `docs/02-tesla-integration-and-ble.md:66` | `ChargerPower`, `ChargerActualCurrent` 는 upstream `Field` enum에 **존재하지 않는다**. 실제 대체는 `ACChargingPower`/`DCChargingPower`/`ChargerVoltage`/`ChargeAmps`/`ChargeCurrentRequest` 다(§3.1). 저장소 코드는 이미 이 사실을 반영한다(`fleet-telemetry-config.ts:15-19`) |
| G17 | `docs/02-tesla-integration-and-ble.md:69` | `VehicleAlerts` 를 시그널처럼 나열하지만 upstream에는 `V` 레코드의 필드가 아니라 `alerts` **레코드 타입**이다(§3.3). `docs/02` 의 "상태 변경 시 즉시(Event)" 서술은 `V` 레코드 주기와는 별개다 |
| G18 | `docs/02-tesla-integration-and-ble.md:72` | "Protobuf 디코딩 후 **Redis Streams**(`stream:telemetry:raw`)로 JSON/MessagePack 메시지 발행"은 upstream 동작이 아니다. upstream는 Redis Pub/Sub 채널에 publish하고, MessagePack도 쓰지 않는다(§2.6). VoltFlow가 Stream 브리지를 두는 것이면 그 사실을 문서화해야 한다 |
| G19 | `docs/02-tesla-integration-and-ble.md:52` | `POST /api/1/vehicles/fleet_telemetry_config` 는 **vehicle-command proxy 경유**로 호출해야 하며, proxy는 `config`를 서명해 `fleet_telemetry_config_jws`로 전달한다(§4.1). 저장소는 proxy 경유(`fleet-api.client.ts:29`)로 구현되어 있어 코드와 일치하나, 문서에 서명/전달 규칙이 없다 |
| G20 | `docs/02-tesla-integration-and-ble.md:66-69` 표의 "활용 기능"(충전비 자동 정산·현실 전비·고장코드 해석)에 필요한 `ChargeAmps`/`ChargeCurrentRequest`/`TimeToFullCharge`/`EnergyRemaining`/`TpmsLastSeenPressureTime*` 는 **구독 목록에 없다**(§3.2). 기능 명세와 구독 목록의 불일치 |

### 6.4 미검증 항목 (Tesla 측 확정 필요)

- `minimum_delta` 지원 필드 범위와 각 필드의 단위(Location=미터는 `검색추출` 기준).
- `fleet_telemetry_config`의 `exp`/`delivery_policy` 필드 정의와 필수 여부. `delivery_policy`는 upstream 저장소·서버 config 어디에도 없다(third-party 어댑터에만 존재) → `미검증`. `alert_types`의 audience 값(`customer`/`service`/`service-fix`)은 Tesla Available Data 페이지와 third-party 실응답(`["service"]`)으로 교차 확인했다.
- `ca`의 base64 vs PEM 인코딩 요구사항(upstream 검증 스크립트는 PEM 기대).
- 차량이 `port` 값을 무시하고 항상 443으로 접속한다는 서술 → `미검증`.
- 실제 신호별 단위(`ACChargingPower`가 kW인지 등)는 Tesla Available Data 표 확인 필요 → `미검증`. 저장소는 `charger_power_kw` 컬럼에 그대로 넣는다(`telemetry-record.mapper.ts:81`).
- `synced`가 false에서 true로 전환되는 지연/재시도 정책 → `미검증`.

---

## 7. 변경 이력

| 날짜 | 내용 |
| :--- | :--- |
| 2026-12-07 | 최초 작성. upstream `teslamotors/fleet-telemetry@012d543` 기준으로 서버 설정·레코드·시그널·`fleet_telemetry_config`·호환성·갭 분석 정리 |
