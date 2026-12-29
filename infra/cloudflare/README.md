# voltflow.co.kr Worker

`https://voltflow.co.kr/.well-known/appspecific/com.tesla.3p.public-key.pem`에서 Tesla 공개 키를 내보내는 Cloudflare Worker다. 서버가 없어도 공개 키 주소가 열린다.

Tesla 로그인이 끝나면 브라우저가 `https://voltflow.co.kr/auth/callback`으로 돌아오고, Worker가 이를 `https://api.voltflow.co.kr/api/v1/auth/tesla/callback`으로 넘긴다. API의 `TESLA_REDIRECT_URI`에는 앞의 주소를 넣는다.

`https://voltflow.co.kr/`와 `/support`는 API 서버의 `/support`(고객 지원·연락처 페이지)를 그대로 보여 주며, 서버가 잠시 멈춘 동안에는 내장 안내 페이지로 대체한다(선택 변수 `SUPPORT_EMAIL`을 넘기면 대체 페이지에도 문의 이메일이 표시된다). `/privacy`, `/terms`, `/delete-account`는 `https://api.voltflow.co.kr`의 같은 경로로 넘긴다.

```bash
npx wrangler login
./deploy.sh <tesla-public-key.pem 경로>
curl https://voltflow.co.kr/.well-known/appspecific/com.tesla.3p.public-key.pem
```

로컬 검증:

```bash
node --test worker.test.mjs
```

- 도메인 연결과 HTTPS 인증서는 배포할 때 Cloudflare가 자동으로 만든다. `voltflow.co.kr`에 기존 CNAME 레코드가 있으면 먼저 지워야 한다.
- `deploy.sh`는 개인 키나 P-256이 아닌 키를 거부한다.
- **서버에도 같은 키 쌍을 써야 한다.** `infra/production/setup.sh`를 실행하기 전에 공개 키와 개인 키 파일(`tesla-public-key.pem`, `tesla-private-key.pem`)을 `infra/production/tesla/`에 넣는다. 넣지 않으면 새 키 쌍이 만들어져 차량 명령 서명이 맞지 않는다.
