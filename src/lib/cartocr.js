// v5.2 — 장바구니 캡처 검증 (cart OCR) — 4단계 무료 OCR·비전 폴백 + 상품명 파서.
//
// 1차: Cloudflare Workers AI (@cf/meta/llama-3.2-11b-vision-instruct) — Worker 바인딩 AI (env.AI), 계정 10,000 뉴런/일 무료
// 2차: OCR.space (OCREngine=2 · language=auto) — env.OCRSPACE_API_KEY 시크릿이 있을 때만 (월 25,000회 무료)
// 3차: OpenRouter :free 비전 (nvidia/nemotron-3.5-super-vl:free → openrouter/free) — env.OPENROUTER_API_KEY 시크릿이 있을 때만
// 4차: 브라우저 자체 OCR (Tesseract.js kor+eng, /vendor/tesseract) — 서버 1~3차가 모두 실패/미설정일 때 클라이언트에서 실행
//
// 원칙: 이미지·API 키는 저장하지도, 로그에 남기지도 않습니다. 응답에는 상품명 목록만 돌려줍니다.
// 이 모듈은 Worker(SSR/API)와 단위 테스트가 함께 씁니다 — 네트워크 호출은 주입 가능한 fetch 로만 합니다.

export const CART_OCR_VERSION = "1.0.0";
export const CART_OCR_MAX_ITEMS = 20;
export const CART_OCR_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const CART_OCR_WORKERS_AI_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
export const CART_OCR_OPENROUTER_MODELS = ["nvidia/nemotron-3.5-super-vl:free", "openrouter/free"];
export const OCRSPACE_ENDPOINT = "https://api.ocr.space/parse/image";
export const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

export const CART_OCR_ENGINE_LABEL = {
  "workers-ai": "1차 Workers AI 비전",
  ocrspace: "2차 OCR.space",
  openrouter: "3차 OpenRouter 비전",
  text: "텍스트 직접 입력",
  browser: "4차 브라우저 OCR (Tesseract.js)",
};

// 비전 모델에 주는 추출 프롬프트 — 상품명만, JSON 배열, 가격 숫자는 보일 때만.
export const CART_OCR_PROMPT = [
  "너는 한국 쇼핑몰(쿠팡·네이버 쇼핑 등) 장바구니 화면 캡처에서 상품명만 정확히 추출하는 도우미야.",
  "화면에 보이는 '장바구니에 담긴 상품'의 각 상품명만 순서대로 뽑아라.",
  "상품명이 아닌 UI 글자(전체 선택, 삭제, 바로구매, 구매하기, 주문하기, 결제, 배송, 무료배송, 로켓배송, 쿠폰, 할인, 적립, 포인트, 수량, 옵션, 변경, 총 결제 금액, 합계, 배송비, 리뷰, 찜, 판매자, 광고, 프로모션 배너, 상단 메뉴/검색어)는 절대 넣지 마라.",
  "각 상품명은 화면에 보이는 그대로(브랜드·모델명·용량/색상 옵션이 상품명에 붙어 있으면 함께) 한 줄로 쓰고, 가격·수량은 상품명에서 빼라.",
  "가격이 보이면 price 에 숫자(원)만 적어라. 없으면 price 를 생략해라.",
  '반드시 다른 설명 없이 JSON 배열만 답해라. 예: [{"name":"애플 에어팟 프로 3","price":329000},{"name":"다이슨 에어랩 멀티 스타일러"}]',
].join("\n");

