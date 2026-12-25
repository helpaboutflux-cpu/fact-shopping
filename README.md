# 팩트배지 (FactBadge) — 광고 옆 진실 한 줄

**쇼핑몰·지도에서 광고 대신, AI 6곳 합의 순위와 인용 출처 1줄을 바로 확인하세요.**

GenRank.com API v2가 매주 측정한 한국어 색인 AI 6곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing)의 답변에서 **합의 순위·인용 출처·함께 언급된 대안**을 뽑아, 보던 상품·장소 이름 옆에서 바로 보여 주는 **공개 웹 서비스 + 크롬 확장 프로그램(MV3)** 세트입니다.

- **라이브 웹**: https://factbadge.helpaboutflux.workers.dev
- **크롬 확장 내려받기**: https://factbadge.helpaboutflux.workers.dev/downloads/factbadge-extension-v1.0.0.zip (`29,272 바이트`, v1.0.0)
- **확장 설치 안내**: https://factbadge.helpaboutflux.workers.dev/extension
- **데이터 기준**: GenRank API v2 · 방법론 v7.2 · `2026-52 주 · 2026-12-20 에디션`
- **스택**: Cloudflare Worker(SSR + 정적 자산 + Cache API) + 바닐라 JS · 빌드 도구 없음 · 비용 0원
- **GitHub**: `helpaboutflux-cpu/factbadge` 저장소 생성 시도 → GitHub 연결 권한이 `createRepository`를 허용하지 않아 **403**. 로컬 git 커밋 완료(아래 “저장소” 참고).

---

## 무엇을 하는 도구인가

| 갈래 | 경로 | 하는 일 |
| --- | --- | --- |
| **홈** | `/` | 첫 화면에서 상품·브랜드·장소 이름 또는 쿠팡·네이버 URL을 넣어 바로 판독. 웹 시뮬레이터에서 쿠팡 상품·네이버 쇼핑·지도 장소에 **배지가 붙는 모습**을 누르며 체험. 확장 프로그램 내려받기. 그룹별 판독 카드 29개. |
| **판독 카드** | `/check/{slug}` (29개) | 6곳 합의 순위(카테고리 순위·전체 개수·지난주 대비·최근 4주), AI 6곳별 순위, 질문 원문, **인용 출처 1줄**(URL·제목·도메인·어떤 AI의 몇 위 답변인지), 인용 도메인 통계, 대체 1위 비교, 구매 전 체크리스트(localStorage), 공유 링크 복사, GenRank 원문 링크, 출처·에디션·방법론 표기. |
| **이름 검색** | `/check?q=…` | 스냅샷에 있는 이름·URL이면 `/check/{slug}`로 302. 없는 이름이면 Worker가 GenRank API v2를 실시간 호출해 같은 판독 카드를 SSR로 그리고, 상품이 없으면 빈 결과 상태와 추천 판독을 보여 줌. |
| **확장 프로그램** | `/extension` | `factbadge-extension-v1.0.0.zip` 내려받기, 5단계 설치 안내(압축 해제 → `chrome://extensions` → 개발자 모드 → 압축해제된 확장 로드), 동작 사이트 표, 팝업 설명, 권한·개인정보 표, FAQ, 구성 파일. 배지 미리보기 시뮬레이터 포함. |
| **소개** | `/about` | 데이터 출처·AI 6곳 패널·사용한 GenRank API 경로 표·합의 지표 계산·캐시/ETag/폴백·개인정보. |
| **기타** | `/api/badge?q=…`, `/api/health`, `/sitemap.xml`, `/robots.txt`, `/og/*.png` | 확장·개발자용 배지 JSON, 상태, 크롤링·색인, 1200×630 OG 카드 33장. |

### 판독 카드 29개 (그룹 5)

