// v5.4: 유튜브 · 네이버 블로그 링크 판별 · 정규화 · 제목 노이즈 정리 (순수 함수, 네트워크 없음).
// SSRF 방어: 허용 호스트만 통과, 자격증명·비표준 포트·IP 리터럴·내부 호스트는 항상 거부합니다.

// 유튜브: youtube.com · www.youtube.com · m.youtube.com · youtu.be
const YT_HOST_RE = /^(?:www\.|m\.)?youtube\.com$|^youtu\.be$/i;
// 네이버 블로그: blog.naver.com · m.blog.naver.com · blog.me
const BLOG_HOST_RE = /^(?:m\.)?blog\.naver\.com$|^blog\.me$/i;
// 블로그 fetch 가 리다이렉트로 이동해도 되는 호스트(같은 네이버 블로그 계열만).
const BLOG_FETCH_HOST_RE = /^(?:m\.)?blog\.naver\.com$|^blog\.me$/i;

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const BLOCKED_HOSTNAME_RE = /^(?:localhost|[^.]*\.localhost|[^.]*\.local|[^.]*\.internal|[^.]*\.home\.arpa|metadata\.google\.internal|[^.]*\.localdomain)$/i;

/**
 * 공개 인터넷 호스트인지 검사합니다. 내부 IP·사설 대역·localhost·.local/.internal·
 * IP 리터럴(IPv4/IPv6 모두)은 거부합니다. (허용 목록 호스트 이름만 fetch 대상이 됩니다.)
 */
export function isSafePublicHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h) return false;
  if (BLOCKED_HOSTNAME_RE.test(h)) return false;
  if (h.includes(":")) return false; // IPv6 리터럴 거부
  const v4 = h.match(IPV4_RE);
  if (v4) {
    // 호스트 이름만 허용 — IP 리터럴 자체를 통과시키지 않습니다(사설·루프백 강조 표시용으로도 남겨 둠).
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (v4.slice(1).some((o) => Number(o) > 255)) return false;
    const priv = a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
    return priv ? false : false; // IP 리터럴은 공인·사설 모두 거부
  }
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(h)) return false;
  return true;
}

/** URL 이 링크 소스 fetch 대상으로 안전한지(https/http·계정정보 없음·기본 포트만·허용 호스트) 검사합니다. */
export function isAllowedLinkFetchUrl(rawUrl) {
  let u;
  try { u = new URL(String(rawUrl)); } catch { return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.username || u.password) return false;
  if (u.port) return false; // 기본 포트 외 명시 포트 금지
  if (!isSafePublicHost(u.hostname)) return false;
  const h = u.hostname.toLowerCase();
  return YT_HOST_RE.test(h) || BLOG_HOST_RE.test(h);
}

/** 네이버 블로그 fetch·리다이렉트 이동에 허용된 URL 인지 검사합니다. */
export function isAllowedBlogFetchUrl(rawUrl) {
  let u;
  try { u = new URL(String(rawUrl)); } catch { return false; }
  if (u.protocol !== "https:") return false;
  if (u.username || u.password || u.port) return false;
  if (!isSafePublicHost(u.hostname)) return false;
  if (!BLOG_FETCH_HOST_RE.test(u.hostname.toLowerCase())) return false;
  // 블로그 글 주소(/<id>/<logNo>) · PostView.naver · MobileErrorView.naver(없는 글 안내)만 허용 — 임의 경로 추적 거부
  if (!/^\/(?:[A-Za-z0-9_.-]{2,40}\/\d{3,20}|PostView\.naver|MobileErrorView\.naver)$/.test(u.pathname || "")) return false;
  return true;
}

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function buildYouTubeOembedUrl(videoId) {
  const id = String(videoId || "");
  if (!YT_ID_RE.test(id)) return null;
  return `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`;
}

/**
 * 유튜브 URL → { service, videoId, videoKind, host, canonicalUrl, oembedUrl } 또는 null.
 * 지원: youtube.com/watch?v=… · youtu.be/… · youtube.com/shorts/… · m.youtube.com/… · /embed/ · /live/
 */
