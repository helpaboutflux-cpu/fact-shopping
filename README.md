# 팩트쇼핑 (FACT shopping) — 정말로 괜찮은 제품일까요?

**AI 6곳 합의 순위 · 인용 출처 1줄 · 최저가 비교로 고르는 광고 없는 제품 검증 서비스.** (2026-12-28 **v5.5** — **사용 순간·재방문 루프 + 실측 반전 팩트 + 주간 AI 합의 변동 추적 + 항목별 GenRank 원문 링크 + 페이지별 메타/사이트맵 + 느린 응답 2.5초 안내**: ① 첫 화면 부제·메타·`/verify`·`/cart`·`/about`에 구체적 사용 순간 *"쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자"* 명시 ② `/cart`·`/check/{slug}`에 **지난주 대비 주간 AI 합의 변동 추적**(`src/prevweek.json` ↔ `src/snapshot.json` 실시간 비교: 애플 에어팟 프로 3 `6/6 → 4/6`, 공통 880개 중 AI 합의 변동 342개) + 목표가 도달 알림 안내 ③ `src/lib/findings.js` **실측 반전 팩트 5종**을 `/explore` 상단 슬림 띠 · `/ranking` 상단 한 줄 · `/about#findings` 상세 · 홈 푸터 SSR에 노출(하드코딩 0, 모든 수치 실시간 계산 + 항목별 `genrank.com` 원문 링크) ④ 모든 카드·랭킹 행·제품 상세 옆에 **해당 항목/질문/카테고리 `genrank.com` 원문 링크** 직접 연결 ⑤ `/`·`/explore`·`/ranking`·`/verify`·`/cart`·`/about`·`/check/{slug}` 페이지별 고유 `title`·`description`·`canonical`·`og:*`·JSON-LD + `/sitemap.xml` 995개 `/check/{slug}` URL + 개별 OG 카드 110개 ⑥ 모든 클라이언트 비동기 호출(`/api/resolve`·`/api/cart-ocr`·`/api/price`·`/api/reviews`·`/api/reco-card`·`/api/fragments`)에 **2.5초 초과 시 인라인 안내** *"응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요"* + `[다시 시도]`·`[취소]`(AbortController 중단)) / 2026-12-27 **v5.4** — **유튜브·네이버 블로그 링크 3초 검증(`POST /api/resolve`)**: oEmbed·`og:title` 제목 정리 → 제품 981개 한영 별칭 매칭, 후보 1개면 `/check/{slug}` 바로 이동(출처 배지)·여러 개면 선택 목록·없으면 정직한 `순위에 없음` · 허용 호스트·IP·리다이렉트 SSRF 방어) / 2026-12-27 **v5.3** — 홈·검증·순위·상세 정밀 다듬기 + 전 페이지 공통 마스터 카드 B/C(`--mc-*`) + N일 최저가 자동 배지·목표가 알림 + 한영 별칭 검색 + 공통 3컬럼 푸터 / 2026-12-27 **v5.2** — 장바구니 캡처 4단계 OCR(`POST /api/cart-ocr`) + 확정 손그림 홈·검증·순위·상세 + 개별 제품 사진 585/598 / 2026-12-27 **v5.1** — **제품 상세에 통합된 AI 편향·거품 진단(`#radar-check`)** + **저장·장바구니 통합 '내 목록'**: ① `/check/{slug}` 최저가 박스 바로 아래에 `이 제품의 편향·거품 진단` 블록 — 인용 출처 편중(블로그·커뮤니티 ≥50%·100% 강조) · AI 엔진 불일치(국내 AI만/글로벌 AI만/편차) · 고순위 vs 저합의(1~3위인데 언급 ≤2) · 4주 순위 급변동(±10계단+)을 실측 근거·인용 도메인·엔진명·GenRank.com 원문 링크와 함께 표시. 신호 0개 제품은 `특이 편향 신호 없음`, 0/6 등은 `데이터가 적어 단정 어려움`으로 정직 안내. ② 카드(`/explore` · `/` · `/ranking`)에 신호가 걸린 제품만 절제된 태그 1개, `/cart` 각 항목에 레이더 경고 1줄 통합 ③ `/radar` 항목은 `/check/{slug}#radar-check`로 직행 + 상단 통합 안내 ④ **저장(북마크)+장바구니 단일 '내 목록'**(`factbadge.cart.v1`, 최대 20개): 기존 `factbadge.v1.bookmarks` 자동 무손실 병합(중복 제거) · `/saved` → 301 `/cart` · 헤더 단일 진입점(내 목록 아이콘 1 + 배지 1, 5탭) · 카드/상세의 찜+담기 버튼을 단일 `담기/담김` 토글로 통합 · 홈 재방문 섹션 1개로 통합 · 예시 목록 6개(Sony ZV-E10 II 레이더 경고 포함)) / 2026-12-27 **v5.0** — **AI 거품·편향 탐지기 `/radar`** + **장바구니 팩트 진단기 `/cart`** + GenRank 1차 심사(35.6/80) 기술 감점 전수 수정: ① 모든 페이지·카드 첫 HTML에 실제 `genrank.com` 원문 링크 + `출처: GenRank.com · 2026-52 주` 표기 ② `/` 첫 HTML visible text **447자 → 8,000자+** (대표 검증 결과 카드·반전 리포트·인기 검증 제품·카테고리별 AI 1위 표·팩트 점수 기준·FAQ) + 페이지별 고유 title/description/og:image/canonical ③ 홈 첫 화면에 완성된 대표 검증 결과(`애플 에어팟 프로 3` — AI 6/6·팩트 점수·최저가·별점) + 다음 행동 3버튼(최저가 판매처 열기·대체 1위 비교하기·관심 상품 저장·가격 변동 추적) + 내 저장 목록/장바구니 재방문 영역 ④ `/radar`: 스냅샷 실측에서 인용 출처 편중·국내 vs 글로벌 AI 불일치·고순위 저합의·4주 급변동 4종 자동 계산(홈에 오늘의 반전 리포트 3건) ⑤ `/cart`: localStorage 최대 10개 장바구니 → 유지/교체 검토/직접 확인 필요 판정 + 같은 카테고리 1순위 1클릭 교체 + 실측 최저가 둘 다 있을 때만 절약액 합산 + `?items=` 공유 ⑥ 전 페이지 `+ 장바구니 담기`·헤더 개수 배지·느린 응답 1.5초 안내(`AI 6곳·최저가 확인 중… 조금 걸리고 있어요`) · 단위 197/197) / 2026-12-27 **v4.8** — **가격 변동 이력 자동 누적(KV)**: 무료 KV `PRICE_CACHE`에 `pricehist:v1:<상품명>` 키로 하루 1회(KST) 최저가 스냅샷 `{ date, price, store }`을 최대 60일 누적(같은 날 중복 저장 방지·TTL 60일, 크론·유료 DB·추가 Serper 호출 0) → `/api/price` 응답에 `price.history` 배열 · `/check/{slug}` 가격 변동 추이 그래프가 기록 2개 이상이면 실제 곡선+**최근 변동 ▼/▲ 금액(％)·최저~최고 범위·관측 기록** 요약 행(`.pdp-price-facts`)을, 1개면 기존 정직 기준선을 그림 + 코드 점검 버그 수정 3건(`/explore` 검색어에 색인 글자가 없을 때 전체 983개를 결과로 속이던 문제 → 0건 빈 상태 · `/check` 빈 검색어 `<title>` `‘’ — 순위에 없음` → `검색어가 비어 있어요` · 상품 사진 로딩 실패 시 깨진 이미지 → `data-fb-mono` 모노그램 플레이스홀더로 교체) · 단위 187/187 · 라이브 QA 54/54 · TTFB 43–59ms) / 2026-12-27 **v4.7** — 곳곳에 **부드러운 모션 애니메이션**: 공용 모션 토큰 `--ease-flow: cubic-bezier(0.22,1,0.36,1)` · `--dur-fast 240ms / --dur-med 420ms / --dur-draw 650ms` · `--stagger 55ms`, `html.fb-anim` 점진적 스크롤 리빌(상단 즉시·55ms 스태거, 2.6s 페일세이프, JS 꺼짐/`prefers-reduced-motion`이면 최종 상태 그대로) · 원형 팩트 점수 게이지 650ms 스윕+히어로 점수 카운트업 · 순위 변화/안정성 SVG 라인 드로우(화면 좌표 실측 길이)+영역 페이드+점 스태거 · 점수 분석 인라인 아코디언 `grid-template-rows` 펼침/접힘+셰브런 회전 · 오늘의 비교 공개 스프링 · 찜 하트 팝 스프링(탭할 때만) · 카드/원형 아이콘/CTA 택타일 프레스·호버 리프트(이미지 1.03) · 모바일 `/check/이케아` 대체 1위 슬롯 전체 폭 정리) / 2026-12-27 **v4.6** — `/check` 제품 상세 페이지(PDP) **에디토리얼 쇼핑몰 리디자인**(`body.page-check-v46` 스코프: 홈›둘러보기›카테고리›제품명 브레드크럼 · 좌측 스티키 1:1 상품 사진 프레임+찜 하트·공유 · 우측 카테고리/브랜드 아이브로+상태 배지(확정/잠정/브랜드/AI 미언급)+SVG 원형 게이지 팩트 점수 카드+최저가·실구매 구매 박스 · 점수 분석 6카드 3열/모바일 2열+인라인 확장 · AI 6곳 합의 표·판매처 최저가 비교·실사용 후기/영상·인용 출처·팩트 점수 상세 · 하단 같은 카테고리 추천 제품 v4.5 쇼핑카드) + **가격 변동 추이·순위 변화 SVG 라인/영역 그래프**(막대그래프 제거, 실제 관측 1건뿐이면 정직한 기준선+‘관측 시작 · 추후 누적 시 추이 표시’, 실제 4주 순위 이력은 부드러운 곡선+그라데이션 영역) / 2026-12-26 **v4.5** — `/explore` 둘러보기 **실제 쇼핑몰 6열 상품 그리드**(1440px+ 6열 · DeX 4열 · 좁은 태블릿 3열 · 모바일 2열, 정사각 흰 배경 상품 사진 · 인덱스 · 찜 하트 · 카테고리/팩트 점수 1줄 · 상품명 2줄 · 최저가 굵게+판매처 · 별점/리뷰·AI 언급 메타) + **상품 이미지 누락 개선**(Serper Shopping 한영 별칭·세대 표기 매칭, 1회 단순화 2차 쿼리, 사진 전용 동일상품 매칭, Cache API+KV 병렬 peek, `/explore` 1–2페이지 실제 상품 KV 워밍, 실 상품 우선 정렬) + **'이번 주 추천' 카드 상하 2단 레이아웃**(큰 상품 사진 쇼케이스 + 컴팩트 원형 게이지) / 2026-12-26 **v4.4** — `/explore` 둘러보기 에디토리얼 셀렉트숍 매거진 리디자인(웜 페이퍼 `#FAF9F6` · 잉크 `#111318` · SVG 점수 게이지 애니메이션 · 에디토리얼 인덱스 `01–24` · 텍스트 탭 필터 · 사진 확대/카드 부상 모션 · 다크 옵시디언 `#0F1115`, 손그림 4단 흐름·데이터·`/api/fragments` 하이드레이션 그대로) / 2026-12-26 **v4.3** — `실구매 평가(15점)`에 Serper `/search` 유기 결과 **리치 스니펫 별점 연동**(`ratingSummary`: 제품명이 정확히 일치하는 쿠팡·다나와·스마트스토어·공식몰 상품 페이지의 `rating`·`ratingCount`·스니펫 표기만, 목록·블로그·액세서리·중고·다른 모델 차단) + `미연결` → **`별점 없음 · 실사용 후기 N건 · 영상 M건 확인`** 문구 개선 / 2026-12-26 **v4.2** — 전체 속도·렌더링 최적화(SSR은 캐시 hit 가격만 주입 + 클라이언트 비동기 하이드레이션 · 엣지 HTML 캐시 · snapshot 1회 인덱싱 · 정적 자산 immutable 캐시) + 순수 브랜드명 항목 분리(`isBrandEntry` 385개: 메인 순위·추천·비교·둘러보기 인기 순위에서 제외, 브랜드 `/check`는 브랜드 배지·공식몰 링크만, `/api/price` 브랜드명 즉시 반환) / 2026-12-26 **v4.1** — 홈 `오늘의 비교` 카드 썸네일 넘침 수정·위젯/둘러보기 카드 폴리싱 + 둘러보기 배너 배경 이미지 3장(`/banners/*.jpg`) + `/check` 잠정 코멘트 실제 측정 기준 분기 + OG 메타 `팩트쇼핑` 통일 / 2026-12-26 **v4.0** — 사용자 손그림 3장 그대로: 홈 · 검증 결과(`/check/{slug}`) · 둘러보기(`/explore`) 전면 리디자인 + 라이트/다크 테마 + `SERPER_API_KEY` 실연동)

GenRank.com API v2가 매주 측정한 한국어 색인 AI 6곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing)의 답변에서 합의 순위·인용 출처·대체 1위를 뽑고, 결과 맨 위에 **3초 결론 + 바로 할 일 3버튼 + 가격 슬롯**을 배치한 **웹 서비스 + 크롬 확장(MV3)** 세트입니다.

- **라이브 웹**: https://factbadge.helpaboutflux.workers.dev (Worker 이름·URL 유지)
- **5탭 + 통합 내 목록**: `팩트쇼핑` `/` · `제품 검증` `/verify` · `둘러보기` `/explore` · `순위` `/ranking` · `AI 레이더` `/radar` (AI 거품·편향 탐지기) + 헤더 단일 진입점 **내 목록** `/cart` (저장·장바구니 통합 팩트 진단기, 아이콘 1개 + 숫자 배지 1개 · 구 `/saved` → 301)
- **크롬 확장 내려받기**: https://factbadge.helpaboutflux.workers.dev/downloads/factbadge-extension-v1.0.0.zip (`29,272 bytes`, v1.0.0 — 기존 zip 그대로 유지)
- **데이터 기준**: GenRank API v2 · 방법론 v7.3 · `2026-53 주 · 2026-12-27 에디션` · **출처: GenRank.com · 2026-53 주**
- **수집 규모**: **쇼핑 카테고리 102개 · 제품 981개**(구 15개 + 신규 966개) · 인용 1,417건 · 항목 995개(구 `/check` SEO용 플랫폼·장소 14개 포함)
- **스택**: Cloudflare Worker(SSR + 정적 자산 + Cache API) + 바닐라 JS · 빌드 도구 없음 · 비용 0원
- **GitHub 저장소**: https://github.com/helpaboutflux-cpu/fact-shopping (공개 · MIT 라이선스)

## 누가, 언제, 왜 여나 (사용 순간)

- **누가**: **쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자** — 특히 모델명이 비슷한 전자기기(에어팟 프로 3 등), 향·피부 타입이 갈리는 뷰티, 가격대가 넓은 가전을 살 때.
- **언제**: 쇼핑몰에서 결제를 누르기 직전(상품·유튜브·블로그 링크를 복사해 `/verify`나 홈 검색창에 붙이거나 크롬 확장 배지를 클릭), 또는 "지금 많이 찾는 것"을 훑을 때(`/explore`).
- **무엇을 해결하나**: 광고·판매량순 목록과 달리 **AI 6곳이 실제로 같은 결론에 도달했는지(합의 수·평균 순위)와 그 근거 인용 출처 1줄**, **최저가·실사용 후기**를 한 화면에 보여 줍니다. 결과 맨 위 `3초 결론`과 `팩트 점수 /100`으로 "믿고 볼 후보 / 대체 1위와 비교 추천 / AI 언급 적음"을 바로 판단하고, `최저가 보기 · 후기 보기 · 대체 1위와 비교` 3가지 다음 행동으로 이어집니다.
- **왜 다시 오나 (재방문 루프)**: 내 목록(`/cart`)과 제품 상세(`/check/{slug}#week-trace`)에서 **목표가 도달 알림**을 저장하면 가격 도달 시 브라우저에서 알리고, 매주 새 에디션마다 **지난주 대비 주간 AI 합의 변동**(예: 애플 에어팟 프로 3 `6/6 → 4/6`)을 자동 갱신해 보여 줍니다.
- **없는 것은 지어내지 않습니다**: AI 6곳이 언급하지 않은 제품은 `순위에 없음 — AI 미언급 (신제품·미수집 가능)`으로, 브랜드명 항목은 `[브랜드]`로, 가격 미일치는 `가격 비교 ↗`로 정직하게 표시합니다.

## 빠른 시작 (실행 · 테스트 · 배포)

```bash
# 요구 사항: Node.js 22+ · Cloudflare 계정(무료 플랜) · (선택) Serper.dev 무료 키
npm install

# 1) 단위·회귀 테스트 — 네트워크 0 (266/266)
node scripts/test_unit.mjs

# 2) 로컬 실행 — .dev.vars.example을 복사해 빈 값을 채운 뒤 (키 없이도 동작)
cp .dev.vars.example .dev.vars   # GENRANK_API_KEY= / SERPER_API_KEY=
./node_modules/.bin/wrangler dev # http://127.0.0.1:8787

# 3) 배포 — Cloudflare Worker `factbadge` (비용 0원)
./node_modules/.bin/wrangler deploy
printf '%s' "<SERPER_API_KEY>"  | ./node_modules/.bin/wrangler secret put SERPER_API_KEY
printf '%s' "<GENRANK_API_KEY>" | ./node_modules/.bin/wrangler secret put GENRANK_API_KEY

# 4) 라이브 E2E (Playwright · v4.2에서 31/31)
python3 scripts/e2e_v42.py
```

- 시크릿은 Cloudflare Worker 시크릿으로만 넣습니다(코드·저장소·브라우저에 값 0건). 키가 없어도 가격·리뷰 슬롯이 `가격 비교 ↗` 링크로 정직하게 폴백합니다.
- 전체 설명은 아래 **로컬 실행 · 테스트 · 배포** 절을 참고하세요.

---

## v5.5에서 바뀐 것 (2026-12-28 — 사용 순간 · 재방문 루프 · 실측 반전 팩트 · 주간 변동 추적 · 항목별 원문 링크 · 느린 응답 2.5초)

### ① 사용자와 문제 — 누가, 언제 여나 + 재방문 루프
- **구체적인 사용 순간**: *"쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자"* — 홈 첫 화면 부제(`.h52-moment` · 홈 벤토 구조는 그대로) · `<title>`/`description`/`og:description` · `/verify`(`.vf-moment`) · `/cart`(`.ct-moment`) · `/about#who-when` · README에 같은 문장으로 명시합니다(`src/lib/config.js` `USER_MOMENT`).
- **재방문 루프 — 주간 AI 합의 변동 추적**: `src/prevweek.json`(2026-52 주 스냅샷에서 생성한 지난주 비교 기준, `scripts/build_prevweek.mjs`)과 `src/snapshot.json`(2026-53 주)을 `src/lib/weekdiff.js`가 실시간 비교합니다.
  - `/check/{slug}#week-trace`: `지난주 대비 변동` — `AI 합의 6/6 → 4/6 (2곳 감소)` · `카테고리 순위 1위 그대로`, 또는 변동이 없으면 정직하게 `AI 합의 4/6 그대로 (지난주와 같음)` · 이번 주 신규 진입은 `이번 주 신규 진입 — 다음 주 비교 기준으로 저장됨`.
  - `/cart#cart-week-trace`: 내 목록 항목별 지난주 대비 변동 요약(예: `애플 에어팟 프로 3 AI 합의 6/6 → 4/6 (2곳 감소)`) + 항목별 `/check/{slug}#week-trace` · `질문 원문` 링크.
  - **목표가 도달 알림**(`factbadge.targets.v1`, 로그인 불필요 · 알림 권한은 버튼 클릭 시에만)이 `/check/{slug}` 가격 박스와 `/cart` 각 항목에 있고, 주간 추적 블록이 “다음 주 새 에디션에서 자동 갱신 + 목표가 도달 시 브라우저 알림”을 안내합니다.

