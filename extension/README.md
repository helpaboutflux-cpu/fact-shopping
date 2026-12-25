# 팩트배지 크롬 확장 프로그램 (Manifest V3)

쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 **AI 6곳 합의 순위 · 출처 보기** 배지를 붙이고, 클릭하면 인용 출처 1줄·대체 1위·GenRank 원문 링크를 보여 줍니다. 출처: GenRank.com

## 설치
1. `factbadge-extension-v1.0.0.zip`을 내려받아 압축을 풉니다 (`factbadge-extension-v1.0.0/`).
2. 크롬 주소창에 `chrome://extensions` 입력 (엣지는 `edge://extensions`).
3. 오른쪽 위 **개발자 모드**를 켭니다.
4. **압축해제된 확장 프로그램을 로드**를 눌러 압축을 푼 폴더를 고릅니다.
5. 쿠팡 상품 페이지·네이버 쇼핑·네이버 지도·카카오맵을 새로고침하면 제목 옆에 배지가 나타납니다.

## 파일
- `manifest.json` — MV3, `permissions: activeTab, storage`, 호스트: Worker + `*.coupang.com`, `*.shopping.naver.com`, `map.naver.com`, `map.kakao.com`
- `content.js` — 이름 추출 → `https://factbadge.helpaboutflux.workers.dev/api/badge?q=이름` → Shadow DOM 배지 + 고정 팝오버, 5분 로컬 캐시
- `popup.html` / `popup.js` — 현재 탭 빠른 판독 + 직접 검색
- `icons/` — 16/32/48/128 PNG

## 보안
GenRank API 키는 확장에 없고 팩트배지 Worker 시크릿에만 있습니다. 사이트에서 읽은 상품·장소 이름 한 줄만 Worker로 보냅니다.
