# 팩트쇼핑 (FACT shopping) — 정말로 괜찮은 제품일까요?

**AI 6곳 합의 순위 · 인용 출처 1줄 · 최저가 비교로 고르는 광고 없는 제품 검증 서비스.** (2026-12-25 v3 — 실제 쇼핑몰형 둘러보기 · 102개 쇼핑 카테고리 · 제품 전용 순위)

GenRank.com API v2가 매주 측정한 한국어 색인 AI 6곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing)의 답변에서 합의 순위·인용 출처·대체 1위를 뽑고, 결과 맨 위에 **3초 결론 + 바로 할 일 3버튼 + 가격 슬롯**을 배치한 **웹 서비스 + 크롬 확장(MV3)** 세트입니다.

- **라이브 웹**: https://factbadge.helpaboutflux.workers.dev (Worker 이름·URL 유지)
- **4탭**: `팩트쇼핑` `/` · `제품 검증` `/verify` · `둘러보기` `/explore` · `순위` `/ranking`
- **크롬 확장 내려받기**: https://factbadge.helpaboutflux.workers.dev/downloads/factbadge-extension-v1.0.0.zip (`29,272 bytes`, v1.0.0 — 기존 zip 그대로 유지)
- **데이터 기준**: GenRank API v2 · 방법론 v7.2 · `2026-52 주 · 2026-12-20 에디션`
- **수집 규모**: **쇼핑 카테고리 102개 · 제품 983개**(구 14개 + 신규 968개) · 인용 1,449건 · 항목 997개(구 `/check` SEO용 플랫폼·장소 14개 포함)
- **스택**: Cloudflare Worker(SSR + 정적 자산 + Cache API) + 바닐라 JS · 빌드 도구 없음 · 비용 0원

---

## v3에서 바뀐 것

1. **GenRank API v2에서 실제 쇼핑 제품 카테고리 대량 수집** — `GET /categories?language=ko` 전체 트리(622개)에서 `products-*` 하위 **102개 쇼핑 카테고리**를 골라 `rankings`·`questions`·`history`·`questions/{slug}/results`를 실측 수집. 카테고리마다 후보 질문들을 받아 **제품별로 실제 언급된 질문의 결과**(언급 6곳 중 N곳·평균 순위·모델별 순위·인용 출처)를 붙였습니다. 없는 것은 만들지 않았습니다 — 언급이 없는 제품은 `0/6`으로 정직하게 표시됩니다.
2. **`/ranking` 순위 탭 = 100% 쇼핑 제품 전용** — 상단 탭은 `전체` + 102개 쇼핑 카테고리(가로 스크롤). 장소·쇼핑 플랫폼 탭 0건. 시상대 `2위 · 1위(크게) · 3위` + 4위 이하 리스트 + 가격 슬롯. 전체 탭은 상위 30개까지 표시.
3. **`/explore` 둘러보기 = 실제 쇼핑몰 구조**
   - **메인 기획전 배너 캐러셀**: ① 이주의 만장일치 1위(AI 6/6) ② 급상승 주목 제품(delta 상승) ③ 광고 없는 쇼핑 카테고리(102개·983개). 좌우 화살표·터치 스와이프(가로 스크롤 스냅)·`1 / 3` 인디케이터·도트·자동 넘김(5초)·**일시정지/재생** 버튼·키보드 ←/→.
   - **중간 큐레이션 띠배너**: “스토어 링크를 붙여넣으면…” CTA → `/verify`.
   - **가로 카테고리 칩 103개** + **정렬 셀렉트**(`인기순` · `AI 합의 높은 순` · `급상승순`) — 서버 `?cat=&sort=&page=` 반영, 셀렉트 변경 시 자동 이동.
   - **반응형 상품 그리드**: 모바일 2열 · 데스크톱 4열, 1:1 썸네일(네이버 쇼핑 API `image` 연결 시 실제 사진, 미연결 시 카테고리 아이콘+모노그램 플레이스홀더 — 가짜 이미지 0건), 카테고리 라벨, 2줄 상품명, **`AI N/6 추천 · 광고 없음`** 배지, 가격 슬롯(`최저가` 또는 `가격 비교 ↗`), 페이지당 24개 + **더 보기**(`?page=`).
   - 카드 클릭 → `/check/{slug}` (한글 슬러그는 퍼센트 인코딩, 301 아님).
