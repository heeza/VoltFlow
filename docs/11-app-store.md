# 11. 앱스토어 제출 (iPhone)

번들 ID `kr.voltflow.app`, 공유 메뉴 확장 `kr.voltflow.app.share`, 앱 그룹 `group.kr.voltflow.app`. iPhone 전용이고 iOS 15부터 설치된다.

## 1. 개발자 계정이 승인되면 할 일

순서대로 한다. **(운영자)** 는 계정 주인만 할 수 있는 일이다.

1. **(운영자)** App Store Connect의 계약에서 유료 앱 계약에 동의하고, 은행과 세금 정보를 넣는다. 끝나기 전에는 구독 상품이 앱에 나오지 않는다.
2. 식별자를 만든다.
   - 앱 ID `kr.voltflow.app`: Push Notifications, Sign in with Apple, App Groups, In-App Purchase
   - 앱 ID `kr.voltflow.app.share`: App Groups
   - 앱 그룹 `group.kr.voltflow.app`
3. 키를 만든다. `.p8` 파일은 한 번만 받을 수 있으므로 저장소 밖에 보관한다.
   - APNs 키: 서버의 `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID=kr.voltflow.app`, `APNS_PRODUCTION=true`
   - Sign in with Apple 키: 서버의 `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_TEAM_ID`, `APPLE_SIGN_IN_PRIVATE_KEY`. 계정을 지울 때 애플 로그인 연결도 끊는 데 쓴다. 애플이 요구하는 동작이다.
4. 서버에서 `SOCIAL_LOGIN_APPLE_ENABLED=true`, `APPLE_CLIENT_IDS=kr.voltflow.app`을 켠다.
5. 구독 그룹 하나에 `voltflow_pro_yearly`(출시 가격 39,000원)와 `voltflow_pro_monthly`(5,900원)를 만든다. 스토어의 무료 체험은 만들지 않는다. 서버 값은 `apps/mobile/README.md`의 "인앱 결제"에 있다.
6. App Store Connect의 서버 알림 주소(프로덕션, 샌드박스)를 `https://api.voltflow.co.kr/api/v1/store-notifications/apple`, Version 2로 넣는다.
7. `ios/Flutter/Keys.xcconfig`에 `KAKAO_NATIVE_APP_KEY`와 `DEVELOPMENT_TEAM`을 넣고 `flutter build ipa --release --dart-define-from-file=app_config.json`으로 만들어 올린다.
8. TestFlight 내부 테스트로 진짜 아이폰에서 아래 3절을 확인한다.
9. 심사 동안 서버에 `STORE_TEST_PURCHASES_ENABLED=true`를 켠다. 심사자의 결제는 시험 결제다.

## 2. 제출하기 전에 막혀 있는 것

- 약관과 개인정보 처리방침에 운영자 이름, 주소, 연락처(`LEGAL_*`)가 들어가야 한다. 비어 있으면 두 페이지에 "초안"이라고 나온다. 나머지는 `docs/10-legal.md`에 있다.
- 서버를 옮기거나 끄면 심사도 멈춘다. 심사 기간에는 서버가 계속 켜져 있어야 한다.

## 3. 진짜 아이폰에서만 확인되는 것

카카오톡 로그인, Apple 로그인과 계정 지우기, 푸시, 스토어 결제와 복원, 티맵·카카오맵·네이버 지도에서 공유하기, 3D 차고와 3D 도시의 부드러움, 영상 저장.

2026-12-27에 시뮬레이터(iOS 27)로 확인한 것: 둘러보기, 네 탭의 화면, 3D 차고, 3D 도시 재생, 영상을 사진 보관함에 저장, 사파리의 공유 메뉴에서 VoltFlow를 눌러 장소 보내기 화면이 열리는 것.

공유 확장은 앱을 여는 공식 방법이 없어 화면 요소를 거슬러 올라가 연다. 애플이 막거나 심사에서 문제 삼을 수 있다. 막히면 "VoltFlow를 열면 차로 보낼 수 있습니다"라고 안내하고, 사용자가 앱을 열 때 장소를 넘긴다. 심사에서 지적하면 `ShareViewController.openApp()`을 빼면 된다.

## 4. 스토어에 넣을 글

- **이름** (30자까지): VoltFlow - 충전비와 주행 기록
- **부제** (30자까지): 테슬라 오너를 위한 충전비 정산
- **카테고리**: 유틸리티, 보조는 라이프스타일
- **키워드** (100자까지): 전기차,충전비,충전요금,주행기록,전비,배터리,완속충전,급속충전,충전소,차계부,과태료,길보내기,EV
- **지원 주소**: https://voltflow.co.kr (Cloudflare Worker가 API의 `/support` 페이지를 보여 주며, 서버 `.env`의 `LEGAL_*`을 채우면 연락처가 표시된다)
- **개인정보 처리방침**: https://api.voltflow.co.kr/privacy

**설명**