// 쇼핑몰 UI 노이즈 — 상품명이 될 수 없는 줄(정확·부분 일치 모두 검사).
export const CART_OCR_NOISE_RE = [
  /^(장바구니|장바구니\s*\(\d+\)|전체\s*선택|전체선택|선택\s*삭제|선택삭제|삭제|품절|바로\s*구매|바로구매|구매하기|주문하기|결제하기|결제|주문\s*하기|담기|장바구니\s*담기)$/,
  /^(총\s*)?(상품\s*금액|할인\s*금액|배송비|배송\s*비|결제\s*금액|총\s*결제\s*금액|합계|총액|예상\s*결제\s*금액|주문\s*금액|적립\s*금액|포인트)$/,
  /^(무료\s*배송|유료\s*배송|로켓\s*배송|로켓\s*프레시|로켓\s*직구|오늘\s*출발|도착\s*보장|내일\s*도착|판매자\s*배송|정기\s*배송|일반\s*배송)$/,
  /^(쿠폰|할인|적립|혜택|포인트|N\s*Pay|네이버\s*페이|네이버\s*포인트|쿠팡\s*캐시|와우\s*멤버십|와우\s*전용|첫\s*구매\s*혜택|카드\s*할인)$/,
  /^(수량|수량\s*변경|옵션|옵션\s*변경|옵션\s*선택|색상|사이즈|용량|수량\s*선택|변경|적용)$/,
  /^(리뷰|평점|찜|찜하기|관심\s*상품|관심상품|관심\s*등록|최근\s*본\s*상품|함께\s*본\s*상품|추천\s*상품|광고|AD|프로모션|이벤트)$/,
  /^(배송지|배송\s*정보|배송\s*주소|주문\s*상품|전체\s*상품|선택\s*상품|장바구니에\s*담긴\s*상품|장바구니\s*상품|담긴\s*상품|상품\s*정보|상품\s*상세)$/,
  /^(선택|전체|닫기|열기|더보기|더\s*보기|이전|다음|뒤로|홈|검색|검색어|메뉴|로그인|회원가입|마이페이지|고객센터)$/,
  /^(구매\s*전\s*확인|배송\s*안내|교환\s*반품|반품\s*안내|안내|공지|주의|필독)$/,
];

const PRICE_RE = /\d{1,3}(?:,\d{3})+\s*원|\d+\s*원/;
const PURE_PRICE_RE = /^[\s₩]*(?:\d{1,3}(?:,\d{3})+|\d+)\s*원?[\s]*$/;
const QTY_RE = /^(\d+\s*개|\d+\s*%|[-+]\s*\d+|[×xX]\s*\d+)$/;
const OPTION_LINE_RE = /^(옵션|색상|사이즈|용량|수량)\s*[:：/·-]/;

function normName(s) {
  return String(s || "").normalize("NFKC").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]/g, "");
}

function cleanLine(line) {
  return String(line || "")
    .replace(/\t+/g, " ")
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 한 줄에서 상품명·가격 분리 — 끝에 붙은 "329,000원", "1개", "x2" 같은 가격/수량 토큰을 떼어냅니다. */
export function splitNameAndPrice(rawLine) {
  let s = cleanLine(rawLine);
  let price = null;
  const m = s.match(/(\d{1,3}(?:,\d{3})+|\d{4,})\s*원/);
  if (m) {
    const n = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(n) && n >= 100) price = n;
    // 가격 뒤에 붙은 텍스트(할인가·수량 등)는 상품명이 아니므로 가격부터 잘라냅니다.
    s = s.slice(0, m.index).trim();
  }
  s = s.replace(/\s*(?:[×xX]\s*\d+|\d+\s*개)$/, "").replace(/\s*[-|/·,]+$/, "").trim();
  return { name: s, price };
}

function isNoiseLine(s) {
  if (!s) return true;
  if (PURE_PRICE_RE.test(s)) return true;
  if (QTY_RE.test(s)) return true;
  if (OPTION_LINE_RE.test(s)) return true;
  if (!/[0-9a-zA-Z\uac00-\ud7a3]/.test(s)) return true;
  if (s.length > 140) return true;
  for (const re of CART_OCR_NOISE_RE) if (re.test(s)) return true;
  // v5.2: 옵션·배송 조합 줄 ("화이트 · 무료배송 · 내일 도착", "티타늄 블랙 · 정품") — 상품명이 아니라 UI 옵션 줄
  if (/·/.test(s) && /(무료\s*배송|로켓\s*배송|내일\s*도착|오늘\s*도착|판매자\s*배송|정기\s*배송|정품\s*$|색상|옵션|사이즈|용량|수량)/.test(s)) return true;
  if (/^(무료|유료|조건부)\s*배송$|^배송비?\s*(무료|유료|별도|포함)?$/.test(s)) return true;
  return false;
}

/**
 * OCR 원문(여러 줄) → 상품 목록 [{ name, price? }].
 * 쿠팡/네이버 장바구니 UI 노이즈를 걸러내고, 상품 줄과 가격 줄을 이어 붙일 수 있게 가격만 따로 붙입니다.
 */