### ② 데이터의 새 쓰임 — 실측 반전 팩트 (`src/lib/findings.js`)
`src/snapshot.json`(2026-53 주 · 제품 981 · 항목 995 · 인용 1,417건)과 지난주 기준에서 렌더링 때마다 실시간 계산합니다(하드코딩 0). 노출 위치: **`/explore` 상단 슬림 띠**(`#findings` · TOP 3) · **`/ranking` 상단 한 줄 요약**(`.rk-findings`) · **`/about#findings` 상세 5종** · 홈 푸터 SEO 라인(`.h52-findings-line`) — 모두 첫 HTML SSR에 포함되며, 각 사실의 근거 링크는 해당 항목의 실제 `genrank.com/ko-kr/q|e|c/...` 원문으로 연결됩니다.

| # | 실측 반전 팩트 | 실제 수치 (2026-53 주) |
|---|---|---|
| 1 | 인용 출처 편중 | AI 6곳이 인용한 **722건 중 140건(19.4%)** 이 블로그·커뮤니티 글 — 쇼핑·리뷰 플랫폼 179건(24.8%) · 영상 72건(10%) · 공식몰·언론 등 331건(45.8%) · 인용이 붙은 개별 제품 276개/624개 (사례: 메로나 — 인용 2건 모두 블로그·커뮤니티) |
| 2 | 국내 vs 글로벌 AI 불일치 | 국내 AI(네이버 2곳)만 추천 **29개** vs 글로벌 AI 4곳만 추천 **137개**(4.7배) · 둘 다 112개 · 어느 쪽도 언급 0개 346개(55.4%) (사례: 루메나 무드등 SPACE S, 애플 에어팟 프로 3) |
| 3 | 고순위 vs 저합의 | GenRank 카테고리 1~3위인데 AI 6곳 중 2곳 이하만 언급 **114개** — 그중 카테고리 1위인데 0/6 언급 **19개** · 만장일치 6개(1%) · 0곳 언급 346개(55.4%) (사례: 빈츠) |
| 4 | 지난주 대비 주간 변동 | 공통 **880개** 중 AI 합의(언급 수)가 바뀐 항목 **342개** · 카테고리 순위 변경 491개 · 0/6으로 내려간 개별 제품 32개 · 신규 115개 · 이탈 117개 (대표: 필립스 아벤트 스팀 건조 일체형 소독기 5/6→1/6, 애플 에어팟 프로 3 6/6→4/6, Logitech MX Keys S 2/6→5/6) |
| 5 | 4주 순위 급변동 | 4주 최대 상승 **+127계단** VetriScience(136위→9위) · 최대 하락 라네즈 네오 쿠션 더 글로우 −35계단 |

### ③ GenRank.com 연결 — 항목별 원문 링크
- 카드·행 옆에 해당 항목/질문의 실제 `genrank.com` URL을 직접 연결합니다: `/explore` 6열 카드(`GenRank 항목 ↗` + `질문 원문 ↗`) · `/ranking` 1위 포디움·2·3위 미니·4위 이하 모든 행 · 홈 맞춰보세요/추천/순위/인기 급상승 · `/verify` 이번 주 1위 3개 · `/check/{slug}` 상세 상단 `출처: GenRank.com · 2026-53 주` + `GenRank 항목 · 질문 원문 · 카테고리 원문` · `/cart` 각 항목 · 반전 팩트 수치 옆 `근거 원문`(질문/항목/카테고리) · `/explore` 카테고리별 `카테고리 원문` 링크.
- 홈페이지(`/ko-kr`) 링크는 푸터의 사이트 출처 표기에만 남기고, 데이터 옆 출처는 모두 특정 항목 페이지로 이어집니다.

### ④ 검색 노출 — 페이지별 고유 메타 & 개별 URL
| 경로 | `<title>` | `description` | `canonical` | `og:image` | JSON-LD |
|---|---|---|---|---|---|
| `/` | 팩트쇼핑 — 정말로 괜찮은 제품일까요? 결제 직전 3초 제품 검증 · AI 6곳 합의 순위 · 인용 출처 · 최저가 비교 | 사용 순간 + 기능 + 측정 주 | `https://factbadge.helpaboutflux.workers.dev/` | `/og/home.png` | WebApplication + FAQPage |
| `/verify` | 제품 검증 — 정말로 괜찮은 제품일까요? \| 팩트쇼핑 | 사용 순간 + 3초 결론·바로 할 일 | `/verify` | `/og/verify.png` | WebPage |
| `/explore` | 둘러보기 — 전체 쇼핑 제품 \| 팩트쇼핑 (카테고리·검색어별 고유) | 카테고리·검색어별 개수·출처 | `/explore` 또는 `/explore?cat={key}` | `/og/explore.png` | CollectionPage + ItemList |
| `/ranking` | 이주의 인기 제품 순위 — AI 6곳 합의 순위 \| 팩트쇼핑 (카테고리별 고유) | 순위 + 지난주 대비 변동 | `/ranking` 또는 `/ranking?cat={key}` | `/og/ranking.png` | ItemList |
| `/cart` | 내 목록 — 저장·장바구니 한 번에 팩트 진단 \| 팩트쇼핑 | 사용 순간 + 주간 변동·목표가 알림 | `/cart` 또는 `/cart?items=…` | `/og/cart.png` | WebPage |
| `/about` | 소개 — 데이터·방법론·실측 반전 팩트·가격 연동 \| 팩트쇼핑 | 사용 순간 + 데이터 방법론 + `#findings` | `/about` | `/og/about.png` | AboutPage |
| `/check/{slug}` | `{제품명} — {카테고리} AI 6곳 합의 {N}위 \| 팩트쇼핑` | AI 언급 수·순위·인용 도메인·지난주 대비 변동 | `/check/{slug}` | `/og/check-{slug}.png` (110개 제품) 또는 `/og/check.png` | WebPage + about Thing |
| `/radar` | AI 거품·편향 탐지기 — 인용 편중 · AI 엔진 불일치 · 순위 반전 리포트 \| 팩트쇼핑 | 반전 지표 수치 | `/radar` | `/og/radar.png` | WebPage |

- `/robots.txt` → `Sitemap: https://factbadge.helpaboutflux.workers.dev/sitemap.xml`, `/sitemap.xml`은 정적 페이지 8개 + **항목 995개 전부의 `/check/{slug}` URL**(제품 981개 포함)을 `lastmod`(측정 주 시작일)·`changefreq`·`priority`와 함께 나열합니다.
- **대표 개별 URL**: https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3 · https://factbadge.helpaboutflux.workers.dev/check/galaxy-s26-ultra · https://factbadge.helpaboutflux.workers.dev/check/torriden-serum · https://factbadge.helpaboutflux.workers.dev/sitemap.xml

### ⑤ 안정성 — 느린 응답 2.5초 안내 · 타임아웃 · 오류 처리
- 클라이언트 공용 `fbFetchSlow(url, opts, { host, slowMs=2500, onRetry, onCancel })` (`public/app.js`): 응답이 **2.5초(FB_SLOW_MS = 2500)** 를 넘기면 host 안에 인라인 `div.slow-note[data-slow-note]` — **“응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요”** + `[다시 시도]`(`[data-slow-retry]`) + `[취소]`(`[data-slow-cancel]`, `AbortController.abort()`로 요청 자체를 중단) — 를 띄웁니다.
- 적용 범위: **`POST /api/resolve`**(`/verify`·홈 검색창에 유튜브·블로그·스토어 링크를 붙여넣을 때 클라이언트가 먼저 호출) · **`POST /api/cart-ocr`**(장바구니 캡처 4단계 OCR) · **`/api/cart-resolve`** · **`/api/price`·`/api/reviews`** 하이드레이션 · **`/api/fragments`** · **`/api/reco-card`**(홈 추천·순위·내 목록 카드).
- 서버 타임아웃·폴백: 링크 제목 조회 4~5초(유튜브 oEmbed 4.5초 · 네이버 블로그 5초) · Serper 가격·리뷰 6초 · `/check?q=` 실시간 GenRank 조회 450ms 레이스 후 스냅샷 폴백 · HTML `s-maxage=300, stale-while-revalidate=86400` · HTML 캐시 키 `v56` · API 오류·미설정 응답은 장기 캐시하지 않음. 실패 시 가짜 숫자 없이 정직한 오류 문구(`일부 가격·후기를 불러오지 못했어요 — 가격 비교 링크로 확인해 주세요.` · `응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요`).
- `GET /api/health` → `version: "5.5.0"` · `findings`(실시간 one_liner·fact id 목록) · `weekly_tracking`(지난주 기준·변동 집계) · `slow_response`(threshold_ms 2500 · 메시지 · 표면 목록)를 보고합니다.

### ⑥ 버전 · 검증 (2026-12-28)
- `SITE.version = 5.5.0` · `ASSET_V = 55` · `HTML_CACHE_TAG = v56` · `package.json 5.5.0`.
- 지난주 비교 기준: `src/prevweek.json` (`2026-52 주 · 2026-12-20`, 항목 997) — `node scripts/build_prevweek.mjs`로 백업 스냅샷에서 생성.
- 단위·회귀 **266/266** (`node scripts/test_unit.mjs`) — v5.5 신규 테스트(실측 반전 팩트·주간 변동·주간 추적 SSR·항목별 원문 링크·페이지별 메타/JSON-LD/사이트맵·느린 응답 2.5초 안내·README) 포함.

---

## v5.4 · v5.3에서 바뀐 것 (2026-12-27 — 링크 3초 검증 · 정밀 다듬기 · 마스터 카드 B/C · 최저가 배지·목표가 알림)

### v5.4 — 유튜브·네이버 블로그 링크 3초 검증 (`POST /api/resolve`)
- 홈·`/verify` 검색창에 유튜브(`youtube.com/watch` · `youtu.be` · `shorts` · `m.youtube.com`)나 네이버 블로그(`blog.naver.com` · `m.blog` · `blog.me` · `PostView.naver`) 주소를 붙여넣으면 API 키 없이 유튜브 공식 oEmbed(제목·채널) · 네이버 블로그 모바일 `og:title`(5초 타임아웃)로 제목을 읽어 제품 981개와 한영 별칭으로 매칭합니다(`src/lib/linkurl.js` · `src/lib/linkmeta.js`).
- 제목 노이즈(`내돈내산`·`리뷰`·`언박싱`·`추천`·`솔직후기`·`비교`·`협찬`·`광고`·`shorts`·`#태그`·`[...]`·`(...)`·기간/개수 수식)를 `cleanLinkTitle`으로 정리하고 `linkCandidates`로 후보를 찾습니다. 후보 1개면 `/check/{slug}`로 바로 이동(상단 출처 배지 `유튜브 영상에서 확인` / `네이버 블로그에서 확인` + 원문 링크), 여러 개면 짧은 선택 목록, 없으면 정리한 검색어로 `순위에 없음`을 정직하게 안내합니다(가짜 매칭 0).
- `POST /api/resolve` — 링크 하나로 `{ service, title, query, candidates, redirect }` JSON을 반환합니다.
- **SSRF 방어** — 허용 호스트(유튜브·네이버 블로그 도메인)만 fetch, 계정정보·비표준 포트·IP 리터럴·내부 호스트 차단, 리다이렉트는 같은 블로그 호스트만 최대 2회 재검증(`isSafePublicHost` · `isAllowedLinkFetchUrl` · `isAllowedBlogFetchUrl`). 서버·브라우저 어디에도 API 키를 저장하지 않습니다.

### v5.3 — 홈·검증·순위·상세 정밀 다듬기
- 전 페이지 공통 **마스터 카드 B**(가로 스플릿: 이름·메타·에메랄드 점수 알약·큰 가격·북마크 / 우측 1:1 썸네일) · **C**(풀블리드 갤러리) 토큰(`--mc-*`)과 다크모드 오버라이드.
- `/check` · `/cart` · 홈 내 목록에 **N일/N주 최저가 자동 배지**(`priceHistoryStats`, 일일 가격 이력 기반 — 2일↑ `최근 N일 중 최저가 · 이전 대비 ▼/▲ 금액`, 1일차 `오늘 관측 시작`)와 **목표가 알림 인라인 입력**(`factbadge.targets.v1`, 알림 권한은 버튼 클릭 시에만 요청).
- 한영 별칭 검색 매칭(`갤럭시 워치 9` → `samsung-galaxy-watch9`), 가격 경쟁력 점수를 판매처 최저가 기준으로 합리화, 한국어 조사 판별, 인기 급상승 카드 재구성, `/ranking` 1위 포디움·4위 이하 마스터 카드 B, `/verify` 정돈, 공통 3컬럼 푸터 통합.

### 스냅샷 갱신 · 검증 (2026-12-28)
- `src/snapshot.json`을 GenRank API v2 **`2026-53 주 · 2026-12-27 에디션`**(방법론 v7.3)으로 갱신 — 쇼핑 카테고리 102개 · 제품 981개 · 인용 1,417건 · 항목 995개. 수집: `scripts/collect_catalog.py --plan/--fetch/--build` + `scripts/build_snapshot.py` + `scripts/merge_snapshot.py`.
- 단위·회귀 **260/260** (`node scripts/test_unit.mjs` — 2026-53 스냅샷 실측값 기준).

---

## v5.2에서 바뀐 것 (2026-12-27 — 장바구니 캡처 검증 · 확정 손그림 홈/검증/순위/상세 · 개별 제품 사진 585/598)

### 홈페이지(/) 레이아웃 고정 — 앞으로 바꾸지 마 (사용자 확정 손그림)
- `renderHome`(`src/lib/render.js`)의 `h52-*` 마크업과 `public/styles.css` 끝 `v5.2 — 확정 손그림 레이아웃` 블록이 **고정 레이아웃**입니다. 사용자가 "홈페이지는 이렇게 하고 앞으로 바꾸지 마"라고 확정했으니, 기능을 더할 때도 이 구조(히어로 + 벤토 5카드 + 접힌 SEO)는 유지합니다.
- 구성: 헤더(팩트쇼핑 / 홈·검증·둘러보기·순위 / 내 목록 아이콘·다크모드) → 히어로 `이 [휴대폰] 정말 괜찮은 제품일까요?` + 검색 바(`제품명 또는 URL 입력`) + 모드 3알약(`검증`·`탐색`·`장바구니`) + 장바구니 캡처 스캐너(`data-cart-scan-host`, 장바구니 모드에서만 표시)
- 벤토 1행: `맞춰보세요.`(VS 2분할, 클릭 시 점수·승자 공개) + `추천 >`(제품명·점수 알약·최저가·1:1 사진). 2행: `순위 >`(카테고리 셀렉트 + 1위 가로형 + 2·3위) · `인기 급상승 >`(실제 4주 상승 알약) · `내 목록 >`(첫 항목 사진·점수 알약·정직한 상태 알약·가격 / 비면 장바구니 캡처·상품 담기)
- 하단: `카드 편집` 알약(표시·숨김·순서, localStorage `factbadge.home.layout.v1`) + `팩트쇼핑 알아보기`(`/about`) → 접힌 `<details class="h52-seo-fold">` 안에 인기 요약 8 · 카테고리별 AI 1위 16줄 · 점수 산정 기준 · FAQ(JSON-LD FAQPage 포함) · `출처: GenRank.com · 측정 주` 보존
- 히어로 칩 라벨(`HERO_CHIPS`)은 `이 [___] 정말 괜찮은 제품일까요?` 문장에 붙는 제품·용품 명사만(휴대폰·이어폰·노트북·스킨케어·가전·신발·커피·캠핑용품). 단독 활동어(캠핑·뷰티·패션 등)는 단위 테스트로 금지합니다.
- 상단 내비게이션: 별도 **레이더 탭 제거** (`NAV` 4개). `/radar` 페이지는 북마크·심사 호환으로 유지(푸터의 작은 링크로만 진입). 제품 상세 `#radar-check` 편향·거품 진단 블록은 그대로.

### 장바구니 검증 (`검증` 안 `장바구니` 모드 · `POST /api/cart-ocr`)
- 진입: 홈 모드 3알약의 `장바구니`, `/verify`의 `제품`/`장바구니` 2알약(장바구니 모드: 큰 둥근 드롭존 + `이미지 가이드` + 원형 → 분석 버튼 + `텍스트·링크로 직접 붙여넣기`), `/cart` 상단 `장바구니 캡처 올리기` 카드.
- 4단계 무료 폴백 OCR·비전 (`src/lib/cartocr.js`): ① Cloudflare Workers AI `@cf/meta/llama-3.2-11b-vision-instruct`(`wrangler.toml` `[ai] binding = "AI"`) → ② OCR.space `OCREngine=2`·`language=auto`(`OCRSPACE_API_KEY` 시크릿) → ③ OpenRouter `:free`(`nvidia/nemotron-3.5-super-vl:free` → `openrouter/free`, `OPENROUTER_API_KEY`) → ④ 브라우저 자체 Tesseract.js `kor+eng`(`public/vendor/tesseract/` 로컬 vendoring). 서버 1~3차가 모두 실패/미설정이면 클라이언트가 자동으로 4차를 실행하고, OCR 원문을 `/api/cart-ocr {text}` 파서로만 보내 상품명을 추출합니다.
- **이미지·키는 저장·로깅하지 않습니다**(`cartOcrStatus` 는 설정 여부만 불리언으로 노출). 1차 Workers AI 는 Cloudflare 대시보드에서 라이선스 동의 전까지 `license` 상태로 폴백합니다.
- 흐름: 캡처(드래그·파일 선택·`Ctrl+V`) → 엔진 정직 표시 → 확인·수정 체크리스트(`이 상품 N개로 진단할까요?`, 체크 해제·상품명 수정·수동 추가) → `한 번에 팩트 진단` → `GET /api/cart-resolve?names=` 로 slug 매칭 → localStorage `factbadge.cart.v1`(최대 20)에 담고 `/cart?items=` 로 이동.

### /verify 확정 손그림 (`page-verify-v52`)
- 중앙 제목 `정말 최고의 제품일까요?`(최고의 밑줄) + 둥근 검색 바(`제품명 또는 URL 입력` + `URL 붙여넣기` 칩 + → 버튼) + `제품`/`장바구니` 2알약.
- 2열 카드: `이번 주 최고의 제품`(1위 가로형: 이름·점수 알약·별점·굵은 가격·사진 + 2·3위 미니) / `팩트쇼핑에서 쇼핑하기`(`가격 비교, 최고의 제품을 바로 찾아보세요.` + 기울어진 알약 3개: `4주간 1위`, `하락세 입니다`, `최근 4주간 최저가예요`).
- 장바구니 모드 제목: `정말 최고의 제품만 선택했을까요?`.

