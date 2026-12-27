// 팩트쇼핑 (FACT shopping) site configuration — shared by the Worker and the SSR renderer.
export const SITE = {
  name: "팩트쇼핑",
  en: "FACT shopping",
  workerName: "factbadge",
  base: "https://factbadge.helpaboutflux.workers.dev",
  worker: "https://factbadge.helpaboutflux.workers.dev",
  grBase: "https://www.genrank.com/ko-kr",
  grApiDocs: "https://www.genrank.com/api/v2/docs.md",
  grApiPage: "https://www.genrank.com/data/api",
  version: "5.5.0",
  apiVersion: "2.0.0",
  tagline: "AI 6곳 합의 순위와 인용 출처, 가격 비교까지 — 광고 없는 제품 검증",
  description:
    "쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자를 위한 제품 검증. 정말로 괜찮은 제품일까요? 스토어 링크나 제품명을 붙여넣으면 AI 6곳이 합의한 순위·인용 출처 1줄·최저가 비교까지 한 화면에 보여 주며, 목표가 도달 알림과 매주 갱신되는 AI 합의 변동으로 다시 찾아오게 합니다.",
  extVersion: "1.0.0",
  zip: "/downloads/factbadge-extension-v1.0.0.zip",
  zipName: "factbadge-extension-v1.0.0.zip",
};

export const ASSET_V = "55";

// v5.5: 구체적인 사용 순간 · 재방문 이유 — 모든 화면 메타·부제·소개에서 같은 문장을 씁니다.
export const USER_MOMENT = "쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자";
export const USER_MOMENT_SHORT = "쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내세요";
export const REVISIT_LOOP = "목표가 도달 알림 + 매주 갱신되는 AI 합의 변동(지난주 대비 6/6 → 4/6) 추적";

// v5.2: 사용자 확정 헤더 — 홈 · 검증 · 둘러보기(탐색) · 순위 + 내 목록(단일 아이콘) + 다크모드.
// 별도 레이더 탭은 제거했고 편향·거품 진단은 제품 상세(#radar-check)에만 통합돼 있습니다(/radar URL은 푸터 링크로만 유지).
export const NAV = [
  { href: "/", label: "홈", id: "home" },
  { href: "/verify", label: "검증", id: "verify" },
  { href: "/explore", label: "둘러보기", id: "explore" },
  { href: "/ranking", label: "순위", id: "ranking" },
];

// v4 home hero title category chip: label · real GenRank category · line-art illustration.
// v5.2: "이 [___] 정말 괜찮은 제품일까요?" 문장에 자연스럽게 붙는 제품·용품 명사만 사용합니다
// (단독 활동어 '캠핑'·'뷰티'·'패션' → '캠핑용품'·'스킨케어'·'신발'로 교체).
export const HERO_CHIPS = [
  { key: "products-electronics-phones", label: "휴대폰", thumb: "phone" },
  { key: "products-electronics-audio", label: "이어폰", thumb: "audio" },
  { key: "products-electronics-computers", label: "노트북", thumb: "laptop" },
  { key: "products-beauty-skincare", label: "스킨케어", thumb: "beauty" },
  { key: "products-home-appliances-major", label: "가전", thumb: "appliance" },
  { key: "products-fashion-shoes", label: "신발", thumb: "fashion" },
  { key: "products-food-coffee", label: "커피", thumb: "coffee" },
  { key: "products-sports-camping", label: "캠핑용품", thumb: "camping" },
];

export const EXT_SITES = [
  { host: "coupang.com", name: "쿠팡", where: "상품 상세의 상품명 옆" },
  { host: "shopping.naver.com", name: "네이버 쇼핑", where: "상품명·검색 결과 제목 옆" },
  { host: "map.naver.com", name: "네이버 지도", where: "장소 이름 옆" },
  { host: "map.kakao.com", name: "카카오맵", where: "장소 카드의 장소명 옆" },
];

export const KIND_LABEL = {
  platform: "플랫폼",
  product: "제품",
  brand: "브랜드",
  place: "장소",
};

