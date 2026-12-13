"use strict";
// 사용법: node tools/generate-bank-part.cjs <난이도 키> <개수> <출력 JSON> [제한 분]
const fs = require("node:fs");
const G = require("./puzzle-gen-lib.cjs");
const SPECS = require("./difficulty-spec.cjs");
const [key, count, out, minutes = "30"] = process.argv.slice(2);
const spec = SPECS.find((s) => s.key === key);
const rows = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : [];
const started = Date.now();
let tries = 0;
while (rows.length < Number(count) && Date.now() - started < Number(minutes) * 60000) {
  tries += 1;
  const sol = G.fullGrid();
  const start = G.reachHoles(sol, spec.holes, spec.holes >= 58 ? 8000 : 3000);
  if (!start) continue;
  // 빈칸이 아주 많은 난이도는 시작 퍼즐을 만들기가 비싸므로, 같은 정답 판에서
  // 단서를 여러 번 무작위로 옮겨(perturb) 서로 다른 퍼즐을 최대 perGrid 개까지 찾는다.
  const perGrid = spec.holes >= 58 ? 3 : 1;
  let from = start;
  for (let k = 0; k < perGrid && rows.length < Number(count); k += 1) {
    const p = G.climbToSpec(sol, from, spec);
    if (!p || !G.meetsSpec(p, spec)) break;
    const g = G.logic.gradePuzzle(p);
    if (!rows.some((r) => r.p === p.join(""))) {
      rows.push({ p: p.join(""), s: sol.join(""), score: g.score, top: g.topSteps, width: Number(g.avgWidth.toFixed(2)) });
      fs.writeFileSync(out, JSON.stringify(rows));
    }
    from = G.perturb(sol, p, 25);
  }
}
fs.writeFileSync(out, JSON.stringify(rows));
console.log(`${key}: ${rows.length}/${count} (${tries} tries, ${((Date.now() - started) / 1000).toFixed(0)}s)`);