4. **`/api/price` 네이버 쇼핑 Open API 확장** — 최저가(`lprice`)와 함께 공식 상품 썸네일(`image`) 반환. 키가 없으면 기존처럼 `configured:false` + `가격 비교 ↗` 정직 폴백.
5. **기존 정상 기능 보존** — 홈 오늘의 대결(실제 쇼핑 제품끼리)·위젯·검증 결과·`/verify`·`/extension`·`/about`·`?sim=error`·스마트스토어 URL 오매핑 수정·`/api/badge`·`/api/resolve-url`·`sitemap.xml`(997개 `/check` URL)·기존 `/check/{slug}` 29개(장소·플랫폼 포함 SEO/링크 유지, 순위·둘러보기에서만 제외).

---

## 화면

| 갈래 | 경로 | 내용 |
| --- | --- | --- |
| **팩트쇼핑(홈)** | `/` | “오늘은 무엇을 찾아볼까요?” + 통합 검색. 3카드 위젯: **오늘의 대결**(실측 같은 카테고리 제품 맞대결) · **순위**(이주의 인기 제품 1·2·3위, 제품만) · **둘러보기**(대표 인기 제품). |
| **제품 검증** | `/verify` | “정말로 괜찮은 제품일까요?” + 스토어 링크/제품명 입력. 오늘의 비교(제품) · 실시간 인기(top 5, 제품). |
| **검증 결과** | `/check/{slug}` (997개) · `/check?q=…` | 3초 결론 + 가격 슬롯 + 할 일 3버튼 → AI 6곳 합의 순위(제품별 질문·모델별 순위) → 인용 출처 1줄 + 더 보기 → 순위 변화(4주) → 대체 1위 비교 → 구매 전 체크리스트(localStorage) → 관련 제품. 새 카탈로그 제품은 전용 OG가 없어 공용 `/og/check.png` 사용. |
| **둘러보기** | `/explore` | 메인 배너 캐러셀(3) · 띠배너 · 카테고리 칩 103 · 정렬 3종 · 상품 그리드(2/3/4열) · 더 보기 페이지. |
| **순위** | `/ranking` | `전체` + 102개 쇼핑 카테고리 탭(가로 스크롤) · 시상대 `2위·1위·3위` + 4위 이하 리스트 · 가격 슬롯. |
| **확장·소개** | `/extension`, `/about` | 확장 zip·5단계 설치·시뮬레이터 유지. `/about`에 v3 카탈로그 API 경로 추가. |
| **기타** | `/api/badge`, `/api/price`, `/api/resolve-url`, `/api/health`, `/sitemap.xml`, `/robots.txt`, `/og/*.png` | `?sim=error` 폴백 배너 유지. 모든 카드에 `출처: GenRank.com`·에디션·방법론 v7.2. |

### 수집한 쇼핑 카테고리 102개 (GenRank `name_ko`)

