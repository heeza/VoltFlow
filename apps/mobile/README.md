# VoltFlow 앱

Flutter 3.50.4로 만든 iOS/Android 앱입니다. 서버는 `apps/backend`입니다. 디자인 시안은 `prototype/v2/`에 있습니다.

## 화면

- 로그인(카카오, 구글, 애플), 테슬라 계정 연결
- 차: 배터리, 문 잠금, 트렁크, 히터와 에어컨, 길 보내기, 키 빌려주기
- 충전: 한 달 요금과 휘발유 비교, 충전한 시간, 요금 고치기, 정산 공유
- 주행: 경로, 전비, 배터리 용량
- 알림: 안전 알림, 자동화
- 설정: 알림 종류, 장소, 요금제, 로그아웃, 계정 지우기

자는 차는 깨우지 않습니다. 차를 깨우는 요청은 사용자가 "깨워서 ..." 버튼을 눌렀을 때만 보냅니다(`lib/features/car/commands.dart`).

## 아직 없는 것

BLE 직접 제어, 홈 화면 위젯과 워치, iOS 공유 메뉴에서 바로 보내기.

## 로컬에서 실행하기

1. 서버를 켭니다(저장소 `README.md` 3절).
2. 견본 계정을 넣습니다. **로컬 데이터베이스에만** 쓰세요. 다시 실행하면 견본 계정이 처음 상태로 돌아갑니다.
   ```bash
   docker exec -i voltflow-postgres psql -v ON_ERROR_STOP=1 -U voltflow -d voltflow < apps/mobile/tool/dev_seed.sql
   ```
3. 앱을 켭니다. 안드로이드 에뮬레이터에서는 `localhost` 대신 `10.0.2.2`를 씁니다.
   ```bash
   cd apps/mobile
   flutter run --dart-define=API_ORIGIN=http://localhost:3000 \
     --dart-define=DEV_REFRESH_TOKEN=voltflow-dev-refresh-token-0000000000000000
   ```

`DEV_REFRESH_TOKEN`은 한 번만 쓸 수 있습니다. 로그인 화면이 나오면 2번을 다시 실행하세요. 출시용 빌드는 이 값을 무시합니다.

## 빌드 설정

`apps/mobile/app_config.json`(git에 올라가지 않음)에 적고 `--dart-define-from-file=app_config.json`으로 넘깁니다. 비어 있는 로그인 방법은 화면에 나타나지 않습니다.

| 이름 | 값 |
| :--- | :--- |
| `API_ORIGIN` | 서버 주소. 예: `https://api.example.com` |
| `KAKAO_NATIVE_APP_KEY` | 카카오 개발자 콘솔의 네이티브 앱 키 |
| `GOOGLE_SERVER_CLIENT_ID` | 구글 웹 클라이언트 ID. 서버의 허용 목록에도 넣습니다 |
| `GOOGLE_IOS_CLIENT_ID` | 구글 iOS 클라이언트 ID |
| `TERMS_URL`, `PRIVACY_URL` | 이용약관과 개인정보 처리방침 주소. 결제 화면에 나타납니다. 애플 심사에 둘 다 필요합니다 |

카카오와 구글은 앱 설정에도 값이 필요합니다.

- 안드로이드: 빌드할 때 환경 변수 `KAKAO_NATIVE_APP_KEY`를 함께 넣습니다.
- iOS: `ios/Flutter/Keys.xcconfig.example`을 `Keys.xcconfig`로 복사해 채웁니다.

## 푸시 알림

앱은 사용자가 알림 화면이나 설정에서 "켜기"를 눌렀을 때만 알림 허용을 묻습니다. 안드로이드는 Firebase로, iOS는 애플 서버(APNs)로 받습니다. iOS에는 Firebase가 필요 없습니다.

안드로이드:

1. Firebase 콘솔에서 프로젝트를 만들고 안드로이드 앱 `kr.voltflow.app`을 추가합니다.
2. `google-services.json`을 받아 `android/app/`에 둡니다(git에 올라가지 않음). 없으면 앱은 켜지지만 푸시가 나오지 않고 "켜기"도 보이지 않습니다.
3. Firebase 서비스 계정 키의 값을 서버의 `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`에 넣습니다.