- **쇼핑·플랫폼(6)**: 쿠팡 · 네이버 쇼핑 · 무신사 · 컬리(마켓컬리) · 배달의민족 · 토스
- **전자기기(7)**: 애플 에어팟 프로 3 · 소니 WH-1000XM6 · 삼성 갤럭시 S26 울트라 · 애플 아이폰 18 프로 맥스 · 다이슨 에어랩 · LG 코드제로 오브제컬렉션 A9 · 다이슨 V15 디텍트
- **뷰티·패션(7)**: 라네즈 네오 쿠션 더 글로우 · 토리든 다이브인 세럼 · 에스쁘아 비벨벳 커버 쿠션 · 비플레인 녹두 클렌징폼 · 뉴발란스 530 · 무신사 스탠다드 · 나이키 페가수스 41
- **식품·음료(2)**: 스타벅스 · 농심 신라면
- **장소·지도(7)**: 성수동 카페거리 · 서울숲 · 광안리 해수욕장 · 부산 해운대해수욕장 · 남산 · 경복궁 · N서울타워

스냅샷에는 AI 인용 **118건**(항목별 최대 5건), 항목별 대체 1위 4개, 함께 언급된 항목 5개, 인용 도메인 6개, 최근 4주 순위가 들어 있습니다. 모든 값은 `scripts/build_snapshot.py`가 GenRank API v2 원본에서 계산한 실측치입니다.

---

## GenRank.com API v2 연동

| 용도 | 엔드포인트 | 쓰는 곳 |
| --- | --- | --- |
| 완료 주차·신선도 확인 | `GET /runs?language=ko&weeks=2` | Worker 1시간 Cache API → 상단 안내 배너 |
| 이름 → 항목 찾기 | `GET /entities/search?q=…&language=ko&limit=6` | `/api/badge` 실시간 판독 (관련도 + 질문 수 가중치로 항목 선택) |
| 항목 요약 | `GET /entities/{id}/overview?language=ko` | 카테고리 순위·질문·함께 언급·인용 도메인·4주 추이 |
| 질문별 AI 6곳 답변 | `GET /questions/{slug}/results?language=ko` | 6곳별 순위(합의 지표) + 인용 URL 1줄 + 인용 더 보기 |
| 카테고리 상위 후보 | `GET /categories/{key}/rankings?language=ko&limit=10` | 대체 1위 비교 + 지난주 순위(스냅샷 빌드) |

- **키 보관**: `GENRANK_API_KEY`는 Cloudflare Worker 시크릿으로만 저장 (`wrangler secret put GENRANK_API_KEY`). 웹 HTML·`/api/badge` 응답·확장 zip·저장소 어디에도 키가 없습니다(빌드 산출물 전체에서 `grk_`/키 값 0건 확인). 확장은 우리 Worker의 `/api/badge`만 호출합니다.
- **합의 지표**: `mentioned` = AI 6곳 중 이 항목을 답에 넣은 곳 수, `meanRank` = 언급한 AI들의 항목 순위 평균, `bestRank` = 최고 순위, `rank1` = 1위로 꼽은 AI 수. 질문별 6곳 응답의 `entities[].rank`에서 직접 계산합니다.
- **카테고리 순위**: GenRank `overview.categories[]` 중 가장 구체적인(level≥2) 최상위 카테고리의 `rank / total`. 지난주 값은 `categories/{key}/rankings`의 `previous_rank`(스냅샷)와 4주 추이에서 확인합니다.
- **인용 출처 1줄**: 이 항목을 상위에 꼽은 AI 답변의 `citations[]` 중 항목명·별칭과 맞는 페이지를 먼저, 없으면 다른 답변의 인용을 1건씩 골라 중복을 제거합니다(`genrank.com` 자체 인용 제외).
- **모든 판독 카드·배지·팝오버**에 `출처: GenRank.com`, 측정 주(`2026-52 주 · 2026-12-20 에디션`), 방법론 버전(`v7.2`), GenRank 원문 링크(항목 `/ko-kr/e/{slug}` · 질문 `/ko-kr/q/{slug}` · 카테고리 `/ko-kr/c/{key}`)를 표시합니다.

---

## 캐시 · ETag · 폴백

