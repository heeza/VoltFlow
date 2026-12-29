# VoltFlow 앱

Flutter 3.50.4로 만든 iOS/Android 앱입니다. 서버는 `apps/backend`입니다. 디자인 시안은 `prototype/v2/`에 있습니다.

## 화면

- 로그인(카카오, 구글, 애플), 테슬라 계정 연결
- 차: 배터리, 문 잠금, 트렁크, 히터와 에어컨, 길 보내기, 키 빌려주기
- 충전: 한 달 요금과 휘발유 비교, 충전한 시간, 요금 고치기, 정산 공유
- 주행: 경로, 전비, 배터리 용량. "이 길에 불 켜기"는 달린 길을 3D 도시에서 다시 달립니다
- 주행 일기(주행 화면에서 엽니다): 하루의 주행을 길 하나로 그리고, 고른 사진을 찍은 시각에 차가 서 있던 곳에 넣습니다. 사진과 글은 폰에만 저장합니다
- 알림: 안전 알림, 자동화
- 보증 지킴이(알림 화면 맨 위, 차 이름을 누른 메뉴): 교환·환불과 보증 기한, 고장·수리 기록, 테슬라코리아에 보낼 글
- 보험료 지킴이(알림 화면, 차 이름을 누른 메뉴): 안전운전 할인에 필요한 500 km까지 남은 거리, 줄일 수 있는 보험료, 신청할 때
- 설정: 알림 종류, 차 위치 동의와 이용 기록, 장소, 요금제, 로그아웃, 계정 지우기

자는 차는 깨우지 않습니다. 차를 깨우는 요청은 사용자가 "깨워서 ..." 버튼을 눌렀을 때만 보냅니다(`lib/features/car/commands.dart`).

## 차의 목적지를 티맵, 네이버지도로 열기

차에 목적지를 찍으면 서버가 `openUrl`이 든 푸시를 보냅니다. 앱은 `tmap:`과 `nmap:` 링크만 엽니다.

- **안드로이드**(`Push.kt`): 알림을 누르면 열립니다. 차주가 폰 설정에서 "다른 앱 위에 표시"를 허용했고 잠금이 풀려 있으면 누르지 않아도 열립니다. 앱이 없으면 Play 스토어로 갑니다.
- **아이폰**(`AppDelegate.swift`): 애플이 막아 두어 알림을 눌러야만 열립니다.
- 티맵의 `tmap://route` 링크는 공식 문서가 없고 다른 앱들이 쓰는 방식입니다. 진짜 폰에서 길 안내가 시작되는지, 그 주행이 운전점수에 들어가는지는 아직 확인하지 않았습니다.

## 아직 없는 것

BLE 직접 제어, 홈 화면 위젯과 워치.

## 로그인하지 않고 둘러보기

로그인 화면의 "로그인 없이 샘플 차로 둘러보기"는 체험판과 같은 견본 서버(`lib/demo/`)로 앱 전체를 보여 줍니다. 진짜 서버, 저장된 로그인, 스토어, 알림 허용에는 닿지 않습니다(`lib/demo/tour.dart`). 앱스토어 심사자도 차 없이 이 길로 확인합니다.

## 주행 일기

- 하루에 집을 나서서 돌아올 때까지가 한 편입니다. 집에서 30 km 넘게 떨어진 곳에서 자면 며칠을 한 편으로 묶습니다. 저장한 장소가 아닌 곳에 10분 안 되게 선 것은 들른 곳으로 치지 않습니다. (`lib/features/diary/outing.dart`)
- 사진은 위치가 아니라 찍은 시각으로만 자리를 찾습니다. 시각이 없는 사진은 들른 곳을 눌러 직접 넣습니다.
- 폰의 사진 고르기 화면을 쓰므로 사진 권한을 묻지 않습니다. 넣은 사진은 긴 쪽 1800 픽셀로 줄여 앱 폴더에 새로 저장하고, 촬영 위치는 빠집니다. (`Photos.kt`, `Photos.swift`)
- 들른 곳의 이름은 폰의 지도 서비스에 물어봅니다. 위치 동의를 거두면 일기에서도 위치와 찾은 이름을 지웁니다.
- 앱을 지우면 일기도 사라집니다. "백업 파일 만들기"로 zip 파일 하나를 내보내고 되살릴 수 있습니다.
- 진짜 폰에서는 아직 확인하지 않았습니다: 사진 고르기 화면이 찍은 시각을 넘겨주는지, 들른 곳의 이름, 백업 파일 보내기와 되살리기.
- 화면 사진: 사진을 `<폴더>/p`에 두고 `flutter test test/diary_test.dart --dart-define=SHOTS=<폴더>`.