iOS:

1. 애플 개발자 사이트에서 앱 ID `kr.voltflow.app`의 Push Notifications를 켭니다.
2. Keys에서 APNs 키를 만들어 서버의 `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`에 넣고, `APNS_BUNDLE_ID`는 `kr.voltflow.app`으로 둡니다.
3. TestFlight와 App Store로 설치한 앱에는 서버의 `APNS_PRODUCTION=true`가 필요합니다. Xcode에서 바로 설치한 앱은 `false`일 때만 받습니다. 값이 맞지 않으면 서버가 그 폰의 등록을 지우고, 앱을 다시 열면 새로 등록합니다.

서버에서 `PUSH_ENABLED=true`와 `PUSH_WORKER_ENABLED=true`를 켜면 보내기 시작합니다.

## 인앱 결제 (Pro 구독)

가격은 앱에 적혀 있지 않고 스토어에 등록한 값을 보여 줍니다. 상품 이름은 아래와 똑같이 만들어야 합니다.

| 스토어 | 상품 | 서버 설정 |
| :--- | :--- | :--- |
| App Store | 같은 구독 그룹에 `voltflow_pro_yearly`, `voltflow_pro_monthly` | `APPLE_PRO_PRODUCT_IDS=voltflow_pro_yearly,voltflow_pro_monthly` |
| Google Play | 구독 `voltflow_pro` 하나에 기본 요금제 `yearly`, `monthly` | `GOOGLE_PLAY_PRO_PRODUCT_IDS=voltflow_pro` |

서버에는 다음도 넣습니다.

- 애플: `STORE_PURCHASE_APPLE_ENABLED=true`, `APPLE_BUNDLE_ID=kr.voltflow.app`, `APPLE_ROOT_CA_PEM`(애플의 Apple Root CA - G3 인증서를 PEM으로 바꾼 값)
- 구글: `STORE_PURCHASE_GOOGLE_ENABLED=true`, `GOOGLE_PLAY_PACKAGE_NAME=kr.voltflow.app`, `GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PLAY_PRIVATE_KEY`. 이 서비스 계정은 Play Console에서 구독을 볼 권한이 있어야 합니다.
- 시험할 때와 애플 심사를 받을 때: `STORE_TEST_PURCHASES_ENABLED=true`. TestFlight, 애플 심사, 구글 라이선스 테스터의 결제는 돈이 나가지 않는 시험 결제라서, 이 값이 꺼져 있으면 서버가 거절합니다.

스토어 설정이 꺼진 서버에서는 앱이 결제 버튼을 보여 주지 않습니다.

무료 체험은 구글에서 기본 요금제의 혜택으로 만들면 앱에 "14일 무료로 시작하기"처럼 나타납니다. 애플의 무료 체험은 애플 결제 창에만 나타납니다. 무료 체험 말고 다른 할인 혜택은 앱이 아직 보여 주지 못해 팔지 않습니다.

구독이 갱신된 사실은 앱이 켜질 때 서버로 전해집니다. 갱신된 뒤 앱을 한 번도 열지 않으면 그동안 서버는 무료로 봅니다.

## 스토어에 올릴 빌드

안드로이드는 업로드 키를 저장소 밖에 만들고 `android/key.properties`(git에 올라가지 않음)에 적습니다.

```properties
storeFile=/저장소/밖/upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

```bash
flutter build appbundle --release --dart-define-from-file=app_config.json
```

이 파일이 없으면 디버그 키로 서명되어 스토어에 올릴 수 없습니다. iOS는 Xcode에서 팀을 고른 뒤 `flutter build ipa`로 만듭니다.

## 검사

```bash
flutter analyze
flutter test
```

GitHub에서는 `.github/workflows/mobile.yml`이 같은 검사와 안드로이드, iOS 빌드를 실행합니다.
