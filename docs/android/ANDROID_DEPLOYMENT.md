# Android 앱 패키징 및 배포

Android 1.0.9(13)은 웹 화면을 담은 `Family-1.0-13.apk`로 배포합니다. 앱 ID와 서명 인증서는 기존 버전과 같아야 합니다. 기존 앱에서 저장 대기 중인 기록은 먼저 동기화하고 업데이트합니다. 첫 실행 때 기존 계정으로 한 번 로그인해야 합니다. 기존 앱을 지울 필요는 없습니다.

## 현재 설정

- 애플리케이션 ID: `com.wys1110.family`
- 표시 이름: `우리 가족`
- Capacitor가 앱에 포함된 웹 화면을 표시합니다. 홈 화면의 돌봄 위젯은 Android에서 직접 실행하며 저장 전 가족과 아이의 접근 권한을 확인합니다. 위젯에서 수면, 수유, 기저귀를 지원하고 자장가는 제외합니다.
- 앱 내부 주소는 `family.localhost`를 사용해 이전 웹 화면의 로그인 저장소와 분리합니다. 로그인에 쓰는 Supabase SDK를 앱에 포함하고 활동 전송 및 AI 요청 코드는 제외합니다.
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

생성 위치는 `android/app/build/outputs/apk/debug/app-debug.apk`입니다. `android:sync`는 웹 자산을 준비하고 Android 프로젝트에 복사한 뒤 플러그인을 동기화합니다. 게시 전 서명한 APK의 버전, 파일명과 SHA-256이 `install/android.json` 및 `install/index.html`과 일치하는지 확인합니다.

## GitHub Actions

`.github/workflows/android-build.yml`이 `main`에 Android 관련 변경이 들어오거나 수동 실행될 때 디버그 APK를 빌드하고 `family-debug-apk` 아티팩트로 업로드합니다. 저장소의 **Actions → Build Android debug APK → Run workflow**에서 직접 실행할 수도 있습니다.

## Play 스토어 출시 전 체크리스트

1. Play Console에서 `com.wys1110.family` 앱을 만들고 Play App Signing을 활성화합니다.
2. release 서명용 키를 안전한 비밀 저장소에 보관하고 `android/app/build.gradle`의 release signing 설정을 GitHub Secrets 기반으로 추가합니다. 키 파일과 비밀번호는 저장소에 커밋하지 않습니다.
3. 앱 아이콘, 스크린샷, 개인정보처리방침 URL, 콘텐츠 등급, 데이터 보안 설문을 준비합니다.
4. Supabase Authentication의 Android 패키지/딥링크 설정을 검토합니다. Google 로그인을 Android에서 사용할 경우 SHA-1/SHA-256 인증서 지문을 OAuth 설정에 추가해야 합니다.
5. 실제 푸시 알림이 필요하면 Firebase 프로젝트의 `google-services.json`을 로컬/CI 비밀로 주입하고, 출시 빌드에서 FCM 토큰 등록을 검증합니다. 해당 파일은 저장소에 넣지 않습니다.
6. 내부 테스트 트랙에 AAB를 먼저 올리고 로그인, 일정 삭제 후 위치 유지, 성장 기록, 사진, 알림, 다크 모드를 실기기에서 확인합니다.
