"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const core = require(path.join(__dirname, "..", "sudoku-core.js"));
const logic = require(path.join(__dirname, "..", "sudoku-logic.js"));
const { transform } = require("./helpers.cjs");

const p = (s) => s.split("").map(Number);
// 히든 싱글만으로 풀리는 퍼즐
const singles = p("530070000600195000098000060800060003400803001700020006060000280000419005000080079");
// 이전 버전의 '극한' 고정 퍼즐: 싱글만으로 풀려 실제로는 쉬웠다.
const oldExtreme = p("000000907000420180000700026100904000050000040000007009920108000034059000507000000");

for (const puzzle of [singles, oldExtreme]) {
  const g = logic.gradePuzzle(puzzle);
  assert.equal(g.solved, true);
  assert.ok(g.level <= 2, "싱글 퍼즐이 싱글 단계로 판정되어야 합니다.");
  assert.deepEqual(g.values, core.analyzePuzzle(puzzle, 2).solution);
}

// 대칭 변환을 해도 단계와 점수가 그대로여야 한다(라운드 방식 채점).
const bank = require(path.join(__dirname, "..", "sudoku-puzzle-bank.js"));
for (const rows of Object.values(bank)) {
  for (const [text, solution] of rows.slice(0, 3)) {
    const base = logic.gradePuzzle(p(text));
    for (let k = 0; k < 3; k += 1) {
      const [moved] = transform(p(text), p(solution));
      const g = logic.gradePuzzle(moved);
      assert.equal(g.level, base.level);
      assert.equal(g.score, base.score);
    }
  }
}
console.log("Sudoku logic grader tests passed.");