export function parseCartOcrText(raw, { max = CART_OCR_MAX_ITEMS } = {}) {
  const text = String(raw || "").replace(/\r/g, "\n");
  const lines = text.split(/\n+/).map(cleanLine).filter(Boolean);
  const items = [];
  const seen = new Set();
  let last = null;
  for (const original of lines) {
    // 앞머리 불릿/체크박스/번호 제거 ("• ", "- ", "✓ ", "1. ", "□ ")
    let line = original.replace(/^[\s•·*✓✔☐□▢■▶►>]+/, "").replace(/^\d{1,2}[.)]\s+/, "").trim();
    if (!line) continue;
    if (PURE_PRICE_RE.test(line) || /^[\d,]+\s*원?\s*(부터|~)?$/.test(line)) {
      if (last && last.price === undefined) {
        const n = Number(line.replace(/[^\d]/g, ""));
        if (Number.isFinite(n) && n >= 100) last.price = n;
      }
      continue;
    }
    if (QTY_RE.test(line) || OPTION_LINE_RE.test(line)) continue;
    if (isNoiseLine(line)) continue;
    const { name, price } = splitNameAndPrice(line);
    const cleaned = name.replace(/^[\s\[\]{}|]+|[\s\[\]{}|]+$/g, "").trim();
    if (isNoiseLine(cleaned)) continue;
    if (cleaned.length < 2) continue;
    const key = normName(cleaned);
    if (!key || seen.has(key)) continue;
    if (items.length >= max) break;
    seen.add(key);
    const item = { name: cleaned.slice(0, 120) };
    if (price !== null) item.price = price;
    items.push(item);
    last = item;
  }
  return { items, lines: lines.length };
}

/** 비전 모델 응답 → 상품 목록. JSON 배열이면 그대로, 아니면 OCR 파서로 폴백. */
export function parseVisionOutput(rawText, { max = CART_OCR_MAX_ITEMS } = {}) {
  const raw = String(rawText || "").trim();
  if (!raw) return { items: [], lines: 0 };
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start >= 0 && end > start) {
    try {
      const arr = JSON.parse(raw.slice(start, end + 1).replace(/```json|```/gi, "").trim());
      if (Array.isArray(arr)) {
        const out = [];
        const seen = new Set();
        for (const row of arr) {
          let name = "";
          let price;
          if (typeof row === "string") name = row;
          else if (row && typeof row === "object") {
            name = row.name || row.title || row.product || "";
            const pr = Number(row.price);
            if (Number.isFinite(pr) && pr >= 100) price = pr;
          }
          name = cleanLine(name).replace(/^[\s•·*\-]+/, "").replace(/^[\s\[\]{}|]+|[\s\[\]{}|]+$/g, "").trim();
          if (isNoiseLine(name)) continue;
          const { name: n2, price: p2 } = splitNameAndPrice(name);
          const finalName = (n2 || name).trim();
          if (finalName.length < 2) continue;
          const key = normName(finalName);
          if (!key || seen.has(key)) continue;
          if (out.length >= max) break;
          seen.add(key);
          const item = { name: finalName.slice(0, 120) };
          const finalPrice = price !== undefined ? price : p2;
          if (finalPrice !== null && finalPrice !== undefined) item.price = finalPrice;
          out.push(item);
        }
        if (out.length) return { items: out, lines: arr.length };
        return { items: [], lines: arr.length };
      }
    } catch { /* not JSON — fall through to text parser */ }
  }
  return parseCartOcrText(raw, { max });
}

/**
 * data:image/(png|jpeg|webp);base64,... 검증·디코드. (값을 로그/응답에 남기지 않습니다.)
 * → { ok, mime, b64, bytes: Uint8Array, dataUrl: 정규화된 dataUrl } | { ok:false, error }
 */
