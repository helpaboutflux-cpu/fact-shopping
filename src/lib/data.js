// Snapshot lookups, query parsing and formatting helpers for FactBadge.
import { SITE } from "./config.js";

export function norm(s) {
  return String(s || "").normalize("NFKC").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]+/g, "");
}

export function tokens(s) {
  return String(s || "").normalize("NFKC").toLowerCase().split(/[\s,/+|·()[\]{}<>"'~!?:;-]+/).filter((t) => t.length >= 2);
}

const SITE_TAILS = [
  /\s*[-|:]\s*쿠팡!?.*$/i, /\s*[-|:]\s*네이버\s*쇼핑.*$/i, /\s*[-|:]\s*네이버\s*지도.*$/i,
  /\s*[-|:]\s*카카오맵.*$/i, /\s*[-|:]\s*네이버.*$/i, /\s*[-|:]\s*쿠팡(\.com)?.*$/i,
  /\s*:\s*네이버\s*쇼핑.*$/i, /\s*:\s*네이버\s*지도.*$/i, /\s*[-|]\s*다나와.*$/i,
  /\s*[-|]\s*G마켓.*$/i, /\s*[-|]\s*11번가.*$/i,
];
const NOISE = [
  /\[[^\]]{0,30}\]/g, /무료배송/g, /로켓배송/g, /로켓직구/g, /특가/g, /세일/g, /할인/g, /최저가/g,
  /정품/g, /당일배송/g, /새벽배송/g, /리뷰\s*\d+/g, /\d+%\s*할인/g, /N\s*Pay/g, /N\s*포인트/g,
];

export function cleanQuery(raw) {
  let s = String(raw || "").replace(/[\u0000-\u001f\u007f]/g, " ").normalize("NFKC");
  try { s = decodeURIComponent(s); } catch { /* keep */ }
  s = s.replace(/\s+/g, " ").trim();
  for (const re of SITE_TAILS) s = s.replace(re, "");
  s = s.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (s.length > 90) s = s.slice(0, 90).trim();
  return s;
}

export function looksLikeUrl(s) {
  return /^https?:\/\//i.test(String(s || "").trim()) || /^(www\.)?[a-z0-9-]+\.(com|co\.kr|net|kr|shop)(\/|\?|$)/i.test(String(s || "").trim());
}

// Pull a product / place name out of a shopping or map URL.
export function extractFromUrl(input) {
  let raw = String(input || "").trim();
  if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
  let u;
  try { u = new URL(raw); } catch { return { query: "", host: "", url: "" }; }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const p = u.searchParams;
  for (const k of ["query", "q", "search", "keyword", "kw", "search_query"]) {
    const v = p.get(k);
    if (v && v.trim().length >= 2) return { query: cleanQuery(v), host, url: raw };
  }
  // path segments (e.g. map.naver.com/p/search/성수동%20카페거리, map.kakao.com/search/...)
  const segs = u.pathname.split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } }).filter(Boolean);
  const skip = new Set(["vp", "products", "product", "np", "search", "p", "place", "browse", "category", "categories", "shop", "shopping", "store", "stores", "map", "maps", "link", "links", "entry", "main", "ko-kr", "ko"]);
  const cand = segs.filter((x) => !skip.has(x.toLowerCase()) && !/^\d{4,}$/.test(x) && !/^[a-z0-9-]{18,}$/i.test(x) && /[\uac00-\ud7a3a-zA-Z]/.test(x) && x.length >= 2)
    .sort((a, b) => b.length - a.length)[0];
  if (cand) return { query: cleanQuery(cand.replace(/[-_+]/g, " ")), host, url: raw };
  return { query: "", host, url: raw };
}

// Resolve user input (name or URL) to { query, url, host }.
export function resolveInput(input) {
  const s = String(input || "").trim();
  if (!s) return { query: "", host: "", url: "", fromUrl: false };
  if (looksLikeUrl(s)) {
    const r = extractFromUrl(s);
    return { ...r, fromUrl: true };
  }
  return { query: cleanQuery(s), host: "", url: "", fromUrl: false };
}

