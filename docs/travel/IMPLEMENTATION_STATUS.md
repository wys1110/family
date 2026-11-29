# 여행 탭 구현 상태

## 2026-11-29 가족 여행 일정과 의견

하단 **동화 → 여행**에서 여행을 선택하고 **날짜별 일정**을 엽니다. 각 장소·메모의 **의견**에서 가족의 글을 읽거나 의견을 남길 수 있습니다. 작성자는 자기 글을 수정할 수 있습니다. **설정 → 여행 기록**에서도 같은 화면을 엽니다.

여행 목록·검색·준비 보고서에는 예정이거나 현지 종료일이 아직 지나지 않은 여행만 표시합니다. 오늘 날짜는 여행에 저장된 시간대를 따릅니다. 시간대가 없는 기존 여행에는 한국 시간을 적용합니다. 날짜별 일정에는 오늘부터 남은 일정과 날짜 미정 항목이 보입니다. 방문을 마친 장소는 계획에서 숨깁니다. 당일 방문 표시를 하지 않은 일정은 예약 시각이 지나도 확인할 수 있습니다. 보관하거나 지난 여행의 원본과 연결된 의견은 저장소에 유지됩니다.

| 저장 위치 | 용도와 필드 |
| --- | --- |
| `public.family_trips` | 가족별 여행 한 건. `id`는 UUID이며 `household_id`, `title`, `destination_label`, `start_date`, `end_date`, `timezone`을 사용합니다. 공유 일정을 수정할 때는 현재 `revision`을 조건으로 사용합니다. |
| `family_trips.document.items[]` | `schemaVersion: 2` 문서의 일정 항목. 고유한 문자열 `id`, `type` (`place` 또는 `note`), `title`, `dayIndex` (시작일은 0, 미정은 null), `time` (여행지 현지 시각 HH:mm), `order`, `note`를 사용합니다. 장소 정보는 `place`에 저장합니다. 일정을 옮겨도 항목 ID를 유지해야 의견이 따라갑니다. |
| `public.family_trip_item_comments` | 의견 한 건당 UUID `id`, 부모 `trip_id`, 일정의 문자열 `item_id`, 본문 `body`(1~2,000자). 서버가 `created_by`, `created_at`, `updated_at`, `revision`을 설정합니다. 수정은 기존 `revision`을 조건으로 `body`만 전송합니다. |

두 테이블에 가족 소속을 확인하는 RLS가 적용됩니다. 의견은 가족 구성원이 읽고 추가하며 작성자가 수정합니다. 보관한 여행과 삭제된 항목에는 새 의견이나 수정을 받지 않습니다. 공개 데모는 합성 예시를 사용합니다.

## 이전 구현 기록

2026-09-23 기준으로 확정 설계의 여행 기록 플래너 V1을 vanilla JS/PWA 구조에 반영했다.

## 반영된 범위

- 여행 생성·수정·보관, 여행지 드롭다운과 직접 입력, 시작일·종료일
- 보관함 / 전체 / DAY별 탭과 모바일 가로 스크롤
- 장소 검색 결과 저장 훅, 검색 결과의 이름·주소·좌표·공급자 출처 보존
- 검색 키가 없는 환경에서도 장소 이름·주소를 기록하고 지도 핀 없이 보관
- 장소·메모 카드, 시간·메모, 방문 체크, 날짜 이동, 삭제 확인
- 날짜별 순서 변경(위·아래 버튼), 장소 번호와 지도 핀 동기화
- 지도 실패나 위치 없는 기록에서도 일정 목록과 메모 사용 가능
- 기존 로컬 여행의 `items`, `memories`, `legacy` 자료 보존 및 새 문서 형식으로 정규화
- `family_trips` 행 단위 저장 마이그레이션, 가족 소속 RLS, revision 조건부 저장과 충돌 거부
- Kakao Maps Web JavaScript SDK 지도와 핀 렌더링; JavaScript 키는 `FAMILY_CONFIG.kakaoMapsJavaScriptKey`에서 읽는다. 지도 제공자 대체 경로나 fallback은 없다.
- 장소 검색은 인증된 앱 흐름의 Supabase Edge Function이 Kakao REST API를 호출한다. REST 키는 서버의 `KAKAO_REST_API_KEY` secret으로만 설정한다.

## 운영 설정 전 확인할 항목

- `supabase/migrations/20260923000000_family_trips.sql` 적용과 운영 RLS 정책 확인
- Kakao JavaScript 앱 키와 다음 origin 설정 완료: `https://wys1110.github.io`, `http://localhost:8774`, `https://localhost` (Capacitor WebView). Origin에는 경로를 포함하지 않는다. 인증된 로컬 서울 카페 검색에서 실제 결과 10건을 확인했다.
- Kakao Maps Web SDK의 상세 지도 범위는 대한민국이며, 해외 상세 지도 및 일본 지원은 확인·보장하지 않는다.
- 로컬 UI 확인: 390px itinerary 지도와 320px history 지도. 공개 배포 및 실제 iOS/Android 기기 지도 터치·키보드·safe area 확인은 남아 있다.
- 두 가족 계정으로 동시 저장 충돌·재연결·가족 전환 시 초안 격리 확인

항공·숙소 상품 검색과 예약 완료 상태는 이 버전의 범위에 포함하지 않는다. 외부 지도 링크는 사용자가 확인할 수 있는 보조 경로로만 제공한다.