export function parseYouTubeUrl(input) {
  let u;
  try { u = input instanceof URL ? input : new URL(String(input)); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (!YT_HOST_RE.test(h) || !isSafePublicHost(h)) return null;
  let id = "";
  let kind = "";
  if (h === "youtu.be") {
    const seg = u.pathname.split("/").filter(Boolean)[0] || "";
    if (YT_ID_RE.test(seg)) { id = seg; kind = "short"; }
  } else if (u.pathname === "/watch" || u.pathname === "/watch/") {
    const v = u.searchParams.get("v") || "";
    if (YT_ID_RE.test(v)) { id = v; kind = "watch"; }
  } else {
    const m = u.pathname.match(/^\/(shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
    if (m) { id = m[2]; kind = m[1]; }
  }
  if (!id) return null;
  const canonicalUrl = `https://www.youtube.com/watch?v=${id}`;
  return {
    service: "youtube", videoId: id, videoKind: kind, host: h,
    canonicalUrl, oembedUrl: buildYouTubeOembedUrl(id),
  };
}

const BLOG_ID_RE = /^[A-Za-z0-9_.-]{2,40}$/;
const BLOG_LOG_RE = /^\d{3,20}$/;

export function buildNaverBlogMobileUrl(blogId, logNo) {
  if (!BLOG_ID_RE.test(String(blogId || "")) || !BLOG_LOG_RE.test(String(logNo || ""))) return null;
  return `https://m.blog.naver.com/${blogId}/${logNo}`;
}

/**
 * 네이버 블로그 URL → { service, blogId, logNo, host, canonicalUrl, fetchUrl } 또는 null.
 * 지원: blog.naver.com/<id>/<logNo> · m.blog.naver.com/<id>/<logNo> · blog.me/<id>/<logNo> ·
 *       blog.naver.com/PostView.naver?blogId=<id>&logNo=<logNo>
 */
export function parseNaverBlogUrl(input) {
  let u;
  try { u = input instanceof URL ? input : new URL(String(input)); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (!BLOG_HOST_RE.test(h) || !isSafePublicHost(h)) return null;
  let blogId = "";
  let logNo = "";
  const segs = u.pathname.split("/").filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
  if (segs[0] === "PostView.naver") {
    blogId = u.searchParams.get("blogId") || "";
    logNo = u.searchParams.get("logNo") || "";
  } else if (segs.length >= 2) {
    blogId = segs[0];
    logNo = segs[1];
  }
  if (!BLOG_ID_RE.test(blogId) || !BLOG_LOG_RE.test(logNo)) return null;
  const canonicalUrl = `https://blog.naver.com/${blogId}/${logNo}`;
  const fetchUrl = `https://m.blog.naver.com/${blogId}/${logNo}`;
  return { service: "blog", blogId, logNo, host: h, canonicalUrl, fetchUrl };
}

/** 링크가 어느 서비스인지 판별합니다: "youtube" | "blog" | null. */
export function linkServiceOf(input) {
  if (parseYouTubeUrl(input)) return "youtube";
  if (parseNaverBlogUrl(input)) return "blog";
  return null;
}

/** 요청 파라미터(from·src)로 들어온 출처를 검증해 돌려줍니다 — 허용 호스트·서비스가 맞을 때만. */
export function validateLinkSource(from, src) {
  const service = from === "youtube" ? "youtube" : from === "blog" ? "blog" : null;
  if (!service) return null;
  const parsed = service === "youtube" ? parseYouTubeUrl(src) : parseNaverBlogUrl(src);
  if (!parsed) return null;
  return { service, url: parsed.canonicalUrl, host: parsed.host };
}

// ---------- 제목 노이즈 정리 ----------

// 어디에 붙어 있어도 확실히 수식어인 것들(제품 모델명과 겹치지 않는 표현만).
const NOISE_ANY = /(?:내돈내산\s*(?:템|후기|리뷰)?|언박싱|솔직\s*후기|개봉기|브이로그|쇼츠|협찬|광고|리뷰|unboxing|review|shorts|vlog|haul|리얼\s*후기)/gi;
// 낱말 경계에서만 지우는 수식어(제품명 일부일 수 있는 말은 경계 밖에서 건드리지 않음).
const NOISE_WORDS = [
  "내돈내산", "추천", "추천템", "비교", "후기", "사용기", "실사용", "실사용기", "사용\\s*후기", "장단점", "장점", "단점",
  "총정리", "정리", "한달", "한\\s*달", "일주일", "1주일", "2주일", "3개월", "개월", "주일", "써보니", "써본", "사용해보니",
  "핫딜", "최저가", "할인", "꿀템", "가성비", "솔직", "총", "완벽", "진짜", "신제품", "출시", "가격", "스펙", "사양",
  "실제", "솔직리뷰", "인기", "베스트", "신상", "듀얼", "간단", "요약", "체험", "체험단", "내돈내산후기",
];
const BOUND_L = "(?:^|[\\s,./|·•:;\\-–—!?~()\\[\\]{}\"'“”‘’※▶●★☆+&])";
const BOUND_R = "(?=$|[\\s,./|·•:;\\-–—!?~()\\[\\]{}\"'“”‘’※▶●★☆+&])";
const NOISE_BOUNDARY_RE = new RegExp(BOUND_L + "(?:" + NOISE_WORDS.join("|") + ")" + BOUND_R, "gi");
const NOISE_EN_RE = /\b(?:best|top|real|vs|full|4k|1080p|hd|fyi|tip|tips|guide)\b/gi;
// "장점7가지" "단점 4가지" "7가지" 같은 개수 수식
const COUNT_NOISE_RE = /(?:(?:장점|단점|포인트|이유|이유들?)\s*)?\d+\s*가지/g;
// "3개월" "한달" "1주일간" 같은 기간 수식
const PERIOD_NOISE_RE = /(?:\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:주일|개월|달|년|일)\s*(?:간|동안)?/g;

/** 링크 제목에서 리뷰·광고·수식어 노이즈를 정리해 제품명 매칭에 쓸 문자열을 만듭니다. */
export function cleanLinkTitle(raw) {
  let t = String(raw == null ? "" : raw).replace(/[\u0000-\u001f\u007f]/g, " ").normalize("NFKC");
  // 괄호·대괄호 안 부연 ([협찬], (광고), 【리뷰】 …)
  t = t.replace(/\[[^\[\]]{0,80}\]/g, " ").replace(/\([^()]{0,80}\)/g, " ").replace(/（[^（）]{0,80}）/g, " ")
    .replace(/【[^【】]{0,80}】/g, " ").replace(/「[^「」]{0,80}」/g, " ");
  // 해시태그 (#광고, #내돈내산 …)
  t = t.replace(/#[^\s#]+/g, " ");
  // 이모지·장식 기호
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, " ");
  t = t.replace(NOISE_ANY, " ");
  t = t.replace(COUNT_NOISE_RE, " ");
  t = t.replace(PERIOD_NOISE_RE, " ");
  t = t.replace(NOISE_BOUNDARY_RE, " ");
  t = t.replace(NOISE_EN_RE, " ");
  // 구분자 정리 (" : ", " | ", " · ", " - ", " / ")
  t = t.replace(/\s*[|·•:;–—]\s*/g, " ").replace(/\s+[\/]\s+/g, " ").replace(/\s{2,}/g, " ");
  t = t.replace(/\s*,\s*/g, " ");
  // 앞뒤 인용부호·기호 정리
  t = t.replace(/^[\s,./|·•:;\-–—!?~]+|[\s,./|·•:;\-–—!?~]+$/g, "").replace(/["'“”‘’]+/g, "").trim();
  if (t.length > 120) t = t.slice(0, 120).trim();
  return t;
}
