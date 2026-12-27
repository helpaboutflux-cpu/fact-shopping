// v5.2 — 정적 상품 사진 폴백 맵 (src/images-fallback.json).
// Serper /shopping 캐시(price:v7)에 이미 저장된 Google Shopping 썸네일 + /images 폴백으로 검증·보강한
// 제품 컷을 norm(상품명) → URL 로 영구 보관합니다. KV Cache API가 비어 있는 첫 SSR 응답에서도
// 모든 개별 제품(598개 중 사진 확보분)이 사진을 바로 보여 줄 수 있게 하는 가벼운 동봉 맵입니다.
// 브랜드 항목은 포함하지 않습니다(단일 제품 사진 없음 — 정직 원칙).
import fallback from "../images-fallback.json" with { type: "json" };
import { norm } from "./data.js";

const MAP = fallback && typeof fallback === "object" ? fallback : {};

export const IMAGES_FALLBACK_COUNT = Object.keys(MAP).length;

/** 상품명 → 정적 폴백 사진 URL (없으면 null). */
export function fallbackImage(name) {
  if (!name) return null;
  let u = MAP[norm(name)];
  if (typeof u !== "string") return null;
  // v5.2: http:// · // 로 저장된 상품 사진은 https 로 승격(혼합 콘텐츠 차단 방지).
  if (u.startsWith("//")) u = "https:" + u;
  else if (/^http:\/\//i.test(u)) u = "https://" + u.slice(7);
  return /^https:\/\//i.test(u) ? u : null;
}

export function hasFallbackImage(name) {
  return !!fallbackImage(name);
}

/** 같은 카테고리 후보 중 사진이 있는 제품을 앞으로(안정 정렬) — 홈 추천·오늘의 비교·순위 우선 노출용. */
export function preferWithPhoto(items, priceHasImage = null) {
  const hit = (it) => !!(it && (hasFallbackImage(it.name) || (priceHasImage && priceHasImage(it.name))));
  const withPhoto = (items || []).filter(hit);
  const rest = (items || []).filter((it) => !hit(it));
  return [...withPhoto, ...rest];
}