export function decodeImageDataUrl(input) {
  const s = String(input || "").trim();
  const m = s.match(/^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return { ok: false, error: "unsupported_image" };
  const mime = m[1].toLowerCase().replace("image/jpg", "image/jpeg");
  const b64 = m[2].replace(/\s+/g, "");
  if (b64.length > Math.ceil(CART_OCR_MAX_IMAGE_BYTES / 3) * 4 + 8) return { ok: false, error: "too_large" };
  let bytes;
  try {
    if (typeof atob === "function") {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = new Uint8Array(Buffer.from(b64, "base64"));
    }
  } catch { return { ok: false, error: "bad_base64" }; }
  if (bytes.length < 64) return { ok: false, error: "empty_image" };
  if (bytes.length > CART_OCR_MAX_IMAGE_BYTES) return { ok: false, error: "too_large" };
  return { ok: true, mime, b64, bytes, dataUrl: `data:${mime};base64,${b64}` };
}

async function fetchWithTimeout(fetchImpl, url, init, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetchImpl(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---------- 1차: Cloudflare Workers AI 비전 ----------
export async function tierWorkersAi(env) {
  const ai = env && env.AI;
  if (!ai || typeof ai.run !== "function") return { ok: false, status: "unconfigured" };
  const img = env.__cartOcrImage;
  try {
    let out;
    try {
      // OpenAI-compatible messages (vision models on Workers AI)
      out = await ai.run(CART_OCR_WORKERS_AI_MODEL, {
        messages: [
          { role: "system", content: CART_OCR_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: "이 장바구니 캡처에서 상품명만 뽑아 JSON 배열로 답해 주세요." },
              { type: "image_url", image_url: { url: img.dataUrl } },
            ],
          },
        ],
        max_tokens: 1024,
        temperature: 0,
      });
    } catch (e1) {
      // llama-3.2-11b-vision-instruct also accepts { image: [...bytes], prompt } on Workers AI
      out = await ai.run(CART_OCR_WORKERS_AI_MODEL, {
        image: Array.from(img.bytes),
        prompt: `${CART_OCR_PROMPT}\n이 장바구니 캡처에서 상품명만 뽑아 JSON 배열로 답해 주세요.`,
        max_tokens: 1024,
      });
    }
    const text = extractText(out);
    if (!text) return { ok: false, status: "empty" };
    const parsed = parseVisionOutput(text);
    if (!parsed.items.length) return { ok: false, status: "no_items" };
    return { ok: true, text, items: parsed.items };
  } catch (e) {
    const msg = String((e && e.message) || e || "");
    const license = /licen[cs]e|agree|terms|5016|10001|not\s+enabled|enable/i.test(msg);
    return { ok: false, status: license ? "license" : "error" };
  }
}

function extractText(out) {
  if (!out) return "";
  if (typeof out === "string") return out.trim();
  if (typeof out.response === "string") return out.response.trim();
  if (typeof out.result === "string") return out.result.trim();
  if (out.result && typeof out.result.response === "string") return out.result.response.trim();
  if (Array.isArray(out.choices) && out.choices[0] && out.choices[0].message) return String(out.choices[0].message.content || "").trim();
  if (typeof out.text === "string") return out.text.trim();
  return "";
}

// ---------- 2차: OCR.space ----------
export async function tierOcrSpace(env, fetchImpl = fetch) {
  const key = String((env && env.OCRSPACE_API_KEY) || "").trim();
  if (!key) return { ok: false, status: "unconfigured" };
  const img = env.__cartOcrImage;
  try {
    const form = new FormData();
    form.append("apikey", key);
    form.append("OCREngine", "2");
    form.append("language", "auto");
    form.append("isOverlayRequired", "false");
    form.append("scale", "true");
    form.append("filetype", img.mime.split("/")[1]);
    form.append("base64Image", img.dataUrl);
    const res = await fetchWithTimeout(fetchImpl, OCRSPACE_ENDPOINT, { method: "POST", body: form }, 20000);
    if (!res.ok) return { ok: false, status: `http_${res.status}` };
    const data = await res.json().catch(() => null);
    if (!data || data.IsErroredOnProcessing) return { ok: false, status: "error" };
    const text = (data.ParsedResults || []).map((r) => r && r.ParsedText ? r.ParsedText : "").join("\n").trim();
    if (!text) return { ok: false, status: "empty" };
    const parsed = parseCartOcrText(text);
    if (!parsed.items.length) return { ok: false, status: "no_items" };
    return { ok: true, text, items: parsed.items };
  } catch (e) {
    return { ok: false, status: "error" };
  }
}

// ---------- 3차: OpenRouter :free 비전 ----------
export async function tierOpenRouter(env, fetchImpl = fetch) {
  const key = String((env && env.OPENROUTER_API_KEY) || "").trim();
  if (!key) return { ok: false, status: "unconfigured" };
  const img = env.__cartOcrImage;
  let lastStatus = "error";
  for (const model of CART_OCR_OPENROUTER_MODELS) {
    try {
      const res = await fetchWithTimeout(fetchImpl, OPENROUTER_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "HTTP-Referer": "https://factbadge.helpaboutflux.workers.dev", "X-Title": "FACT shopping cart OCR" },
        body: JSON.stringify({
          model, temperature: 0, max_tokens: 1024,
          messages: [
            { role: "system", content: CART_OCR_PROMPT },
            {
              role: "user",
              content: [
                { type: "text", text: "이 장바구니 캡처에서 상품명만 뽑아 JSON 배열로 답해 주세요." },
                { type: "image_url", image_url: { url: img.dataUrl } },
              ],
            },
          ],
        }),
      }, 25000);
      if (!res.ok) { lastStatus = `http_${res.status}`; continue; }
      const data = await res.json().catch(() => null);
      const text = extractText(data);
      if (!text) { lastStatus = "empty"; continue; }
      const parsed = parseVisionOutput(text);
      if (!parsed.items.length) { lastStatus = "no_items"; continue; }
      return { ok: true, text, items: parsed.items, model };
    } catch (e) { lastStatus = "error"; }
  }
  return { ok: false, status: lastStatus };
}

