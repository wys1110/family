# Android 앱 패키징 및 배포

설치 페이지와 앱의 업데이트 안내는 Android 네이티브 버전 1.0.8(12)을 사용합니다. 기존 앱에서 저장 대기 중인 기록은 먼저 동기화하고 업데이트합니다. 첫 실행 때 기존 계정으로 한 번 로그인해야 합니다. 기존 앱을 지울 필요는 없습니다.

## 현재 설정

- 애플리케이션 ID: `com.wys1110.family`
- 표시 이름: `우리 가족`
- 화면은 Android 앱에서 직접 렌더링하며 웹 자산을 복사하지 않습니다.
- 최소 Android SDK: 24
- compile/target SDK: 36
- Java: 21 권장

## 로컬 개발

Android Studio와 Android SDK가 설치된 환경에서 실행합니다.

```bash
npm ci
npm run android:sync
npm run android:open
```

디버그 APK를 빌드합니다.

```bash
npm run android:debug
```

생성 위치는 `android/app/build/outputs/apk/debug/app-debug.apk`입니다. `android:sync`는 네이티브 프로젝트 구성만 확인합니다. 예전 웹 파일은 패키징에서 제외됩니다.

## GitHub Actions

`.github/workflows/android-build.yml`이 `main`에 Android 관련 변경이 들어오거나 수동 실행될 때 디버그 APK를 빌드하고 `family-debug-apk` 아티팩트로 업로드합니다. 저장소의 **Actions → Build Android debug APK → Run workflow**에서 직접 실행할 수도 있습니다.

## Play 스토어 출시 전 체크리스트

1. Play Console에서 `com.wys1110.family` 앱을 만들고 Play App Signing을 활성화합니다.
2. release 서명용 키를 안전한 비밀 저장소에 보관하고 `android/app/build.gradle`의 release signing 설정을 GitHub Secrets 기반으로 추가합니다. 키 파일과 비밀번호는 저장소에 커밋하지 않습니다.
3. 앱 아이콘, 스크린샷, 개인정보처리방침 URL, 콘텐츠 등급, 데이터 보안 설문을 준비합니다.
4. Supabase Authentication의 Android 패키지/딥링크 설정을 검토합니다. Google 로그인을 Android에서 사용할 경우 SHA-1/SHA-256 인증서 지문을 OAuth 설정에 추가해야 합니다.
5. 실제 푸시 알림이 필요하면 Firebase 프로젝트의 `google-services.json`을 로컬/CI 비밀로 주입하고, 출시 빌드에서 FCM 토큰 등록을 검증합니다. 해당 파일은 저장소에 넣지 않습니다.
6. 내부 테스트 트랙에 AAB를 먼저 올리고 로그인, 일정 삭제 후 위치 유지, 성장 기록, 사진, 알림, 다크 모드를 실기기에서 확인합니다.