export function itemsList(snap) {
  return Object.values(snap.items || {});
}

export function getItem(snap, slug) {
  return (snap.items || {})[slug] || null;
}

export function groupsOf(snap) {
  return ((snap.meta && snap.meta.groups) || []).filter((g) => (g.items || []).length);
}

// Find the snapshot item that best fits a free-text product/place name.
export function matchSnapshot(snap, rawQuery) {
  const q = cleanQuery(rawQuery);
  const nq = norm(q);
  if (!q || !nq) return null;
  const items = itemsList(snap);
  // 1) exact slug
  const bySlug = items.find((i) => i.slug === q.toLowerCase());
  if (bySlug) return { item: bySlug, how: "slug", score: 1 };
  // 2) exact normalized name / alias / entity
  let best = null;
  for (const it of items) {
    const names = [it.name, it.entityName, it.query, ...(it.aliases || [])];
    for (const nm of names) {
      const nn = norm(nm);
      if (!nn) continue;
      let score = 0;
      if (nn === nq) score = 1;
      else if (nn.length >= 3 && nq.includes(nn)) score = 0.86 + Math.min(0.1, nn.length / 200);
      else if (nq.length >= 3 && nn.includes(nq)) score = 0.8 - Math.min(0.15, (nn.length - nq.length) / 120);
      if (score && (!best || score > best.score)) best = { item: it, how: "name", score };
    }
  }
  if (best) return best;
  // 3) token overlap
  const qt = tokens(q);
  if (!qt.length) return null;
  let top = null;
  for (const it of items) {
    const names = [it.name, it.entityName, it.query, ...(it.aliases || [])];
    let hit = 0;
    for (const nm of names) {
      const nt = new Set(tokens(nm));
      let c = 0;
      for (const t of qt) if (nt.has(t) || [...nt].some((x) => x.length >= 2 && (x.includes(t) || t.includes(x)))) c++;
      hit = Math.max(hit, c / qt.length);
    }
    if (hit >= 0.5 && (!top || hit > top.score)) top = { item: it, how: "token", score: hit };
  }
  return top;
}

export function suggestItems(snap, rawQuery, limit = 4) {
  const qt = tokens(cleanQuery(rawQuery)).map(norm).filter(Boolean);
  const items = itemsList(snap);
  if (!qt.length) return [];
  const scored = items.map((it) => {
    const hay = norm([it.name, it.query, ...(it.aliases || []), it.category && it.category.name].join(" "));
    let s = 0;
    for (const t of qt) { if (hay.includes(t)) s += 1; else if (t.length >= 2 && [...hay].some((ch, i) => hay.slice(i, i + 2) === t.slice(0, 2))) s += 0.3; }
    if (it.kind === "place" && qt.some((t) => /동|역|카페|맛집|명소|공원|해변|타워|궁/.test(t))) s += 0.4;
    return { it, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => x.it);
}

export function deltaText(delta) {
  if (delta === null || delta === undefined) return { cls: "flat", text: "신규" };
  if (delta > 0) return { cls: "up", text: `▲ ${delta}계단 상승` };
  if (delta < 0) return { cls: "down", text: `▼ ${-delta}계단 하락` };
  return { cls: "flat", text: "지난주와 같음" };
}

export function pct(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function grEntityUrl(slug) {
  return `${SITE.grBase}/e/${encodeURIComponent(slug)}`;
}
export function grQuestionUrl(slug) {
  return `${SITE.grBase}/q/${encodeURIComponent(slug)}`;
}
export function grCategoryUrl(key) {
  return `${SITE.grBase}/c/${encodeURIComponent(key)}`;
}

export function rankLabel(rank) {
  if (rank === null || rank === undefined) return "언급 없음";
  return `${rank}위`;
}