- **전자기기(18)**: 스마트폰·태블릿 / 컴퓨터·노트북 / 오디오·헤드폰 / 카메라·사진 / 웨어러블·스마트워치 / 게이밍 하드웨어 / 스마트홈 기기 / TV·디스플레이 / 공유기·네트워크 기기 / 프린터·스캐너 / 저장장치·메모리 / 충전기·보조배터리 / 전자책 리더기 / 드론·액션캠 / 프로젝터·홈시어터 / 키보드·마우스·주변기기 / 스피커·홈오디오 / 휴대폰 케이스·액세서리
- **홈·리빙(15)**: 가구 / 매트리스 / 침구·타월 / 대형 가전 / 소형 주방가전 / 커피머신 / 조리도구·베이킹용품 / 식기·드링크웨어 / 청소기·로봇청소기 / 공기청정기·냉난방 가전 / 홈 데코·인테리어 소품 / 조명 / 수납·정리용품 / 세제·청소용품 / 공구·DIY 장비
- **패션(11)**: 신발·스니커즈 / 핸드백·지갑 / 캐리어·여행가방 / 시계 / 주얼리 / 애슬레저·운동복 / 아우터·재킷 / 언더웨어·베이직 / 선글라스·안경 / 청바지·데님 / 패션 잡화
- **뷰티(17)**: 스킨케어 / 클렌징 / 토너·패드 / 세럼·앰플 / 크림·로션 / 마스크팩 / 선케어·자외선 차단제 / 베이스 메이크업 / 립 메이크업 / 아이 메이크업 / 헤어케어 / 두피·탈모 케어 / 향수 / 배스·바디케어 / 면도·그루밍 / 구강 케어 / 뷰티 디바이스·스타일링 기기
- **건강(6)**: 비타민·영양제 / 스포츠 영양 보충제 / 일반의약품·상비약 / 가정용 건강 측정기기 / 마사지·리커버리 기기 / 수면 용품
- **식품·음료(13)**: 커피 / 차(티) / 스낵·과자 / 초콜릿·캔디 / 탄산음료·주스 / 에너지·스포츠 음료 / 맥주 / 와인 / 유제품·대체유 / 소스·조미료 / 라면·간편식 / 시리얼·아침식사 식품 / 아이스크림·빙과
- **베이비·키즈(7)**: 유모차·카시트 / 수유·이유 용품 / 기저귀·물티슈 / 유아 가구·아기침대 / 베이비 스킨케어·목욕용품 / 장난감 / 인형·피규어
- **반려동물(6)**: 강아지 사료·간식 / 고양이 사료·간식 / 반려동물 장난감 / 미용용품 / 하우스·이동장·배변용품 / 건강·영양제
- **스포츠·아웃도어(6)**: 캠핑·등산 장비 / 홈트레이닝·피트니스 기구 / 자전거·사이클링 장비 / 러닝화·러닝 장비 / 골프 장비 / 낚시 장비
- **문구·사무(3)**: 펜·필기구 / 노트·다이어리 / 미술용품

### 결론 배지 규칙 (`conclusionFor`)

| tone | 배지 | 조건(스냅샷 실측) | 예 |
| --- | --- | --- | --- |
| good | **추천 신뢰 높음** / `믿고 볼 후보` | 언급 4곳 이상 & 평균 3.5위 이하 | 에어팟 프로 3(6/6·2.17위) |
| compare | **대체 1위와 비교 추천** / `상위 후보와 나란히 비교` | 언급 3곳 이상(위 조건 미달) | 라운드랩 자작나무 선크림(5/6·3.8위) |
| caution | **AI 언급 적음** / `광고·후기 주의` | 언급 1곳 이하 | 라네즈 네오 쿠션(1/6) |
| neutral | **언급 보통 — 직접 비교 추천** | 언급 2곳 | 다이슨 에어랩(2/6) |

---

## URL 버그 수정 (스마트스토어 링크 → 엉뚱한 상품 방지 — v2 유지)

**증상**: `https://smartstore.naver.com/singlegadget/products/12990038046?NaPm=…` 입력 시 판매자 슬러그가 상품명으로 쓰여 `토리든 다이브인 세럼`으로 튀는 문제.

**수정**: 추적 파라미터 제거 → 쇼핑몰 링크에서는 판매자 슬러그·상품 번호를 절대 상품명으로 쓰지 않고 허용 호스트만 4초 타임아웃 `og:title` 조회 → 봇 차단·로그인·429·타임아웃은 거부 → 읽지 못하면 302 없이 정직한 직접 입력 화면(`data-url-unreadable`). 엄격 매칭(정확한 이름·별칭, 비율 제한 포함, 핵심 토큰 전부, 케이스·필름·중고 가드). 2026-12-25 라이브 실측에서 스마트스토어가 차단 페이지를 반환 → 정직 안내 화면(토리든 결과 0건)으로 동작합니다.

---

## 최저가 + 썸네일 표시 · 네이버 쇼핑 검색 Open API

