// 팩트쇼핑 (FACT shopping) — 브랜드 항목 분류 (v4.2)
//
// GenRank 쇼핑 카테고리에는 "가성비 좋은 가구 브랜드는?" 같은 브랜드 질문의 답으로
// 개별 제품이 아닌 브랜드/회사/매장 이름(이케아 · 레고 · 하기스 · 한샘 · 나이키 …)이 들어 있다.
// 이 항목에 단일 최저가(예: ‘이케아’ → 2,500원 물조리개)를 붙이면 거짓 정보가 되므로
// isBrandEntry(item)로 구분해 가격 조회·표시를 생략하고 브랜드 화면(공식몰·대표 제품 링크)으로 보여 준다.
//
// 규칙: 모델명·상품명이 붙은 항목(삼성 갤럭시 S26 울트라, LG 코드제로 오브제컬렉션 A9,
// Canon EOS R50, 애플 에어팟 프로 3, 다이슨 V15 디텍트 …)은 브랜드가 아니라 실제 제품이다.

// snapshot.json products-* 항목 중 순수 브랜드명 항목의 slug (2026-12-26 스냅샷 983개 전수 분류: 385개).
export const BRAND_ENTRY_SLUGS = [
  "3ce", "aestura-2", "andis", "aqara-2", "arc-teryx-2", "arena-swimwear-brand",
  "banpresto", "barbie-fashion-doll-line", "bosch-2", "bugaboo", "byc", "callaway-2",
  "cartier-2", "cetaphil-2", "chanel-2", "chuckit", "cj제일제당", "coach",
  "daniel-smith", "decathlon", "didier-dubot", "dior", "dr-g", "dyson-2",
  "faber-castell-2", "ferm-living", "flos-lighting-brand-2", "furminator", "gatorade-2", "giant",
  "gillette-2", "global-kitchen-knife-brand", "godiva-2", "golden-dew", "good-smile-company", "goodnotes-2",
  "google-home-2", "grimm-s-그림스", "gs25", "gucci-2", "harney-sons-2", "hera",
  "hermès", "hilleberg-2", "hoka-2", "holbein", "häagen-dazs", "ilkwang-lighting",
  "illy-coffee-brand", "iope", "iron-heart-2", "j-estina", "k2", "kong",
  "kt-기가지니", "l-l-bean", "la-maison-du-chocolat-2", "la-roche-posay-2", "leuchtturm1917-2", "lg전자",
  "lindberg-2", "lloyd", "locknlock", "longines", "maui-jim-2", "miele-2",
  "mizuno-2", "msr-2", "musinsa-standard", "myprotein", "national-geographic-luggage-brand", "notion-2",
  "ns", "nutramax-2", "oakley-2", "oimoo", "omega", "orijen-2",
  "osprey-2", "osulloc", "outward-hound", "patagonia-2", "patek-philippe", "philips-sonicare",
  "ping-2", "powerade-2", "ray-ban-2", "rep-fitness", "romand", "rudy-project-sports-eyewear-brand",
  "samsung-electronics-2", "sanrio-characters", "smartthings-2", "spao", "specialized", "speed-queen-2",
  "stella-chewy-s-2", "stone-henge", "taylormade-2", "the-honest-kitchen-2", "thorne-2", "titleist",
  "tom-ford-2", "tomoe-river", "transparent-labs-sports-nutrition-brand", "trek", "ts샴푸", "twg",
  "twinings-2", "uag", "usa-팬", "vuori-2", "wahl", "west-paw-2",
  "winsor-newton", "xxio", "zesty-paws", "ziwi-peak", "가누다", "감탄브라",
  "경동나비엔", "고려은단", "광주요", "그래그", "글램팜", "까사미아",
  "꿈비", "나뚜루", "나이키", "네이처하이크", "노르딕웨어", "노브랜드",
  "노스페이스", "누디진", "뉴발란스", "뉴에라", "닌자", "다이소",
  "다이와", "닥스", "닥터브라운", "닥터페퍼", "닥터포헤어", "더-조선호텔-침구-브랜드",
  "더마비", "도노도노", "도로시와", "동서식품-카누-맥심", "두닷", "디월트",
  "딥티크", "딩동펫", "뚜누-tounou", "라라스윗", "라보에이치", "라부부",
  "라비벳", "라운드랩", "라이프-익스텐션-life-extension", "라클라우드", "락포트-rockport", "랭글러",
  "레고", "레드불", "려", "로그-피트니스", "로디아", "로얄캐닌",
  "로우로우", "롤렉스", "루이-비통", "루이스폴센", "룰루레몬", "리",
  "리델", "리모와", "리바이스", "리바트", "리스테린", "리안",
  "리케이", "리튼", "린트", "마녀공장", "마데카솔", "마른파이브",
  "마리아쥬-프레르", "마미포코", "마켓비", "마키타", "마틸라", "매일유업",
  "맥", "메가커피", "멜킨스포츠", "모드나인", "모모스커피", "몬스터",
  "무인양품", "밀리옹", "바낙스", "바디프랜드", "바비온", "반다이",
  "반석스포츠", "반클리프아펠", "베리시", "베베숲", "베아제", "베이비무브",
  "베이비브레짜", "벤앤제리스", "보솜이", "부루펜", "부쉐론-boucheron", "불가리",
  "브라이튼", "블랙야크", "블루래빗", "블루보틀", "비비엔다-baby-products-brand", "비플레인",
  "빅토리아", "삐아프", "삼분의일", "삼천리자전거", "샘소나이트", "샘표",
  "생로랑", "서울우유-브랜드", "설화수", "세라젬", "세사리빙", "세이코",
  "센트룸", "셀린느", "소프라움", "소프시스", "쇼트", "수면공감-수면용품-브랜드",
  "순작", "숲소리", "쉐프메이드", "쉐프윈", "슈퍼대디", "슈피겐",
  "슈피겔라우", "스노우라인", "스노우피크", "스위스밀리터리", "스키니피그", "스타우브",
  "스팀보이", "스피드랙", "스피아노", "슬립앤슬립", "시라쿠스", "시마노",
  "시몬스", "시티즌", "신한화구", "싸이벡스-유아용품-브랜드", "써모스", "씰리-sealy",
  "아누아", "아디다스", "아르테미데", "아르페지오", "아리프", "아메리칸투어리스트",
  "아부가르시아", "아이리스", "아임슬리핑", "아터박스", "아테로-artero", "아페세",
  "안다르", "알레르망", "알로-요가-alo-yoga", "알텐바흐", "애플-홈", "어프어프",
  "언더-아머-under-armour", "에싸-essa", "에이스침대", "오덴세", "오뚜기", "오틀리",
  "옵티멈-뉴트리션", "요기티", "위닉스", "위드슬립", "유니클로", "유닉스",
  "이고진", "이금기", "이브자리", "이즈니", "이케아", "인사돌",
  "일룸", "일리윤", "일월", "잔스포츠", "잘토", "정관장-kgc인삼공사-브랜드",
  "젝시믹스", "젠틀몬스터", "젤리캣", "조말론", "종근당건강", "지누스",
  "지르텍", "참소스", "창신리빙", "청정원", "카스", "카시오",
  "카즈미", "캉골", "캐리어", "캐치-티니핑", "컴포즈커피", "컴포트랩",
  "케미렌즈", "케이스티파이", "코렐-corelle", "코르딕스", "코멕스", "코멧-홈",
  "코베아", "코오롱스포츠", "코웨이", "코지마-안마의자-브랜드", "쿠쿠", "퀵슬립",
  "크라운구스", "크리스-크리스텐슨-chris-christensen", "클레르퐁텐", "킨도", "타이레놀", "탑텐",
  "테라", "테라로사", "테팔", "템퍼", "토리든", "투미",
  "티쏘", "티젠", "티파니", "파세코", "팝마트", "팸퍼스",
  "퍼기", "페넬로페", "페라가모", "포카리스웨트", "포켓몬", "폴로-랄프-로렌",
  "프라다", "프로젝트슬립-mattress-brand", "프릳츠", "플랜토이즈-plantoys", "피셔프라이스", "피에르-마르콜리니",
  "필립스", "하기스", "하이네켄", "하페", "한삼인", "한샘",
  "한일스텐레스", "핫식스", "해밀턴", "헤겐", "헤이", "헬렌스타인",
  "헬리녹스", "호가든", "호무로", "후시딘", "휘슬러-fissler", "휴테크",
  "힐스-hill-s",
];