> 오늘 충전, 얼마였는지 바로 압니다.
>
> VoltFlow는 테슬라 오너를 위한 앱입니다. 차가 보내는 정보로 충전과 주행을 자동으로 적어 두고, 돈이 새는 일을 먼저 알려 드립니다.
>
> ■ 충전비 정산
> 언제 어디서 얼마나 충전했는지, 얼마가 들었는지 저절로 쌓입니다. 한 달 요금을 휘발유와 비교해 보여 줍니다. 금액이 다르면 직접 고칠 수 있습니다.
>
> ■ 충전 구역 과태료 알림
> 충전 구역에 오래 세워 두어 과태료를 낼 수 있는 시간이 다가오면 알려 드립니다.
>
> ■ 보증 지킴이
> 차가 보낸 고장과 수리한 날을 모아 두고, 무상 수리와 교환·환불 기한이 끝나기 전에 알려 드립니다. 서비스센터에 보낼 글도 만들어 드립니다.
>
> ■ 보험료 지킴이
> 차에 목적지를 찍으면 폰에서도 티맵이나 네이버지도를 열어 안전운전 점수를 쌓게 돕고, 보험 할인을 신청할 때를 알려 드립니다.
>
> ■ 주행과 배터리
> 달린 길, 전비, 배터리 용량의 변화를 봅니다. 달린 길에 불이 켜지는 3D 도시로 다시 볼 수도 있습니다.
>
> ■ 지도 앱에서 차로
> 티맵, 카카오맵, 네이버 지도에서 고른 장소를 공유하면 차의 내비게이션으로 보냅니다.
>
> ■ 차 조작과 키 빌려주기
> 문, 트렁크, 히터와 에어컨을 앱에서 조작합니다. 기간과 기능을 정한 키를 링크로 빌려줄 수 있습니다.
>
> 로그인하지 않아도 샘플 차로 모든 화면을 둘러볼 수 있습니다.
>
> 차를 처음 연결하면 14일 동안 무료로 씁니다. 자동으로 결제되지 않습니다. 그 뒤에는 Pro 구독이 필요합니다. 구독은 해지할 때까지 자동으로 갱신되며, App Store 계정의 구독 화면에서 언제든 해지할 수 있습니다.
>
> 이용약관: https://api.voltflow.co.kr/terms
> 개인정보 처리방침: https://api.voltflow.co.kr/privacy
>
> VoltFlow는 Tesla, Inc.가 만들거나 보증한 앱이 아닙니다. Tesla와 테슬라는 Tesla, Inc.의 상표입니다.

## 5. 심사 메모 (영어로 넣는다)

> VoltFlow is a companion app for Tesla owners in Korea. It records charging costs and drives, using Tesla's official Fleet API with the owner's consent.
>
> A Tesla car is needed for live data, so the app has a full demo mode that needs no account: on the first screen tap "로그인 없이 샘플 차로 둘러보기" (Look around with a sample car). Every tab, vehicle command, automation and setting works there with a sample car. Settings > 샘플 차 switches the car between parked, charging, driving and asleep.
>
> Subscriptions: sign in with Apple, then tap 설정 (Settings) at the bottom > 요금제 (Plan). No car is needed. The 14-day trial is granted by our server when a car is first connected; it takes no payment and never renews.
>
> Account deletion: 설정 (Settings) > 계정 지우기 (Delete account). It also works without a car and revokes the Sign in with Apple token.
>
> The share extension receives a place shared from a map app and hands it to the app, which sends it to the car's navigation.
>
> The app does not collect the phone's location. The car's location is stored only after separate consent in the app.

애플의 심사 지침 2.1(a)는 데모 계정 대신 데모 모드를 쓰려면 **미리 승인**을 받으라고 한다. 심사 메모에 이유를 적고, 거절되면 답장으로 데모 모드를 설명한다. 진짜 차로 찍은 화면 녹화를 요청받을 수 있다.

## 6. 개인정보 항목 (App Store Connect)

추적에 쓰는 항목은 없다. 모두 "사용자와 연결됨", 목적은 "앱 기능"이다. `ios/Runner/PrivacyInfo.xcprivacy`, `/privacy`의 글과 같아야 한다.

| 애플의 항목 | 실제 내용 |
| :--- | :--- |
| 이메일 주소 | 로그인 계정이 준 이메일 |
| 사용자 ID | 로그인 계정과 테슬라의 회원 번호 |
| 기기 ID | 푸시 토큰 |
| 정확한 위치 | 차의 위치(폰의 위치는 모으지 않는다) |
| 구입 내역 | Pro 구독 상태 |
| 기타 사용자 콘텐츠 | 등록한 장소, 자동화, 보험 만기일과 보험료, 운전점수 |
| 기타 데이터 | 차대번호, 배터리, 주행거리, 차의 상태 |

## 7. 연령 등급과 수출 규정

폭력, 도박, 성인물, 사용자 사이의 대화, 제한 없는 웹 접속은 모두 없음으로 답한다. 암호화는 HTTPS 등 운영체제의 표준 기능만 쓰므로 `ITSAppUsesNonExemptEncryption`을 `false`로 두었다.

## 8. 스크린샷

앱스토어는 1206×2622 또는 1179×2556 크기의 iPhone 화면을 한 장 이상 요구한다. 큰 화면(1320×2868)은 선택이다. 2027년 4월부터 iOS 27.1 SDK 이상으로 만든 앱은 iPhone Duo 화면도 내야 한다. ([애플 문서](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), 2026-12-27 확인)

`flutter build ios --simulator --debug --dart-define=DEMO=true`로 만든 앱을 iPhone 18 Pro Max(1320×2868) 시뮬레이터에서 찍고, 1206×2622는 비율이 같아 줄여서 만든다. 둘러보기의 노란 띠가 없는 같은 화면이다. 2026-12-27에 9장을 찍어 두었다.
