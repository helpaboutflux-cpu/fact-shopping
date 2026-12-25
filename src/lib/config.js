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
  version: "2.0.0",
  apiVersion: "2.0.0",
  tagline: "AI 6곳 합의 순위와 인용 출처, 가격 비교까지 — 광고 없는 제품 검증",
  description:
    "정말로 괜찮은 제품일까요? 스토어 링크나 제품명을 붙여넣으면 AI 6곳이 합의한 순위·인용 출처 1줄·최저가 비교까지 한 화면에 보여 주는 광고 없는 제품 검증 서비스.",
  extVersion: "1.0.0",
  zip: "/downloads/factbadge-extension-v1.0.0.zip",
  zipName: "factbadge-extension-v1.0.0.zip",
};

export const NAV = [
  { href: "/", label: "팩트쇼핑", id: "home" },
  { href: "/verify", label: "제품 검증", id: "verify" },
  { href: "/explore", label: "둘러보기", id: "explore" },
  { href: "/ranking", label: "순위", id: "ranking" },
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

// Explore / ranking category tabs (all derived from the measured snapshot, never invented).
export const EXPLORE_TABS = [
  { id: "products", label: "전체 제품", title: "인기 제품", filter: (it) => it.kind === "product" },
  { id: "device", label: "전자기기", title: "전자기기 인기 제품", group: "device" },
  { id: "beauty", label: "뷰티·패션", title: "뷰티·패션 인기 제품", group: "beauty" },
  { id: "food", label: "식품·음료", title: "식품·음료 인기 제품", group: "food" },
  { id: "shop", label: "쇼핑 플랫폼", title: "쇼핑 플랫폼 인기", group: "shop" },
  { id: "place", label: "장소·지도", title: "장소·지도 인기", group: "place" },
];

export const RANK_TABS = [
  { id: "all", label: "전체", short: "인기 제품", title: "이주의 인기 제품 순위", filter: (it) => it.kind === "product" },
  { id: "device", label: "전자기기", short: "전자기기", title: "이주의 전자기기 순위", group: "device" },
  { id: "beauty", label: "뷰티·패션", short: "뷰티·패션", title: "이주의 뷰티·패션 순위", group: "beauty" },
  { id: "shop", label: "쇼핑 플랫폼", short: "쇼핑 플랫폼", title: "이주의 쇼핑 플랫폼 순위", group: "shop" },
  { id: "place", label: "장소·지도", short: "장소·지도", title: "이주의 장소·지도 순위", group: "place" },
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
    a: "GenRank.com이 매주 일요일(KST) 새 에디션을 측정합니다. 팩트쇼핑은 결과마다 측정 주(2026-52 주)와 방법론 버전을 함께 표시하며, 같은 검색어는 5분 동안 캐시합니다.",
  },
  {
    q: "최저가 가격은 어떻게 보여 주나요?",
    a: "네이버 쇼핑 검색 Open API가 연결된 경우에만 실제 최저가와 판매처를 표시합니다. 연결되어 있지 않으면 숫자를 지어내지 않고, 정확한 상품명으로 네이버 쇼핑·다나와 검색으로 바로 가는 ‘가격 비교’ 링크만 보여 줍니다.",
  },
  {
    q: "GenRank.com 공식 앱인가요?",
    a: "아니요. GenRank.com API v2의 실측 데이터를 인용해 보여 주는 별도 도구이며, 모든 결과 카드에 ‘출처: GenRank.com’과 원문 링크를 표시합니다.",
  },
];