const SLUG_SET = new Set(BRAND_ENTRY_SLUGS);

// 순수 브랜드명(한국어·영어 표기) — /api/price?q= 브랜드명 쿼리 단락 판정용.
// 스냅샷 브랜드 항목 이름 + entityName·aliases + 스냅샷에 단독 항목이 없는 대표 브랜드(올리브영·스타벅스·애플·삼성 …).
export const BRAND_NAME_KEYS = [
  "11번가", "3CE", "Aestura", "Andis", "Apple",
  "Aqara", "Arc'teryx", "Arena", "BYC", "Banpresto",
  "Barbie fashion doll line", "Bosch", "CJ제일제당", "Callaway", "Cartier",
  "Cetaphil", "Chanel", "Chuckit!", "Coach", "Costco",
  "Daiso", "Daniel Smith", "Decathlon", "Didier Dubot", "Dior",
  "Dr.G", "Dyson", "FURminator", "Faber-Castell", "Ferm Living",
  "Flos", "GS25", "Gatorade", "Giant", "Gillette",
  "Global", "Godiva", "Golden Dew", "Good Smile Company", "GoodNotes",
  "Google Home", "Grimm’s (그림스)", "Gucci", "G마켓", "H&M",
  "Harney & Sons", "Hermès", "Hilleberg", "Hoka", "Holbein",
  "Häagen-Dazs", "IKEA", "IOPE", "Ilkwang Lighting", "Iron Heart",
  "J.Estina", "K2", "KONG", "KT 기가지니", "L.L.Bean",
  "LEGO", "LG", "LG생활건강", "LG전자", "La Maison du Chocolat",
  "La Roche-Posay", "Leuchtturm1917", "Lindberg", "Lloyd", "LocknLock",
  "Longines", "MIZUNO", "MSR", "MUJI", "MUSINSA STANDARD",
  "MUSINSA Standard", "Maui Jim", "McDonald's", "Miele", "Musinsa Standard",
  "MyProtein", "NS", "National Geographic luggage brand", "Nike", "Notion",
  "Nutramax", "Oakley", "Oimoo", "Omega", "Orijen",
  "Osprey", "Osulloc", "Outward Hound", "Patagonia", "Patek Philippe",
  "Philips Sonicare", "Ping", "Powerade", "REP Fitness", "Ray-Ban",
  "Romand", "Rudy Project", "SPAO", "SSG", "Samsung",
  "Samsung Electronics", "Sanrio characters", "SmartThings", "Sony", "Specialized",
  "Speed Queen", "Starbucks", "Stella & Chewy’s", "Stone Henge", "TS샴푸",
  "TWG", "TaylorMade", "The Honest Kitchen", "Thorne", "Titleist",
  "Tom Ford", "Tomoe River", "Transparent Labs", "Trek", "Twinings",
  "UAG", "UNIQLO", "USA 팬", "Vuori", "Wahl",
  "West Paw", "Winsor & Newton", "XXIO", "Xiaomi", "ZARA",
  "Zesty Paws", "Ziwi Peak", "adidas", "illy", "musinsa standard",
  "가누다", "감탄브라", "경동나비엔", "고려은단", "광주요",
  "구찌", "그래그", "글램팜", "기아", "까사미아",
  "꿈비", "나뚜루", "나이키", "남양유업", "네슬레",
  "네이버", "네이처하이크", "넷플릭스", "노르딕웨어", "노브랜드",
  "노스페이스", "농심", "누디진", "뉴발란스", "뉴에라",
  "닌자", "다이소", "다이슨", "다이와", "닥스",
  "닥터브라운", "닥터페퍼", "닥터포헤어", "대상", "더 조선호텔 침구 브랜드",
  "더마비", "도노도노", "도로시와", "동서식품 (카누/맥심)", "동원",
  "두닷", "디월트", "딥티크", "딩동펫", "뚜누 (TOUNOU)",
  "라라스윗", "라보에이치", "라부부", "라비벳", "라운드랩",
  "라이프 익스텐션 (Life Extension)", "라클라우드", "락포트 (Rockport)", "랑콤", "랭글러",
  "레고", "레드불", "려", "로그 피트니스", "로디아",
  "로얄캐닌", "로우로우", "롤렉스", "롯데마트", "루이 비통",
  "루이비통", "루이스폴센", "룰루레몬", "리", "리델",
  "리모와", "리바이스", "리바트", "리스테린", "리안",
  "리케이", "리튼", "린트", "마녀공장", "마데카솔",
  "마른파이브", "마리아쥬 프레르", "마미포코", "마이클코어스", "마켓비",
  "마키타", "마틸라", "매일유업", "맥", "맥도날드",
  "메가커피", "멜킨스포츠", "모드나인", "모모스커피", "몬스터",
  "몽클레르", "무신사", "무신사 스탠다드", "무신사 스탠다드 (MUSINSA STANDARD)", "무신사 스탠다드 (Musinsa Standard)",
  "무신사 스탠다드 (Musinsa Standard, '무탠다드')", "무신사 스탠다드 (musinsa standard)", "무신사 스탠다드(Musinsa Standard)", "무신사 스탠더드", "무신사스탠다드",
  "무인양품", "무탠다드", "미샤", "밀리옹", "바낙스",
  "바디프랜드", "바비온", "반다이", "반석스포츠", "반클리프아펠",
  "배달의민족", "버버리", "베리시", "베베숲", "베아제",
  "베이비무브", "베이비브레짜", "벤앤제리스", "보솜이", "부가부",
  "부루펜", "부쉐론 (Boucheron)", "불가리", "브라이튼", "블랙야크",
  "블루래빗", "블루보틀", "비비엔다", "비플레인", "빅토리아",
  "빙그레", "삐아프", "살로몬", "삼분의일", "삼성",
  "삼성전자", "삼양", "삼천리자전거", "샘소나이트", "샘표",
  "생로랑", "샤넬", "샤오미", "서울우유 브랜드", "설화수",
  "세라젬", "세사리빙", "세이코", "센트룸", "셀린느",
  "소니", "소프라움", "소프시스", "쇼트", "수면공감 (수면용품 브랜드)",
  "순작", "숲소리", "쉐프메이드", "쉐프윈", "슈퍼대디",
  "슈피겐", "슈피겔라우", "스노우라인", "스노우피크", "스위스밀리터리",
  "스키니피그", "스타벅스", "스타우브", "스팀보이", "스포티파이",
  "스피드랙", "스피아노", "슬립앤슬립", "시라쿠스", "시마노",
  "시몬스", "시세이도", "시티즌", "신세계", "신한화구",
  "싸이벡스 (유아용품 브랜드)", "써모스", "씰리 (Sealy)", "아누아", "아디다스",
  "아르테미데", "아르페지오", "아리프", "아메리칸투어리스트", "아모레",
  "아모레퍼시픽", "아부가르시아", "아식스", "아이리스", "아임슬리핑",
  "아크테릭스", "아터박스", "아테로 (Artero)", "아페세", "안다르",
  "알레르망", "알로 요가 (Alo Yoga)", "알텐바흐", "애플", "애플 홈",
  "어프어프", "언더 아머 (Under Armour)", "언더아머", "에뛰드", "에르메스",
  "에스티로더", "에싸 (ESSA)", "에이스침대", "오늘의집", "오덴세",
  "오뚜기", "오리온", "오틀리", "올리브영", "옵티멈 뉴트리션",
  "요기요", "요기티", "위닉스", "위드슬립", "유니클로",
  "유닉스", "유튜브", "유한킴벌리", "이고진", "이금기",
  "이니스프리", "이마트", "이브자리", "이즈니", "이케아",
  "인사돌", "일룸", "일리윤", "일월", "자라",
  "잔스포츠", "잘토", "정관장 (KGC인삼공사 브랜드)", "젝시믹스", "젠틀몬스터",
  "젤리캣", "조르지오아르마니", "조말론", "종근당건강", "지누스",
  "지르텍", "참소스", "창신리빙", "청정원", "카스",
  "카시오", "카즈미", "카카오", "캉골", "캐리어",
  "캐치! 티니핑", "캘빈클라인", "컬럼비아", "컴포즈커피", "컴포트랩",
  "케미렌즈", "케이스티파이", "켈로그", "코렐 (Corelle)", "코르딕스",
  "코멕스", "코멧 홈", "코베아", "코스트코", "코오롱스포츠",
  "코웨이", "코지마 (안마의자 브랜드)", "코카콜라", "쿠쿠", "쿠팡",
  "퀵슬립", "크라운구스", "크리니크", "크리스 크리스텐슨 (Chris Christensen)", "클레르퐁텐",
  "클리오", "킨도", "타이레놀", "탑텐", "테라",
  "테라로사", "테슬라", "테팔", "템퍼", "토니모리",
  "토리든", "토스", "토요타", "투미", "티쏘",
  "티젠", "티파니", "파세코", "파타고니아", "팝마트",
  "팸퍼스", "퍼기", "페넬로페", "페라가모", "페리페라",
  "펩시", "포카리스웨트", "포켓몬", "폴로 랄프 로렌", "푸마",
  "프라다", "프로젝트슬립", "프릳츠", "플랜토이즈 (PlanToys)", "피셔프라이스",
  "피에르 마르콜리니", "필립스", "하기스", "하림", "하이네켄",
  "하페", "한삼인", "한샘", "한일스텐레스", "핫식스",
  "해밀턴", "헤겐", "헤라", "헤이", "헬렌스타인",
  "헬리녹스", "현대백화점", "현대자동차", "호가든", "호무로",
  "홈플러스", "후시딘", "휘슬러(Fissler)", "휴테크", "힐스 (Hill's)",
];