### /explore·/ranking 카드 확정 손그림 + 점수 패리티
- `/explore` 6열 미니 카드 4요소: 1:1 사진(좌상단 담기 아이콘 · 우상단 원형 팩트 점수 배지) · 제품명 2줄 · 굵은 `220,000원 부터`/`가격 비교` · 작은 1줄 `AI 6/6` + 레이더 앰버 점 + 우측 `GenRank ↗`. 번호·카테고리·판매처·`외 N곳`·카드별 출처 2줄 제거(섹션 상단 출처 1회).
- `/ranking`: 중앙 제목 `이 주의 [카테고리 ▾] 순위 알아보기` + 포디움(1위는 항상 중앙 가장 높은 가로형, 2·3위는 좌우 세로형 미니; CSS grid `1fr auto` + 1위 `grid-row: 1 / span 2`) + `AI 합의 N위` / `GenRank N위` 라벨 구분.
- **팩트 점수 패리티**: `checkScorePeers`/`checkFactScore` 를 export 해 `/check`·`/explore 이번 주 추천`·`홈 추천`·`홈 내 목록`·`/api/reco-card` 가 같은 함수·같은 표본으로 점수를 계산하고, `잠정` 여부도 함께 표기합니다.
- 최근 찾아본 전환: `GET /api/reco-card?view=explore|home|list|rank` — 서버 렌더 카드로 통째로 교체(타 제품 판매처 잔존·빈 아이콘·점수 불일치 원천 제거). 가격·리뷰 캐시를 채운 뒤 한 번 더 갱신해 `/check` 최종 점수로 수렴합니다.

### /check (`page-check-v46`) 단순화
- `점수 분석` 6카드(`AI의 순위` · `GenRank.com 순위` · `순위 안정성` · `가격 경쟁력` · `실구매 평가` · `인용 출처`)만 두고, **카드를 누르면 그 카드가 있는 줄 바로 아래에 인라인으로 펼쳐지며 상세**(AI 6곳 모델별 답변·질문, 4주 순위 SVG 그래프, 판매처별 가격·최저가 흐름, 실구매 별점·후기·영상, 인용 도메인·원문)를 보여 줍니다. 접힌 패널도 SSR 첫 HTML 안에 그대로 존재합니다(`data-ck-panels hidden`).
- 하단 중복 상세 섹션·`함께 비교하면 좋은 항목` 그리드 제거 → **`대체 1위 비교`**(+구매 전 체크리스트·공유)와 접힌 `팩트 점수 100점 산정 내역 보기`만 유지. `#radar-check` 는 최저가 박스 아래 그대로.
- 순위 안정성 미니 스파크라인: `preserveAspectRatio="none"` SVG 원이 찌그러지던 문제를 고쳐, **HTML 원 점(`.ck-spark-dot`) + 점선 가이드 3줄 + 시작/끝 주차(`12/06`)·순위(`5위 → 2위`) 라벨**. 큰 4주 그래프·가격 변동 그래프의 점도 같은 비왜곡 원.
- `<` 뒤로가기(`data-ck-back`): 같은 출처 referrer 가 있으면 `history.back()`, 없으면 `/verify` 폴백. `pagehide`/`pageshow(bfcache)` 대응.

### 개별 제품 사진 폴백 맵 (`src/images-fallback.json` · `src/lib/images.js`)
- KV `price:v7` 재사용 + 사진 없는 제품만 Serper `/shopping` → `/images` 1회 보강 → **585/598개** 사진 확보(13개는 정확한 제품 컷을 못 찾아 가짜 이미지 없이 모노그램 플레이스홀더). `fallbackImage(name)` 이 SSR·`/api/price` 응답에 자동 병합합니다.
- 홈 `추천`·`오늘의 비교`·`순위` 카드와 `/verify` `이번 주 최고의 제품` 은 사진이 있는 개별 제품을 우선 노출(`preferWithPhoto`).

## v5.1에서 바뀐 것 (2026-12-27 — 제품 상세 레이더 통합 + 저장·장바구니 단일 '내 목록')

사용자 지시 `"레이더를 별도로 만든거야? 제품 상세정보에 통합하는게 아니라?"` · `"장바구니랑 저장 항목을 통합해야될거같아"`에 따라, `/radar`에만 있던 편향·거품 판정을 개별 제품 화면과 카드에 직접 통합하고 저장·장바구니를 하나의 목록으로 합쳤습니다. 새 수치는 만들지 않았습니다 — 모든 신호는 `src/snapshot.json`(제품 983개 · 인용 1,449건 · AI 엔진 6곳)의 실측 필드에서만 계산합니다.

### 1) 단일 제품 레이더 판정 함수 — `src/lib/radar.js` `diagnoseEntityRadar(entity)`
- `/radar` 전체 집계(`buildRadar`)와 같은 기준을 제품 하나에 적용해 `{ kind, level, shortLabel, headline, detail, evidence, sourceUrl }` 신호 배열을 돌려줍니다(신호 없으면 `[]`).
  1. **citation** — 인용 1건 이상 & 블로그·커뮤니티 ≥50%(100%면 high). 예: Sony ZV-E10 II — `블로그 인용 100%` (tilnote.io · reddit.com · slrclub.win).
  2. **engine** — 국내 AI만(`국내 AI만 추천`) · 글로벌 AI만(`글로벌 AI만 추천`) · 양쪽 편차 ≥50%p(`국내 2/2 · 글로벌 1/4`). 예: 클리오 킬래쉬 슈퍼프루프 마스카라 `국내 AI만 추천`(2/2 vs 0/4).
  3. **contrast** — 카테고리 1~3위인데 AI 언급 ≤2곳. 예: `1위·합의 0/6`. (Samsung Galaxy Ring 등 16개)
  4. **volatility** — 최근 4주 순위 변화 ≥10계단. 예: 어노브 히팅 가드 `+332계단 급등`(338→33→11→6위).
- 개별 제품 598개 중 **330개**에 신호가 걸리고 **268개**는 신호 0개(에어팟 프로 3 · 갤럭시 S26 울트라 · 토리든 다이브인 세럼 등). 순수 브랜드 385개 · 장소·플랫폼 항목은 판정 대상에서 제외합니다.

### 2) 제품 상세 `/check/{slug}` · `/check?q=` 통합 — `id="radar-check"`
- **최저가·실구매 박스 바로 아래, 점수 분석 위**에 `이 제품의 편향·거품 진단` 블록을 배치(우측 정보 열, 모바일은 가격 박스 아래).
- 신호 ≥1개: 절제된 웜 앰버/테라코타 톤으로 각 신호의 **한 줄 결론 + 왜 주의해야 하는지 + 실제 인용 도메인·엔진명·순위 근거 + `genrank.com` 원문 링크**를 표시. 좌측 사진의 찜 하트를 없애고 구매 버튼 줄의 **단일 `내 목록에 담기` 토글**로 통합했습니다.
- 신호 0개: `특이 편향 신호 없음 · AI 합의와 인용 출처가 고른 편이에요` 한 줄. **AI 0/6(미언급) 등 데이터 부족**은 `데이터가 적어 편향 여부를 단정하기 어려워요`로 정직하게 구분하고, 브랜드 항목은 제외 안내만 표시합니다.
- 카드 표면: `/explore` 상품 카드 · `/` 대표 카드·인기 검증 제품 · `/ranking` 카드에 **실제 신호가 걸린 제품만 최대 1개 `shortLabel` 태그**(`블로그 인용 100%` · `국내 AI만 추천` · `1위·합의 0/6` · `+332계단 급등`), 신호 없는 제품은 태그 0개. `/cart` 각 진단 항목의 판정 이유 아래에 레이더 경고 1줄 + `/check/{slug}#radar-check` 근거 링크.
- `/radar` 유지·연결: 실측 통계·`genrank.com` 원문 링크·방법론 섹션은 그대로, 상단에 `개별 제품 상세 화면에도 같은 진단이 통합돼 있어요` 안내를 넣고 각 항목의 메인 이름·상세 버튼이 `/check/{slug}#radar-check`로 직행합니다.

### 3) 저장(북마크) + 장바구니 통합 '내 목록' — `/cart`
- **단일 저장소 `factbadge.cart.v1` · 최대 20개**(기존 10개 → 20개, `CART_MAX = 20`). 첫 로드 때 기존 `factbadge.v1.bookmarks`(저장 항목)를 자동으로 읽어 **중복(slug) 없이 무손실 병합**한 뒤 `bookmarks`만 비우고 체크리스트(`checks`)는 그대로 둡니다. 기존 저장 사용자의 목록이 사라지지 않습니다.
- **헤더 단순화**: 별도 저장 아이콘·장바구니 내비 탭을 없애고 `내 목록` 단일 진입점(아이콘 1 + 숫자 배지 1, `/cart`)만 유지(내비 5탭). 기존 `/saved` 주소는 Worker가 **301 → `/cart`**로 이동하며, 호환용 `renderSaved`는 통합 내 목록 화면을 그대로 렌더합니다.
- **카드 단일 토글**: `/explore` · `/ranking` · `/check` · `/` 대표 카드의 찜 하트 + `+ 장바구니 담기` 두 버튼을 `담기/담김` 토글 1개(`data-cart-add`, `aria-pressed`)로 통합. 홈의 인라인 재방문 영역도 `내 저장 목록`·`장바구니 진단` 두 카드에서 **하나의 `내 목록` 섹션**으로 합쳤습니다.
- **통합 목록 기능**: 한 번에 팩트 진단(유지 / 교체 검토 / 직접 확인 필요) + 레이더 1줄 + 같은 카테고리 AI 1순위 1클릭 교체 + 실측 최저가가 둘 다 있을 때만 절약액 합산 + 가격·순위 확인/링크/삭제/공유(`?items=…`, 최대 20개) + 브라우저 하이드레이션.
- **예시 목록 6개**(`?items=` 없이 `/cart` 열면 미리보기): 애플 에어팟 프로 3 [유지] · **Sony ZV-E10 II [교체 검토 · 블로그 인용 100% 외 1개 — 레이더 경고]** · 샥즈 오픈런 프로 2 [교체 검토] · 삼성 갤럭시 S26 울트라 [유지] · 갤럭시 Z플립8 [교체 검토] · 이케아 [브랜드 · 직접 확인 필요]. `예시 목록 불러오기`를 누르면 실제 이름·카테고리까지 저장됩니다.

### 4) 검증·배포 (v5.1)
- Worker `factbadge` **5.1.0** · Version ID `5ce37171-2b83-4d76-a46b-6add70d997f9` · `ASSET_V=51` · HTML 캐시 키 `v51` · `/saved` → **301** `Location: /cart` · `/api/health`에 `radar.integrated=/check/{slug}#radar-check` · `cart.unified=true · max_items=20 · legacy_redirect=/saved` 노출.
- 단위 **203/203** (`node scripts/test_unit.mjs`) — 기존 197개 + v5.1 신규 6개(`diagnoseEntityRadar` 판정 330개/598 · `/check` flagged/clean/limited/brand SSR · 카드 표면 태그 0/1 · `/radar → #radar-check` 연결 · CSS · 저장+장바구니 통합/마이그레이션/`/saved` 호환).
- 라이브 QA **90/90** (`scripts/shot_v51.py` → `qa-shots/v51-qa-result.json`): 홈 첫 HTML visible **8,484자** · genrank.com 링크 **59개** · `/explore` 24장 중 신호 카드에만 태그(HTML 14개 · Playwright 12개) · Sony ZV-E10 II `#radar-check` 신호 2개(블로그 인용 100% · 글로벌 AI만 추천, 인용 도메인 tilnote.io · reddit.com · slrclub.win) · 클리오 3개 · 에어팟 프로 3 `특이 편향 신호 없음` · 샥즈 `데이터가 적어 단정 어려움` · 이케아 제외 · `/cart` 예시 6개(유지 2 · 교체 검토 3 · 확인 1) 레이더 1줄 + 1클릭 교체(→ Canon EOS R50) · 저장 2 + 장바구니 2 → 중복 제거 3개 무손실 병합(bookmarks 비움 · checks 보존) · 단일 담기 토글 ON/OFF · 헤더 단일 진입점 · 1440px·390px 가로 오버플로 0 · 깨진 이미지 0 · 콘솔 오류 0.
- TTFB(엣지 HTML 캐시 hit): `/` **68.5ms** · `/explore` **67.9ms** · `/check/sony-zv-e10-ii` **45.1ms** · `/check/airpods-pro-3` **47.2ms** · `/radar` **57.5ms** · `/cart` **43.5ms**.
- 스크린샷: `qa-shots/v51-desktop-check-flagged.png` · `v51-mobile-check-flagged.png` · `v51-desktop-check-airpods.png` · `v51-desktop-cart-integrated.png` (+ `v51-desktop-explore-tags.png` · `v51-mobile-home.png` · `v51-mobile-cart.png`).
- 변경 파일: `src/lib/radar.js` · `src/lib/cart.js` · `src/lib/render.js` · `src/lib/config.js` · `src/worker.js` · `public/app.js` · `public/styles.css` · `public/_headers` · `scripts/test_unit.mjs` · `scripts/shot_v51.py`(신규) · `package.json` · `README.md`.

---

## v5.0에서 바뀐 것 (2026-12-27 — AI 거품·편향 탐지기 `/radar` + 장바구니 팩트 진단기 `/cart` + GenRank 심사 기술 감점 전수 수정)

GenRank 1차 심사표(35.6/80)에서 확인된 **기술 감점 항목을 전수 수정**하고, 사용자 지시로 새 기능 2종(**AI 거품·편향 탐지기** · **장바구니 팩트 진단기**)을 통합했습니다. 가짜 수치·가짜 편향·가짜 가격은 0건 — 모든 반전 사실과 절약액은 `src/snapshot.json`(제품 983개 · 인용 1,449건 · AI 엔진 6곳 실측)과 실제 캐시/조회된 `price:v7` · `reviews:v3` 데이터에서 계산 가능한 것만 근거(원문 링크·수치·측정 주 `2026-52 주`)와 함께 표시합니다.

### 1) AI 거품·편향 탐지기 `/radar` (+ 홈 오늘의 반전 리포트 3건)
- **순수 계산 모듈 `src/lib/radar.js`** — `buildRadar(snap)` 이 개별 제품 598개(순수 브랜드 385개 제외) · 인용 URL 686건 · AI 엔진 6곳 데이터를 전수 분석합니다. 카드 4종:
  1. **인용 출처 편중** — 인용 도메인을 규칙으로 분류(블로그·커뮤니티 152건 22.2% · 쇼핑·리뷰 플랫폼 165건 24.1% · 영상 35건 5.1% · 그 외 334건 48.7%)하고, 블로그·커뮤니티 인용 비중이 높은 제품(Sony ZV-E10 II 3/3=100% · 소니 A6400 · 메리다 스컬트라 100 · 후지필름 X-S20 등)을 실제 도메인·건수·원문 인용 링크와 함께 공개합니다.
  2. **AI 엔진 불일치** — 국내 AI(Naver AI Tab · Naver AI Briefing) vs 글로벌 AI(Claude · Gemini · GPT · Google AI Overviews). 국내 AI만 추천한 제품 **28개**, 글로벌 AI만 추천한 제품 **132개**, 둘 다 95개, 어느 쪽도 언급 없음 **343개(57.4%)**. 엔진 6곳별 언급 제품 수·1위 횟수·단독 언급 표 + 국내/글로벌 단독 사례.
  3. **고순위 vs 저합의** — GenRank 카테고리 1~3위인데 AI 6곳 중 2곳 이하만 언급한 제품 **110개**(그중 카테고리 1위인데 AI 0/6 언급 16개), AI 6곳 만장일치 6/6은 598개 중 **12개(2%)**뿐, 0/6은 343개(57.4%).
  4. **4주 순위 급변동** — `item.trend` 최근 4주 첫↔끝 순위 변화. 최대 상승은 **어노브 히팅 가드 노워시 열보호 헤어 트리트먼트 더블세트 +332계단(338위→33위→11위→6위)**, 최대 하락은 라네즈 네오 쿠션 더 글로우 −11계단.
- 각 반전 카드·항목마다 **`출처: GenRank.com · 2026-52 주`** + 실제 **`genrank.com/ko-kr/e|q|c/...` 원문 링크** + **왜 주목해야 하나** 1줄 근거 + **상세 검증 / + 장바구니 담기** 버튼. `/radar` 전체 SSR(고유 title·description·og:image `/og/radar.png`·canonical `/radar`) + 계산 방법·한계 공개 섹션.
- **홈 `/` 상단에 오늘의 AI 반전 리포트 3건**(인용 편중 · 엔진 불일치 · 고순위 저합의에서 KST 날짜 기준 결정적 회전)을 첫 HTML에 바로 노출.

### 2) 장바구니 팩트 진단기 `/cart` (+ 전 페이지 `+ 장바구니 담기`)
- **순수 계산 모듈 `src/lib/cart.js`** — `diagnoseCart(snap, slugs, { prices })`. localStorage `factbadge.cart.v1`에 최대 **10개**(로그인 불필요 · 서버 전송 없음), 전 페이지 카드·상세(`/`, `/explore`, `/ranking`, `/check/{slug}`, `/radar`, 홈 위젯)에 `+ 장바구니 담기` 버튼 + 헤더/홈 개수 배지.
- **판정 규칙(공개)**: AI 6곳 중 5곳 이상 언급 → **유지** · 같은 카테고리 AI 합의 1순위가 더 높으면(현재 2곳 이하이거나 차이 2곳 이상) → **교체 검토** · 그 밖에는 **직접 확인 필요**(브랜드 항목은 단일 제품이 아니므로 직접 확인 필요).
- **예시 장바구니** `?items=` 없이 열면 실제 스냅샷 5개 조합(애플 에어팟 프로 3 [유지] · 샥즈 오픈런 프로 2 [교체 검토 → Bose QuietComfort Ultra Headphones (2nd Gen)] · 삼성 갤럭시 S26 울트라 [유지] · 갤럭시 Z플립8 [교체 검토 → 삼성 갤럭시 S26 울트라] · 이케아 [브랜드 · 직접 확인 필요])을 SSR로 미리 진단해 보여 주고, **예시 장바구니 불러오기** 버튼으로 이 브라우저 장바구니에 담습니다.
- **1클릭 교체**(같은 카테고리 AI 합의 1순위로 교체 후 재진단) · **절약 가능 금액**: 현재 제품과 대체품의 **실측 최저가가 둘 다 있을 때만** 합산하고, 없으면 숫자를 지어내지 않고 **`가격 확인 후 계산`**으로 표시. 가격 캐시가 비어 있으면 클라이언트 하이드레이션(`/api/price` → `/api/fragments?path=/cart?items=…` `cart-diagnosis`)이 실측 가격으로 다시 그립니다.
- 진단 결과는 **`/cart?items=slug1,slug2,…`** URL로 공유 가능(SSR · canonical · 공유 링크 복사 버튼).

### 3) GenRank 1차 심사 기술 감점 전수 수정
| 감점 항목 | 수정 내용 |
|---|---|
| GenRank.com 연결 (2.7/10) | `/` · `/explore` · `/ranking` · `/check/{slug}` · `/radar` · `/cart` 첫 HTML에 실제 `genrank.com/ko-kr/e|q|c/...` 원문 링크(홈 59개 · explore 33개 · ranking 61개 · radar 108개) + 모든 데이터 카드에 `출처: GenRank.com · 2026-52 주` |
| 검색 노출 (6.5/10) | `/` 첫 HTML visible text **447자 → 8,100자+**(대표 검증 결과·반전 리포트·인기 검증 제품 8개·카테고리별 AI 1위 16개 표·팩트 점수 기준·FAQ 7문항·FAQPage JSON-LD) + `/`·`/explore`(+카테고리별 설명)·`/ranking`·`/verify`·`/about`·`/radar`·`/cart`·`/check/{slug}` 고유 title·description·og:title·og:description·og:image(`/og/explore|ranking|verify|saved|radar|cart.png` 신규)·canonical |
| 사용자와 문제 · 핵심 기능 (5.8 / 4.3) | 홈 첫 화면에 **완성된 대표 검증 결과 카드**(`애플 에어팟 프로 3` — AI 6곳 6/6 합의 · 팩트 점수 · 최저가 · ★ 4.8 · 인용 출처 · 원문 링크) + **다음 행동 3버튼**(최저가 판매처 열기 · 대체 1위 비교하기 · 관심 상품 저장 · 가격 변동 추적) + **내 저장 목록 / 장바구니 팩트 진단** 인라인 재방문 영역(빈 상태에선 솔직한 안내 + 빠른 저장 버튼, 팝업 0) |
| 안정성 (6.5/10) | 아래 **`사용한 GenRank.com API v2 경로`** 전용 표 + 느린 응답 1.5초 안내 · 0건 빈 상태 · API 오류/폴백 배너(`data-hydrate-status` · `data-fallback-banner`) |
| 디자인과 만듦새 (4.8/10) | 1440px·390px 라이브 QA 스크린샷 `qa-shots/v50-*.png` 5장 — 가로 오버플로 0 · 깨진 이미지 0 · 콘솔 오류 0 |