| 항목 | 내용 |
| --- | --- |
| 엔드포인트 | `GET /api/price?q=상품명` → Worker가 `https://openapi.naver.com/v1/search/shop.json?query=…&display=12&sort=asc` 조회 |
| 시크릿 | `NAVER_CLIENT_ID` · `NAVER_CLIENT_SECRET` (Cloudflare Worker 시크릿) |
| 캐시 | Cache API **5분** (`price_seconds: 300`) + 페이지 `s-maxage=300` |
| 응답 | `{ ok, configured, matched, amount, amountText, mall, title, link, image, offers[3], links:{naver,danawa}, source, cached, note }` |
| 연결 시 표시 | 가격 슬롯 **`최저가 ○○,○○○원 · 판매처`** + 둘러보기 카드 1:1 썸네일에 실제 상품 사진(`image`) 자동 표시 |
| 미연결/미일치 시 | 숫자를 지어내지 않고 **`가격 비교 ↗`** + 네이버 쇼핑 / 다나와 정확한 상품명 검색 링크, 썸네일은 카테고리 아이콘·모노그램 플레이스홀더 |
| 정직성 규칙 | 케이스·필름·거치대·중고·리퍼 등 액세서리/중고 상품 제외, 상품명 토큰 60% 이상이 실제 제목에 포함된 상품만 후보. 일치 없으면 `matched:false` |

**켜는 방법 (코드 수정 없음)**
```bash
cd /workspace/work/factbadge
printf '%s' "<NAVER_CLIENT_ID>"     | ./node_modules/.bin/wrangler secret put NAVER_CLIENT_ID
printf '%s' "<NAVER_CLIENT_SECRET>" | ./node_modules/.bin/wrangler secret put NAVER_CLIENT_SECRET
```
현재 라이브: `configured:false` — 가격 비교 링크 + 플레이스홀더 표시.

---

## 캐시 · ETag · 폴백

- 같은 이름의 `/api/badge` 판독은 5분 Cache API, 이후 GenRank `ETag`/`If-None-Match` 재검증(304면 본문 0), 응답 자체도 ETag 304.
- GenRank 429·503·네트워크 오류 → 직전 정상 응답 → 스냅샷(`2026-52 주 · 2026-12-20 에디션`) 순 폴백 + 상단 노란 배너(`data-fallback-banner`).
- `?sim=error`를 붙이면 API 호출 없이 같은 폴백 배너를 재현(페이지·`/api/badge`).

---

## 크롬 확장 프로그램 (Manifest V3, v1.0.0 — 기존 zip 유지)

`extension/` 9파일을 `scripts/build_zip.py`로 묶어 `public/downloads/factbadge-extension-v1.0.0.zip`(29,272B)으로 제공합니다. 배지는 쿠팡·네이버 쇼핑·네이버 지도·카카오맵의 상품명·장소명 옆에 붙고, 클릭하면 인용 출처 1줄·대체 1위·판독 카드 링크가 열립니다. 확장에는 시크릿이 없고 Worker의 `/api/badge`만 호출합니다.

---

## 프로젝트 구조

```
src/
  worker.js              라우터: / · /verify · /explore · /ranking · /check[/{slug}] · /extension · /about
                         + /api/badge · /api/price · /api/resolve-url · /api/health · sitemap/robots
  snapshot.json          GenRank 실측 스냅샷(3.19MB, gzip 284KB): 항목 997 · 제품 983 · 쇼핑 카테고리 102 · 그룹 10
  lib/config.js          사이트·4탭 내비·그룹 라벨·정렬 3종·FAQ
  lib/data.js            URL 파싱 · 엄격 매칭 · 카테고리 탭/순위/둘러보기(정렬·페이지) · 오늘의 대결(제품 전용)
  lib/urlmeta.js         og:title/<title> 안전 조회 (4s 타임아웃, 허용 호스트, 로그인/차단 감지)
  lib/price.js           네이버 쇼핑 검색 Open API · 최저가 + image · 5분 캐시 · 정직 폴백
  lib/genrank.js         GenRank API v2 · 5분 캐시 · ETag · 스냅샷 폴백 · 엄격 pickEntity
  lib/payload.js         스냅샷/실시간 → payload + conclusionFor()
  lib/render.js          SSR: 홈·검증·둘러보기(v3 배너/칩/정렬/그리드)·순위(제품 전용)·결과·URL 실패·확장·소개·sitemap
  lib/icons.js           선형 SVG 아이콘(쇼핑백+체크 브랜드 아이콘 포함)
public/
  styles.css             화이트 · 웜그레이 · 잉크 · 딥그린 · 포인트 블루/앰버 · Pretendard · 그라데이션 0
                         v3: 배너 캐러셀 · 띠배너 · 카테고리 칩 · 정렬 · 상품 그리드(모바일 2 / 데스크톱 4) · 페이저
  app.js                 체크리스트(localStorage) · 공유 · 할 일 · 확장 시뮬레이터 · 캐러셀(자동/일시정지/스와이프) · 정렬 자동 제출
  favicon.svg · vendor/fonts/PretendardVariable.woff2 · og/*.png 33장 · downloads/factbadge-extension-v1.0.0.zip
extension/               manifest.json · content.js · popup.html · popup.js · icons/*
scripts/
  collect_catalog.py     GenRank v2 실측 수집: --plan(질문 선택) / --fetch(원본 캐시 _build/raw) / --build(제품별 최적 질문·합의·인용·대체·추이)
  merge_snapshot.py      구 29개 항목(_build/legacy_snapshot.json) + 신규 카탈로그 → src/snapshot.json
  build_snapshot.py      (v1 시드 29개용, 보존)
  curation.json · make_og.py · make_icons.py · build_zip.py · serve_local.mjs
  test_unit.mjs          단위·회귀 테스트 70개
  e2e.py                 라이브 E2E 179개 (HTTP/SSR + Playwright 데스크톱 1440×900 · 모바일 390×844)
qa-shots/                v3-*.png · e2e-results.json
```

