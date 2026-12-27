// Line-only SVG icon set (24px grid, stroke = currentColor, no emoji).
const P = {
  // brand: shopping bag + check mark
  bagCheck: '<path d="M5.5 8.5h13l-1.1 11.5H6.6L5.5 8.5Z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/><path d="m9.4 13.8 1.8 1.8 3.4-3.6"/>',
  shieldCheck: '<path d="M12 3 5 6v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M5 20h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  minus: '<path d="M6 12h12"/>',
  puzzle: '<path d="M10 4.5a2 2 0 1 1 4 0V6h3a1 1 0 0 1 1 1v3h-1.5a2 2 0 1 0 0 4H18v3a1 1 0 0 1-1 1h-3v-1.5a2 2 0 1 0-4 0V18H7a1 1 0 0 1-1-1v-3h1.5a2 2 0 1 0 0-4H6V7a1 1 0 0 1 1-1h3V4.5Z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  mapPin: '<path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 1 1 13 0c0 5.6-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
  cart: '<path d="M4 5h2l2 10h10l2-7H7"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 7.7v.2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  list: '<path d="M9 7h11"/><path d="M9 12h11"/><path d="M9 17h11"/><path d="M4.5 7h.2"/><path d="M4.5 12h.2"/><path d="M4.5 17h.2"/>',
  quote: '<path d="M6 7h5v5H8c0 2 .8 3.2 3 4"/><path d="M15 7h5v5h-3c0 2 .8 3.2 3 4"/>',
  chart: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 4-4 3 2 5-6"/>',
  spark: '<path d="M12 4v3"/><path d="M12 17v3"/><path d="M4 12h3"/><path d="M17 12h3"/><path d="m6.3 6.3 2.1 2.1"/><path d="m15.6 15.6 2.1 2.1"/><path d="m17.7 6.3-2.1 2.1"/><path d="m8.4 15.6-2.1 2.1"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.3L5 8"/><path d="M4 5v3h3"/><path d="M4 13a8 8 0 0 0 14.3 4.3L19 16"/><path d="M20 19v-3h-3"/>',
  alert: '<path d="M12 4 3.5 19h17L12 4Z"/><path d="M12 10v4"/><path d="M12 16.6v.2"/>',
  tag: '<path d="M4.5 4.5h6.8l8.2 8.2-6.8 6.8-8.2-8.2V4.5Z"/><circle cx="8.6" cy="8.6" r="1.2"/>',
  compare: '<path d="M7 7h11l-3.2-3.2"/><path d="M17 17H6l3.2 3.2"/>',
  trophy: '<path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Z"/><path d="M8 5.5H5.5a2.5 2.5 0 0 0 2.5 3"/><path d="M16 5.5h2.5a2.5 2.5 0 0 1-2.5 3"/><path d="M12 12.5V16"/><path d="M8.5 20h7"/><path d="M10 16h4l.7 4H9.3l.7-4Z"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.2 8.8-2.2 4.8-4.2 2.2 2.2-4.8 4.2-2.2Z"/>',
  store: '<path d="M4 9.5 5.6 4h12.8L20 9.5"/><path d="M4 9.5v10h16v-10"/><path d="M4.5 9.5a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"/><path d="M9.5 19.5V14h5v5.5"/>',
  bookmarkCheck: '<path d="M7 4h10v16.5l-5-3-5 3V4Z"/><path d="m9.4 10.2 1.9 1.9 3.4-3.6"/>',
  bolt: '<path d="M13 2.5 4.5 14H11l-1 7.5L18.5 10H12l1-7.5Z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  storefront: '<path d="M4 20V9.5L12 4l8 5.5V20"/><path d="M9.5 20v-6h5v6"/>',
  shield: '<path d="M12 3 5 6v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/>',
  bookmarks: '<path d="M7 4h10v16.5l-5-3-5 3V4Z"/>',
  moon: '<path d="M20 14.7A8.6 8.6 0 0 1 9.3 4a8.6 8.6 0 1 0 10.7 10.7Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.2"/><path d="M12 19.2v2.2"/><path d="M2.6 12h2.2"/><path d="M19.2 12h2.2"/><path d="m5.3 5.3 1.6 1.6"/><path d="m17.1 17.1 1.6 1.6"/><path d="m18.7 5.3-1.6 1.6"/><path d="m6.9 17.1-1.6 1.6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12"/><path d="M18 6 6 18"/>',
  trash: '<path d="M5 7h14"/><path d="M9 7V5h6v2"/><path d="M7 7l1 12h8l1-12"/><path d="M10.5 10.5v5"/><path d="M13.5 10.5v5"/>',
  // v4.5 explore wishlist (찜): heart outline; filled via CSS .sc-wish.is-on
  heart: '<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7 2.6C19 15.6 12 20 12 20Z"/>',
  // v5.2: 장바구니 캡처 업로드 (사진) 아이콘
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.2-4.2 3 3L15 13l4 4"/>',
  // v5.3: 목표가 알림 벨
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5l1.5-2Z"/><path d="M10 19.5a2 2 0 0 0 4 0"/><path d="M12 4.5V3.5"/>',
  // v5.4: 유튜브 링크 출처 배지
  play: '<path d="M8.5 5.5v13l10.5-6.5-10.5-6.5Z"/>',
};

export function icon(name, cls = "", size = 18) {
  const d = P[name] || P.info;
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

export function brandIcon(size = 20, cls = "") {
  return `<svg class="ic brand-ic${cls ? " " + cls : ""}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P.bagCheck}</svg>`;
}