## 내가 켠 도시 (3D 다시 달리기)

앱 안의 웹 화면 한 장입니다. 소스는 `city/`, 앱에 들어가는 결과물은 `assets/city/index.html`입니다. 소스를 고치면 결과물도 함께 커밋합니다.

```bash
cd apps/mobile/city && npm ci && npm test && npm run build
```

- 건물과 도로는 [OpenFreeMap](https://openfreemap.org)(OpenStreetMap 자료)에서 폰이 직접 받습니다. 키와 요금은 없습니다. 이때 달린 길 주변의 지도 조각 번호가 그 서비스에 전달되며, 계정이나 차 정보는 보내지 않습니다.
- 화면과 저장한 영상의 "© OpenMapTiles.org © OpenStreetMap contributors"는 두 라이선스가 요구하는 출처 표시입니다. 지우지 않습니다.
- 차가 약 10초마다 보낸 위치를 도로에 맞춰 이어 붙입니다. 높이 자료가 없는 건물은 2~5층으로 추정해 세웁니다.
- 큰 숫자는 이번 주행으로 불을 켠 건물 전부입니다. 전에 지난 건물은 희미하게 켜져 있다가 차가 지나면 다시 밝아집니다. "최근에 지나지 않은 건물"은 폰이 불러온 이전 주행(최근 30개까지)과 비교한 값입니다.
- 저장한 영상에는 출발지와 도착지 근처 350 m가 나오지 않습니다.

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

## 폰에서 써 보기 (체험판)

`--dart-define=DEMO=true`로 만든 앱은 서버, 테슬라 계정, 결제 없이 샘플 차로 모든 화면이 움직입니다. 화면 코드는 진짜 앱과 같고, 서버만 앱 안의 견본(`lib/demo/`)으로 바뀝니다.

- **안드로이드**: GitHub의 Mobile 작업이 돌 때마다 `voltflow-demo.apk`를 만듭니다. 작업 결과 화면 아래 Artifacts에서 받습니다(GitHub 로그인 필요). 앱 이름은 "VoltFlow 체험판"이고 진짜 앱과 따로 설치됩니다. 새 파일이 설치되지 않으면 먼저 깔린 체험판을 지우세요. 빌드마다 서명이 다르기 때문입니다.
- **아이폰**: 파일로 설치할 수 없습니다. Apple 개발자 계정으로 TestFlight에 올리거나, 웹으로 만든 체험판을 사파리로 엽니다(`flutter build web --release --dart-define=DEMO=true --no-web-resources-cdn`).
- 설정 맨 위에서 샘플 차를 충전, 주행, 잠든 상태로 바꾸고 무료 요금제로도 볼 수 있습니다.

체험판으로 확인할 수 없는 것: 카카오·구글·애플 로그인, 진짜 차의 반응, 푸시 알림, 스토어 결제.

## 빌드 설정

`apps/mobile/app_config.json`(git에 올라가지 않음)에 적고 `--dart-define-from-file=app_config.json`으로 넘깁니다. 비어 있는 로그인 방법은 화면에 나타나지 않습니다.

| 이름 | 값 |
| :--- | :--- |
| `API_ORIGIN` | 서버 주소. 예: `https://api.example.com` |
| `KAKAO_NATIVE_APP_KEY` | 카카오 개발자 콘솔의 네이티브 앱 키 |
| `GOOGLE_SERVER_CLIENT_ID` | 구글 웹 클라이언트 ID. 서버의 허용 목록에도 넣습니다 |
| `GOOGLE_IOS_CLIENT_ID` | 구글 iOS 클라이언트 ID |
| `TERMS_URL`, `PRIVACY_URL` | 이용약관과 개인정보 처리방침 주소. 넣지 않으면 서버의 `/terms`와 `/privacy`를 엽니다 |

카카오와 구글은 앱 설정에도 값이 필요합니다.

- 안드로이드: 빌드할 때 환경 변수 `KAKAO_NATIVE_APP_KEY`를 함께 넣습니다.
- iOS: `ios/Flutter/Keys.xcconfig.example`을 `Keys.xcconfig`로 복사해 채웁니다.

## 푸시 알림

앱은 사용자가 알림 화면이나 설정에서 "켜기"를 눌렀을 때만 알림 허용을 묻습니다. 안드로이드는 Firebase로, iOS는 애플 서버(APNs)로 받습니다. iOS에는 Firebase가 필요 없습니다.

안드로이드:

1. Firebase 콘솔에서 프로젝트를 만들고 안드로이드 앱 `kr.voltflow.app`을 추가합니다.
2. `google-services.json`을 받아 `android/app/`에 둡니다(git에 올라가지 않음). 없으면 앱은 켜지지만 푸시가 나오지 않고 "켜기"도 보이지 않습니다.
3. Firebase 서비스 계정 키의 값을 서버의 `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`에 넣습니다.

Google 조직 정책이 서비스 계정 키를 막으면(`Key creation is not allowed`) 정책은 그대로 두고 키 없는 방식(Workload Identity Federation)을 씁니다.

1. `roles/firebasecloudmessaging.admin`만 가진 서비스 계정을 만들고 그 주소를 `FCM_CLIENT_EMAIL`에 넣습니다.
2. 서버에서 RSA 키를 만들어 개인 키를 `FCM_PRIVATE_KEY`에 넣습니다. 개인 키는 서버 밖으로 내보내지 않습니다.
3. 워크로드 아이덴티티 풀에 OIDC 제공업체를 만듭니다. 발급자는 `https://voltflow.co.kr`, JWKS는 위 공개 키(`kid`는 `voltflow-push`), 매핑은 `google.subject=assertion.sub`입니다.
4. 서비스 계정의 `roles/iam.workloadIdentityUser`를 `principal://iam.googleapis.com/projects/<번호>/locations/global/workloadIdentityPools/<풀>/subject/voltflow-server`에만 줍니다.
5. 제공업체의 전체 이름을 `FCM_WORKLOAD_PROVIDER`에 넣습니다.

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

14일 체험은 서버가 차를 처음 연결할 때 직접 시작합니다. 스토어에는 무료 체험을 만들지 마세요. 만들면 체험이 두 번 겹칩니다. 무료 체험 말고 다른 할인 혜택은 앱이 아직 보여 주지 못해 팔지 않습니다.

### 갱신과 환불을 서버가 바로 알게 하기

앱을 열지 않아도 갱신, 만료, 환불이 서버에 반영되려면 스토어가 서버로 알림을 보내야 합니다. 설정하지 않으면 앱을 열 때만 반영됩니다.

- 애플: App Store Connect의 앱 정보(App information)에 있는 App Store Server Notifications에서 프로덕션과 샌드박스 주소를 둘 다 `https://<API 도메인>/api/v1/store-notifications/apple`로 넣고 Version 2를 고릅니다. 서버에 더 넣을 값은 없습니다.
- 구글:
  1. Google Cloud에서 Pub/Sub 주제를 만들고, `google-play-developer-notifications@system.gserviceaccount.com`에 그 주제의 게시자 권한을 줍니다.
  2. 그 주제에 푸시 구독을 만듭니다. 주소는 `https://<API 도메인>/api/v1/store-notifications/google`이고, 인증을 켜서 서비스 계정과 대상(audience)을 정합니다.
  3. 정한 대상을 `GOOGLE_PLAY_NOTIFICATIONS_AUDIENCE`에, 서비스 계정 이메일을 `GOOGLE_PLAY_NOTIFICATIONS_SERVICE_ACCOUNT`에 넣습니다.
  4. Play Console의 Monetize with Play > Monetization setup에서 실시간 개발자 알림을 켜고, 주제 이름을 `projects/<프로젝트>/topics/<주제>`로 넣습니다. 알림 내용은 구독과 취소된 구매만 고르면 됩니다. 저장한 뒤 테스트 알림을 보내 봅니다.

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

이 파일이 없으면 디버그 키로 서명되어 스토어에 올릴 수 없습니다. iOS는 `ios/Flutter/Keys.xcconfig`에 `DEVELOPMENT_TEAM`을 넣고 `flutter build ipa`로 만듭니다. 계정 준비, 스토어에 넣을 글, 심사 메모는 `docs/11-app-store.md`에 있습니다.

## 검사

```bash
flutter analyze
flutter test
```

GitHub에서는 `.github/workflows/mobile.yml`이 같은 검사와 안드로이드, iOS 빌드를 실행합니다.
