# 팩트쇼핑 (FACT shopping) — 정말로 괜찮은 제품일까요?

**AI 6곳 합의 순위 · 인용 출처 1줄 · 최저가 비교로 고르는 광고 없는 제품 검증 서비스.**

GenRank.com API v2가 매주 측정한 한국어 색인 AI 6곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing)의 답변에서 합의 순위·인용 출처·대체 1위를 뽑고, 결과 맨 위에 **3초 결론 + 바로 할 일 3버튼 + 가격 슬롯**을 배치한 **웹 서비스 + 크롬 확장(MV3)** 세트입니다. (2026-12-25 FactBadge → FACT shopping v2 전면 리뉴얼)

- **라이브 웹**: https://factbadge.helpaboutflux.workers.dev (Worker 이름·URL 유지)
- **4탭**: `팩트쇼핑` `/` · `제품 검증` `/verify` · `둘러보기` `/explore` · `순위` `/ranking`
- **크롬 확장 내려받기**: https://factbadge.helpaboutflux.workers.dev/downloads/factbadge-extension-v1.0.0.zip (`29,272 bytes`, v1.0.0 — 기존 zip 그대로 유지)
- **데이터 기준**: GenRank API v2 · 방법론 v7.2 · `2026-52 주 · 2026-12-20 에디션`
- **스택**: Cloudflare Worker(SSR + 정적 자산 + Cache API) + 바닐라 JS · 빌드 도구 없음 · 비용 0원

---

## 화면 (손그림 시안 4화면 반영)

| 갈래 | 경로 | 내용 |
| --- | --- | --- |
| **팩트쇼핑(홈)** | `/` | "오늘은 무엇을 찾아볼까요?" + 통합 검색(`제품명 또는 스토어 링크 입력`). 3카드 위젯: **오늘의 대결**(실측 같은 카테고리 1·2위 맞대결 — 2026-12-25는 갤럭시 S26 울트라 vs 아이폰 18 프로 맥스) · **순위**(이주의 인기 제품 1·2·3위) · **둘러보기**(대표 인기 제품 프리뷰). 카드마다 가격 슬롯. |
| **제품 검증** | `/verify` | "정말로 괜찮은 제품일까요?" + 스토어 링크/제품명 입력. **오늘의 비교**(duel) · **실시간 인기**(top 5) · 링크 처리 안내. |
| **검증 결과** | `/check/{slug}` (29개), `/check?q=…` | 맨 위 **3초 결론 카드**(결론 배지 + 최저가/가격 비교 ↗ + 바로 할 일 3버튼: ① 대체 1위와 비교 ② 최저가 · 실구매 후기 확인 ③ 구매 전 체크 저장) → **AI 6곳 합의 순위**(카테고리 순위·6곳별 순위·질문) → **인용 출처 1줄 + 원문 더 보기** → 최근 4주 추이 → **대체 1위 비교**(카드마다 가격 슬롯) → **구매 전 체크리스트**(localStorage) → 관련 제품 카드. |
| **둘러보기** | `/explore` | 히어로: `이주의 1위 제품` 하이라이트 + 우측 **광고 없는 제품 찾기** 카드. 카테고리 필터(전체 제품·전자기기·뷰티·패션·식품·음료·쇼핑 플랫폼·장소·지도). 인기 제품 3열 카드(가격 슬롯 + AI 합의 순위 + 클릭 시 검증 결과). |
| **순위** | `/ranking` | 카테고리 탭(전체·전자기기·뷰티·패션·쇼핑 플랫폼·장소·지도) · **`이주의 ○○ 순위` 시상대(2위 · 1위(가운데 크게) · 3위)** — 각 카드에 AI 합의 지표 + 가격 슬롯(제품=최저가/가격 비교, 장소=지도에서 보기, 플랫폼=서비스 보기) + 4위 이하 리스트. |
| **확장·소개** | `/extension`, `/about` | 기존 크롬 확장 zip·5단계 설치·시뮬레이터 유지. `/about`에 URL 처리·최저가 연동·캐시/폴백·합의 지표 방법론. |
| **기타** | `/api/badge`, `/api/price`, `/api/resolve-url`, `/api/health`, `/sitemap.xml`, `/robots.txt`, `/og/*.png`(33) | 확장·개발자용 API, 상태, 색인, OG 카드. 모든 카드에 `출처: GenRank.com`·에디션·방법론 v7.2 표기. `?sim=error` 폴백 배너 유지. |

