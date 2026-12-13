"use strict";
// 사용법: node tools/calibrate.cjs <빈칸 수> <목표 단계> <개수> <출력 JSON>
// 목표 단계를 정확히 요구하는 후보를 모아 지표 분포를 기록한다.
const fs = require("node:fs");
const G = require("./puzzle-gen-lib.cjs");
const [holes, level, count, out] = process.argv.slice(2);
const H = Number(holes), L = Number(level), N = Number(count);
const rows = [];
const started = Date.now();
let tries = 0;
while (rows.length < N && Date.now() - started < 25 * 60 * 1000) {
  tries += 1;
  const sol = G.fullGrid();
  const start = G.reachHoles(sol, H, H >= 58 ? 6000 : 3000);
  if (!start) continue;
  const p = G.climbToLevel(sol, start, L, 800);
  if (!p) continue;
  const g = G.logic.gradePuzzle(p);
  rows.push({ puzzle: p.join(""), solution: sol.join(""), level: g.level, score: g.score, topSteps: g.topSteps,
    stuckSteps: g.stuckSteps, avgWidth: Number(g.avgWidth.toFixed(2)), used: g.used });
  if (rows.length % 10 === 0) fs.writeFileSync(out, JSON.stringify(rows));
}
fs.writeFileSync(out, JSON.stringify(rows));
console.log(`H${H} L${L}: ${rows.length}/${N} in ${tries} tries, ${((Date.now() - started) / 1000).toFixed(0)}s`);