### 사용한 GenRank.com API v2 경로 (실제 코드 기준 — 빠짐없이)

| 용도 | 엔드포인트 | 쓰는 곳 |
|---|---|---|
| 완료 주차·신선도 확인 (런타임) | `GET /runs?language=ko&weeks=2` | `src/lib/genrank.js` `checkFreshness`·`checkFreshnessFast` — 1시간 캐시 · 상단 새 주차/폴백 안내 |
| 이름 → 항목 찾기 (런타임) | `GET /entities/search?q={query}&language=ko&limit=6` | `src/lib/genrank.js` `liveRevalidate` — `/api/badge` · `/check?q=` 실시간 판독 |
| 항목 요약 (런타임) | `GET /entities/{id}/overview?language=ko` | `src/lib/genrank.js` `liveRevalidate` — 카테고리 순위·대표 질문·함께 언급·인용 도메인·4주 추이 |
| 질문별 AI 6곳 답변·순위·인용 URL (런타임) | `GET /questions/{slug}/results?language=ko` | `src/lib/genrank.js` `liveRevalidate` — 합의 계산 · 인용 출처 1줄 |
| 완료 주차 목록 (스냅샷 빌드) | `GET /runs?language=ko&weeks=3` | `scripts/build_snapshot.py` — 최신 완료 주차 선택 |
| 쇼핑 카테고리 목록 | `GET /categories?language=ko` | 스냅샷 카탈로그 구축 — `products-*` 102개 쇼핑 카테고리 선별 (`_build/raw/categories-ko.json`) |
| 카테고리 순위(제품·가격대) | `GET /categories/{key}/rankings?language=ko&limit=10` | `scripts/build_snapshot.py` · `scripts/collect_catalog.py` — 순위·대체 1위·지난주 순위 |
| 카테고리 질문 목록 | `GET /categories/{key}/questions?language=ko` | `scripts/collect_catalog.py` — 카테고리 대표 질문 선택 (`_build/raw/qlist-*.json`) |
| 카테고리 4주 추이 | `GET /categories/{key}/history?language=ko&weeks=4&top=10` | `scripts/collect_catalog.py` — 최근 4주 순위 변화 |
| 항목 요약 (스냅샷 빌드) | `GET /entities/{id}/overview?language=ko` | `scripts/build_snapshot.py` — 제품별 카테고리 순위·질문·인용 |
| 질문별 결과 (스냅샷 빌드) | `GET /questions/{slug}/results?language=ko` | `scripts/build_snapshot.py` · `scripts/collect_catalog.py` — 합의(언급 수·평균 순위·1순위)·인용 URL |
| 이름 → 항목 검색 (후보 탐색) | `GET /entities/search?q={term}&language=ko&limit=8` | `scripts/discover_search.py` — 새 카테고리 제품 후보 탐색 |

- API 키는 Cloudflare Worker 시크릿(`GENRANK_API_KEY`)에만 저장합니다. 웹 페이지·크롬 확장·공개 저장소 어디에도 키가 없습니다.

### 4) 검증·배포 (v5.0)
- Worker `factbadge` **5.0.0** · Version ID `89f2f672-56e7-4f97-8443-d8c6a2c75290` · `ASSET_V=50` · HTML 캐시 키 `v50` · `/radar`·`/cart` 엣지 캐시 추가.
- 단위 **197/197** (`node scripts/test_unit.mjs`) — 기존 187개 + v5.0 신규 10개(radar 계산·분류·회전 · renderRadar · renderHome 첫 HTML 글자 수/링크/버튼 · 대표 카드 실측 가격·별점 · cart 판정/절약액 · renderCart · 고유 메타/링크 · hydration/app.js/worker/CSS/README).
- 라이브 QA **52/52** (`scripts/shot_v50.py` → `qa-shots/v50-qa-result.json`): 홈 visible text **8,482자** · genrank.com 링크 **59개** · `출처: GenRank.com · 2026-52 주` **34회** · /radar 12,560자·108링크·4섹션·31항목 · /cart 예시 유지 2·교체 검토 2·직접 확인 필요 1·실측 절약 5,775원 · 담기→장바구니 자동 진단 · 1클릭 교체 · 느린 응답 1.5초 안내 · 1440px·390px 가로 오버플로 0 · 깨진 이미지 0 · 콘솔 오류 0.
- TTFB(엣지 HTML 캐시 hit): `/` **53.8ms** · `/explore` **56.2ms** · `/check/airpods-pro-3` **45.1ms** · `/radar` **51.4ms** · `/cart` **42.6ms**.
- 스크린샷: `qa-shots/v50-desktop-home.png` · `v50-mobile-home.png` · `v50-desktop-radar.png` · `v50-desktop-cart.png` · `v50-mobile-cart.png`.
- 변경 파일: `src/lib/radar.js`(신규) · `src/lib/cart.js`(신규) · `src/lib/render.js` · `src/worker.js` · `src/lib/config.js` · `public/app.js` · `public/styles.css` · `public/og/{explore,ranking,verify,saved,radar,cart}.png`(신규) · `scripts/make_og.py` · `scripts/test_unit.mjs` · `scripts/shot_v50.py`(신규) · `package.json` · `README.md`.

## v4.8에서 바뀐 것 (2026-12-27 — 가격 변동 이력 자동 누적(KV) · 코드 점검 버그 수정 3건)

매일 아침 자동 서비스 점검 루틴의 v4.8 작업입니다. 비용 0원 원칙 — 새 유료 DB·크론 없이 기존 무료 KV(`PRICE_CACHE`)만 씁니다. v4.0~v4.7의 디자인·속도·브랜드 385개 분리·v4.7 모션은 그대로입니다.

### 1) 가격 변동 이력 자동 누적 (KV) — `/check/{slug}` 최저가 흐름이 실제 곡선으로
- **저장**: 무료 KV `PRICE_CACHE`에 `pricehist:v1:<정규화 상품명>` 키로 **하루 1회(KST 날짜 기준) 최저가 스냅샷 `{ date, price, store }`** 을 누적합니다. TTL 60일(+1h) · 최대 **60일** 보관(61일째부터 오래된 기록부터 정리). 같은 날 중복 저장은 건너뛰어 상품당 KV 쓰기 최대 1회/일 — 크론·유료 DB·추가 Serper 호출 0회.
- **기록 시점**: `lookupPrice` 가 새 최저가를 받아온 순간(응답에 `price.history` 포함) · `/api/price` 가 실측 최저가를 내려줄 때 · `/check/{slug}` SSR 과 `/api/fragments`(`ck-price-trend`)가 그 상품의 가격을 그릴 때. 브랜드(이케아 등)·미일치·오류·키 미설정은 절대 기록하지 않습니다.
- 72h 캐시(`price:v7`) 본문은 history 없이 그대로 두고, 읽을 때마다 `withPriceHistory` 가 최신 history를 붙입니다(캐시가 오래된 이력을 물고 있지 않음).
- **API**: `/api/price` 응답에 `price.history: [{ date, price, store }]` 배열(브랜드·미일치·키 미설정 시 `[]`). `/api/health` → `price.history: { enabled, storage:"kv", key_prefix:"pricehist:v1:", version:"v1", daily:true, timezone:"Asia/Seoul", max_days:60, ttl_seconds:5187600, field:"price.history[{ date, price, store }]", same_day_dedupe:true }`.
- **`/check/{slug}` 가격 변동 추이 그래프 (`pdpPriceTrendSection`)**:
  - **기록 2개 이상** → 실제 곡선(Catmull-Rom 라인 + 그라데이션 영역, 최근 7개 기록)과 함께 **최근 변동 `▼/▲ 금액 (％)` · `최저 ~ 최고` 범위 · `관측 기록 N회 · MM.DD ~ MM.DD`** 요약 행(`.pdp-price-facts`)을 표시. 하락은 포레스트(`--ex-forest`), 상승은 코럴(`--ex-coral`), 변동 없음은 서브 컬러.
  - **기록 1개(오늘 첫 관측 포함)** → 기존 정직 기준선(`관측 시작 · 추후 누적 시 추이 표시`) 유지. 캐시가 비어도 저장된 과거 기록이 있으면 마지막 기록 점으로 기준선을 그립니다.
  - **기록 0개** → 빈 상태. 브랜드 항목은 그래프 자체 없음. 가짜 이력·가짜 가격 0.
  - v4.7 모션(라인 드로우 650ms · 영역 페이드 · 점 스태거)은 그대로 적용됩니다. 최초 관측일인 오늘은 기준선 1점 → 내일부터 2점 곡선.
- 실제 첫 관측: `/api/price?q=애플 에어팟 프로 3` → `history: [{ date: "2026-12-27", price: 259190, store: "G마켓" }]` (같은 날 재호출 시 중복 없음).

### 2) 코드 점검에서 찾아 고친 버그 3건
1. **`/explore` 검색: 검색어에 색인 가능한 글자가 없으면 전체 카탈로그를 검색 결과로 속였습니다** — `/explore?q=!!!`, `/explore?q=ㅁㄴㅇㄹ`(자모만) 가 필터를 건너뛰고 “**‘!!!’ 검색 결과 983개**”로 983개 전체를 보여 주었습니다. `exploreItems`에서 토큰이 없는 검색어는 **0건**(정직한 빈 상태 “‘!!!’와 일치하는 제품을 찾지 못했어요”)을 돌려주도록 수정. 빈 검색어(`q=` 없음)는 기존처럼 전체 카탈로그, 정상 검색어(‘에어팟’ 1개)는 그대로 필터합니다.
2. **`/check` 빈 검색어 페이지 제목이 `‘’ — 순위에 없음 | 팩트쇼핑`** — `/check?q=무료배송` 처럼 `cleanQuery` 후 검색어가 비면 화면은 “검색어가 비어 있어요.”인데 `<title>`·`og:title`·메타 설명만 빈 따옴표로 남았습니다. 이제 `검색어가 비어 있어요 | 팩트쇼핑` + 정상 설명으로 나갑니다.
3. **상품 사진 로딩 실패 시 깨진 이미지 아이콘** — Google Shopping 썸네일 URL이 만료·핫링크 차단·네트워크 오류로 실패하면 `<img>`가 깨진 채 남았습니다. 이제 모든 상품 사진(`/explore` 카드 `.sc-img`, 이번 주 추천 `.ex-reco-img`, `/check` 히어로 `.pdp-photo-img`)이 `data-fb-mono` 글자를 달고, `app.js` 캡처 단계 error 핸들러가 실패한 사진을 **모노그램 플레이스홀더**(`.sc-ph.img-fb-mono` · `.ex-reco-ill.img-fb-mono` · `.pdp-photo.is-empty .pdp-mono`)로 교체합니다. SSR 페이로드 추가는 사진당 ~30바이트(중복 마크업 0) — `/explore` 160,261B(v4.7 159,139B 대비 +1.1KB).

### 3) 검증·배포
- Worker `4.8.0` · Version ID `8f9dbc9a-00e0-44b6-9057-09cd6b56ae57` (100% 배포 확인) · `ASSET_V=48` · HTML 캐시 키 `v48` · `price:v7`/`reviews:v3` KV 캐시 버전 무변경(추가 Serper 호출 0).
- 단위 **187/187** (`node scripts/test_unit.mjs`): 기존 174개 전부 통과 + v4.8 신규 13개(KST 날짜 경계 · 정규화/60일 상한 · 하루 1회 기록/중복 방지/TTL · withPriceHistory · lookupPrice history · ▼/▲/변동 없음/기준선/최근 7점 차트 · fragment · CSS 스코프 · explore 빈 토큰 검색 · 빈 검색어 제목 · 이미지 폴백 · worker 배선).
- 라이브 Playwright **54/54** (`scripts/shot_v48.py`, `qa-shots/v48-qa-result.json`): v4.7 모션 41개 회귀 + v4.8 13개(health · /api/price history · 당일 중복 방지 · 브랜드 history [] · SSR 기준선 · fragment · `/explore?q=!!!` · `ㅁㄴㅇㄹ` · `/check?q=무료배송` 제목 · 실제 브라우저 이미지 404 → 모노그램 교체 · TTFB).
- TTFB(엣지 HTML 캐시 hit 3회 중 최선, 최종 빌드): `/` **57.9ms** · `/explore` **59.1ms** · `/check/airpods-pro-3` **59.6ms** (80ms 미만; 직전 런 43.3 / 55.4 / 53.2ms). 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0.
- 2일 이상 쌓인 곡선의 시각 확인은 샘플 5일치 프리뷰로 검증: `qa-shots/v48-preview-price-history-desktop.png` · `v48-preview-price-history-mobile.png` (데스크톱 3열/모바일 2열+전체폭 요약 행, 오버플로 0; `scripts/preview_v48_history.mjs`). 라이브 `/check`는 정직하게 오늘 1일차 기준선(`qa-shots/v48-desktop-check.png`).
- 대표 스크린샷: `qa-shots/v48-desktop-check.png` · `qa-shots/v48-desktop-explore.png` · `v48-desktop-home.png` · `v48-desktop-check-expanded.png` · `v48-mobile-check-brand.png`.
- 변경 파일: `src/lib/price.js` · `src/worker.js` · `src/lib/render.js` · `src/lib/data.js` · `src/lib/config.js` · `public/styles.css` · `public/app.js` · `public/_headers` · `package.json` · `scripts/test_unit.mjs` · `scripts/shot_v48.py` · `scripts/preview_v48_history.mjs`.

## v4.7에서 바뀐 것 (2026-12-27 — 부드러운 모션 애니메이션: 스크롤 리빌 · 게이지/그래프 드로우 · 아코디언 · 택타일 프레스)

사용자 요청: "이제 곳곳에 부드러운 애니메이션을 넣어보자". Water Flow/에디토리얼 이즈아웃 한 곡선(`cubic-bezier(0.22, 1, 0.36, 1)`)으로 통일하고, **느리지 않게**(240–420ms 전환 · 650ms 데이터 드로우) GPU 친화 속성(`transform` · `opacity` · `stroke-dashoffset` · `grid-template-rows`)만 썼습니다. 페이지 레이아웃·문구·컬러는 그대로입니다.

- **공용 모션 토큰**(`:root`): `--ease-flow` · `--ease-spring` · `--dur-fast: 240ms` · `--dur-med: 420ms` · `--dur-draw: 650ms` · `--stagger: 55ms`. 아이콘은 **탭/호버 때만** 움직입니다(상시 회전·바운스 0).
- **스크롤 리빌(점진적 향상)**: `<head>` 인라인 스크립트가 `IntersectionObserver` 지원 + `prefers-reduced-motion` 아님일 때만 `html.fb-anim`을 붙이고(2.6초 페일세이프로 제거), CSS는 그때만 `[data-fb-reveal]`을 `opacity 0 · translateY(14px)`로 숨깁니다 → JS 꺼짐·미지원·리듀스드 모션에서는 아무것도 숨지 않습니다. `IntersectionObserver`가 한 번만 실행하고, 형제끼리 55ms 스태거(최대 6단계), 종료 후 `data-fb-done`으로 표시해 호버 트랜스폼과 충돌하지 않습니다. `/api/fragments` 조각 교체 뒤 `FBMotion.refresh()`가 새 노드를 다시 겁니다.
- **홈 `/`**: 히어로 제목·모드 스위치·검색창 스태거 리빌, 위젯 3카드(`오늘의 비교`·`추천`·`순위`) 리빌 + 호버 리프트, **오늘의 비교**는 A/B를 고르면 `?`가 줄어들고 점수·합의·내 선택/승리 배지가 스프링(`fbPickPop`·`fbScorePop`·`fbFlagPop`)으로 공개됩니다.
- **둘러보기 `/explore`**: 배너 캐러셀·`이번 주 추천`·카테고리·인기 순위 TOP 4·카탈로그 섹션 리빌, 24개 `shop-card` 스태거 리빌(조각 교체 후 재바인딩), 카드 호버 −3px + 사진 1.03 배율, `:active` 0.985 프레스, 원형 카테고리 아이콘 0.94 프레스, 찜 하트는 저장할 때만 `fbHeartPop`(0.62→1.26→1.0, 420ms 스프링), **이번 주 추천 게이지** 스윕 650ms + 점수 카운트업.
- **제품 상세 `/check`**: 스티키 상품 사진 650ms settle, **원형 팩트 점수 게이지** `stroke-dashoffset` 스윕 650ms + 히어로 `XX.X` 카운트업(0→목표, ease-out quart, `aria-label`은 최종 점수), **순위 변화 라인 그래프**·**안정성 스파크라인** 드로우(`vector-effect: non-scaling-stroke` 환경에 맞춰 JS가 화면 좌표 실제 길이를 재어 `--fb-len`으로 주입 → 650ms에 정확히 끝, 이후 대시 제거로 리사이즈 안전), 그라데이션 영역 페이드, 데이터 점 60–70ms 간격 스태거. **점수 분석 6카드**는 `grid-template-rows: 0fr→1fr`(420ms)로 인라인 펼침, 닫으면 240ms 접힘 후 `hidden`·`aria-expanded=false`·셰브런 180° 회전. CTA/카드/관련 제품 택타일 프레스, 관련 제품 호버 리프트+사진 1.03.
- **리듀스드 모션**: `prefers-reduced-motion: reduce`에서 `html.fb-anim` 미부여 + 모든 애니메이션/전환 `none`, 드로우 선·영역·점·리빌 요소는 최종 상태(`dasharray: none; stroke-dashoffset: 0; opacity: 1`)로 즉시 표시. 아코디언은 전환 없이 즉시 열림/숨김.
- **모바일 보너스(`/check/이케아`)**: 599px 이하에서 `.alt-side`(대체 1위 슬롯+`판독 카드 →`)가 한 줄 전체 폭을 쓰도록 정리 — `대표 제품 보기`·`공식몰 · 네이버 쇼핑`이 세로로 찌그러지지 않고 한 줄에 들어갑니다.
- **배포·검증**: Worker `4.7.0` · Version ID `b7f2abe7-4729-48ac-86e8-8a7aad7f5f29` · `ASSET_V=47` · HTML 캐시 키 `v47` · `price:v7`/`reviews:v3` KV 캐시 무변경(Serper 추가 호출 0). 단위 **174/174**(v4.7 신규 5개: 모션 토큰·리듀스드 모션·점진적 향상·리빌/카운트업/드로우/아코디언 훅·버전 범프) · 라이브 Playwright **41/41**(`scripts/shot_v47.py`, `qa-shots/v47-qa-result.json`): 리빌 잔류 0 · 가로 오버플로 0 · 콘솔 오류 0 · 계산된 animation/transition 확인 · 하트 토글+`fbHeartPop` · 아코디언 펼침/접힘 · 오늘의 비교 스프링 · 리듀스드 모션 최종 상태 · 모바일 브랜드 대체 1위 한 줄 · HTML 캐시 hit TTFB `/` 53.6ms · `/explore` 69.6ms · `/check/airpods-pro-3` 69.7ms. 스크린샷: `qa-shots/v47-desktop-home.png` · `v47-desktop-explore.png` · `v47-desktop-check-airpods.png` · `v47-desktop-check-expanded.png` · `v47-mobile-check-brand.png`.

