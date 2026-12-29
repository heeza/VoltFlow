# 09. 배포

서버 한 대에 API, HTTPS, DB, Redis를 Docker Compose로 띄우는 방법이다. 설정 파일은 모두 `infra/production/`에 있다.

## 1. 준비물

| 항목 | 내용 |
|---|---|
| 서버 | 공인 IP가 있는 리눅스 서버. x86과 ARM 모두 된다. 4 vCPU, 8GB RAM이면 초기 규모에 충분하다(`docs/00` §4.1). 무료로 시작하려면 아래 §1.1을 쓴다. Docker Engine과 Compose 2.23.1 이상 |
| 도메인 | API용과 텔레메트리용 두 개. 예: `api.<도메인>`, `telemetry.<도메인>`. 둘 다 A 레코드를 서버 IP로 연결 |
| 방화벽 | 80, 443(TCP·UDP), 8443(TCP, 차가 접속하는 포트)을 연다. 5432, 6379, 4444는 열지 않는다 |

### 1.1 Oracle 무료 서버 (오사카)

Oracle의 평생 무료 한도는 ARM 2코어, 메모리 12GB, 디스크 200GB이고, 가입할 때 고른 홈 리전에서만 무료다([Oracle 문서](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), 2026-12-24 확인).

```bash
python3 -m venv ~/.voltflow-oci && ~/.voltflow-oci/bin/pip install oci-cli
~/.voltflow-oci/bin/oci setup bootstrap                         # 브라우저에서 로그인
OCI=~/.voltflow-oci/bin/oci infra/oracle/create-server.sh ~/.ssh/<키>.pub    # 마지막 줄이 서버 IP
```

- 무료 ARM 서버는 자주 동난다. 스크립트가 1분마다 다시 시도하고, 다시 실행하면 이어서 한다.
- 7일 동안 CPU, 네트워크, 메모리 사용이 모두 20% 아래면 Oracle이 서버를 회수할 수 있다. `install.sh`가 메모리의 4분의 1을 DB에 미리 잡아 두어 보통은 해당하지 않지만, 보장은 아니다. 백업을 서버 밖에도 둔다.
- 개인정보가 일본에 저장된다. `.env`의 `LEGAL_HOSTING*`이 개인정보 처리방침의 국외 이전 항목을 채운다.

DNS에 `api`와 `telemetry` A 레코드를 서버 IP로 넣는다. Cloudflare에서는 **DNS only(회색 구름)** 로 둔다. 프록시를 켜면 차의 인증서 확인이 깨진다. 그다음 서버에서 한 줄로 설치한다.

```bash
curl -fsSL https://raw.githubusercontent.com/heeza/voltflow/main/infra/production/install.sh | \
  sudo bash -s -- api.voltflow.co.kr telemetry.voltflow.co.kr <이메일>
```

Docker 설치, 설정, 실행, 매일 백업까지 끝내고 HTTPS와 Tesla 공개 키를 확인한다. 이미 만든 Tesla 키 쌍을 쓰려면 먼저 서버의 `/root/voltflow-tesla/`에 두 PEM 파일을 넣는다. 없으면 새로 만들고, `voltflow.co.kr`에 올라간 공개 키와 다르면 알려 준다. 같은 명령을 다시 실행하면 업데이트한다.

## 2. 처음 띄우기

```bash
git clone https://github.com/heeza/VoltFlow.git && cd VoltFlow/infra/production
./setup.sh api.<도메인> telemetry.<도메인> <이메일>
docker compose up -d --build
curl https://api.<도메인>/api/v1/health
```

- `setup.sh`는 비밀값이 채워진 `.env`, Tesla 키 쌍, 명령 프록시 인증서를 만든다. 이미 있는 파일은 건드리지 않는다.
- HTTPS 인증서는 Caddy가 Let's Encrypt에서 받고 자동으로 갱신한다. DNS가 먼저 연결되어 있어야 한다.
- `https://api.<도메인>/.well-known/appspecific/com.tesla.3p.public-key.pem`에서 공개 키가 보이면 Tesla 등록을 시작할 수 있다.

> **`.env`와 `tesla/tesla-private-key.pem`은 서버 밖에도 보관한다.** `TOKEN_ENCRYPTION_KEY`를 잃으면 모든 사용자가 Tesla 계정을 다시 연결해야 하고, 개인 키를 잃으면 모든 차에서 Virtual Key를 다시 승인해야 한다.

## 3. Tesla 연동 켜기