- 같은 이름의 `/api/badge` 판독은 **5분 Cache API**(`fresh`면 `cached:true`, `X-FactBadge-Cache: hit`)로 바로 응답합니다.
- 5분이 지나면 GenRank에 **`If-None-Match`(강한 ETag)** 로 재검증하고, 304면 본문 0으로 이전 응답을 재사용합니다. 항목·질문에는 1주일 동안 마지막 정상 응답을 보관해 ETag 재검증과 폴백에 씁니다.
- `/api/badge` 응답 자체도 안정 필드 기준 **ETag**를 만들고 `If-None-Match`에 304를 돌려줍니다(타임스탬프·캐시 플래그는 ETag에서 제외).
- GenRank가 **429(요청 한도)·503·네트워크 오류**를 반환하면 ① 같은 이름의 직전 정상 응답 → ② 없으면 빌드 시점 번들 스냅샷 순서로 같은 화면을 그리고, 상단에 노란 폴백 안내(`data-fallback-banner`)를 띄웁니다.
- **`?sim=error`** 를 붙이면 API를 호출하지 않고(좁은 범위: 실행 시뮬레이션) 같은 폴백 안내와 스냅샷 결과를 재현합니다. 페이지·`/api/badge` 모두 지원.
- 빈 결과는 `matched:false` + `suggestions[]`로 내려가고 웹은 “찾지 못했어요” 상태와 추천 판독 카드를 보여 줍니다.

---

## 크롬 확장 프로그램 (Manifest V3)

`extension/` 원본(README 포함 9파일)을 `scripts/build_zip.py`로 묶어 `public/downloads/factbadge-extension-v1.0.0.zip`으로 정적 제공합니다.

| 파일 | 역할 |
| --- | --- |
| `manifest.json` | MV3 · `permissions: ["activeTab","storage"]` · `host_permissions`: Worker + `*.coupang.com` · `*.shopping.naver.com` · `map.naver.com` · `map.kakao.com` · content script(4개 사이트) · action popup · 아이콘 16/32/48/128 |
| `content.js` | 페이지의 상품명·장소명 추출 → Worker `/api/badge?q=…` → **상품명·장소명 옆에 배지**(`AI 합의 1위 · 출처 보기`)를 Shadow DOM으로 주입(사이트 CSS와 격리, 중복 주입 방지 `#factbadge-badge-host`, 제목을 못 찾으면 우하단 플로팅 배지). 클릭 시 고정 팝오버: 카테고리 순위 `1위 / 298`, `AI 6곳 중 6곳이 답에 넣음 · 평균 2.17위`, 질문, **인용 출처 1줄**(URL 링크), 대체 1위, `출처: GenRank.com · 2026-52 주`, 판독 카드·GenRank 원문 링크. 5분 로컬 캐시(`fb.cache.<name>`). SPA 이동을 2.5초 간격으로 ~1분 감시해 이름이 바뀌면 다시 붙임. |
| `popup.html` / `popup.js` | 툴바 아이콘 팝업. `activeTab`으로 현재 탭 제목·주소에서 이름을 뽑아 자동 판독(쿠팡·네이버 쇼핑·네이버 지도·카카오맵), 직접 검색, 결과(순위·6곳별 순위·인용 출처 1줄·대체 1위·`출처: GenRank.com`·에디션·방법론), 빈 결과 추천, 실패 재시도. content.js와 같은 `fb.cache.*` 키로 5분 캐시 공유. |
| `icons/icon16·32·48·128.png` | 딥그린 `#047857` + 흰 방패 체크 |

**설치(개발자 모드, 압축해제 로드)**: zip 내려받기 → 압축 해제(`factbadge-extension-v1.0.0/`) → `chrome://extensions` → 개발자 모드 켜기 → “압축해제된 확장 프로그램을 로드” → 폴더 선택 → 쿠팡·네이버 쇼핑·지도 페이지 새로고침.

확장에는 시크릿이 전혀 없고(정적 검사 `grk_` 0건), 사이트에서 읽은 상품·장소 이름 한 줄만 Worker로 보냅니다.

---

## 디자인

