# 10. 이용약관과 개인정보 처리방침

서버가 `/terms`, `/privacy`, `/delete-account`, `/support`를 보여 준다. 글은 `apps/backend/src/modules/legal/`의 `terms-text.ts`, `privacy-text.ts`, `delete-account-text.ts`, `support-text.ts`에 있다. **초안이며 법률 검토를 받지 않았다.** `/delete-account`는 앱 없이 계정을 지우는 방법을 알려 주는 페이지다(구글 플레이 요구). `/support`는 연락처와 자주 묻는 질문을 보여 주며 `https://voltflow.co.kr/`에서 그대로 연결된다(앱스토어 지원 주소).

운영자 이름, 주소, 전화번호는 저장소에 넣지 않고 `.env`의 `LEGAL_*`로 넣는다. 필수 값이 하나라도 비면 페이지 위에 초안이라고 표시된다.

## 공개하기 전에 끝낼 일

운영자가 할 일:

1. **위치기반서비스사업 신고.** 개인위치정보를 쓰므로 방송미디어통신위원회 신고 대상으로 보인다. 소상공인과 1인 창조기업은 시작한 날부터 1개월 안에 신고한다(위치정보법 제9조의2). 차가 위치를 서버로 바로 보내므로 개인위치정보사업 등록(제5조, 법인만 가능)까지 필요한지 위치정보지원센터(lbsc.kr)에 확인한다. **답을 받기 전에는 다른 사람의 차 위치를 받지 않는다.** 위치정보사업 등록까지 필요한지는 위치정보지원센터에 문의해 확인한다. 답을 받기 전에는 `TESLA_CONNECT_USER_IDS`로 운영자의 차만 연결한다([09-deployment.md](09-deployment.md) §3.2).
2. 사업자등록과 통신판매업 신고가 필요한지 확인하고, 번호가 나오면 `LEGAL_REGISTRATION`에 넣는다.
3. 두 문서를 전문가에게 검토받는다.
4. App Store Connect에 개인정보 처리방침 주소와 이용약관(사용자 지정 EULA 또는 설명의 링크)을 넣는다.

*(날씨 자동화는 상업적 이용이 무료로 허용되는 MET Norway Locationforecast 2.0(CC BY 4.0)을 쓰며, 계정 삭제 시 테슬라 연결 해제 실패 재시도는 `pending_telemetry_disconnects`(최대 7일)로 자동 처리된다.)*

위치를 다루는 운영 규칙은 [13-location-handling.md](13-location-handling.md)에 있다.

## 고칠 때

- 새 정보를 저장하거나, 새 외부 서비스로 보내거나, 보관 기간을 바꾸면 같은 커밋에서 `privacy-text.ts`를 고친다.
- 백업 주기나 개수(`KEEP`)를 바꾸면 "백업 파일" 줄을 고친다. 지금 글은 매일 백업, 14개 보관이 기준이다.
- 글을 바꾸면 `legal-font.ts` 위의 명령으로 글꼴을 다시 만든다. 빠진 글자는 시스템 글꼴로 보인다.
- 약관이나 처리방침에서 위치에 관한 내용을 바꾸면 `LOCATION_TERMS_VERSION`(`location-consent.service.ts`)을 올린다. 동의 기록에 이 값이 남는다. 이미 동의한 사람에게 다시 묻는 기능은 아직 없다.

## 차 위치 동의가 동작하는 방식

- 동의 상태는 `users.location_consent`에 있다. `NONE`(기본), `AGREED`, `PAUSED` 중 하나다. 바꾼 내역은 `location_consent_events`에 쌓인다.
- `AGREED`가 아니면 텔레메트리를 저장하는 트랜잭션이 좌표를 빼고 저장한다. 테슬라에 등록하는 설정에서도 `Location`을 뺀다. 설정 변경이 실패하면 한 시간마다 다시 시도한다.
- 위치를 새로 쓰는 SQL을 만들면 `vehicle_location_allowed(vehicle_id)`를 조건에 넣고 `location_use_log`에 기록한다. 위치를 보여 주는 API에는 `LocationViewInterceptor`를 붙인다.
- 동의를 거두면 주행과 충전의 위치, 이용 기록을 그 자리에서 지우고, 텔레메트리의 위치는 바로 이어서 지운다. 서버가 도중에 꺼져도 다시 켜질 때 이어서 지운다. (위치정보법 제24조)
- `location_use_log`는 차, 목적, 시간대별로 한 줄이고 좌표가 없다. 6개월이 지나면 지운다. 보관 기간은 방송미디어통신위원회 고시 제2026-11호 제6조의 "최소 6개월 이상"을 따른다. 얻은 곳(`source`), 방법(`method`), 보낸 곳(`recipient`)도 그때의 값으로 저장하므로, 날씨처럼 위치를 보내는 곳을 바꾸면 `location-use-sql.ts`의 값도 바꾼다. (위치정보법 제2조, 제16조)
