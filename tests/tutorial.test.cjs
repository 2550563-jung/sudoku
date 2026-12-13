const assert = require("node:assert/strict");
const path = require("node:path");
const core = require(path.join(__dirname, "..", "sudoku-core.js"));
const logic = require(path.join(__dirname, "..", "sudoku-logic.js"));
const T = require(path.join(__dirname, "..", "sudoku-tutorial.js"));

// 튜토리얼 판: 유일해, 싱글만으로 풀림, 정답과 단서 일치
assert.equal(core.countSolutions([...T.PUZZLE], 2), 1);
const g = logic.gradePuzzle([...T.PUZZLE]);
assert.ok(g.solved && g.level === 1, "튜토리얼 판은 가장 쉬운 기법으로 풀려야 한다");
T.PUZZLE.forEach((v, i) => { if (v) assert.equal(v, T.SOLUTION[i]); });
const at = (r, c) => r * 9 + c;
const row = (r) => [...Array(9)].map((_, c) => at(r, c));
const col = (c) => [...Array(9)].map((_, r) => at(r, c));
const box = (b) => [...Array(9)].map((_, k) => at(Math.floor(b / 3) * 3 + Math.floor(k / 3), (b % 3) * 3 + (k % 3)));
const holes = (cells) => cells.filter((i) => !T.PUZZLE[i]);
assert.deepEqual(holes(row(0)), [at(0, 4)], "가로줄 단계: 0행의 빈칸은 하나");
assert.deepEqual(holes(col(8)), [at(4, 8)], "세로줄 단계: 8열의 빈칸은 하나");
assert.deepEqual(holes(box(6)), [at(7, 1)], "3×3 칸 단계: 왼쪽 아래 칸의 빈칸은 하나");
// 5 찾기 단계: 가운데 칸에서 5가 들어갈 수 있는 빈칸은 (4,4)뿐
const fives = holes(box(4)).filter((i) => !row(Math.floor(i / 9)).some((k) => T.PUZZLE[k] === 5) && !col(i % 9).some((k) => T.PUZZLE[k] === 5));
assert.deepEqual(fives, [at(4, 4)]);
console.log("Tutorial puzzle passed.");
// 메모 단계: 앞 단계를 마친 시점에 후보가 2개 이상인 빈칸이 있어야 한다.
const v = [...T.PUZZLE]; [at(0, 4), at(4, 8), at(7, 1), at(4, 4)].forEach((i) => { v[i] = T.SOLUTION[i]; });
assert.ok(v.some((x, i) => !x && T.candidates(v, i).length >= 2), "메모 연습 칸");
console.log("Tutorial memo step passed.");