- **에디토리얼 툴**: 화이트 `#FFFFFF` · 웜그레이 `#F5F5F4` · 잉크 `#111827` · 검증 딥그린 `#047857` · 주의 앰버 `#B45309`. 그라데이션 0, 유리 상자 0, 색 띠 카드 0, 이모지 0.
- **Pretendard Variable** 자체 호스팅(`public/vendor/fonts/PretendardVariable.woff2`), 모든 아이콘은 선형 SVG(`src/lib/icons.js`).
- 모바일 390×844 우선: 히어로 → 검색 → 시뮬레이터 → 3단계 안내 → 판독 목록 → 데이터 기준. 결과 카드는 모바일 1열 → 760px 이상 2열(카테고리 순위 | AI 6곳 합의). 가로 넘침 0(E2E 검증).
- 배지 스타일은 웹 시뮬레이터·확장 content script·팝업이 같은 값(딥그린 테두리·연그린 배경·방패 체크)을 씁니다.

---

## 프로젝트 구조

```
src/
  worker.js              Cloudflare Worker 라우터 (SSR + /api/badge + ETag + 304 + /api/health + sitemap/robots)
  snapshot.json          GenRank 실측 스냅샷(154KB): 항목 29 · 인용 118 · 에디션 2026-52 주
  lib/config.js          사이트·내비·확장 사이트·FAQ 상수
  lib/icons.js           선형 SVG 아이콘
  lib/util.js            HTML escape
  lib/data.js            입력/URL 파싱 · 스냅샷 매칭/추천 · 표기 헬퍼
  lib/payload.js         스냅샷/실시간 응답 → 하나의 배지 payload · 체크리스트 템플릿
  lib/genrank.js         GenRank API v2 호출 · 5분 캐시 · ETag 재검증 · 폴백 스냅샷 · /runs 신선도
  lib/render.js          SSR 렌더러(홈/판독 카드/확장/소개/404/robots/sitemap + 시뮬레이터)
  lib/meta.json          확장 zip 크기·sha256 (build_zip.py가 갱신)
public/
  styles.css             스타일시트(에디토리얼 시스템)
  app.js                 시뮬레이터 탭·배지 팝오버 · 체크리스트(localStorage) · 공유 복사 · URL 검색어 추출
  favicon.svg
  vendor/fonts/          PretendardVariable.woff2
  og/*.png               OG 카드 33장 (홈·확장·소개·check 기본 + 항목 29)
  downloads/factbadge-extension-v1.0.0.zip
extension/
  manifest.json · content.js · popup.html · popup.js · icons/*.png
scripts/
  curation.json          판독 항목 29 · 그룹 5 · 체크리스트 템플릿
  build_snapshot.py      GenRank API v2 원본 수집(_build/raw 캐시) → 합의·인용·대안·추이 집계 → src/snapshot.json
  make_icons.py          확장 아이콘 4종 + favicon.svg
  build_zip.py           extension/ → public/downloads zip + meta.json
  make_og.py             1200×630 PNG OG 카드
  serve_local.mjs        로컬 프리뷰(Miniflare + public 정적)
  e2e.py                 라이브 E2E 77개 (HTTP/SSR + Playwright 데스크톱·모바일 + 스크린샷)
qa-shots/                mobile-home.png · mobile-result.png · desktop-sim.png · desktop-extension.png · e2e-results.json
```

## 로컬 실행 · 재빌드

```bash
npm install                                   # wrangler 4.86 (Node 20+)
GENRANK_API_KEY=... python3 scripts/build_snapshot.py   # 주 1회 스냅샷 갱신 [--force] [--only slug]
python3 scripts/make_icons.py && python3 scripts/build_zip.py && python3 scripts/make_og.py
npx wrangler deploy --dry-run --outdir dist
node scripts/serve_local.mjs 8793             # http://127.0.0.1:8793
E2E_BASE=https://factbadge.helpaboutflux.workers.dev python3 scripts/e2e.py
```