## v4.6에서 바뀐 것 (2026-12-27 — `/check` 제품 상세 페이지(PDP) 에디토리얼 쇼핑몰 리디자인 · SVG 라인/영역 그래프)

사용자 요청: "둘러보기에서 제품을 눌렀을 때 세부페이지 디자인도 바꿔줘" + 스티어링 "가격 변동 추이는 막대그래프 말고 그래프로 만들어줘". v4.4/v4.5 `/explore`의 웜 페이퍼 `#FAF9F6` · 딥 잉크 `#111318` · 옵시디언 다크 `#0F1115` 팔레트·모션을 `/check`에 그대로 이어받아, 모든 새 CSS를 **`body.page-check-v46` 스코프**로만 적용했습니다(`/`·`/explore`·`/ranking`·`/about` 무수정).

- **브레드크럼**: `홈(/) › 둘러보기(/explore) › {카테고리}(/explore?cat=…) › {제품명}` — 전부 실제 내부 링크, 좌측 뒤로가기(`data-ck-back`) 유지.
- **2열 쇼핑 PDP 히어로**(960px 미만 1열): 좌측 **스티키 1:1 상품 사진 프레임**(`price:v7` Serper Google Shopping 썸네일만 — `/images` 미사용 · 없으면 이니셜 모노그램+그룹 아이콘 · 출처 캡션) + **찜 하트**(`/explore`와 같은 `factbadge.v1.bookmarks` localStorage 키, `data-bookmark-toggle` 위임 핸들러) + **공유 버튼**(`[data-share]` 위임 핸들러로 하이드레이션 교체 후에도 동작). 우측 **카테고리·GenRank 순위 아이브로 → 제품 H1 → 상태 배지**(`확정` 4항목 측정 / `잠정` 환산 / `브랜드` / `AI 미언급`) → **팩트 점수 카드**(`/explore`와 같은 r=44 SVG 원형 게이지 1.2s 애니메이션 + 큰 `XX.X /100` + 밴드 + `basisShort` + 3~4줄 결론 코멘트, 가격·평점 연결 여부에 따라 동적 분기) → **최저가·실구매 핵심 구매 박스**(실측 최저가 `259,190 원` · 판매처 · `★ 4.8 리뷰 25,718건 쿠팡(coupang.com) 리치 스니펫` · 무료배송 배지 · `최저가 바로가기`/`가격 비교 바로가기` CTA · `data-ck-info` 인라인 안내 · 가짜 할인율 0).
- **점수 분석 6카드**: `AI의 순위` · `GenRank.com 순위` · `순위 안정성`(스파크라인도 선/영역으로) · `가격 경쟁력` · `실구매 평가` · `인용 출처` — 데스크톱 3열 / 모바일 2열, 클릭하면 `data-ck-panel` 상세가 카드 바로 아래에 **인라인 확장**(`aria-expanded`, 애니메이션, 닫기 버튼, 팝업/모달 0).
- **쇼핑 상세 섹션**: AI 6곳 합의 표(`verdictCard`)+질문·인용 1줄 → **순위 변화 SVG 라인/영역 그래프**(실제 4주 GenRank 순위, 부드러운 Catmull-Rom 곡선 · `pdp-chart-area` 수직 그라데이션 · 얇은 수평 그리드선 3개 · 데이터 점 4개 · `1위/2위` y축·`11.29~12.20` x축 라벨 · 하단 캡션) → **판매처별 가격**(판매처 중복 제거, 최저가 행 강조, 별점, `보기 ↗`) → **가격 변동 추이**(`#pdp-price-trend`) → **실사용 후기·영상**(리치 스니펫 별점 + 후기 4건 + 영상 3건 + 네이버 블로그·유튜브·다나와 링크) → **인용 출처**(실제 인용 URL 5건 + 많이 인용한 도메인 칩) → **팩트 점수 상세** → 대체 1위 비교·구매 전 체크리스트 → **하단 같은 카테고리 추천 제품 3장**(v4.5 `/explore` 쇼핑카드와 같은 흰 카드·1:1 사진·`팩트 00.0`·최저가·`★` 메타, `cmp-card`).
- **가격 변동 추이 — 정직한 라인/영역 그래프**: 실제로 기록된 가격 스냅샷(`price.history`)이 2건 이상이면 라인/영역 그래프로 그리고, 지금처럼 **현재 최저가 1건만 있으면** 가짜 이력을 지어내지 않고 **평평한 기준선 + 점 1개 + y축 `259,190원` + x축 날짜 + 캡션 ‘관측 시작 · 추후 누적 시 추이 표시’**로 표시합니다. 가격이 없으면 빈 상태 문구만, 브랜드 항목은 그래프 자체를 두지 않습니다. 막대그래프(`trend-bar`)는 제거.
- **순위에 없음(`/check?q=`)** 도 같은 에디토리얼 언어로: `순위에 없음` + `AI 미언급` 배지 · 원형 게이지(가짜 점수 없음) · 정확 검색어 그대로의 가격 비교·후기 링크 · 같은 카테고리 AI 6곳 합의 1~3위.
- **하이드레이션 계약 확장**: `renderFragments` `check-product`에 `ck-media`(사진 프레임+찜+공유) · `ck-sellers` · `ck-price-trend` · `ck-reviews` 추가 — SSR은 캐시 hit 가격·리뷰만 주입(Serper 동기 호출 0), 캐시 miss는 `/api/price`·`/api/reviews` → `/api/fragments`가 같은 빌더로 조각 교체.
- **배포·검증**: Worker `4.6.0` · Version ID `1409a644-8bab-4fdf-9d48-d05cb914959a` · `ASSET_V=46` · HTML 캐시 키 `v46`. 단위 **169/169**(v4.6 신규 7개) · 라이브 Playwright **37/37**(`scripts/shot_v46.py`, `qa-shots/v46-qa-result.json`) · TTFB `/check/airpods-pro-3` 61/58ms, `/check/이케아` 46/65ms, `/check?q=샤오미 18 프로 맥스` 69/57ms, `/explore` 46/61ms (엣지 HTML 캐시 hit) · `/`·`/explore` 무변경 회귀 통과. 스크린샷: `qa-shots/v46-desktop-check-airpods.png` · `v46-desktop-check-airpods-full.png` · `v46-desktop-check-expanded.png` · `v46-desktop-check-dark.png` · `v46-mobile-check-airpods.png` · `v46-mobile-check-brand.png` · `v46-mobile-check-unlisted.png` · `v46-regression-home.png` · `v46-regression-explore.png`.

## v4.5에서 바뀐 것 (2026-12-26 — `/explore` 쇼핑몰 6열 그리드 · 상품 이미지 개선 · 추천 카드 레이아웃)

사용자 요구: "둘러보기 탭을 실제 쇼핑 사이트처럼 만들고 거기서 누른 상품의 페이지도 실제 쇼핑 서비스처럼 하자. 일단 둘러보기 밑에 상품들을 한줄에 최대 6개까지 띄우고 상품 이미지가 너무 부족해 serper.dev가 모든 이미지를 가지고오지 않는거같아" → 이후 스티어링으로 **UI 개편은 `/explore`(둘러보기)만**, `/check/{slug}` 상세 페이지는 v4.0~v4.3 손그림 디자인 그대로 유지, 배너 옆 '이번 주 추천' 카드만 상하 2단 레이아웃으로 정돈했습니다. 모든 CSS는 `body.page-explore-v4` 스코프.

- **이미지 누락 실측 진단(v4.4)**: `/explore` 1페이지 24장 = 순수 브랜드 항목 13장(가격·이미지 조회 제외 규칙) + 실제 제품 11장(모두 KV 캐시) → 하이드레이션 후 **11/24** (SSR 초기 HTML은 9/24, 130ms peek 예산에 KV 2건이 늦게 도착). 전체 실제 제품 598개 중 가격 캐시가 있는 건 **128개(21%)**뿐이었고, 엄격한 전토큰 일치 필터가 한영 혼용·축약 제목(`QC ULTRA EARBUDS 2세대`, `갤럭시 버즈4 프로`, `HD 800S`)을 대량 탈락시켰습니다.
- **가격·이미지 매칭 개선(`src/lib/price.js`)**: ① 한영 브랜드/모델 동의어 별칭(가민↔Garmin, 젠하이저↔Sennheiser, 울트라↔Ultra, QuietComfort↔QC, 2nd Gen↔2세대 …) ② 브랜드 토큰 생략 허용(모델 토큰 2개 이상 모두 일치할 때만) + **브랜드 충돌·액세서리·중고·렌탈 가드 유지/강화**(영문 case·cover·film·game-key, `액정`, `게임키` 추가) ③ 매칭 실패 시 괄호/수식어(`시리즈·계열·정품…`) 제거 **단순화 2차 쿼리 1회**(괄호 안 숫자 모델명은 `requiredDigits`로 필수) ④ 가격은 탈락하지만 동일 제품 `imageUrl`이 있으면 `imageOnly:true` 사진만 채움(가격 날조 0, 72h 캐시) ⑤ 구 가드로 저장된 캐시는 읽기 시 재검증해 오염 entry(액정 보호필름 42,960원 등)를 자동 재조회 ⑥ `peekPrice` Cache API+KV 병렬 읽기, SSR peek 예산 130→350ms.
- **정렬**: `exploreBase`가 실제 개별 제품을 먼저, 순수 브랜드 항목을 끝에(같은 983개·41페이지·103개 카테고리·검색 유지, 브랜드 카드는 기존 브랜드 슬롯 그대로).
- **카드(`shopCard`)**: 1:1 흰 배경 `object-fit:contain` 사진 · 좌상단 `01–24` 인덱스 · 우상단 찜 하트(위임 이벤트로 하이드레이션 교체 후에도 동작) · 카테고리 + `팩트 00.0` · 상품명 2줄(`keep-all`) · **최저가 굵게 + 판매처 + 외 N곳** · `★ 4.8 · 리뷰 N · AI 6/6 언급` 메타.
- **'이번 주 추천' 카드**: `— 이번 주 추천`+화살표 / 한 줄 부제 / 큰 상품 사진 쇼케이스(우상단 컴팩트 76px 원형 게이지) / 제품명·4주 근거·최저가·판매처·AI 언급·상세 보기 / 하단 `AI 6곳 합의 순위 · GenRank 2026-52 주 실측`. 1440·1124에서 배너와 높이 정확히 일치(413px/410px).
- **배포·워밍**: Worker `4.5.0` · Version ID `8f8db609-9c36-4552-9114-1bfdfe5c103f` · `ASSET_V=45` · HTML 캐시 키 `v45`. `/explore` 1–2페이지 상위 48개 실제 제품 중 KV 미보유 16개를 라이브 `/api/price`로 순차 워밍(Serper 16회)해 11개 가격·사진 캐시를 추가(KV 239→250키). 이어 구 가드 오염 캐시 2건(갤럭시탭 S10 FE 액정필름 42,960원→정품 611,610원, Switch 2 게임키카드)을 재검증·재조회(2회)하고 1페이지 누락 2건(비플레인 녹두 클렌징폼·필립스 아벤트 스팀 소독기)을 재시도(2회, Google Shopping 응답에 정확 일치 없음). 결과 1페이지 이미지 **11/24 → 22/24**(SSR HTML, 하이드레이션 불필요), 2페이지 21/24. 내가 보낸 Serper 요청 합계 32회(진단 probe 12 + 워밍 16 + 오염 2 + 재시도 2). 단위 162/162 · 라이브 QA 25/25.

## v4.4에서 바뀐 것 (2026-12-26 — `/explore` 에디토리얼 셀렉트숍 매거진 자유 리디자인)

사용자가 "둘러보기 페이지에 들어가서 너방식대로 디자인해봐 내가 그린 레이아웃만 유지하고 너가 좋아하는 디자인으로" + "각각 항목들이나 뭐 자유롭게 해줘"로 맡긴 리디자인입니다. 손그림 4단 흐름(인사+검색 알약 → 배너 캐러셀+추천 점수 카드 → 원형 카테고리 아이콘 행 → 인기 순위 드롭다운+4열/2열 그리드)은 그대로 두고, 모든 스타일은 **`body.page-explore-v4` 스코프**로만 적용해 `/` · `/check/*` · `/ranking`은 건드리지 않았습니다.

- **팔레트·서피스**: 따뜻한 페이퍼 캔버스 `#FAF9F6` · 잉크 `#111318` · 서브 `#6B7280` · 순백 카드 + 1px 웜 하이라인 `rgba(17,19,24,0.08)` + 오프셋 섀도. 다크 모드는 깊은 옵시디언 `#0F1115`/카드 `#161A21`/에메랄드 게이지. 포인트 컬러는 코발트 `#1D4ED8`(포커스·호버)·번트 코랄 `#EA580C`(배너 톤)·포레스트 `#047857`(점수 링·최저가)로 절제.
- **1단 헤더**: 에디토리얼 아이브로 `— 이번 주 셀렉션 · GenRank 2026-52 주 실측` + 큰 볼드 헤드라인 + 흰 알약 검색(`#ex-q`), 하단 하이라인 마스트헤드.
- **2단 히어로**: 좌측 배너 캐러셀 3장(기존 `banner-2027/consensus/rising.jpg` 배경 + 톤 보정 오버레이) — 장식 알약을 없앤 라인 키커·큰 타이틀·덱 문장·각진 10px CTA, 2·3번 슬라이드 리스트는 반투명 글래스 카드 대신 하이라인 구분선 + `01·02·03` 탭ular 인덱스, 하단 바는 얇은 바 도트(활성 34px 잉크)+`1 / 3`+원형 화살표+텍스트 일시정지. 우측 추천 카드는 `이번 주 추천` 키커 + 카테고리 밑줄 링크 + **SVG 원형 게이지**(r=44, `stroke-dashoffset`이 1.2s `cubic-bezier(0.22,1,0.36,1)`로 점수만큼 차오름) + 제품 썸네일 타일 + 이름/4주 근거/최저가 링크 + 하단 캡션 `AI 6곳 합의 순위 · GenRank 2026-52 주 실측`.
- **3단 카테고리**: 웜그레이 `#F2F0EC` 원형 64px + 1.6px 선 SVG 8종(데스크톱 8등분 그리드, 모바일 가로 스크롤), 호버 스프링 부상 · 선택 시 딥 잉크 `#111318` 반전 + `ex-cat-pop` 스프링. `모두 보기 →`는 섹션 헤더 우측으로 이동.
- **4단 인기 순위 + 카탈로그**: 섹션마다 상단 하이라인. 인기 순위 카드 좌상단 `01–04` 에디토리얼 인덱스(스크린리더용 `1위` sr-only 유지) + 탭ular 강조 점수 + 카테고리 마이크로 라벨, 1위 카드만 잉크 1px 보더. 카테고리 드롭다운·정렬은 알약 대신 밑줄형 텍스트 셀렉트, 103개 카테고리 칩은 알약 대신 밑줄 텍스트 탭(`.cat-chip.is-on` 잉크 2px 인셋 보더). 제품 카드는 좌상단 `01–24` 페이지 인덱스 + 카테고리, `AI N/6 추천 · 광고 없음` 은 배지가 아닌 조용한 메타 라인(포레스트 방패 아이콘), `팩트 점수 93.8 잠정` 은 라벨+큰 숫자 한 줄, 하단 하이라인 아래 최저가/가격 비교·브랜드 슬롯. 플레이스홀더는 좌상단 이니셜 + 중앙 흰 타일 선 일러스트. 호버 시 카드 `translateY(-3px)` + 사진 `scale(1.045)` + 부드러운 감속.
- **유지한 것**: `exploreItems` 필터·정렬·검색·페이지, 순수 브랜드 385개 제외(`isBrandEntry`), 배너 자동재생·도트·스와이프·일시정지, `/api/fragments` 하이드레이션 조각(`ex-reco`·`ex-rank`·`shop-grid`·`reco-data`), SSR 캐시 전용(Serper 동기 호출 0)과 엣지 HTML 캐시. 정적 자산 버전 `?v=44`(배너 쿼리는 `?v=42` 유지), Worker `4.4.0`.
- **수정 파일**: `src/lib/render.js`(exploreReco · exploreTop4Html · shopCard(index) · renderExplore · renderFragments), `public/styles.css`(끝에 v4.4 스코프 블록 추가), `src/lib/config.js`(4.4.0 · ASSET_V 44), `src/worker.js`(500 폴백 `?v=44`), `public/_headers` 주석, `package.json`, `scripts/test_unit.mjs`(`?v=44`), `scripts/shot_v44.py`(라이브 QA).

## v4.3에서 바뀐 것 (2026-12-26 — 실구매 평가 별점 스니펫 연동 + `별점 없음` 문구)

### 1) `/search` 리치 스니펫 별점 → `ratingSummary` (`src/lib/reviews.js`)
- `lookupReviews`가 기존 `POST /search`(`${q} 내돈내산 후기 단점`, num 6) · `POST /videos`와 함께 **`POST /search` 상품명 그대로**(`q`, num 10)를 병렬 호출합니다. 국내 쇼핑몰은 Google 검색 유기 결과에서 쿠팡·다나와·스마트스토어·공식몰 **상품 페이지에 리치 스니펫 `rating`·`ratingCount`**를 붙여 주기 때문입니다(기존 `/shopping` 응답은 대부분 비어 있음). 모두 `SERPER_API_KEY` 하나로 호출하며 72시간 캐시(`reviews:v3`)를 공유합니다.
- **별점 추출** — `extractRatingSummary(organic, 상품명)`: 유기 결과 중 **제품명 토큰이 모두 일치**(브랜드 단어 생략 허용, `울트라↔Ultra` 같은 표기 별칭 허용)하는 **쇼핑몰·공식몰 상품 페이지**만 채택합니다. 목록/검색 페이지(`/list/`, `/search`, `search.*`) · 블로그·카페·커뮤니티·위키·영상·뉴스 도메인 · 액세서리(케이스·폼팁·필터·키트…) · 중고/렌탈 · 다른 모델명은 **오매칭 차단** 규칙으로 제외합니다. 리치 스니펫 필드가 없을 때는 같은 쇼핑몰 도메인의 스니펫 텍스트에서만 `평점 4.8`·`별점4.8`·`4.8/5`·`4.8점`·`★ 4.7` + `리뷰 157건`·`상품리뷰999+`를 파싱합니다(`parseRatingSnippet`).
- **집계 규칙** — 일치한 출처 중 **리뷰 수가 가장 많은 출처**를 대표값으로 쓰고(`rating`·`ratingCount`·`domain`·`label`·`link`·`method`), 일치한 모든 출처(최대 3개)를 `sources`에 남겨 화면에 `쿠팡(coupang.com) 리치 스니펫 실측 기준 · 다른 출처: 다나와(prod.danawa.com) 4.8 · 2,158건`처럼 투명하게 표기합니다. 일치가 없으면 `ratingSummary:null`(가짜 별점 0건).
- **API 응답**: `{ …, reviews, videos, counts, ratingSummary: { rating, ratingCount, domain, label, title, link, method:"rich-snippet"|"snippet", sourceCount, sources[3] } | null, failed: { search, videos, rating }, partial }`.