function normKey(s) {
  return String(s || "").normalize("NFKC").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]+/g, "");
}

const NAME_SET = new Set(BRAND_NAME_KEYS.map(normKey).filter(Boolean));

function questionText(item) {
  const q = item && item.question;
  if (!q) return "";
  return typeof q === "string" ? q : String(q.text || "");
}

/**
 * True when a snapshot item is a pure brand/company/store entry — not a specific product or model.
 * - kind === "brand" (예: 스타벅스) → true
 * - products-* 항목 중 BRAND_ENTRY_SLUGS에 든 것 → true
 * - 이름 전체가 브랜드명이고 질문이 브랜드를 묻는 경우(보강 규칙) → true
 * - 모델명·상품명(숫자·모델 토큰·제품 종류 명사 포함)은 절대 브랜드로 보지 않는다.
 */
export function isBrandEntry(item) {
  if (!item || typeof item !== "object") return false;
  if (item.kind === "brand") return true;
  if (item.kind !== "product") return false;
  const slug = String(item.slug || "").toLowerCase();
  if (SLUG_SET.has(slug)) return true;
  if (item.isBrand === true) return true;
  const nm = normKey(item.name);
  if (!nm || /\d/.test(String(item.name || ""))) return false;
  if (!/브랜드|어디 브랜드|어느 브랜드|제조사/.test(questionText(item))) return false;
  return NAME_SET.has(nm);
}

/** True when the whole (cleaned) query is just a pure brand name — e.g. "이케아", "나이키", "LG". */
export function isBrandName(rawQuery) {
  const key = normKey(rawQuery);
  if (!key || key.length > 24) return false;
  if (/^https?:\/\//i.test(String(rawQuery || "").trim())) return false;
  return NAME_SET.has(key);
}

/** Brand search shortcuts (never a single-product lowest price). */
export function brandLinks(name) {
  const q = String(name || "").trim();
  const enc = encodeURIComponent(q);
  return {
    naver: `https://search.shopping.naver.com/search/all?query=${enc}`,
    danawa: `https://search.danawa.com/dsearch.php?query=${enc}`,
    coupang: `https://www.coupang.com/np/search?q=${enc}`,
  };
}

export const BRAND_ENTRY_COUNT = SLUG_SET.size;