/**
 * 4단계 폴백 오케스트레이터.
 * input: { image?: dataUrl, text?: string, fetchImpl?: Function }
 * → { ok, engine, engineLabel, items, tried:[{tier,status}], fallback?: "browser", note }
 */
export async function runCartOcr(env, input = {}) {
  const e = { ...(env || {}) };
  const fetchImpl = input.fetchImpl || fetch;
  // 4차 브라우저 OCR 원문 → 서버 파서로 상품 목록만 만드는 경로(이미지 없음).
  if (!input.image && input.text) {
    const parsed = parseCartOcrText(input.text, { max: CART_OCR_MAX_ITEMS });
    return { ok: parsed.items.length > 0, engine: "text", engineLabel: CART_OCR_ENGINE_LABEL.text, items: parsed.items, tried: [{ tier: "text", status: parsed.items.length ? "ok" : "no_items" }], note: parsed.items.length ? null : "텍스트에서 상품명을 찾지 못했어요." };
  }
  const img = decodeImageDataUrl(input.image);
  if (!img.ok) return { ok: false, engine: null, engineLabel: null, items: [], tried: [], error: img.error, note: "PNG·JPG·WEBP 이미지 데이터만 받을 수 있어요(최대 8MB)." };
  e.__cartOcrImage = img;
  const tried = [];
  const tiers = [
    ["workers-ai", () => tierWorkersAi(e)],
    ["ocrspace", () => tierOcrSpace(e, fetchImpl)],
    ["openrouter", () => tierOpenRouter(e, fetchImpl)],
  ];
  for (const [tier, fn] of tiers) {
    let r;
    try { r = await fn(); } catch { r = { ok: false, status: "error" }; }
    tried.push({ tier, status: r.ok ? "ok" : r.status });
    if (r.ok) {
      return { ok: true, engine: tier, engineLabel: CART_OCR_ENGINE_LABEL[tier], items: r.items, tried, fallback: null, note: r.model ? `${r.model} 사용` : null };
    }
  }
  return {
    ok: false, engine: null, engineLabel: null, items: [], tried, fallback: "browser",
    note: "서버 OCR 1~3차를 쓸 수 없어 브라우저 자체 OCR(4차 · Tesseract.js, kor+eng)로 읽어요. 이미지는 이 브라우저 밖으로 나가지 않아요.",
  };
}

/** /api/health 용 요약 설정 상태 (비밀값은 절대 포함하지 않음 — 불리언만). */
export function cartOcrStatus(env) {
  return {
    version: CART_OCR_VERSION, endpoint: "/api/cart-ocr", method: "POST",
    engine_order: ["workers-ai", "ocrspace", "openrouter", "browser-tesseract"],
    workers_ai_model: CART_OCR_WORKERS_AI_MODEL, openrouter_models: CART_OCR_OPENROUTER_MODELS,
    ocrspace_engine: 2, browser_ocr: "tesseract.js kor+eng (/vendor/tesseract)",
    configured: {
      workers_ai: !!(env && env.AI && typeof env.AI.run === "function"),
      ocrspace: !!(env && String(env.OCRSPACE_API_KEY || "").trim()),
      openrouter: !!(env && String(env.OPENROUTER_API_KEY || "").trim()),
    },
    stores_images: false, logs_keys: false, max_image_bytes: CART_OCR_MAX_IMAGE_BYTES, max_items: CART_OCR_MAX_ITEMS,
  };
}