### 결론 배지 규칙 (`conclusionFor`)

| tone | 배지 | 조건(스냅샷 실측) | 예 |
| --- | --- | --- | --- |
| good | **추천 신뢰 높음** / `믿고 볼 후보` | 언급 4곳 이상 & 평균 3.5위 이하 | 에어팟 프로 3(6/6·2.17위), 갤럭시 S26 울트라, 토리든 세럼, 쿠팡 |
| compare | **대체 1위와 비교 추천** / `상위 후보와 나란히 비교` | 언급 3곳 이상(위 조건 미달) | 서울숲(5/6·4.2위), 네이버 쇼핑, 뉴발란스 530 |
| caution | **AI 언급 적음** / `광고·후기 주의` | 언급 1곳 이하 | 라네즈 네오 쿠션(1/6), LG 코드제로 A9(1/6) |
| neutral | **언급 보통 — 직접 비교 추천** | 언급 2곳 | 다이슨 에어랩(2/6·1위), 에스쁘아 쿠션 |

---

## URL 버그 수정 (스마트스토어 링크 → 엉뚱한 상품 방지)

**증상**: `https://smartstore.naver.com/singlegadget/products/12990038046?NaPm=…` 입력 시 판매자 슬러그 `singlegadget`이 상품명으로 쓰여 `토리든 다이브인 세럼`(/check/torriden-serum)으로 튀었습니다.

**수정**
1. `extractFromUrl` — 추적 파라미터(`NaPm`, `ct`, `nl-*`, `utm_*`, `n_*`, `fbclid` 등) 제거 후 `cleanUrl` 저장. `smartstore.naver.com/{seller}/products/{id}`, `brand.naver.com/…`, `coupang.com/vp/products/{id}`, 11번가·G마켓·SSG·무신사 등 **쇼핑몰 링크에서는 판매자 슬러그·상품 번호를 절대 상품명으로 쓰지 않음**(`needsFetch: true`). 검색 결과 URL의 `query`/`q` 파라미터와 지도 `/search/{장소}`만 이름으로 사용. 허용 목록 외 호스트는 가져오지도 추측하지도 않음.
2. `urlmeta.js` — 허용된 쇼핑 호스트만 **4초 타임아웃** + 브라우저 UA로 `og:title`→`<title>` 조회·정리(스마트스토어 판매자 꼬리·`쿠팡!` 등 사이트 접미사 제거). 봇 차단·에러·로그인·429·타임아웃 페이지는 제목 후보에서 거부.
3. **읽지 못하면 정직하게**: 상품명을 얻지 못하면 `/check?q=<url>`은 302 없이 **“링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요”** 화면(`data-url-unreadable`, `data-reason`)을 띄우고 직접 입력 폼(`#q-direct`)만 제공. `api/badge?url=`도 `matched:false` + 같은 메시지. (2026-12-25 라이브 실측: Cloudflare Worker egress에서 스마트스토어가 로그인/타임아웃 페이지로 응답 → 정직 안내 화면, 토리든 결과 0건)
4. **엄격 매칭**: `matchSnapshot`은 정확한 이름·별칭(점수 1.0/0.98), 길이 비율 ≥ 0.6의 포함 관계, 모든 핵심 토큰 일치 + 스펙/색상 토큰 무시만 허용(자동 리다이렉트 기준 `≥ 0.8`). `케이스·필름·거치대·중고·리퍼` 수식어가 붙은 질의는 본품으로 매핑하지 않음. GenRank 실시간 검색(`pickEntity`)도 `exact/name/alias/website/domain` 중 실제 문자열이 닮은 항목만 신뢰(`sound/semantic` 추측 금지, 별칭 유사도 검증, 케이스 가드).

---

## 최저가 표시 · 네이버 쇼핑 검색 Open API

