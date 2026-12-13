"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.join(__dirname, "..");
const G = require(path.join(root, "tools", "puzzle-gen-lib.cjs"));
const SPECS = require(path.join(root, "tools", "difficulty-spec.cjs"));
const bank = require(path.join(root, "sudoku-puzzle-bank.js"));
const difficulty = require(path.join(root, "sudoku-difficulty.js"));
const { transform } = require("./helpers.cjs");

const p = (s) => s.split("").map(Number);
let previousMax = -1;
for (const spec of SPECS) {
  const rows = bank[spec.key];
  assert.ok(Array.isArray(rows) && rows.length >= 20, `${spec.key}: 퍼즐이 20개 이상 있어야 합니다.`);
  assert.equal(new Set(rows.map((r) => r[0])).size, rows.length, `${spec.key}: 중복 퍼즐`);
  for (const [text, solution, score] of rows) {
    const puzzle = p(text);
    assert.equal(puzzle.filter((v) => !v).length, spec.holes, `${spec.key}: 서버가 요구하는 빈칸 수`);
    const analysis = G.core.analyzePuzzle(puzzle, 2);
    assert.equal(analysis.solutionCount, 1, `${spec.key}: 유일해`);
    assert.equal(analysis.solution.join(""), solution, `${spec.key}: 정답 일치`);
    const g = G.logic.gradePuzzle(puzzle);
    assert.equal(G.specCost(g, spec), 0, `${spec.key}: 선별 기준 충족 (${JSON.stringify({ level: g.level, top: g.topSteps, score: g.score, width: g.avgWidth })})`);
    assert.equal(g.score, score, `${spec.key}: 저장된 점수`);
  }
  // 난이도가 올라갈수록 점수 구간이 겹치지 않아야 한다.
  assert.ok(spec.score[0] > previousMax, `${spec.key}: 앞 난이도와 점수 구간이 겹칩니다.`);
  previousMax = spec.score[1];
}

// 실제 게임에서 쓰는 선택 함수: 변환 뒤에도 유일해·정답 일치·빈칸 수가 유지된다.
for (const spec of SPECS) {
  for (let k = 0; k < 5; k += 1) {
    const picked = difficulty.pickPair(spec.key, transform);
    assert.equal(picked.puzzle.filter((v) => !v).length, spec.holes);
    assert.equal(G.core.countSolutions(picked.puzzle, 2), 1);
    assert.ok(picked.puzzle.every((v, i) => !v || v === picked.solution[i]));
  }
}
console.log("Sudoku puzzle bank tests passed.", Object.fromEntries(SPECS.map((s) => [s.key, bank[s.key].length])));