### 2) `실구매 평가 (15점)` 연결 (`src/lib/score.js`)
- `ratingPart(price, opts, ratingSummary)`: **Google Shopping `rating` 우선**, 없으면 **`ratingSummary`로 채점**(같은 산식: 평점 10 × (rating−3)/2 + 리뷰 수 신뢰 5 × log10(1+ratingCount)/log10(1001)). 둘 다 없으면 `별점 없음 / 15`.
- `computeFactScore` / `factScoreForItem` / `factScoreForUnlisted`가 `{ ratingSummary, reviewCounts }`를 받아 `/check/{slug}` · `/check?q=` · 하이드레이션 조각(`/api/fragments`) 모두에서 동일하게 채점합니다. 가격 · 별점이 모두 측정되면 `잠정` 배지가 사라지고 `4개 항목 모두 측정` 확정 점수가 됩니다(기존 `verdictComment()` 분기 그대로).
- v4.2 속도 모델 유지: **SSR은 캐시 hit만** 읽고(`peekReviews`), miss는 클라이언트가 `/api/reviews` → `/api/fragments`로 채웁니다. `price:v7` 캐시 버전은 손대지 않았고 `reviews` 캐시만 `v3`로 올렸습니다.

### 3) `미연결` → `별점 없음 · 후기 N건` (`src/lib/render.js`)
- `실구매 평가` 카드: 별점이 없으면 `미연결` 대신 **`별점 없음`**, 설명은 `별점 없음 · 실사용 후기 6건 · 영상 4건 확인 (15점)`(후기가 없으면 `별점 없음 — 실측 별점이 있는 쇼핑몰·상품 페이지를 찾지 못했어요. (15점)`).
- 상세 패널: 별점이 있으면 `평점 4.8 · 리뷰 25,718건 · 쿠팡(coupang.com) 리치 스니펫 실측 기준` + 다른 출처 / 없으면 `별점 없음 — …` 안내. 후기 목록 위에 `실사용 후기 N건 · 영상 M건 확인`(`data-review-summary`)을 표시합니다.
- **브랜드 항목(`isBrand`)은 v4.2 문구 그대로** `미연결` + `브랜드 항목은 실구매 평점을 표시하지 않아요.`를 유지합니다.
- 카드에 `data-ck-rating-state="rated|none|brand"` · `data-ck-rating-source="shopping|search"` · `data-ck-rating-domain` 속성을 추가해 검증·QA에서 상태를 읽을 수 있습니다.

## v4.2에서 바뀐 것 (2026-12-26 — 전체 속도·렌더링 최적화 + 브랜드 항목 분리)

### 1) 속도: SSR이 외부 API를 기다리지 않는다
- **SSR은 캐시 hit 가격·리뷰만 주입** — `peekPrices` / `peekReviews`(isolate 메모리 → Cache API → KV, **Serper 호출 없음**, 130ms 예산)로 즉시 HTML을 반환합니다. 캐시 miss 상품명은 `#fb-hydrate` 매니페스트에 `pending`으로 실려 `<script src="/app.js?v=42">`가 **화면에 보이는 카드부터(IntersectionObserver, 동시성 4, 세션 캐시)** `/api/price` · `/api/reviews`로 가져옵니다.
- **`/api/fragments?path=…`** — 가격·리뷰 결과가 도착하면 서버가 **SSR과 같은 빌더**로 다시 그린 조각(홈 `duel/reco/rank/reco-data`, 둘러보기 `ex-reco/ex-rank/shop-grid/reco-data`, 순위 `podium`, 검증 `verify-duel/verify-popular`, `/check` `ck-hero/ck-price/ck-analyze/ck-cmp/factscore/alts`, `순위에 없음` `ul-verdict/ul-reviews/ul-price/ul-category`)만 골라 반환하고, `app.js`가 해당 `[data-frag]` 노드만 교체합니다(열려 있던 점수 패널·오늘의 비교 선택 상태는 보존 후 복원). 점수·패널·후기까지 SSR과 100% 동일한 마크업입니다.
- **엣지 HTML 캐시** — `caches.default`에 HTML을 저장(5분 fresh → 24시간 stale-while-revalidate: stale이면 즉시 응답 후 `waitUntil`로 백그라운드 재렌더). 응답 헤더 `X-FB-Html-Cache: hit|stale`.
- **snapshot 1회 인덱싱** — `snapshotIndex(snap)`(WeakMap)으로 983개 제품의 카테고리별 정렬 · 탭 · 랭킹 · recoData 기준 JSON · `matchSnapshot` 메타데이터/결과를 모듈 최초 1회만 계산(요청마다 `filter/sort/map` 0회). `recoDataJson`은 가격 시그니처별 메모.
- **가격·리뷰 캐시 강화** — isolate 메모리 LRU(15분, 500개) → Cache API → KV. Cache API를 KV보다 먼저 봅니다. Cache API·KV 쓰기는 병렬, KV(무료 쓰기 1,000/일)에는 1시간 이상 TTL(매칭 결과)만 씁니다. `/api/price` · `/api/reviews`는 `lookupPriceFast`/`lookupReviewsFast`로 메모리 히트 시 즉시 응답.
- **신선도 확인 비차단** — `checkFreshnessFast`: 캐시 miss면 배너 없이 바로 반환하고 1시간 캐시를 `waitUntil`로 예열. `/check?q=`의 라이브 GenRank 조회는 `lookupBadgeTimed`(450ms 예산)로 묶어 초과 시 스냅샷으로 즉시 응답하고 백그라운드에서 캐시를 데웁니다.
- **정적 자산 장기 캐시** — `public/_headers` + `?v=42` 버전 쿼리: `/styles.css`, `/app.js`, `/banners/*`, `/og/*`, `/favicon.svg` → `public, max-age=86400, immutable`, `/vendor/fonts/*` → 1년. HTML 페이로드 슬림(홈 61.5→49.8KB · 둘러보기 170→146KB · 순위 92.5→77KB: 브랜드 슬롯 경량 마크업 + 불필요한 재계산 제거; JS 무손실).

### 2) 브랜드 항목 분리 — `src/lib/brands.js`
GenRank 쇼핑 카테고리에는 "가성비 좋은 가구 브랜드는?" 같은 브랜드 질문의 답으로 **개별 제품이 아닌 순수 브랜드/회사/매장 이름**(이케아 · 레고 · 하기스 · 한샘 · 나이키 · LG전자 · 쿠쿠 · 로얄캐닌 …)이 들어 있습니다. 이 항목에 단일 최저가를 붙이면 `이케아 → 최저가 2,500원 · IKEA에서(물조리개)` 같은 거짓 정보가 되므로 983개 제품을 전수 분류해 `isBrandEntry(item)`(385개 slug `BRAND_ENTRY_SLUGS`, `kind:"brand"` 포함)로 구분합니다. **모델명·상품명이 붙은 항목(삼성 갤럭시 S26 울트라 · LG 코드제로 오브제컬렉션 A9 · Canon EOS R50 · 애플 에어팟 프로 3 · 다이슨 V15 디텍트 …)은 그대로 실제 제품**입니다.
- **메인 노출에서 제외** — 홈 `순위` TOP 3 · `추천` · `오늘의 비교`(dailyDuel), `/explore` `인기 순위` 4열 · 캐러셀(만장일치/급상승), `/verify` 실시간 인기, 그리고 `v4-reco-data`(최근 찾아본 추천)는 `realProductItems`/`realRankItems`로 **실제 개별 제품만** 사용합니다(오늘의 비교: 다이슨 V15 디텍트 vs LG 코드제로 오브제컬렉션 A9, 순위 TOP3: Canon EOS R50 · Royal Canin Indoor · 농심 신라면).
- **`/check/{slug}` 브랜드 항목** — 404가 아니라 **`브랜드` 배지**와 함께 열리고, 최저가 조회·표시를 완전히 생략합니다. 최저가 바 자리에는 `브랜드 항목 — 공식몰 · 대표 제품` + `대표 제품 보기 >`(네이버 쇼핑/다나와 브랜드 검색 링크), 판정 코멘트는 `자주 추천되는 브랜드예요.`, 가격 경쟁력·실구매 평가 패널도 "브랜드 항목은 단일 최저가를 조회하지 않아요"로 정직하게 안내합니다.
- **`/api/price?q=이케아`** — 순수 브랜드명(`isBrandName`)이면 Serper를 호출하지 않고 즉시 `{ ok: true, isBrand: true, lowest: null, matched: false, … }`(0크레딧)를 반환합니다. 둘러보기·순위 목록에 남는 브랜드 카드도 가격 슬롯 대신 **브랜드 슬롯**(`data-price="brand"`, 대표 제품 보기)으로 표시합니다.

### 3) v4.2 Before → After (라이브 실측, curl TTFB · 같은 측정지에서)
| 경로 | Before TTFB | After TTFB | 비고 |
|---|---|---|---|
| `/` | 733ms(1차) · 96ms | 143ms(SSR miss) · **56.5ms**(hit) | 엣지 HTML 캐시 hit · `X-FB-Html-Cache: hit` |
| `/explore` | 255ms(1차) · 104–116ms | 77ms(SSR miss) · **52.3ms**(hit) | 170→146KB |
| `/check/airpods-pro-3` | 362ms(1차) · 82–88ms | 181ms(SSR miss) · **59.6ms**(hit) | Serper 동기 대기 제거 |
| `/ranking` | 269ms(1차) · 114–132ms | 80ms(SSR miss) · **58.5ms**(hit) | 92.5→77KB |
| `/check/xiaomi-18-pro-max` (404) | 100–128ms | 61ms(중앙값) | 사전 매칭 메타로 CPU 절감 |
| `/api/price?q=애플 에어팟 프로 3` | 165ms(1차) · 63ms | **53.2ms** | 메모리 LRU 선조회 |
| `/api/price?q=이케아` | (Serper 호출) | **50.6ms** · 1,071B | 브랜드면 즉시 반환(0크레딧) |
| `/check?q=샤오미 18 프로 맥스` | 2,451ms(1차) | 46ms(HTML hit) · SSR miss ≤~500ms | `lookupBadgeTimed` 450ms 예산 |
| `/styles.css?v=42` · `/app.js?v=42` · `/banners/*.jpg?v=42` | `max-age=0, must-revalidate`(매 방문 재검증) | `public, max-age=86400, immutable` | `_headers` + 버전 쿼리 |

(측정 환경→PDX 엣지 왕복 자체가 약 45–60ms라, hit 응답은 정적 자산과 같은 하한선에 붙습니다. SSR miss도 외부 API 대기 없이 77–272ms.)

## v4.1에서 바뀐 것 (2026-12-26 — 레이아웃 다듬기 + 배너 이미지)

1. **홈 `오늘의 비교` 카드 넘침 수정** — 점수와 썸네일을 한 줄에 가로로 끼우던 구조를 세로 정돈형(썸네일 웰 → 점수 → 제품명 → 합의 → 배지)으로 바꿔 좁은 3열(960~1180px DeX 창)에서도 썸네일·텍스트가 카드 밖으로 절대 넘치지 않습니다(`overflow: hidden`, `min-width: 0`, `box-sizing: border-box`). 합의 문구는 `AI 2/6 언급` / `평균 5위` 두 줄로, 제품명은 `word-break: keep-all`로 단어 단위 줄바꿈, `내 선택`·`승리` 배지는 SVG 체크·트로피 아이콘 버전 `inline-flex` 한 줄 정렬. 썸네일의 CSS `Google Shopping` 워터마크 오버레이를 제거하고 흰색 라운드 웰 + `object-fit: contain`으로 정리했습니다.
2. **홈 위젯·둘러보기 카드 폴리싱** — `추천`(`팩트 점수` 키커·큰 점수·흰 썸네일 웰), `순위`(1위 강조·호버 리프트), 둘러보기의 추천 카드·원형 카테고리 아이콘·인기 순위 카드·상품 카드(흰 썸네일 웰 + `object-fit: contain`, 가짜 이미지 없음)를 라운딩·여백·미세 그림자·타이포 위계까지 다듬었습니다.
3. **둘러보기 배너 배경 이미지 3장** — `/banners/banner-2027.jpg`(딥 로열블루 · 글래스 쇼핑백·리본), `/banners/banner-consensus.jpg`(웜 코랄 · 프로스트 글라스 구·프리즘), `/banners/banner-rising.jpg`(슬레이트 인디고·시안 상승 아크)을 CSS로 생성·경량화(45~72KB)해 캐러셀 슬라이드 배경에 적용하고, 좌측 텍스트 가독성용 그라데이션 스크림과 슬라이드 2·3 목록의 프로스트 글라스 카드를 얹었습니다.
4. **`/check/{slug}` 잠정 코멘트 분기** — 실제 측정 상태에 맞춰 `실구매 평점이 연결되기 전이라…` / `최저가 데이터가 연결되기 전이라…` / `가격·평점 데이터가 연결되기 전이라…` / 둘 다 측정되면 잠정 문구 없이 확정 점수로 표시합니다. 가격 경쟁력 패널 안내도 키 미연결이 아닌 미매칭·표본 부족일 때 실제 사유를 표시합니다.
5. **슬러그 별칭 리다이렉트** — 존재하지 않는 `/check/{slug}`는 슬러그의 하이픈을 공백으로 바꿔 GenRank 제품명 매칭을 한 번 더 시도하고, 확실히 일치하면(예: `/check/apple-airpods-pro-3` → `/check/airpods-pro-3`) 301로 보냅니다. 일치하지 않으면 그대로 404입니다.
6. **OG 메타 통일** — 모든 화면 `<title>`·`og:title`·`og:description`·`twitter:title`·`twitter:description`·`og:site_name`이 `팩트쇼핑` 기준으로 통일됐는지 단위 테스트로 고정했습니다(외부 메신저의 이전 링크 미리보기는 캐시가 갱신되면 반영됩니다).

---

## v4에서 바뀐 것 (2026-12-26 — 손그림 3장 리디자인 + Serper 실연동)

1. **홈 `/` (손그림 1)** — 상단 바(`팩트쇼핑` · `홈/검증/둘러보기/순위` · 북마크 `/saved` · 달/해 다크모드 토글, `localStorage: factbadge.theme`), `이 [ 휴대폰 ] 정말 괜찮은 제품일까요?` 히어로(카테고리 칩 자동 2.8초 · 클릭 전환), `[ ✓ 검증 | 검색 ]` 모드 스위치(검증 → `/check?q=`, 검색 → `/explore?q=`), 둥근 알약 검색창(`갤럭시 S26 울트라`) + `→`, 안내 문구 `제품명 또는 스토어 링크를 입력하세요`, 풀-와이드 3카드 위젯:
   - **오늘의 비교** — 실제 제품 2개 + `VS`. 점수·합의는 고르기 전까지 `?`로 가리고, 하나를 고르면 부드럽게 공개(양쪽 팩트 점수 + AI 6곳 합의 + `내 선택` + 승자 강조). 당일 선택은 `factbadge.duel.v1`에 유지. `다른 제품 비교하기 →` `/ranking`.
   - **추천** — `지금 많이 찾는 [스마트폰 및 태블릿] 1위 제품`(기록 없을 때 정직한 기본, 최근 조회 `factbadge.recents`가 있으면 `최근 찾아본 [제품] 관련 제품`으로 동적 전환) + 실제 팩트 점수 + 실제 4주 추세 한 줄(`최근 4주 연속 1위예요` 등) + 가격 슬롯(`450,185 원 부터` / 미연결 시 `가격 비교`).
   - **순위** — 이주의 인기 1·2·3위 요약.
   - 은은한 radial glow(라이트 민트·그린, 다크 딥그린·슬레이트), 푸터는 한 줄 `팩트쇼핑에 대해 더 알아보기 →` `/about`.
2. **검증 결과 `/check/{slug}` (손그림 2)** — 헤더 `<` 뒤로가기 + 제품명 + 북마크 아이콘 토글. 히어로 좌측 초대형 `XX /100`(잠정 배지) + 우측 3~4줄 판정 코멘트(기존 ‘3초 결론’ 박스 대체 — 실제 AI 언급 수·평균 순위·최근 4주 흐름·구매 전 확인 안내). 풀-와이드 **최저가** 카드 바(실측 최저가 `259,190 원` · `G마켓에서` · `바로가기 >` / 미연결 시 `가격 비교` · `네이버 쇼핑 · 다나와에서`, `(i)` 인라인 안내). **점수 분석** 3열 카드 6종(`AI의 순위` · `GenRank.com 순위` · `순위 안정성` · `가격 경쟁력` · `실구매 평가` · `인용 출처`) → 클릭 시 **인라인 상세 패널**(팝업·모달 없음: 모델별 순위 표 / 질문 원문·카테고리 / 4주 추세 / 실측 가격·대체 판매처·직링크 / 실측 평점·리뷰·영상·3종 직링크 / 인용 URL 목록). **함께 비교하면 좋은 항목** 3카드(큰 점수 + 썸네일 + 제품명 → `/check/{slug}`). 아래에 `#score-detail` 팩트 점수 블록·AI 6곳 합의 순위·순위 변화·대체 1위 비교·체크리스트·공유 유지.
3. **둘러보기 `/explore` (손그림 3)** — 상단 `환영해요. 같이 새해를 준비해 볼까요?` + 검색 pill. 2열 상단: 좌측 에디토리얼 배너 캐러셀(① `새해는 새로운 마음으로.` + `2027` + `제품 둘러보기 >` 딥네이비/로열블루 ② 실제 이주의 만장일치 1위 웜코랄 ③ 실제 급상승 제품 슬레이트·로열블루 — 초록 고정에서 벗어난 배너 팔레트, 가짜 할인 0) + 우측 추천 카드(원형 점수 배지 + 제품명 + 가격 슬롯 + 4주 추세, `최근 찾아본`/`지금 많이 찾는` 정직 전환). `카테고리` 원형 SVG 아이콘 8개(IT·패션·먹거리·생활·장난감·문구·주방·가전 → 실제 그룹/카테고리 필터 `?cat=group:*`, `모두 보기 → #catalog`). `인기 순위` + 카테고리 드롭다운 pill + 4열 카드(1~4위 · `XX점` · 썸네일 · 제품명) + `모두 보기 → /ranking`. 그 아래 기존 103개 카테고리 칩 · 정렬 3종 · 상품 그리드 24개 · 더 보기 페이지는 그대로.
4. **`순위에 없음` 공정 라벨** — 팩트 점수 `0/100` 옆 라벨을 `매우 낮음` 대신 **`AI 미언급 (신제품·미수집 가능)`**으로. AI 0/50 점수 자체는 유지하고, 가격·평점이 측정되면 잠정 환산합니다.
5. **`SERPER_API_KEY` 실연동** — Worker 시크릿 등록 후 실측 최저가·판매처·Google Shopping 썸네일·평점·리뷰 수·대체 판매처·실사용 후기/영상이 홈·둘러보기·검증 결과에 표시됩니다. 오매칭(케이스·필터·폼팁·한쪽 판매·중고/렌탈 몰·다른 모델명)을 막기 위해 가격 매칭을 강화했습니다: 액세서리/부품/렌탈 단어 목록, 중고 몰 이름, **검색어의 모든 토큰이 상품명에 있어야 매칭**(같은 브랜드 표기만 `애플↔apple` 허용). 캐시 v7(72h)로 오매칭 캐시를 무효화했습니다.
6. **CPU 최적화** — `SERPER_API_KEY` 연결 후 `/explore`가 Cloudflare 1102(CPU 한도 초과)로 503을 내던 문제를 `recoDataJson`(102개 카테고리 × 전체 재정렬 → 1회 그룹핑 + top2 선택), 정렬 비교 함수 무할당화, 급상승/만장일치 필터-후-정렬로 고쳤습니다(로컬 렌더 38ms → 5.6ms).
7. **부가** — `/saved` 저장한 제품 페이지(북마크 아이콘 → 목록·삭제), `localStorage`: `factbadge.v1`(checks·bookmarks), `factbadge.recents`, `factbadge.duel.v1`, `factbadge.theme`. 다크 모드(`data-theme="dark"`, CSS 변수) 전 페이지 지원. E2E는 `E2E_PART=ssr|browser`로 나눠 실행할 수도 있습니다(기본 `all`).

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