| 항목 | 내용 |
| --- | --- |
| 엔드포인트 | `GET /api/price?q=상품명` → Worker가 `https://openapi.naver.com/v1/search/shop.json?query=…&display=12&sort=asc` 조회 |
| 시크릿 | `NAVER_CLIENT_ID` · `NAVER_CLIENT_SECRET` (Cloudflare Worker 시크릿) |
| 캐시 | Cache API **5분** (`price_seconds: 300`) + 페이지 `s-maxage=300` |
| 응답 | `{ ok, configured, matched, amount, amountText, mall, title, link, offers[3], links:{naver,danawa}, source, cached, note }` |
| 연결 시 표시 | **`최저가 ○○,○○○원 · 판매처`** — 검증 결과 결론 카드·최저가 슬롯, 둘러보기 카드/히어로, 순위 시상대·리스트, 오늘의 대결/비교, 대체 추천 카드, 관련 제품 카드 전부 |
| 미연결/미일치 시 | 숫자를 지어내지 않고 **`가격 비교 ↗`** + 네이버 쇼핑 / 다나와 정확한 상품명 검색 링크 (`data-price="compare"`) |
| 정직성 규칙 | 케이스·필름·거치대·중고·리퍼 등 액세서리/중고 상품 제외, 상품명 토큰 60% 이상이 실제 제목에 포함된 상품만 후보. 일치 없으면 `matched:false` |

**켜는 방법 (코드 수정 없음)**
```bash
cd /workspace/work/factbadge
printf '%s' "<NAVER_CLIENT_ID>"     | npx wrangler secret put NAVER_CLIENT_ID
printf '%s' "<NAVER_CLIENT_SECRET>" | npx wrangler secret put NAVER_CLIENT_SECRET
curl -s https://factbadge.helpaboutflux.workers.dev/api/health | grep -o '"configured":[a-z]*'
```
설정되면 다음 요청부터 모든 가격 슬롯이 `data-price="live"` + `최저가 …원 · 판매처`로 렌더되고, `/api/price`가 `configured:true`로 응답합니다. (현재 라이브: `configured:false` — 가격 비교 링크만 표시)

---

## 캐시 · ETag · 폴백

- 같은 이름의 `/api/badge` 판독은 5분 Cache API, 이후 GenRank `ETag`/`If-None-Match` 재검증(304면 본문 0), 응답 자체도 ETag 304.
- GenRank 429·503·네트워크 오류 → 직전 정상 응답 → 스냅샷(`2026-52 주 · 2026-12-20 에디션`) 순 폴백 + 상단 노란 배너(`data-fallback-banner`).
- `?sim=error`를 붙이면 API 호출 없이 같은 폴백 배너를 재현(페이지·`/api/badge`).

---

## 크롬 확장 프로그램 (Manifest V3, v1.0.0 — 기존 zip 유지)

`extension/` 9파일을 `scripts/build_zip.py`로 묶어 `public/downloads/factbadge-extension-v1.0.0.zip`(29,272B)으로 제공합니다. 배지는 쿠팡·네이버 쇼핑·네이버 지도·카카오맵의 상품명·장소명 옆에 붙고, 클릭하면 인용 출처 1줄·대체 1위·판독 카드 링크가 열립니다. 확장에는 시크릿이 없고 Worker의 `/api/badge`만 호출합니다. `/extension` 페이지에서 설치 방법·시뮬레이터를 볼 수 있습니다.

---

## 프로젝트 구조

```
src/
  worker.js              라우터: / · /verify · /explore · /ranking · /check[/{slug}] · /extension · /about
                         + /api/badge · /api/price · /api/resolve-url · /api/health · sitemap/robots
  snapshot.json          GenRank 실측 스냅샷(154KB): 항목 29 · 인용 118 · 에디션 2026-52 주
  lib/config.js          사이트·4탭 내비·둘러보기/순위 탭·FAQ
  lib/data.js            URL 파싱(추적 제거·판매자 슬러그 금지) · 엄격 matchSnapshot · 랭킹/오늘의 대결
  lib/urlmeta.js         og:title/<title> 안전 조회 (4s 타임아웃, 허용 호스트, 로그인/차단 감지)
  lib/price.js           네이버 쇼핑 검색 Open API · 5분 캐시 · 액세서리/중고 제외 · 정직 폴백
  lib/genrank.js         GenRank API v2 · 5분 캐시 · ETag · 스냅샷 폴백 · 엄격 pickEntity
  lib/payload.js         스냅샷/실시간 → payload + conclusionFor()
  lib/render.js          SSR: 홈·검증·둘러보기·순위·결과(3초 결론+할일)·URL 실패·확장·소개·sitemap
  lib/icons.js           선형 SVG 아이콘(쇼핑백+체크 브랜드 아이콘 포함)
public/
  styles.css             화이트 · 웜그레이 · 잉크 · 딥그린 · 포인트 블루/앰버 · Pretendard · 그라데이션 0
  app.js                 체크리스트(localStorage) · 공유 복사 · 할 일 앵커 강조 · 확장 시뮬레이터
  favicon.svg            쇼핑백+체크   vendor/fonts/PretendardVariable.woff2   og/*.png 33장
  downloads/factbadge-extension-v1.0.0.zip
extension/               manifest.json · content.js · popup.html · popup.js · icons/*
scripts/
  curation.json · build_snapshot.py · make_og.py · make_icons.py · build_zip.py · serve_local.mjs
  test_unit.mjs          단위·회귀 테스트 61개 (URL 파싱·엄격 매칭·og:title·가격·결론·pickEntity)
  e2e.py                 라이브 E2E 133개 (HTTP/SSR + Playwright 데스크톱 1440×900 · 모바일 390×844)
qa-shots/                v2-*.png · e2e-results.json
```