1. [Tesla Developer](https://developer.tesla.com/)에서 앱을 만든다. Allowed Origin은 `https://voltflow.co.kr`, Redirect URI는 `https://voltflow.co.kr/auth/callback`이다. `.env`의 `TESLA_DOMAIN`, `TESLA_REDIRECT_URI`와 글자까지 같아야 한다. Tesla 등록 화면은 `https://api.<도메인>/api/v1/auth/tesla/callback`을 거부했다(2026-12-24). 그래서 `infra/cloudflare`의 Worker가 `/auth/callback`을 API로 넘긴다.
2. `sudo ./tesla-app.sh <Client ID>`를 실행하고 Client Secret을 넣는다. Secret은 입력할 때 보이지 않고, `.env`에 저장한 뒤 API를 다시 시작한다.
3. 파트너 등록을 한 번 실행한다. 첫 줄은 연습 실행이고, 둘째 줄이 실제로 Tesla에 등록한다.

```bash
docker compose exec api node dist/modules/tesla/partner/register-partner.cli.js
docker compose exec -e TESLA_PARTNER_REGISTER_CONFIRM=yes api node dist/modules/tesla/partner/register-partner.cli.js --execute
```

4. `.env`에서 `TESLA_FLEET_API_ENABLED`, `TELEMETRY_WORKER_ENABLED`, `TESLA_TOKEN_REFRESH_WORKER_ENABLED`를 `true`로 바꾼다.
5. `docker compose --profile tesla up -d`로 명령 프록시와 텔레메트리 서버까지 띄운다. 이후에는 모든 `up` 명령에 `--profile tesla`를 붙인다.

차주 연결과 Virtual Key 승인은 `docs/05` §5–§6을 따른다.

### 3.1 Tesla 요금 한도

모든 사용자의 Tesla 사용료가 운영자의 개발자 계정으로 청구된다. 한도는 두 겹으로 둔다.

1. `.env`의 `TESLA_MONTHLY_BUDGET_USD`(기본 10달러). 서버가 정가로 센 이번 달 사용료가 80%를 넘으면 로그에 `tesla_budget_warning`을 남기고, 90%를 넘으면 모든 차의 조작과 깨우기를 다음 달까지 멈춘다. 차가 보내는 데이터는 계속 받는다. 구독자가 늘면 함께 올린다.
2. Tesla Developer의 청구 한도. 위 값보다 조금 높게 둔다. 이 한도를 넘으면 Tesla가 API를 멈추고 모든 차의 텔레메트리 설정을 지우므로, 여기까지 가지 않는 것이 목표다.

이번 달 사용량 보기:

```bash
docker compose exec postgres psql -U voltflow -c 'SELECT * FROM tesla_usage_total ORDER BY month DESC LIMIT 3'
```

운영자 자신의 계정은 14일 체험 뒤에도 끊기지 않게 평생 플랜을 넣어 둔다. `<사용자 ID>`는 `SELECT id, created_at FROM users`에서 찾는다.

```sql
INSERT INTO subscriptions (user_id, plan_code, store_provider, store_purchase_id)
VALUES ('<사용자 ID>', 'founders_lifetime', 'voltflow', 'owner');
```

이 기능이 처음 배포되면 이미 연결된 차의 14일 체험도 그때 시작된다(한 시간마다 도는 설정 점검이 시작한다).

텔레메트리 서버는 시작할 때만 인증서를 읽는다. 갱신된 인증서를 쓰도록 매달 한 번 재시작한다. 인증서가 아직 없으면 생길 때까지 스스로 재시작한다.

### 3.2 테슬라를 연결할 수 있는 사람 제한

위치정보지원센터의 답을 받기 전에는 운영자의 차만 연결한다([10-legal.md](10-legal.md)). `.env`의 `TESLA_CONNECT_USER_IDS`에 운영자의 사용자 ID를 넣고(여럿이면 쉼표로 구분) `docker compose up -d backend`로 다시 띄운다. 다른 사람이 연결을 누르면 앱이 지금은 연결할 수 없다고 알린다. 이미 연결된 차에는 영향이 없다. 값을 비우고 다시 띄우면 누구나 연결할 수 있다. 저장소가 공개이므로 사용자 ID는 서버의 `.env`에만 적는다.

## 4. 업데이트

```bash
./backup.sh
git pull
docker compose up -d --build          # Tesla 연동을 켰으면 --profile tesla 추가
```

API가 뜨기 전에 `infra/db/init/`의 SQL이 순서대로 적용된다. 모든 파일은 다시 실행해도 안전하다. 재시작하는 몇 초 동안은 502가 나온다.

## 5. 백업과 복원

```bash
./backup.sh                                              # ./backups에 저장, 최근 14개 보관
./restore.sh backups/voltflow-<시각>.dump --replace-database
```

- 백업에는 개인정보와 암호화된 Tesla 토큰이 들어 있다. 다른 곳(S3 등)으로 복사하고 접근을 제한한다. `BACKUP_DIR`, `KEEP`으로 위치와 개수를 바꾼다.
- 복원하면 원래 DB는 지우지 않고 `voltflow_before_<시각>`으로 남긴다. 확인한 뒤 직접 지운다.

크론 예시(매일 04:30 백업, 매달 1일 텔레메트리 서버 재시작):

```cron
30 4 * * * cd /opt/VoltFlow/infra/production && ./backup.sh >> /var/log/voltflow-backup.log 2>&1
0 5 1 * * cd /opt/VoltFlow/infra/production && docker compose --profile tesla restart fleet-telemetry
```

## 6. 구성에서 이미 처리한 것

- DB, Redis, 명령 프록시는 외부에 포트를 열지 않는다.
- 로그에 임시 키 토큰과 쿼리 문자열(OAuth 코드 포함)이 남지 않는다. Caddy 오류 로그도 같은 규칙으로 가린다.
- `TRUST_PROXY_HOPS=1`이고, 손님이 보낸 `X-Forwarded-For`는 무시된다. Caddy 앞에 Cloudflare 같은 프록시를 더 두면 이 값과 Caddy의 `trusted_proxies`를 함께 바꿔야 한다.
- API와 워커는 한 프로세스로 돈다. API를 여러 대로 늘리면 `*_WORKER_ENABLED`는 한 대에서만 켠다.
- 임시 키 링크는 `https://api.<도메인>/k/<토큰>`이다.