## v3.1에서 바뀐 것 (2026-12-26)

1. **최저가 연동을 Serper.dev Google Shopping으로 전환** — 네이버 쇼핑 검색 Open API는 2026-07-31 완전 종료돼 대체 API가 없습니다. 이제 `SERPER_API_KEY` 하나만 넣으면 `POST https://google.serper.dev/shopping`(`gl=kr`, `hl=ko`, `num=10`)으로 최저가·판매처·대표 이미지(Google Shopping 작은 썸네일)·평점·리뷰 수·배송·대체 판매처 최대 3곳이 모든 가격 슬롯에 켜집니다.
2. **72시간 캐시** — 결과는 Cloudflare Cache API(`caches.default`, `max-age=259200`) + 무료 KV 네임스페이스(`PRICE_CACHE`)에 72시간 저장해 무료 2,500회 호출을 아낍니다. 키 미설정·오류·타임아웃 응답은 장기 캐시하지 않습니다(미일치 성공 응답만 30분). 6초 타임아웃, 401/403/429/5xx/네트워크 오류 시 화면을 멈추지 않고 정직한 `가격 비교 ↗` 폴백과 짧은 안내를 보여 줍니다.
3. **실사용 리뷰·영상 API `/api/reviews`** — 같은 `SERPER_API_KEY`로 `POST /search`(블로그·카페·커뮤니티 실사용 후기 제목·스니펫·출처 도메인·링크)와 `POST /videos`(유튜브/영상 리뷰 제목·채널·길이·링크)를 조회합니다(72시간 캐시). **`/images` 엔드포인트는 사용하지 않습니다** — 상품 이미지는 `/shopping`의 작은 썸네일 + 판매처명 표기만. 키가 없으면 `configured:false`와 정확한 검색어 그대로의 3종 직링크(네이버 블로그 후기 · 유튜브 실사용 리뷰 · 다나와 상품의견)를 반환합니다. 가짜 리뷰·가짜 별점·가짜 영상 0건.
4. **교차 브랜드 오매칭 차단 (2026-12-26 사용자 제보 버그)** — `샤오미 18 프로맥스`가 `애플 아이폰 18 프로 맥스`로 튀던 문제를 수정했습니다. 브랜드 어휘집(`BRAND_GROUPS`: 애플/삼성/샤오미/LG/구글/소니/다이슨 …)으로 검색어와 후보의 브랜드 집합이 다르면 매칭 점수 0, 부분 문자열 포함 매칭은 남는 토큰이 규격·색상뿐일 때만 허용, 모델 수식어(울트라·프로·맥스·플러스·미니 …)가 후보에만 있으면 탈락시킵니다. 실시간 GenRank `pickEntity`에도 같은 브랜드 충돌 검사를 넣었습니다.
5. **`순위에 없음` 화면** — 목록에 없는 제품(`샤오미 18 프로맥스` 등)을 검색하면 다른 브랜드로 보내지 않고 200 그대로:
   - 상단 배지·헤더 **`순위에 없음`** + “AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품” + “아직 GenRank 983개 검증 목록에 없는 제품이에요”
   - **리뷰·평가** 섹션: Serper 응답의 실제 평점·리뷰 수·판매처(키 연결 후) 또는 정확한 검색어 그대로의 3종 후기 직링크(키 연결 전). `/api/reviews`의 실사용 후기·영상 목록도 같은 섹션에 표시.
   - **최저가·가격 비교**: 정확한 검색어 `q` 그대로의 Serper 슬롯(`data-price-q`) + 네이버 쇼핑·다나와·쿠팡 직링크
   - **같은 카테고리 AI 6곳 합의 1~3위** 추천 비교(예: 스마트폰 및 태블릿 → 갤럭시 S26 울트라 · 갤럭시탭 S10 FE · 갤럭시 A37)
6. **/about·FAQ·README 갱신** — `NAVER_CLIENT_ID`/`NAVER_CLIENT_SECRET` 안내를 `SERPER_API_KEY` + 72시간 캐시 안내로 바꾸고, 네이버 쇼핑 검색 API 종료(2026-07-31)를 투명하게 명시했습니다. `/api/health`에 `price`·`reviews` 캐시 설정이 노출됩니다.
7. **팩트 점수 (100점 만점, v1.0)** — `AI 6곳 합의 50 · 순위 안정성 15 · 가격 경쟁력 20 · 실구매 평가 15`를 합산한 투명 종합 점수를 `/check/{slug}`(3초 결론 카드) · `/check?q=`(순위에 없음) · `/ranking`(시상대·목록) · `/explore`(상품 카드) · `/about`(공식 산정 방식)에 심었습니다. 키 미연결·이력 없음 항목은 채점하지 않고, 측정 가능한 항목(예: 65점 만점)만으로 100점 환산해 **잠정** 배지와 산출 근거를 함께 표시합니다. AI 0/6 · 순위에 없음은 AI 합의 0/50입니다.

---

## 화면

| 갈래 | 경로 | 내용 |
| --- | --- | --- |
| **팩트쇼핑(홈)** | `/` | v4 손그림 홈: `이 [ 카테고리 ] 정말 괜찮은 제품일까요?` + `[ 검증 \| 검색 ]` + 알약 검색창. 3카드 위젯: **오늘의 비교**(예측→공개 + VS) · **추천**(지금 많이 찾는/최근 찾아본) · **순위**(1·2·3위). 푸터 한 줄 `/about` 링크. |
| **내 목록 (저장+장바구니 통합)** | `/cart` (구 `/saved` → 301) | 저장한 제품과 장바구니를 하나의 목록(`factbadge.cart.v1`, 최대 20개, 기존 `factbadge.v1.bookmarks` 자동 병합)으로 합친 팩트 진단기 · 유지/교체 검토/직접 확인 필요 · 레이더 1줄 · 1클릭 교체 · 절약액 · 공유(`?items=`). |
| **제품 검증** | `/verify` | “정말로 괜찮은 제품일까요?” + 스토어 링크/제품명 입력. 오늘의 비교(제품) · 실시간 인기(top 5, 제품). |
| **검증 결과** | `/check/{slug}` (997개) · `/check?q=…` | v4 상세: 헤더(뒤로가기·제품명·북마크) → `XX /100` + 판정 코멘트 → **최저가** 풀와이드 바 → **점수 분석** 3열 카드 6종(클릭 시 인라인 상세 패널) → **함께 비교하면 좋은 항목** 3카드 → `#score-detail` 팩트 점수 → AI 6곳 합의 순위 → 4주 순위 변화 → 대체 1위 비교 → 체크리스트 → 공유. 목록에 없는 제품(`샤오미 18 프로맥스` 등)은 `순위에 없음` 화면(리뷰·평가 → 최저가·가격 비교 → 같은 카테고리 1~3위, 라벨 `AI 미언급 (신제품·미수집 가능)`). |
| **둘러보기** | `/explore` | v4: `환영해요...` 헤더+검색 pill · 에디토리얼 캐러셀(2027 새해 · 만장일치 · 급상승) + 추천 카드 · 카테고리 원형 아이콘 8 · 인기 순위 4카드 + 카테고리 드롭다운 · 카테고리 칩 103 · 정렬 3종 · 상품 그리드(2/3/4열) · 더 보기. |
| **순위** | `/ranking` | `전체` + 102개 쇼핑 카테고리 탭(가로 스크롤) · 시상대 `2위·1위·3위` + 4위 이하 리스트 · 가격 슬롯. |
| **확장·소개** | `/extension`, `/about` | 확장 zip·5단계 설치·시뮬레이터 유지. `/about`에 v3 카탈로그 API 경로 추가. |
| **기타** | `/api/badge`, `/api/price`, `/api/reviews`, `/api/resolve`, `/api/resolve-url`, `/api/cart-ocr`, `/api/cart-resolve`, `/api/reco-card`, `/api/health`, `/sitemap.xml`, `/robots.txt`, `/og/*.png` | `?sim=error` 폴백 배너 유지. 모든 카드에 `출처: GenRank.com`·에디션·방법론 v7.3. |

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

## 최저가 + 썸네일 · 평점 · 대체 판매처 — Serper.dev Google Shopping

| 항목 | 내용 |
| --- | --- |
| 엔드포인트 | `GET /api/price?q=상품명` → Worker가 `POST https://google.serper.dev/shopping` (`gl=kr`, `hl=ko`, `num=10`, `X-API-KEY: SERPER_API_KEY`) 조회 |
| 시크릿 | **`SERPER_API_KEY`** (Cloudflare Worker 시크릿 하나만) — 클라이언트 JS·크롬 확장·공개 HTML에는 0건 |
| 캐시 | **72시간**(259200초) Cache API(`caches.default`) + 보조 KV `PRICE_CACHE`(무료 네임스페이스 `factbadge_price_cache`, `6f2c822a288946d8b81280987e5f748e`). 미일치 성공 응답은 30분. 미설정·오류·타임아웃 응답은 캐시하지 않음(또는 `no-store`) |
| 응답 | `{ ok, configured, matched, query, amount, amountText, mall, title, link, image, rating, ratingCount, delivery, offers[3], alternates[3], links:{naver,danawa,coupang}, fallbackLinks, source, provider:"serper-google-shopping", cached, cacheSource, cacheTtlSeconds, error, retryable, note }` |
| 연결 시 표시 | 가격 슬롯 **`최저가 ○○,○○○원 · 판매처 · 다른 판매처 N곳`** + 평점·리뷰 수·배송 한 줄 + 대체 판매처(최대 3곳) 링크, 둘러보기 카드 1:1 썸네일에 Google Shopping 작은 썸네일(`imageUrl`, 판매처명 표기) |
| 미연결/미일치 시 | 숫자를 지어내지 않고 **`가격 비교 ↗`** + 네이버 쇼핑 / 다나와 정확한 상품명 검색 링크, 썸네일은 카테고리 아이콘·모노그램 플레이스홀더 |
| 타임아웃·오류 | 6초 AbortController 타임아웃 · 401/403/429/5xx/네트워크/파싱 오류 → 정직한 폴백 + 슬롯에 짧은 안내(`가격 응답 지연 · 링크로 대체` 등) |
| 정직성 규칙 | 케이스·필름·거치대·중고·리퍼 등 액세서리/중고 상품 제외, 상품명 토큰 60% 이상이 실제 제목에 포함된 상품만 후보. 원화(₩·원)가 아닌 가격(`$`, `€`, `¥`, USD …)과 월 할부 문자열은 환율로 추정하지 않고 제외. 일치 없으면 `matched:false` |
| 레거시 | 네이버 쇼핑 검색 Open API는 **2026-07-31 완전 종료**. `NAVER_CLIENT_ID`·`NAVER_CLIENT_SECRET`은 더 이상 쓰지 않으며, 이 값만 남아 있으면 “Serper.dev Google Shopping으로 전환했어요” 안내와 함께 `configured:false`로 정직하게 폴백합니다 |

**켜는 방법 (코드 수정 없음)**
```bash
cd /workspace/work/factbadge
printf '%s' "<SERPER_API_KEY>" | ./node_modules/.bin/wrangler secret put SERPER_API_KEY
```
현재 라이브(2026-12-26 v4.2): **`configured:true`** — Serper.dev Google Shopping 실연동으로 최저가·판매처·대체 판매처·평점·실사용 후기·영상이 켜져 있습니다(`/api/health`의 `price.configured`·`reviews.configured`). 키가 없거나 응답이 실패하면 가격 비교 링크 + 플레이스홀더로 정직하게 폴백합니다.

---

## 실사용 리뷰·영상 API `/api/reviews` (Serper.dev `/search` + `/videos`)

| 항목 | 내용 |
| --- | --- |
| 엔드포인트 | `GET /api/reviews?q=상품명` → Worker가 `POST https://google.serper.dev/search` (`${q} 내돈내산 후기 단점`, `num=6`) · `POST https://google.serper.dev/videos` (`${q} 리뷰`, `num=4`) · **v4.3** `POST https://google.serper.dev/search` (상품명 그대로 `q`, `num=10`, 리치 스니펫 별점용) 3건을 병렬 조회 |
| 시크릿 | 위와 같은 **`SERPER_API_KEY`** 하나 |
| 캐시 | 72시간 Cache API + 보조 KV(`PRICE_CACHE`) — 키 `reviews:v3:*`(v4.3). 결과 0건 성공 응답 30분, 오류·미설정 캐시 안 함 |
| 응답 | `{ ok, configured, query, reviews[{title, snippet, link, domain, kind, date, position}], videos[{title, link, channel, length, duration, thumbnail, date, position}], counts, ratingSummary{rating, ratingCount, domain, label, title, link, method, sourceCount, sources[3]}\|null, links:{naverBlog,youtube,danawa}, fallbackLinks, source, provider:"serper-google-reviews", cached, cacheSource, cacheTtlSeconds, error, partial, failed:{search,videos,rating}, note }` |
| 미연결 시 | `configured:false` + 정확한 검색어 `q` 그대로의 3종 직링크 — **네이버 블로그 후기 ↗** · **유튜브 실사용 리뷰 ↗** · **다나와 상품의견 ↗** (가짜 리뷰·가짜 별점·가짜 영상 0건) |
| 저작권 원칙 | **`/images` 엔드포인트 미사용.** 상품 이미지는 `/shopping`의 Google Shopping 작은 썸네일 + 판매처명 표기만. 검색 결과의 제목·링크·출처 도메인·짧은 스니펫만 정규화해 보여 주고 리뷰 본문을 복사·저장하지 않습니다. 페이지에 영상 썸네일 `<img>`도 그리지 않습니다(응답 JSON에만 URL 포함). 배너·꾸미기 그래픽은 자체 SVG/UI 요소만 사용 |
| 부분 실패 | `/search` 하나만 실패해도 나머지 성공 결과는 표시하고 `partial:true`, 실패한 항목만 `failed.search`·`failed.videos`·`failed.rating`에 기록 (`rating` /search만 성공하면 `ratingSummary`는 살리고 리뷰·영상은 빈 목록) |

## 팩트 점수 (100점 만점) — `lib/score.js` (v1.0)

| 항목 | 배점 | 산정식 | 데이터 출처 |
| --- | --- | --- | --- |
| AI 6곳 합의 | **50점** | 언급한 AI 수(0~6) × 30/6 (최대 30) + 평균 순위 20 × (1 − (평균 순위 − 1)/9) (최대 20). **AI 0/6이면 정확히 0점** | GenRank.com API v2 실측 (언급 수·평균 순위) |
| 순위 안정성 | **15점** | 최근 4주 순위 변화 8 × (변화 + 4)/8 (최대 8, 4계단 상승 이상 만점) + 4주 평균 순위 수준 7 × (1 − (평균 − 1)/19) (최대 7). 4주 이력 2주 미만이면 채점하지 않고 ‘미확인’ | GenRank.com API v2 4주 추이 `trend` |
| 가격 경쟁력 | **20점** | 같은 카테고리 가격 중앙값 대비 rel = (중앙값 − 최저가)/중앙값 → `10 + rel×50` (0~20). 같은 카테고리 가격 표본 3개 미만이면 채점 안 함 | Serper.dev Google Shopping 최저가 (`SERPER_API_KEY` 연결 후) |
| 실구매 평가 | **15점** | 평점 `10 × (rating − 3)/2` (3.0 미만 0 · 5.0 만점) + 리뷰 수 신뢰 가중치 `5 × log10(1+ratingCount)/log10(1001)`. 평점 없으면 채점 안 함. **v4.3**: Google Shopping `rating` 우선 → 없으면 `/search` 리치 스니펫 `ratingSummary` | Google Shopping `rating`·`ratingCount` → 없으면 Google 검색(`/search` organic) 리치 스니펫 — 정확 제품명 일치 쇼핑몰·상품 페이지(`SERPER_API_KEY` 연결 후) |

- **잠정 환산(정직 원칙)**: `SERPER_API_KEY` 미연결이거나 가격·평점·4주 이력이 없으면 없는 숫자를 지어내지 않고, 측정 가능한 항목만으로 100점 환산해 **`잠정`** 배지와 산출 근거를 함께 표시합니다. 예: `AI 6곳 합의 47.4/50 + 순위 안정성 11.8/15 · 가격·평점 미연결 → 측정 가능 65점 만점을 100점으로 환산(잠정) = 91.1`(애플 에어팟 프로 3).
- **가격·평점이 연결되면 100점 풀 스코어**: `measuredMax: 100`, `provisional: false`, `missing: []`.
- **AI 0/6 · 순위에 없음**: AI 합의 0/50 (가짜 점수 0). `순위에 없음` 화면은 AI 0/50만 측정된 잠정 0점(`data-fact-score-value="0"` · `data-fact-provisional="1"` · `data-fact-measured-max="50"`).
- **밴드**: 80+ 매우 높음 · 65+ 높음 · 50+ 보통 · 35+ 낮음 · 그 미만 매우 낮음.
- **표시 위치**: `/check/{slug}` 3초 결론 카드 안 블록(`data-fact-score`, 4부품 바·미측정 표시·산출 근거) · `/check?q=` 순위에 없음 · `/ranking` 시상대·목록 칩 · `/explore` 상품 카드 칩(`data-fact-score-chip`) · `/about#fact-score` 공식 공개 · `/api/health.fact_score`.
- **JSON 응답**: `computeFactScore()` → `{ version, total, weights, score, raw, measuredMax, provisional, missing, parts:{ai,stability,price,rating}, band, basis, basisShort, aiMentioned, aiOf, unlisted }`.

---

## 캐시 · ETag · 폴백

- 같은 이름의 `/api/badge` 판독은 5분 Cache API, 이후 GenRank `ETag`/`If-None-Match` 재검증(304면 본문 0), 응답 자체도 ETag 304.
- GenRank 429·503·네트워크 오류 → 직전 정상 응답 → 스냅샷(`2026-53 주 · 2026-12-27 에디션`) 순 폴백 + 상단 노란 배너(`data-fallback-banner`).
- `?sim=error`를 붙이면 API 호출 없이 같은 폴백 배너를 재현(페이지·`/api/badge`).

---

## 크롬 확장 프로그램 (Manifest V3, v1.0.0 — 기존 zip 유지)

`extension/` 9파일을 `scripts/build_zip.py`로 묶어 `public/downloads/factbadge-extension-v1.0.0.zip`(29,272B)으로 제공합니다. 배지는 쿠팡·네이버 쇼핑·네이버 지도·카카오맵의 상품명·장소명 옆에 붙고, 클릭하면 인용 출처 1줄·대체 1위·판독 카드 링크가 열립니다. 확장에는 시크릿이 없고 Worker의 `/api/badge`만 호출합니다.

---

## 프로젝트 구조

