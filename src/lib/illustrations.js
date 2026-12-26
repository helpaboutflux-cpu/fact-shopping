// Minimal line-art product illustrations for the v4 home widgets.
// No fake product photos: when SERPER_API_KEY (Google Shopping) is not connected,
// cards show these category illustrations inside a rounded square tile instead.

const ART = {
  phone: '<rect x="15" y="6" width="18" height="36" rx="4.5"/><path d="M21 9.6h6"/><path d="M19.5 16.5h9"/><path d="M19.5 21.5h5.5"/><circle cx="24" cy="37.6" r="1.1"/>',
  audio: '<path d="M10 30v-5.5a14 14 0 0 1 28 0V30"/><rect x="7.5" y="27.5" width="7.5" height="12.5" rx="3.2"/><rect x="33" y="27.5" width="7.5" height="12.5" rx="3.2"/>',
  laptop: '<rect x="10.5" y="11" width="27" height="18.5" rx="2.6"/><path d="M6.5 35.5h35l-3.2-6H9.7l-3.2 6Z"/><path d="M18 20.5h12"/>',
  beauty: '<rect x="16.5" y="19" width="15" height="22" rx="4.5"/><path d="M20.5 19v-5.5h7V19"/><path d="M24 13.5V7.5"/><path d="M20.5 27.5h7"/>',
  appliance: '<rect x="11.5" y="6.5" width="25" height="35" rx="4.5"/><path d="M11.5 20.5h25"/><path d="M17 12.5v4"/><path d="M17 25.5v8"/>',
  fashion: '<path d="M7.5 33c0-3.2 2.4-5.4 5.4-5.4l6.4-8 4 5.1 4.2-1.2c5-1.3 9.6 1 12.5 5.3V33H7.5Z"/><path d="M8 36.5h32"/><path d="M22 26.5l2.4 2.6"/><path d="M26.5 25.4l2.2 2.6"/>',
  coffee: '<path d="M11.5 15.5h21v10.5a8 8 0 0 1-8 8h-5a8 8 0 0 1-8-8V15.5Z"/><path d="M32.5 18.5h3.2a4 4 0 0 1 0 8h-3.2"/><path d="M8.5 38.5h29"/><path d="M18.5 11c0-2 2-2.2 2-4.2"/><path d="M24.5 11c0-2 2-2.2 2-4.2"/>',
  camping: '<path d="M5.5 38.5 24 9.5l18.5 29H5.5Z"/><path d="M24 9.5v29"/><path d="m24 23.5-6.2 15"/><path d="m24 23.5 6.2 15"/>',
  home: '<path d="M10.5 26.5v-8.5a3.2 3.2 0 0 1 3.2-3.2h20.6a3.2 3.2 0 0 1 3.2 3.2v8.5"/><path d="M8 26.5a3 3 0 0 1 6 0v4h20v-4a3 3 0 0 1 6 0v8.5H8v-8.5Z"/><path d="M11.5 35v3"/><path d="M36.5 35v3"/>',
  food: '<path d="M18 13.5h12v26.5a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3V13.5Z"/><path d="M18 13.5c0-1.9 2.7-3 6-3s6 1.1 6 3"/><path d="M18 21.5h12"/><path d="M21 27.5h6"/>',
  pets: '<circle cx="15" cy="17.5" r="3"/><circle cx="21.8" cy="12.5" r="3"/><circle cx="29.6" cy="13.2" r="3"/><circle cx="35" cy="19.5" r="2.7"/><path d="M13.8 31c0-6 4.8-11 10.2-11s10.2 5 10.2 11c0 4-3 6.2-6.2 5.2-1-.3-2.2-1.1-4-1.1s-3 .8-4 1.1c-3.2 1-6.2-1.2-6.2-5.2Z"/>',
  sport: '<path d="M17 24h14"/><rect x="7.5" y="17" width="5.5" height="14" rx="2.2"/><rect x="13" y="20" width="4" height="8" rx="1.5"/><rect x="31" y="20" width="4" height="8" rx="1.5"/><rect x="35" y="17" width="5.5" height="14" rx="2.2"/>',
  baby: '<path d="M9.5 14h6.2l5.2 13.5h16.5"/><path d="M12.5 20a9.5 9.5 0 0 1 14 8h-14v-8Z"/><circle cx="19" cy="34.5" r="3"/><circle cx="33" cy="34.5" r="3"/><path d="M28.5 16.5 34 20"/>',
  office: '<path d="M30 7.5 40.5 18 18.5 40l-12.5 2 2-12.5L30 7.5Z"/><path d="m25.8 11.7 10.5 10.5"/>',
  health: '<path d="M24 39S10.5 31.3 10.5 21A7.8 7.8 0 0 1 24 15.6 7.8 7.8 0 0 1 37.5 21C37.5 31.3 24 39 24 39Z"/><path d="M15.5 24.5h5l2.2-4.5 3 7.5 2.2-3h4.6"/>',
  camera: '<rect x="6.5" y="14.5" width="35" height="25" rx="4"/><circle cx="24" cy="27" r="7"/><path d="M17 14.5l3-4h8l3 4"/><circle cx="34.5" cy="20" r="1.1"/>',
  monitor: '<rect x="6.5" y="10" width="35" height="22.5" rx="3"/><path d="M24 32.5v6"/><path d="M15 38.5h18"/><path d="M13 17h9"/>',
  toy: '<rect x="8.5" y="24" width="14" height="14" rx="3"/><rect x="25.5" y="24" width="14" height="14" rx="3"/><rect x="17" y="9" width="14" height="14" rx="3"/><circle cx="24" cy="16" r="1.6"/><path d="M13.5 31h4"/><path d="M30.5 31h4"/>',
  kitchen: '<circle cx="20" cy="26" r="12.5"/><circle cx="20" cy="26" r="6.5"/><path d="M32.5 22h10v8h-10"/><path d="M42.5 24v4"/>',
  bag: '<path d="M11 17h26l-2.4 23H13.4L11 17Z"/><path d="M18 17v-3.2a6 6 0 0 1 12 0V17"/><path d="m18.8 27.6 3.6 3.6 6.8-7.2"/>',
};