## 로컬 실행 · 검증

```bash
export PATH=/workspace/node22/bin:$PATH
node scripts/test_unit.mjs                         # UNIT 70/70
./node_modules/.bin/wrangler deploy --dry-run --outdir dist
python3 scripts/e2e.py                             # 라이브 E2E 179/179
# 카탈로그 재수집(선택)
python3 scripts/collect_catalog.py --plan && GENRANK_API_KEY=… python3 scripts/collect_catalog.py --fetch
python3 scripts/collect_catalog.py --build && python3 scripts/merge_snapshot.py
```

## 검증 (2026-12-25, 라이브)

- **단위·회귀 70 / 70** — 카탈로그 102개·제품 983개, 카테고리 탭(플랫폼/장소 0), 정렬 3종, 페이지네이션, 오늘의 대결 제품 전용, 한글 슬러그 경로, 스마트스토어 URL·엄격 매칭·가격 탈락/이미지·결론 배지·pickEntity.
- **라이브 E2E 179 / 179** (`qa-shots/e2e-results.json`) — HTTP/SSR + Playwright 데스크톱·모바일.
  - `/ranking`: 제품 전용 103탭·시상대 DOM `2·1·3`·1위 중앙 크게·가격 슬롯 30개·장소/플랫폼 0건.
  - `/explore`: 배너 3장·`1 / 3`·자동 넘김(5.6초 후 `2 / 3`)·일시정지 후 고정·‹›·도트·모바일 스와이프 `2 / 3`, 띠배너, 칩 103개(가로 스크롤), 정렬 3종(서버 재정렬 확인), 데스크톱 4열·모바일 2열, 카드 24개(배지·가격 슬롯·플레이스홀더, `<img>` 0), 더 보기 페이지 2, 카드 클릭 → `/check/…`.
  - 새 한글 슬러그 제품 페이지 200 + 3초 결론 + AI 6곳 합의 + 인용 + 대체 4 + 4주 추이, sitemap `/check` 997개, 24개 샘플 전부 200, 콘솔 오류 0, 가로 오버플로 0.
- **대표 스크린샷**: `qa-shots/v3-mobile-explore.png`(그리드 `v3-mobile-explore-grid.png`·전체 `v3-mobile-explore-full.png`), `v3-desktop-explore.png`(그리드 `v3-desktop-explore-grid.png`), `v3-desktop-ranking.png` (+ `v3-desktop-home.png`, `v3-mobile-home.png`, `v3-mobile-ranking.png`, `v3-desktop-check.png`, `v3-mobile-verify-result.png` 등).
- **배포**: Worker `factbadge` · https://factbadge.helpaboutflux.workers.dev · Version ID `6454d1d0-f8c5-4cc3-8ad4-2dbd083178e6` (최종).
- **한계**: 네이버 키 미설정 → 썸네일은 플레이스홀더, 가격은 `가격 비교 ↗`. GenRank 질문 하나가 카테고리 상위 10개 전부를 언급하지는 않으므로 일부 제품은 정직하게 `AI 0/6`(배지 회색)로 표시됩니다. `/explore` 전체 탭은 41페이지(24개씩)로 나뉩니다.