- `_build/`(API 원본 캐시·로그), `.dev.vars`, `.wrangler/`, `dist/`, `node_modules/`는 `.gitignore`에 포함됩니다.
- 시크릿은 `wrangler secret put GENRANK_API_KEY`로만 주입하며 `.dev.vars.example`에는 빈 값만 둡니다.

## 배포

```bash
npx wrangler deploy
printf '%s' "$GENRANK_API_KEY" | npx wrangler secret put GENRANK_API_KEY
```

- Worker 이름 `factbadge` · `workers_dev = true` · Static Assets `public/` (`ASSETS`) · `compatibility_date = "2026-05-03"`.
- 배포 후 `https://factbadge.helpaboutflux.workers.dev/api/health`에서 `api_key_configured: true`, 에디션, zip 크기를 확인합니다.

## 검증 (2026-12-25)

- **E2E 77 / 77 통과** (`qa-shots/e2e-results.json`): HTTP/SSR 40개 + Playwright 데스크톱 1440×900 21개 + 모바일 390×844 16개.
  - 검증 항목: SSR 본문·고유 `<title>`/`meta description`/canonical/`og:image`/JSON-LD, 29개 판독 카드 200 + 출처 줄, sitemap 32 URL(판독 29), robots 허용, `/api/health`, `/api/badge` 실시간·5분 캐시·ETag 304·`?sim=error` 플래그, 빈 결과 상태, 키워드/URL 302, 실시간 `/check?q=`, OG PNG, 이모지 0, 디자인 토큰, 시크릿 비노출, 확장 zip(29,272B·MV3·9파일), 데스크톱/모바일 검색→판독→체크리스트 localStorage 영속→공유 복사, 시뮬레이터 탭·배지 팝오버(뷰포트 내), 콘솔 오류 0, 가로 오버플로 0.
- **확장 정적 검사**: `node --check extension/content.js extension/popup.js public/app.js src/worker.js src/lib/*.js` 모두 통과, `manifest.json` JSON 파싱·MV3 필드 확인, zip `testzip()` 정상.
- **시크릿 비노출**: 저장소·`public/`·`extension/`·zip·`dist/worker.js`·라이브 HTML/JSON에서 `grk_` 및 키 값 0건.
- **대표 스크린샷**: `qa-shots/mobile-home.png`, `qa-shots/mobile-result.png`, `qa-shots/desktop-sim.png`, `qa-shots/desktop-extension.png` (+ `mobile-extension.png`).

## 저장소

- 로컬 git: `work/factbadge` · 브랜치 `main` · 커밋 메시지 `feat: 팩트배지(FactBadge) — 쇼핑몰·지도 광고 옆 AI 6곳 합의 순위 + 인용 출처 1줄 웹 서비스 + 크롬 확장(MV3)`.
- `gh repo create helpaboutflux-cpu/factbadge` 와 REST `POST /user/repos` 모두 **403 `Resource not accessible by integration`** 으로 저장소를 만들 수 없어 push는 보류했습니다. GitHub 연결에 저장소 생성 권한이 생기면 `git remote add origin https://github.com/helpaboutflux-cpu/factbadge.git && git push -u origin main` 한 번으로 올라갑니다.

## 한계와 다음에 할 수 있는 것

- GenRank 색인의 이름 커버리지 밖인 상품은 “찾지 못했어요”로 끝납니다(추천 판독 카드로 이어짐). 실시간 판독은 질문 결과 호출이 실패하면 개요의 질문 모델 통계로 합의를 대신 계산합니다.
- 쿠팡·네이버·카카오맵 DOM은 수시로 바뀌므로, `content.js`의 `SELECTORS`와 `cleanTitle` 규칙으로 제목을 못 찾으면 우하단 플로팅 배지로 대체하고 팝업 검색을 안내합니다.
- 확장은 크롬 웹 스토어가 아닌 압축해제(개발자) 설치 방식입니다. 스토어 등록에는 개발자 계정·심사가 필요합니다.
- 현재 라이브 실시간 조회는 개발 트랙 키 한도(분당 30 · 일 1,000) 안에서 5분 캐시와 스냅샷 폴백으로 보호하고 있습니다.
