// FactBadge site configuration (shared by the Worker and the SSR renderer).
export const SITE = {
  name: "팩트배지",
  en: "FactBadge",
  base: "https://factbadge.helpaboutflux.workers.dev",
  worker: "https://factbadge.helpaboutflux.workers.dev",
  grBase: "https://www.genrank.com/ko-kr",
  grApiDocs: "https://www.genrank.com/api/v2/docs.md",
  grApiPage: "https://www.genrank.com/data/api",
  tagline: "쇼핑몰·지도에서 광고 대신 6개 AI 합의 순위와 인용 출처 1줄",
  description:
    "쇼핑몰·지도에서 광고 대신, AI 6곳이 합의한 순위와 인용 출처 1줄을 바로 확인하세요. 상품·브랜드·장소 이름이나 쿠팡·네이버 URL을 넣으면 GenRank.com 실측 데이터로 판독합니다.",
  extVersion: "1.0.0",
  zip: "/downloads/factbadge-extension-v1.0.0.zip",
  zipName: "factbadge-extension-v1.0.0.zip",
  apiVersion: "1.0.0",
};

export const NAV = [
  { href: "/", label: "홈", id: "home" },
  { href: "/extension", label: "확장 프로그램", id: "extension" },
  { href: "/about", label: "소개", id: "about" },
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
    a: "GenRank.com이 매주 일요일(KST) 새 에디션을 측정합니다. 팩트배지는 판독 결과마다 측정 주(2026-52 주)와 방법론 버전을 함께 표시하며, 같은 검색어는 5분 동안 캐시합니다.",
  },
  {
    q: "GenRank.com 공식 앱인가요?",
    a: "아니요. GenRank.com API v2의 실측 데이터를 인용해 보여 주는 별도 도구이며, 모든 판독 카드에 ‘출처: GenRank.com’과 원문 링크를 표시합니다.",
  },
];
