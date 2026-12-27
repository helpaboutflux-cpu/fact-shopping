#!/usr/bin/env node
// v5.5: 지난주 비교 기준(src/prevweek.json) 생성기.
// 사용법: node scripts/build_prevweek.mjs [이전 스냅샷 경로 = _build/backup-2026-52/snapshot.json] [출력 = src/prevweek.json]
//
// 이번 주 snapshotsrc/snapshot.json 과 짝을 이루는 직전 주 스냅샷에서
// 항목별 최소 필드(언급 수·카테고리 순위·총개수·종류)만 추려 용량을 줄입니다.
// Worker·렌더러는 이 파일과 현재 스냅샷을 비교해 "지난주 대비 변동"을 실시간 계산합니다(하드코딩 수치 0).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const inPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "_build", "backup-2026-52", "snapshot.json");
const outPath = process.argv[3] ? path.resolve(process.argv[3]) : path.join(ROOT, "src", "prevweek.json");

const prev = JSON.parse(fs.readFileSync(inPath, "utf8"));
const m = prev.meta || {};
const items = {};
for (const [slug, it] of Object.entries(prev.items || {})) {
  if (!it) continue;
  const cs = it.consensus || {};
  const cat = it.category || {};
  items[slug] = {
    m: cs.mentioned !== undefined && cs.mentioned !== null ? Number(cs.mentioned) : null,
    of: cs.of || 6,
    r: cat.rank !== undefined && cat.rank !== null ? Number(cat.rank) : null,
    t: cat.total !== undefined && cat.total !== null ? Number(cat.total) : null,
    k: it.kind || "product",
    n: it.name || slug,
  };
}
const out = {
  week_start: m.week_start || null,
  week_label: m.week_label || null,
  edition_label: m.edition_label || null,
  methodology_version: m.methodology_version || null,
  counts: m.counts || null,
  built_at: m.built_at || null,
  items,
};
fs.writeFileSync(outPath, JSON.stringify(out));
const bytes = fs.statSync(outPath).size;
console.log(JSON.stringify({ ok: true, inPath, outPath, week: out.week_label, week_start: out.week_start, items: Object.keys(items).length, bytes }));