// Group labels for the v3 shopping product catalog (all data derived from snapshot.meta.categories).
export const GROUP_LABEL = {
  electronics: "전자기기",
  home: "홈·리빙",
  fashion: "패션",
  beauty: "뷰티",
  health: "건강",
  food: "식품·음료",
  baby: "베이비·키즈",
  pets: "반려동물",
  sports: "스포츠·아웃도어",
  office: "문구·사무",
};

// v4 explore category icon row: circular icon buttons → real filters (group:* = GenRank group, else category key).
export const EXPLORE_CATS = [
  { label: "IT", cat: "group:electronics", thumb: "monitor", tone: "navy" },
  { label: "패션", cat: "group:fashion", thumb: "fashion", tone: "coral" },
  { label: "먹거리", cat: "group:food", thumb: "food", tone: "amber" },
  { label: "생활", cat: "group:home", thumb: "home", tone: "slate" },
  { label: "장난감", cat: "group:baby", thumb: "toy", tone: "plum" },
  { label: "문구", cat: "group:office", thumb: "office", tone: "royal" },
  { label: "주방", cat: "products-home-cookware", thumb: "kitchen", tone: "teal" },
  { label: "가전", cat: "products-home-appliances-major", thumb: "appliance", tone: "navy" },
];

// Explore sort options (server-side ?sort= param).
export const SORTS = [
  { id: "popular", label: "인기순" },
  { id: "consensus", label: "AI 합의 높은 순" },
  { id: "trending", label: "급상승순" },
];

export const QUESTIONS_FAQ = [
  {
    q: "배지가 보이지 않아요.",
    a: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵의 상품 상세나 장소 화면에서만 배지가 붙습니다. 목록만 있는 화면이거나 상품명을 찾지 못한 화면에서는 조용히 건너뜁니다. 페이지를 새로고침하거나 확장 프로그램 팝업에서 직접 이름을 검색해 보세요.",
  },
  {
    q: "어떤 정보가 서버로 가나요?",
    a: "지원 사이트에서 읽은 상품명·장소명 한 줄만 factbadge Worker의 /api/badge로 보냅니다. 방문 기록, 계정, 쿠키는 보내지 않으며 GenRank API 키는 Worker 안에만 있습니다.",
  },
  {
    q: "설치는 어떻게 하나요?",
    a: "확장 프로그램 zip을 내려받아 압축을 풀고, 크롬 주소창에 chrome://extensions를 입력해 오른쪽 위 개발자 모드를 켠 뒤 ‘압축해제된 확장 프로그램을 로드’로 factbadge-extension 폴더를 고르면 됩니다.",
  },
  {
    q: "순위는 언제 바뀌나요?",
    a: "GenRank.com이 매주 일요일(KST) 새 에디션을 측정합니다. 팩트쇼핑은 결과마다 측정 주와 방법론 버전을 함께 표시하고, 지난주 대비 AI 합의 변동(언급 수·카테고리 순위)을 자동 추적하며, 같은 검색어는 5분 동안 캐시합니다.",
  },
  {
    q: "최저가 가격은 어떻게 보여 주나요?",
    a: "Serper.dev Google Shopping API가 연결된 경우에만 실제 최저가·판매처·상품 이미지·평점·대체 판매처를 표시합니다. 같은 상품명은 72시간 캐시해 무료 2,500회 호출 한도를 아끼고, 연결되어 있지 않거나 정확히 일치하는 상품이 없으면 숫자를 지어내지 않고 정확한 상품명으로 네이버 쇼핑·다나와 검색으로 바로 가는 ‘가격 비교’ 링크만 보여 줍니다. 실측 최저가는 무료 KV에 하루 1회(KST) 스냅샷으로 최대 60일 누적해 /check의 가격 변동 추이 그래프에 실제 기록만 그립니다(기록이 1개뿐이면 ‘관측 시작’ 기준선). 네이버 쇼핑 검색 Open API는 2026-07-31 종료돼 Serper.dev Google Shopping으로 전환했습니다.",
  },
  {
    q: "GenRank.com 공식 앱인가요?",
    a: "아니요. GenRank.com API v2의 실측 데이터를 인용해 보여 주는 별도 도구이며, 모든 결과 카드에 ‘출처: GenRank.com’과 원문 링크를 표시합니다.",
  },
];
