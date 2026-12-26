// GenRank API v2 client for FactBadge: 5-minute cache, ETag revalidation, snapshot fallback.
import { cleanQuery, norm, tokens, matchSnapshot, looksLikeUrl, MATCH_USABLE_SCORE, queryHasUnguardedModifier, brandConflict } from "./data.js";
import { snapshotPayload, emptyPayload, livePayload } from "./payload.js";

export const GENRANK_BASE = "https://www.genrank.com/api/v2";
const CACHE_ORIGIN = "https://cache.factbadge.internal";
const UA = "FactBadge/1.0 (https://factbadge.helpaboutflux.workers.dev)";
const FRESH_MS = 5 * 60 * 1000; // brief: 5-minute cache
const STORE_SECONDS = 86400; // keep the last good answer for ETag revalidation + stale fallback
const _badgeMem = new Map(); // isolate memory memo (norm query → { at, payload })
export function clearBadgeMem() { _badgeMem.clear(); }

async function cacheGet(key) {
  try {
    const hit = await caches.default.match(key);
    if (hit) return await hit.json();
  } catch { /* cache unavailable */ }
  return null;
}

async function cachePut(key, obj, maxAge) {
  try {
    await caches.default.put(key, new Response(JSON.stringify(obj), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}` },
    }));
  } catch { /* ignore */ }
}

function cacheKeyFor(q) {
  return new Request(`${CACHE_ORIGIN}/badge/v2/ko/${encodeURIComponent(norm(q) || "empty")}`);
}

function snapshotFallback(snap, q, flags) {
  const found = matchSnapshot(snap, q);
  if (found && found.score >= MATCH_USABLE_SCORE) {
    return snapshotPayload(snap, found.item, { query: q, ...flags });
  }
  const tail = `“${q}”에 해당하는 항목은 ${snap.meta.edition_label} 스냅샷에서 찾지 못했어요. 상품명을 조금 더 정확히 입력해 보세요.`;
  return emptyPayload(snap, q, {
    ...flags,
    message: flags.message ? `${flags.message} ${tail}` : tail,
  });
}

function trimOverview(ov) {
  return {
    meta: ov.meta, partial: ov.partial,
    entity: ov.entity,
    categories: ov.categories || [],
    questions: (ov.questions || []).slice(0, 3),
    co_mentions: (ov.co_mentions || []).slice(0, 5),
    sources: (ov.sources || []).slice(0, 8),
    trend: ov.trend || [],
    runs: (ov.runs || []).slice(0, 2),
  };
}

function trimQres(qr) {
  if (!qr) return null;
  return {
    question: qr.question, week_start: qr.week_start, methodology_version: qr.methodology_version,
    models: qr.models || [],
    responses: (qr.responses || []).map((r) => ({
      model_id: r.model_id, status: r.status, entities: r.entities || [], citations: r.citations || [],
    })),
  };
}

function trimSearch(sr) {
  return {
    meta: sr.meta,
    entities: (sr.entities || []).slice(0, 8).map((e) => ({
      id: e.id, slug: e.slug, name: e.name, type: e.type, aliases: (e.aliases || []).slice(0, 20),
      website: e.website, categories: (e.categories || []).slice(0, 6), score_summary: e.score_summary, match: e.match,
    })),
  };
}

async function apiGet(env, path, etag) {
  const headers = { Authorization: `Bearer ${env.GENRANK_API_KEY}`, Accept: "application/json", "User-Agent": UA };
  if (etag) headers["If-None-Match"] = etag;
  let res;
  try {
    res = await fetch(GENRANK_BASE + path, { headers, cf: { cacheTtl: 300, cacheEverything: true } });
  } catch (err) {
    const e = new Error("network"); e.status = 0; e.cause = err; throw e;
  }
  if (res.status === 304) return { status: 304, data: null, etag };
  if (!res.ok) {
    const e = new Error(`HTTP ${res.status}`); e.status = res.status;
    try { e.body = await res.json(); } catch { /* ignore */ }
    throw e;
  }
  return { status: 200, data: await res.json(), etag: res.headers.get("ETag") || null };
}

const MATCH_RANK = { exact: 0, name: 1, alias: 2, website: 3, domain: 4, sound: 5, semantic: 6 };
const STRONG_MATCH = new Set(["exact", "name", "alias", "website", "domain"]);

function entityWeight(e) {
  const s = e.score_summary || {};
  const q = Number(s.questions) || 0;
  const inc = Number(s.inclusion_rate_4w) || 0;
  const mentions = Number(s.mentions_4w) || 0;
  return q * (0.5 + inc) + mentions * 0.15;
}

export function pickEntity(entities, query = "") {
  const list = (entities || []).filter((e) => e && e.id && (e.categories || []).length);
  if (!list.length) return null;
  const nq = norm(query);
  const qt = tokens(query).map(norm).filter(Boolean);
  // Only strong matches (exact / name / alias / website / domain) are trusted — never sound/semantic guesses.
  const strong = list.filter((e) => STRONG_MATCH.has((e.match || {}).kind));
  if (!strong.length) return null;
  // A query for a phone case / used item must never resolve to the phone itself.
  const guarded = strong.filter((e) => !queryHasUnguardedModifier(query, [e.name, ...(e.aliases || [])].join(" ")));
  if (!guarded.length) return null;
  // A brand conflict must never resolve to another brand (샤오미 18 프로맥스 ↛ 애플 아이폰 18 프로 맥스).
  const brandSafe = guarded.filter((e) => !brandConflict(query, [e.name, ...(e.aliases || [])].join(" ")));
  if (!brandSafe.length) return null;
  // For name matches, require real string relevance (not just an accessory listing that contains the words).
  const relevant = brandSafe.filter((e) => {
    const kind = (e.match || {}).kind;
    if (kind === "exact" || kind === "website" || kind === "domain") return true;
    if (kind === "alias") {
      // An alias match is trusted only when one of the entity's aliases really resembles the query.
      const names = [e.name, ...(e.aliases || [])];
      return names.some((al) => {
        const na = norm(al);
        if (!na) return false;
        if (na === nq) return true;
        if (nq && na.includes(nq)) return na.length <= nq.length + 14;
        if (nq && nq.includes(na)) return na.length >= 2 && na.length >= nq.length * 0.4;
        if (qt.length >= 2) {
          const nt = new Set(tokens(al).map(norm));
          return qt.every((t) => nt.has(t));
        }
        return false;
      });
    }
    const nn = norm(e.name);
    if (!nn) return false;
    if (nq && nn === nq) return true;
    if (nq && nn.includes(nq)) return nn.length <= nq.length + 14;
    if (nq && nq.includes(nn)) return nn.length >= 4 && nn.length >= nq.length * 0.5;
    if (qt.length >= 2) {
      const nt = new Set(tokens(e.name).map(norm));
      return qt.every((t) => nt.has(t));
    }
    return false;
  });
  if (!relevant.length) return null;
  const withQ = relevant.filter((e) => ((e.score_summary || {}).questions || 0) > 0);
  const finalPool = withQ.length ? withQ : relevant;
  finalPool.sort((a, b) => {
    const w = entityWeight(b) - entityWeight(a);
    if (Math.abs(w) > 0.01) return w;
    const ka = MATCH_RANK[(a.match || {}).kind] ?? 9;
    const kb = MATCH_RANK[(b.match || {}).kind] ?? 9;
    return ka - kb || ((b.match || {}).score || 0) - ((a.match || {}).score || 0);
  });
  return finalPool[0];
}

function topQuestion(overview) {
  const qs = (overview.questions || []).filter((q) => q && q.slug && (q.status || "active") === "active");
  qs.sort((a, b) => ((b.inclusion_rate_4w || 0) - (a.inclusion_rate_4w || 0)) || ((a.mean_rank || 99) - (b.mean_rank || 99)));
  return qs[0] || null;
}

async function liveRevalidate(env, entry, snap, q) {
  const etags = (entry && entry.etags) || {};
  // 1) entity search (ETag → 304 reuses the cached answer)
  const sr = await apiGet(env, `/entities/search?q=${encodeURIComponent(q)}&language=ko&limit=6`, etags.search);
  const searchData = sr.status === 304 && entry && entry.search ? entry.search : trimSearch(sr.data);
  const entity = pickEntity(searchData.entities, q);
  if (!entity) {
    const fb = snapshotFallback(snap, q, {});
    if (fb.matched) return { payload: fb, store: { matched: false, payload: fb, etags: { search: sr.etag } } };
    return { payload: fb, store: { matched: false, payload: fb, etags: {} } };
  }
  // 2) entity overview
  const sameEntity = entry && entry.entityId === entity.id;
  const ovRes = await apiGet(env, `/entities/${encodeURIComponent(entity.id)}/overview?language=ko`, sameEntity ? etags.overview : null);
  const overview = ovRes.status === 304 && sameEntity ? entry.overview : trimOverview(ovRes.data);
  // 3) top question results (per-model ranks + citation URLs); failure here degrades to overview-only consensus
  const tq = topQuestion(overview);
  let qres = null;
  let qresEtag = null;
  let questionSlug = null;
  if (tq) {
    questionSlug = tq.slug;
    try {
      const sameQ = entry && entry.questionSlug === tq.slug && entry.qres;
      const qr = await apiGet(env, `/questions/${encodeURIComponent(tq.slug)}/results?language=ko`, sameQ ? etags.qres : null);
      if (qr.status === 304 && sameQ) { qres = entry.qres; qresEtag = etags.qres || qr.etag; }
      else { qres = trimQres(qr.data); qresEtag = qr.etag; }
    } catch (err) {
      if (err && (err.status === 429 || err.status === 503 || err.status === 0) && entry && entry.questionSlug === tq.slug && entry.qres) {
        qres = entry.qres; qresEtag = etags.qres || null;
      } else {
        qres = null;
      }
    }
  }
  const payload = livePayload({ query: q, overview, qres, extra: { meta: snap.meta, flags: { simulated: false } } });
  if (!payload) {
    const fb = snapshotFallback(snap, q, {});
    return { payload: fb, store: { matched: false, payload: fb, etags: {} } };
  }
  return {
    payload,
    store: {
      matched: true, entityId: entity.id, questionSlug,
      etags: {
        search: sr.status === 200 ? sr.etag : etags.search,
        overview: ovRes.status === 200 ? ovRes.etag : etags.overview,
        qres: qresEtag || etags.qres,
      },
      search: searchData, overview, qres, payload,
    },
  };
}

/**
 * Main entry: resolve a product/brand/place name into a badge payload.
 * Returns { payload, cache: "fresh" | "live" | "revalidated" | "stale" | "snapshot" | "sim" }.
 */
export async function lookupBadge(env, snap, rawQuery, opts = {}) {
  if (looksLikeUrl(rawQuery)) {
    return {
      payload: emptyPayload(snap, "", { message: "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요.", urlUnreadable: true }),
      cache: "url",
    };
  }
  const q = cleanQuery(rawQuery);
  const simError = !!opts.simError;
  if (!q) {
    return { payload: { ...emptyPayload(snap, "", { message: "검색어가 비어 있어요. 상품·브랜드·장소 이름을 입력해 주세요." }) }, cache: "empty" };
  }
  // v4.2: isolate memory memo of fresh badge payloads (5m) — avoids Cache API matches on repeats.
  if (!simError) {
    const mk = norm(q) || "empty";
    const m = _badgeMem.get(mk);
    if (m && Date.now() - m.at < FRESH_MS) {
      return { payload: { ...m.payload, cached: true, generatedAt: new Date().toISOString() }, cache: "fresh" };
    }
  }
  const key = cacheKeyFor(q);
  const entry = await cacheGet(key);
  const now = Date.now();

  if (entry && entry.payload && !simError && now - entry.fetchedAt < FRESH_MS) {
    if (_badgeMem.size >= 200) { const first = _badgeMem.keys().next().value; _badgeMem.delete(first); }
    _badgeMem.set(norm(q) || "empty", { at: now, payload: entry.payload });
    return { payload: { ...entry.payload, cached: true, generatedAt: new Date(now).toISOString() }, cache: "fresh" };
  }
  if (simError) {
    const payload = snapshotFallback(snap, q, {
      simulated: true, stale: true, fallbackReason: "sim",
      message: `GenRank API가 지금 429(요청 한도 초과)이나 503 오류를 반환하고 있어, 직전 정상 응답인 ${snap.meta.edition_label} 스냅샷으로 화면을 구성했어요.`,
    });
    return { payload, cache: "sim" };
  }
  if (!env.GENRANK_API_KEY) {
    const payload = snapshotFallback(snap, q, {
      simulated: false, stale: true, fallbackReason: "no_key",
      message: `GenRank API 키가 Worker에 설정되지 않아 ${snap.meta.edition_label} 스냅샷 데이터로 표시 중이에요.`,
    });
    return { payload, cache: "snapshot" };
  }

  try {
    const out = await liveRevalidate(env, entry, snap, q);
    const payload = { ...out.payload, cached: false, generatedAt: new Date().toISOString() };
    await cachePut(key, { fetchedAt: Date.now(), query: q, ...out.store }, out.store.matched ? STORE_SECONDS : 300);
    if (out.store.matched) {
      if (_badgeMem.size >= 200) { const first = _badgeMem.keys().next().value; _badgeMem.delete(first); }
      _badgeMem.set(norm(q) || "empty", { at: Date.now(), payload: out.payload });
    }
    return { payload, cache: entry ? "revalidated" : "live" };
  } catch (err) {
    const status = err && err.status;
    const reason = status === 429 ? "rate_limited" : status === 503 ? "unavailable" : status === 401 || status === 403 ? "auth" : "network";
    const tail = status === 429 ? "429(요청 한도 초과)" : status === 503 ? "503 오류" : status ? `HTTP ${status} 오류` : "연결 실패";
    const source = entry && entry.payload && entry.payload.matched ? "직전 정상 응답" : `${snap.meta.edition_label} 스냅샷`;
    const message = status === 429
      ? `GenRank API가 지금 ${tail}를 반환해 ${source}으로 표시 중이에요.`
      : `GenRank API가 지금 ${tail}를 반환해 ${source}으로 표시 중이에요.`;
    if (entry && entry.payload && entry.payload.matched) {
      return { payload: { ...entry.payload, cached: true, stale: true, simulated: false, fallbackReason: reason, message, generatedAt: new Date().toISOString() }, cache: "stale" };
    }
    const payload = snapshotFallback(snap, q, { simulated: false, stale: true, fallbackReason: reason, message });
    return { payload, cache: "snapshot" };
  }
}

/** Weekly edition check (1h Cache API) for the top-of-page notice. */
async function fetchFreshness(env, snap, week, base) {
  try {
    const res = await fetch(`${GENRANK_BASE}/runs?language=ko&weeks=2`, {
      headers: { Authorization: `Bearer ${env.GENRANK_API_KEY}`, Accept: "application/json", "User-Agent": UA },
    });
    if (!res.ok) {
      return { ...base, stale: true, message: `GenRank API가 지금 HTTP ${res.status} 오류를 반환해 ${snap.meta.edition_label} 스냅샷 데이터로 표시 중이에요.` };
    }
    const data = await res.json();
    const done = (data.runs || []).filter((r) => r.language === "ko" && r.status === "completed" && r.week_start)
      .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))[0];
    if (done && done.week_start && done.week_start > week) {
      return { ...base, live: true, newer: true, week: done.week_start, message: `GenRank에 더 새로운 완료 주차(${done.week_start})가 측정됐어요. 이 화면은 ${snap.meta.edition_label} 스냅샷 기준으로 표시 중이에요.` };
    }
    return { ...base, live: true };
  } catch {
    return { ...base, stale: true, message: `GenRank API에 연결하지 못해 ${snap.meta.edition_label} 스냅샷 데이터로 표시 중이에요.` };
  }
}

export async function checkFreshness(env, snap, simError) {
  const week = snap.meta.week_start;
  const base = { stale: false, simulated: false, live: false, newer: false, week, message: null };
  if (simError) {
    return { ...base, stale: true, simulated: true, message: `?sim=error 로 확인 중이에요. GenRank API가 429·503을 반환할 때처럼 ${snap.meta.edition_label} 스냅샷으로 화면을 구성했습니다.` };
  }
  if (!env.GENRANK_API_KEY) return base;
  const key = new Request(`${CACHE_ORIGIN}/runs/ko/v2`);
  const hit = await cacheGet(key);
  if (hit) return hit;
  let out = await fetchFreshness(env, snap, week, base);
  await cachePut(key, out, out.stale ? 120 : 3600);
  return out;
}

// v4.2: isolate memory memo of the 1h freshness answer → no Cache API match on every request.
let _freshMem = { at: 0, week: null, val: null };
export function clearFreshnessMem() { _freshMem = { at: 0, week: null, val: null }; }

/**
 * v4.2 — non-blocking freshness for SSR HTML:
 *   sim → immediate simulated banner; memory/Cache API hit → cached answer;
 *   miss → return base (no banner) immediately and warm the 1h cache in the background (waitUntil).
 */
export async function checkFreshnessFast(env, snap, simError, waitUntil) {
  const week = snap.meta.week_start;
  const base = { stale: false, simulated: false, live: false, newer: false, week, message: null };
  if (simError) {
    return { ...base, stale: true, simulated: true, message: `?sim=error 로 확인 중이에요. GenRank API가 429·503을 반환할 때처럼 ${snap.meta.edition_label} 스냅샷으로 화면을 구성했습니다.` };
  }
  if (!env.GENRANK_API_KEY) return base;
  const now = Date.now();
  if (_freshMem.week === week && _freshMem.val && now - _freshMem.at < 10 * 60 * 1000) return _freshMem.val;
  const key = new Request(`${CACHE_ORIGIN}/runs/ko/v2`);
  const hit = await cacheGet(key);
  if (hit) {
    _freshMem = { at: now, week, val: hit };
    return hit;
  }
  const warm = async () => {
    try {
      const out = await fetchFreshness(env, snap, week, base);
      await cachePut(key, out, out.stale ? 120 : 3600);
      _freshMem = { at: Date.now(), week, val: out };
    } catch { /* ignore */ }
  };
  if (typeof waitUntil === "function") { try { waitUntil(warm()); } catch { /* ignore */ } }
  return base;
}