## 로컬 실행 · 검증

```bash
export PATH=/workspace/node22/bin:$PATH
node scripts/test_unit.mjs                         # UNIT 61/61
npx wrangler deploy --dry-run --outdir dist
node scripts/serve_local.mjs 8793                  # http://127.0.0.1:8793
python3 scripts/make_og.py                         # OG 33장 재생성
python3 scripts/e2e.py                             # 라이브 E2E 133/133
```

- `.dev.vars.example`: `GENRANK_API_KEY`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`(빈 값).
- `_build/`, `.dev.vars`, `.wrangler/`, `dist/`, `node_modules/`는 `.gitignore`.

## 검증 (2026-12-25, 라이브)

- **단위·회귀 61 / 61** (`node scripts/test_unit.mjs`)
  - 스마트스토어 URL: 추적 제거·슬러그 차단·og:title 성공 시 Galaxy로만 매칭 / 429·로그인·캡차·타임아웃 → 실패 / 가격 액세서리·중고 제외 / 결론 배지 / pickEntity 엄격성.
- **라이브 E2E 133 / 133** (`qa-shots/e2e-results.json`): HTTP/SSR 86 + Playwright 데스크톱 30 + 모바일 17.
  - 4탭 200, 홈 3위젯(오늘의 대결·순위 1·2·3위·둘러보기), 둘러보기 히어로/필터/3열 15카드, 순위 시상대 DOM `2·1·3` + 1위 중앙 크게 + 카테고리 탭, 결과 결론 배지 4종·할 일 3버튼·가격 슬롯(비교 9개/14개/15개/16개), `/api/price` `configured:false`, 배지 API·캐시·304, 스마트스토어 URL 회귀(리다이렉트 0·`data-result` 0·토리든 0건·직접 입력 안내·직접 입력으로 Galaxy 검증), 확장 zip 200, OG PNG, 이모지 0, 디자인 토큰, 콘솔 오류 0, 가로 오버플로 0.
- **대표 스크린샷**: `qa-shots/v2-mobile-home.png`, `v2-desktop-home.png`, `v2-desktop-explore.png`, `v2-desktop-ranking.png`, `v2-mobile-verify-result.png` (+ `v2-desktop-check.png`, `v2-desktop-url-fail.png`, `v2-desktop-verify.png`, `v2-mobile-explore.png`, `v2-mobile-ranking.png`, `v2-mobile-verify.png`, `v2-mobile-url-fail.png`, `v2-mobile-home-full.png`).
- **배포**: Worker `factbadge` · https://factbadge.helpaboutflux.workers.dev (URL 유지) · Version ID `3739196f-0555-43a6-85c3-68489de9beb9` (최종).
- **한계**: 네이버 키가 아직 Worker에 없어 라이브 가격은 전부 `가격 비교 ↗` 상태. 키를 넣으면 코드 수정 없이 최저가 슬롯이 켜집니다. 스마트스토어는 Cloudflare Worker egress에서 로그인/차단 페이지로 응답해 현재는 정직한 직접 입력 안내로 동작합니다(og:title 성공 경로는 단위 테스트·목으로 검증).