```
src/
  worker.js              라우터: / · /verify · /explore · /ranking · /check[/{slug}] · /extension · /about
                         + /api/badge · /api/price · /api/reviews · /api/resolve · /api/resolve-url · /api/cart-ocr · /api/cart-resolve · /api/reco-card · /api/health · sitemap/robots
  snapshot.json          GenRank 실측 스냅샷(3.16MB): 항목 995 · 제품 981 · 쇼핑 카테고리 102 · 그룹 10
  lib/config.js          사이트·4탭 내비·그룹 라벨·정렬 3종·FAQ
  lib/data.js            URL 파싱 · 엄격 매칭(브랜드 충돌·모델 수식어 가드) · 카테고리 탭/순위/둘러보기 · 오늘의 대결 · 순위에 없음 카테고리 추론
  lib/urlmeta.js         og:title/<title> 안전 조회 (4s 타임아웃, 허용 호스트, 로그인/차단 감지)
  lib/price.js           Serper.dev Google Shopping · 최저가·판매처·이미지·평점·대체 판매처 · 72h Cache API+KV · 정직 폴백
  lib/reviews.js         Serper.dev /search + /videos · 실사용 리뷰·영상 정규화 · 72h 캐시 · /images 미사용 · 3종 직링크 폴백
  lib/score.js           팩트 점수 v1.0 (AI 합의 50 · 안정성 15 · 가격 20 · 평점 15) · 잠정 환산 · AI 0/6 0점
  lib/genrank.js         GenRank API v2 · 5분 캐시 · ETag · 스냅샷 폴백 · 엄격 pickEntity(브랜드 충돌 차단)
  lib/payload.js         스냅샷/실시간 → payload + conclusionFor()
  lib/render.js          SSR: 홈·검증·둘러보기(v3 배너/칩/정렬/그리드)·순위(제품 전용)·결과·순위에 없음·URL 실패·확장·소개·sitemap
  lib/icons.js           선형 SVG 아이콘(쇼핑백+체크 브랜드 아이콘 포함)
public/
  styles.css             화이트 · 웜그레이 · 잉크 · 딥그린 · 포인트 블루/앰버 · Pretendard · 그라데이션 0
                         v3: 배너 캐러셀 · 띠배너 · 카테고리 칩 · 정렬 · 상품 그리드(모바일 2 / 데스크톱 4) · 페이저
                         v3.1: 가격 슬롯 평점·판매처 줄, 순위에 없음 화면(리뷰·가격·카테고리 추천)
  app.js                 체크리스트(localStorage) · 공유 · 할 일 · 확장 시뮬레이터 · 캐러셀(자동/일시정지/스와이프) · 정렬 자동 제출
  favicon.svg · vendor/fonts/PretendardVariable.woff2 · og/*.png 33장 · downloads/factbadge-extension-v1.0.0.zip
extension/               manifest.json · content.js · popup.html · popup.js · icons/*
scripts/
  collect_catalog.py     GenRank v2 실측 수집: --plan(질문 선택) / --fetch(원본 캐시 _build/raw) / --build(제품별 최적 질문·합의·인용·대체·추이)
  merge_snapshot.py      구 29개 항목(_build/legacy_snapshot.json) + 신규 카탈로그 → src/snapshot.json
  build_snapshot.py      (v1 시드 29개용, 보존)
  curation.json · make_og.py · make_icons.py · build_zip.py · serve_local.mjs
  test_unit.mjs          단위·회귀 테스트 260개 (네트워크 0, fetch/caches/KV 모킹)
  e2e.py                 라이브 E2E (HTTP/SSR + Playwright 데스크톱 1440×900 · 모바일 390×844)
qa-shots/                v3-*.png · v31-*.png · e2e-results.json
```

## 환경변수 · 시크릿 · 바인딩

| 이름 | 종류 | 값/설명 | 공개 범위 |
| --- | --- | --- | --- |
| `SERPER_API_KEY` | **Worker 시크릿** (`wrangler secret put`) | Serper.dev API 키 하나로 Google Shopping 최저가(`/api/price`)와 실사용 리뷰·영상(`/api/reviews`)을 함께 켭니다. 무료 2,500회. | **비밀** — Worker 런타임에서만 읽음. 클라이언트 JS·크롬 확장·SSR HTML·공개 JSON 어디에도 0건 |
| `GENRANK_API_KEY` | **Worker 시크릿** (`wrangler secret put`) | GenRank.com API v2 실시간 판독(`/api/badge`)·신선도 확인용. | **비밀** — 동일 |
| `PRICE_CACHE` | KV 네임스페이스 바인딩 (`wrangler.toml`) | 무료 KV(`factbadge_price_cache`, `6f2c822a288946d8b81280987e5f748e`). 가격·리뷰 72h 캐시의 보조 저장소(주 캐시는 Cache API). | 공개(비밀 값 없음) |
| `ASSETS` | Assets 바인딩 | `public/` 정적 자산. | 공개 |
| `SITE_BASE` | `[vars]` 환경변수 | `https://factbadge.helpaboutflux.workers.dev`. | 공개 |
| `NEXT_PUBLIC_*`·브라우저 토큰 | — | **없음.** 클라이언트 `public/app.js`·크롬 확장에는 시크릿이 전혀 없고 Worker API만 호출합니다. | — |

- **공개 값**: 사이트 URL·에디션 라벨·방법론 버전·판별 규칙·`/api/health`의 `configured: true/false` 불리언·`/api/price`·`/api/reviews`의 정규화된 공개 검색 결과.
- **비밀 값**: `SERPER_API_KEY`, `GENRANK_API_KEY` 두 개뿐. 코드·README·git 이력·번들·응답에 하드코딩되지 않으며 `wrangler secret put`으로만 주입합니다. (`NAVER_CLIENT_ID`·`NAVER_CLIENT_SECRET`은 2026-07-31 종료된 API의 레거시 이름으로 더 이상 사용하지 않습니다.)

## 로컬 실행 · 테스트 · 배포

```bash
export PATH=/workspace/node22/bin:$PATH
cd /workspace/work/factbadge

# 1) 단위·회귀 테스트 (네트워크 0)
node scripts/test_unit.mjs                         # UNIT 260/260

# 2) 로컬 실행 (선택) — .dev.vars.example을 복사해 빈 값을 채운 뒤
cp .dev.vars.example .dev.vars
./node_modules/.bin/wrangler dev                   # http://127.0.0.1:8787

# 3) 번들 확인 (배포 없이)
./node_modules/.bin/wrangler deploy --dry-run --outdir dist

# 4) 배포 — CLOUDFLARE_API_TOKEN 환경변수 필요(금고에서 주입)
./node_modules/.bin/wrangler deploy

# 5) 시크릿 등록 (SERPER_API_KEY를 받으면 이 한 줄만 — 코드 수정 없음)
printf '%s' "<SERPER_API_KEY>" | ./node_modules/.bin/wrangler secret put SERPER_API_KEY

# 6) 라이브 E2E (전체 한 번에, 또는 나눠서)
python3 scripts/e2e.py                             # qa-shots/e2e-results.json (전체)
E2E_PART=ssr python3 scripts/e2e.py                # SSR/HTTP만
E2E_PART=browser python3 scripts/e2e.py            # Playwright만

# 7) 카탈로그 재수집(선택)
python3 scripts/collect_catalog.py --plan && GENRANK_API_KEY=… python3 scripts/collect_catalog.py --fetch
python3 scripts/collect_catalog.py --build && python3 scripts/merge_snapshot.py
```

## GenRank 데이터 출처 · API 활용 방식

- **출처 표기**: 모든 순위·합의·인용 카드에 `출처: GenRank.com`, 에디션(`2026-53 주 · 2026-12-27 에디션`), 방법론 `v7.3`, API `v2`를 표시합니다. 팩트쇼핑은 GenRank.com 공식 앱이 아닌 별도 도구입니다.
- **스냅샷 구축(빌드 시)**: `GET /categories?language=ko`에서 `products-*` 쇼핑 카테고리 102개를 고르고 `rankings`·`questions`·`history`·`questions/{slug}/results`를 실측 수집해 제품 981개·인용 1,417건을 `src/snapshot.json`으로 만듭니다. 없는 값은 만들지 않고, 언급이 없으면 `0/6`으로 정직하게 표시합니다.
- **실시간 판독(런타임)**: `/api/badge`·`/check?q=`는 `GET /entities/search` → `GET /entities/{id}/overview` → `GET /questions/{slug}/results` 흐름으로 확인하고, 5분 Cache API + `ETag`/`If-None-Match` 재검증, 429·503·네트워크 오류 시 직전 정상 응답 → 스냅샷 순으로 폴백합니다(`?sim=error`로 재현). `pickEntity`는 정확·이름·별칭·도메인 강한 매칭만 신뢰하고, 액세서리/중고 수식어와 **교차 브랜드 충돌**을 거부합니다.
- **합의 지표**: 언급 수(6곳 중 N곳) · 평균 순위 · 1순위 수 · GenRank 카테고리 순위·점수. 정렬은 언급 수 → 평균 순위 → 카테고리 순위 → 점수.
- **캐시**: 판독 5분, 가격·리뷰 72시간(Cache API + KV), 신선도 확인 1시간, HTML `s-maxage=300`. API 오류·미설정 응답은 장기 캐시하지 않습니다.

## 검증 (2026-12-26, 라이브)

- **단위·회귀 135 / 135** — Serper `/shopping` 모킹, KRW 가격 파싱, 액세서리(케이스·다이어리·폼팁·필터·키트·한쪽구매)/중고 몰/렌탈 차단, **전 토큰 매칭(브랜드 별칭 애플↔apple)**, 72h Cache API·KV(v7 키), `/search`·`/videos` 모킹·`/images` 미호출, 교차 브랜드 가드, `순위에 없음` 라벨 `AI 미언급 (신제품·미수집 가능)`, v4 홈(3카드·예측→공개 마스킹·정직한 추천 라벨·4주 추세 근거·가격 슬롯 live/compare), v4 검증 상세(hero·판정 코멘트·최저가 바·6카드+6패널·3 비교 카드), v4 둘러보기(캐러셀 3장·추천 카드·아이콘 8·인기 순위 4·그룹 필터 group:electronics 전자기기), `/saved`, 팩트 점수.
- **라이브 E2E**: **271 / 271 통과** (`qa-shots/e2e-results.json`, `qa-shots/e2e-run.log`) — HTTP/SSR 138 + Playwright 데스크톱 1440×900 · 모바일 390×844 133. 라이트/다크 모드 토글·지속, `검증 | 검색` 스위치 → `/explore?q=`, 히어로 카테고리 칩 자동/클릭 전환, 오늘의 비교 숨김→클릭 공개→승자→당일 유지, 추천 카드 `지금 많이 찾는`↔`최근 찾아본` 동적 전환, 점수 분석 6카드 클릭 → 인라인 패널 열기/닫기(모달 0), 최저가 `(i)` 안내, 북마크 아이콘 → `/saved` 목록/삭제, 둘러보기 캐러셀(자동·일시정지·이전/다음·도트·스와이프), 카테고리 아이콘 그룹 필터, 인기 순위 드롭다운, 검색 pill, 교차 브랜드 6케이스·정상 검색 3종, 순위에 없음(실측 최저가 2,198,800원·평점 4.8·리뷰 157건·후기 6건), 데스크톱/모바일 가로 오버플로 0, 콘솔 오류 0.
- **Serper 실연동 확인** — `/api/health`: `price.configured true` · `reviews.configured true` · 72h 캐시. `/api/price?q=삼성 갤럭시 S26 울트라` → `450,185원` · `싼올레폰 …` · 이미지 있음 · 2회째 `cached:true, cacheSource:kv`, `Cache-Control: s-maxage=259200`. `/api/price?q=애플 에어팟 프로 3` → `259,190원` · `G마켓` · `애플 에어팟 프로3 MFHP4 Airpods Pro 3 화이트`. `/api/reviews?q=삼성 갤럭시 S26 울트라` → 후기 6건 · 영상 4건. 화면 반영: 홈 추천 `450,185 원 부터`, 검증 결과 `최저가 259,190 원 · G마켓에서`, `가격 경쟁력 20/20 (중앙값 369,615원 대비 30% 저렴, 표본 4개)`, 실사용 후기 6건·영상 4건, Google Shopping 실측 썸네일.
- **스크린샷**: `qa-shots/v4-desktop-home.png` · `v4-desktop-home-dark.png` · `v4-desktop-home-revealed.png` · `v4-desktop-home-recent.png` · `v4-mobile-home.png` · `v4-mobile-home-revealed.png` · `v4-desktop-check.png` · `v4-mobile-check.png` · `v4-mobile-check-full.png` · `v4-desktop-check-panel-ai.png` · `v4-desktop-check-panel-citation.png` · `v4-desktop-explore.png` · `v4-mobile-explore.png` · `v4-mobile-explore-full.png` · `v4-desktop-unlisted-top.png` · `v4-desktop-unlisted.png` · `v4-mobile-unlisted.png` · `v4-desktop-saved.png` · `v4-desktop-verify.png` · `v4-mobile-verify.png`.
- **배포**: Worker `factbadge` **v4.4.0** · https://factbadge.helpaboutflux.workers.dev · Version ID `2097d075-8e4a-4cef-9135-84e2da42ed0f` (v4.3.0 `abe60deb-aba1-49da-9b64-51ed49dabdba` · v4.2.0 `47f5cab1-8b45-4f2a-96d8-47e618f885ae` · v4.0 `dc2fff96-9631-4cd7-9a34-dc0fcd534924`) · KV `PRICE_CACHE` = `factbadge_price_cache` (`6f2c822a288946d8b81280987e5f748e`) · 시크릿 `SERPER_API_KEY`·`GENRANK_API_KEY`(Worker 시크릿, 값 비공개).
- **v4.4 검증 (2026-12-26, 라이브)**: 단위·회귀 **155 / 155** (`node scripts/test_unit.mjs`) · 라이브 Playwright **74 / 74** (`scripts/shot_v44.py` → `qa-shots/v44-qa-result.json`): 1440×900 · DeX 1124×800 · 390×844 · 1440×900 다크에서 4단 뼈대·`환영해요…` 헤드라인·검색 알약·캐러셀 3장(`1 / 3`)·게이지 `89.8`(dashoffset 28.2/276.46까지 차오름)·원형 카테고리 8·인기 순위 `01–04`·카탈로그 24장(`01–24`)·그리드 열 수(4/4/2)·캔버스 색(`#FAF9F6`·다크 `#0F1115`)·콘솔 오류 0·가로 오버플로 0·이미지 깨짐 0, 배너 다음→2/3→3/3→복귀, 카테고리 IT 클릭→`group:electronics` 활성 아이콘 잉크 반전·`canon-eos-r50-2` 1위, 인기 순위 드롭다운→선케어 카테고리, 정렬 AI 합의 높은 순→`canon-eos-r50-2` 첫 카드, 검색 `갤럭시`→9개, `?page=2`→인덱스 25부터·`2 / 41`, 하이드레이션 조각 3종 유지, `/`·`/ranking` 무영향(흰 캔버스). 라이브 실측: `/api/health` `4.4.0` · `/explore` 엣지 캐시 `X-FB-Html-Cache: hit` TTFB 59ms · 하이드레이션 후 카드 최저가 11건·브랜드 슬롯 13건·실측 상품 사진 11장·콘솔 오류 0. 스크린샷: `qa-shots/v44-desktop-explore.png` · `v44-dex-explore.png` · `v44-mobile-explore.png` · `v44-desktop-explore-dark.png` (+ `v44-desktop-explore-slide2.png` · `v44-desktop-explore-slide3.png` · `v44-desktop-explore-electronics.png`).
- **한계**: Google Shopping 응답은 가격 매칭을 `제목에 검색어의 모든 토큰 포함 + 액세서리/중고/렌탈 제외`로 엄격히 걸러도 일부 카테고리(브랜드명만 있는 제품, 단일 모델명만 다른 변형)에서 오매칭이나 미일치가 남습니다 — 미일치는 정직하게 `가격 비교` 폴백, 최저가 옆 판매처명을 항상 표기합니다. 평점이 없는 상품은 실구매 평가가 `미연결`로 남고 잠정 환산됩니다. `/explore` 전체 탭은 41페이지(24개씩)이며, 첫 방문 시 보이는 카드부터 최대 4개씩 비동기 조회 후 72시간 캐시됩니다(SSR에서 Serper를 기다리지 않음).
- **v4.3 검증 (2026-12-26)**: 단위·회귀 **155 / 155** (`node scripts/test_unit.mjs` — `/search` 별점 스니펫 파싱·오매칭 차단(액세서리·다른 모델·중고·블로그·목록 페이지)·`ratingSummary` 집계·`ratingPart` 검색 별점 채점·/shopping 우선·`별점 없음 · 실사용 후기 N건` 문구·확정 점수 전환·브랜드 문구 유지) · 라이브 실측: `/api/reviews?q=애플 에어팟 프로 3` → `ratingSummary` **4.8 · 25,718건 · 쿠팡(coupang.com)** (+ 다나와 4.8 · 2,158건), `삼성 갤럭시 S26 울트라` → **5.0 · 299건 · LG U+(lguplus.com)**, `다이슨 V15 디텍트` → **4.5 · 31,915건 · 다이슨 공식몰(dyson.co.kr)**. `/check/airpods-pro-3` SSR **93.2/100 · 잠정 배지 없음 · `4개 항목 모두 측정`** (TTFB 87ms), `/check/galaxy-s26-ultra` 72.5 · 잠정 없음, `/check/dyson-v15` 실구매 평가 12.5/15(잠정은 가격 표본 2개 때문). 미캐시 상품 `/api/fragments?path=/check/앤커-p31i` → `별점 없음` (`미연결` 미표시). v4.2 라이브 Playwright 회귀 **31 / 31** (`scripts/e2e_v42.py`, `qa-shots/v43-regression/`). v4.3 스크린샷: `qa-shots/v43-desktop-check-airpods.png` · `qa-shots/v43-mobile-check-airpods.png` (`scripts/shot_v43.py`, 18/18 PASS · 콘솔 오류 0 · 오버플로 0).
- **v4.2 검증 (2026-12-26)**: 단위·회귀 **146 / 146** (`node scripts/test_unit.mjs` — 브랜드 분류 385개·실제 제품 유지 9종, 브랜드 `/api/price` 0호출, `peekPrices` 캐시 전용, 홈/둘러보기 실제 제품 전용, `/check/이케아` 브랜드 배지·브랜드 바·`자주 추천되는 브랜드예요.`, 하이드레이션 매니페스트·조각 빌더, `?v=42`, 배너 버전 쿼리) · 라이브 Playwright **31 / 31** (`scripts/e2e_v42.py` · 1440·1124·390 · 콘솔 오류 0 · 오버플로 0 · 하이드레이션 `/api/price` 2건 `/api/fragments` 스왑 확인). 스크린샷: `qa-shots/v42-desktop-home.png` · `v42-mobile-ikea-brand.png` · `v42-mobile-ikea-brand-full.png` · `v42-dex-explore.png` · `v42-desktop-check.png` · `v42-mobile-explore.png` · `v42-mobile-home.png` · `v42-desktop-hydration-notebooks.png`.

## 라이선스

**MIT License** — Copyright (c) 2026 FACT shopping contributors. 전체 전문은 [`LICENSE`](LICENSE) 파일에 있습니다. 저장소의 코드·문서·자체 그래픽은 자유롭게 사용·수정·배포할 수 있으며, GenRank.com 데이터와 Serper.dev 검색 결과는 각 서비스 약관과 출처 표기(`출처: GenRank.com · 2026-53 주`)를 따릅니다.
