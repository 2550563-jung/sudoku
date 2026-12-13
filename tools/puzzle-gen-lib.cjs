"use strict";
// 오프라인 퍼즐 생성 도구 공용 함수 (브라우저에서는 사용하지 않음)
const core = require("../sudoku-core.js");
const logic = require("../sudoku-logic.js");

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function canPlace(b, i, d) {
  const r = Math.floor(i / 9), c = i % 9, r0 = r - r % 3, c0 = c - c % 3;
  for (let k = 0; k < 9; k += 1) if (b[r * 9 + k] === d || b[k * 9 + c] === d || b[(r0 + Math.floor(k / 3)) * 9 + c0 + k % 3] === d) return false;
  return true;
}
function fullGrid() {
  const b = Array(81).fill(0);
  const fill = (i) => {
    if (i === 81) return true;
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) if (canPlace(b, i, d)) { b[i] = d; if (fill(i + 1)) return true; b[i] = 0; }
    return false;
  };
  fill(0);
  return b;
}
const unique = (p) => core.countSolutions(p, 2) === 1;

// 유일해를 유지하며 빈칸을 holes개까지 만든다. 실패하면 null.
function carve(solution, holes, maxLevel, allowShort = false) {
  const p = [...solution];
  let open = 0;
  for (const i of shuffle([...Array(81).keys()])) {
    if (open >= holes) break;
    const keep = p[i];
    p[i] = 0;
    if (!unique(p) || (maxLevel && logicLevel(p) > maxLevel)) { p[i] = keep; continue; }
    open += 1;
  }
  return open === holes || allowShort ? p : null;
}
function logicLevel(p) {
  const g = logic.gradePuzzle(p);
  return g.solved ? g.level : 99;
}
module.exports = { shuffle, fullGrid, unique, carve, logicLevel, core, logic };

// 빈칸 수가 holes가 될 때까지 단서를 줄인다. 단순 제거로 막히면
// "단서 2개 제거 + 1개 추가" 교환으로 더 적은 단서의 유일해 퍼즐을 찾는다.
function reachHoles(solution, holes, budget = 4000) {
  let p = carve(solution, holes);
  if (p) return p;
  p = carve(solution, 81, 0, true);
  for (let t = 0; t < budget; t += 1) {
    const open = p.filter((v) => !v).length;
    if (open >= holes) return p;
    const givens = shuffle([...Array(81).keys()].filter((i) => p[i]));
    const empties = [...Array(81).keys()].filter((i) => !p[i]);
    const q = [...p];
    q[givens[0]] = 0; q[givens[1]] = 0;
    const add = empties[Math.floor(Math.random() * empties.length)];
    q[add] = solution[add];
    if (!unique(q)) continue;
    // 교환 뒤 더 지울 수 있는 칸이 있으면 지운다.
    for (const i of shuffle([...Array(81).keys()])) {
      if (!q[i] || q.filter((v) => !v).length >= holes) continue;
      const keep = q[i]; q[i] = 0; if (!unique(q)) q[i] = keep;
    }
    p = q;
  }
  return p.filter((v) => !v).length === holes ? p : null;
}

// 빈칸 수를 유지한 채 단서 하나를 다른 칸으로 옮겨 가며 목표 단계를 찾는다.
function climbToLevel(solution, start, target, budget = 600) {
  const dist = (lv) => Math.abs((lv === 99 ? 8 : lv) - target);
  let p = [...start];
  let d = dist(logicLevel(p));
  for (let t = 0; t < budget && d > 0; t += 1) {
    const givens = [...Array(81).keys()].filter((i) => p[i]);
    const empties = [...Array(81).keys()].filter((i) => !p[i]);
    const g = givens[Math.floor(Math.random() * givens.length)];
    const e = empties[Math.floor(Math.random() * empties.length)];
    const q = [...p];
    q[g] = 0; q[e] = solution[e];
    if (!unique(q)) continue;
    const nd = dist(logicLevel(q));
    if (nd <= d) { p = q; d = nd; }
  }
  return d === 0 ? p : null;
}
module.exports.reachHoles = reachHoles;
module.exports.climbToLevel = climbToLevel;

const gap = (v, [lo, hi]) => (v < lo ? lo - v : v > hi ? v - hi : 0);
function specCost(g, spec) {
  if (!g.solved) return 5000;
  const lv = gap(g.level, spec.level);
  if (lv) return 1000 * lv;
  return 60 * gap(g.topSteps, spec.top) + gap(g.score, spec.score) + 15 * gap(g.avgWidth, spec.width);
}
function meetsSpec(puzzle, spec) {
  if (puzzle.filter((v) => !v).length !== spec.holes || !unique(puzzle)) return false;
  return specCost(logic.gradePuzzle(puzzle), spec) === 0;
}
// 빈칸 수를 유지한 채 단서를 옮겨 가며 선별 기준 전체를 만족하는 퍼즐을 찾는다.
function climbToSpec(solution, start, spec, budget = 1500) {
  let p = [...start];
  let cost = specCost(logic.gradePuzzle(p), spec);
  for (let t = 0; t < budget && cost > 0; t += 1) {
    const givens = [...Array(81).keys()].filter((i) => p[i]);
    const empties = [...Array(81).keys()].filter((i) => !p[i]);
    const q = [...p];
    q[givens[Math.floor(Math.random() * givens.length)]] = 0;
    const e = empties[Math.floor(Math.random() * empties.length)];
    q[e] = solution[e];
    if (!unique(q)) continue;
    const c = specCost(logic.gradePuzzle(q), spec);
    if (c <= cost) { p = q; cost = c; }
  }
  return cost === 0 ? p : null;
}
module.exports.specCost = specCost;
module.exports.meetsSpec = meetsSpec;
module.exports.climbToSpec = climbToSpec;

// 빈칸 수와 유일해를 유지하며 단서를 moves 번 무작위로 옮긴다.
function perturb(solution, start, moves) {
  let p = [...start];
  for (let done = 0, t = 0; done < moves && t < moves * 20; t += 1) {
    const givens = [...Array(81).keys()].filter((i) => p[i]);
    const empties = [...Array(81).keys()].filter((i) => !p[i]);
    const q = [...p];
    q[givens[Math.floor(Math.random() * givens.length)]] = 0;
    const e = empties[Math.floor(Math.random() * empties.length)];
    q[e] = solution[e];
    if (unique(q)) { p = q; done += 1; }
  }
  return p;
}
module.exports.perturb = perturb;
