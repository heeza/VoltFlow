# 09. 배포

서버 한 대에 API, HTTPS, DB, Redis를 Docker Compose로 띄우는 방법이다. 설정 파일은 모두 `infra/production/`에 있다.

## 1. 준비물

| 항목 | 내용 |
|---|---|
| 서버 | 공인 IP가 있는 리눅스 서버. 4 vCPU, 8GB RAM이면 초기 규모에 충분하다(`docs/00` §4.1). Docker Engine과 Compose 2.23.1 이상 |
| 도메인 | API용과 텔레메트리용 두 개. 예: `api.<도메인>`, `telemetry.<도메인>`. 둘 다 A 레코드를 서버 IP로 연결 |
| 방화벽 | 80, 443(TCP·UDP), 8443(TCP, 차가 접속하는 포트)을 연다. 5432, 6379, 4444는 열지 않는다 |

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
2. `.env`에 `TESLA_CLIENT_ID`, `TESLA_CLIENT_SECRET`을 넣고 `docker compose up -d`를 실행한다.
3. 파트너 등록을 한 번 실행한다. 첫 줄은 연습 실행이고, 둘째 줄이 실제로 Tesla에 등록한다.

```bash
docker compose exec api node dist/modules/tesla/partner/register-partner.cli.js
docker compose exec -e TESLA_PARTNER_REGISTER_CONFIRM=yes api node dist/modules/tesla/partner/register-partner.cli.js --execute
```

4. `.env`에서 `TESLA_FLEET_API_ENABLED`, `TELEMETRY_WORKER_ENABLED`, `TESLA_TOKEN_REFRESH_WORKER_ENABLED`를 `true`로 바꾼다.
5. `docker compose --profile tesla up -d`로 명령 프록시와 텔레메트리 서버까지 띄운다. 이후에는 모든 `up` 명령에 `--profile tesla`를 붙인다.

차주 연결과 Virtual Key 승인은 `docs/05` §5–§6을 따른다.

텔레메트리 서버는 시작할 때만 인증서를 읽는다. 갱신된 인증서를 쓰도록 매달 한 번 재시작한다. 인증서가 아직 없으면 생길 때까지 스스로 재시작한다.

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