export const THUMB_KINDS = Object.keys(ART);

/** Category → illustration kind (derived from the real GenRank category key / group). */
export function thumbKind(item) {
  const k = String((item && item.category && item.category.key) || "");
  const g = String((item && item.group) || "");
  if (/electronics-(phones|phone-accessories|wearables)/.test(k)) return "phone";
  if (/electronics-(audio|speakers)/.test(k)) return "audio";
  if (/electronics-(computers|peripherals|storage|networking|ereaders)/.test(k)) return "laptop";
  if (/electronics-(cameras|drones)/.test(k)) return "camera";
  if (/electronics-(tvs|projectors|gaming|smarthome|power|printers)/.test(k)) return "monitor";
  if (/^products-beauty/.test(k)) return "beauty";
  if (/^products-health/.test(k)) return "health";
  if (/^products-home-(appliances|vacuums|air|coffee-machines|lighting)/.test(k)) return "appliance";
  if (/^products-home/.test(k)) return "home";
  if (/^products-fashion/.test(k) || /^products-sports-running/.test(k)) return "fashion";
  if (/^products-food-coffee/.test(k) || /^products-home-coffee/.test(k)) return "coffee";
  if (/^products-food/.test(k)) return "food";
  if (/^products-pets/.test(k)) return "pets";
  if (/^products-sports/.test(k)) return "sport";
  if (/^products-baby/.test(k)) return "baby";
  if (/^products-office/.test(k)) return "office";
  if (g === "electronics") return "monitor";
  return "bag";
}

export function illustration(kind, size = 34, cls = "") {
  const d = ART[kind] || ART.bag;
  return `<svg class="ill${cls ? " " + cls : ""}" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
