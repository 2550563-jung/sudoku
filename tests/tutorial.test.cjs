const assert = require("node:assert/strict");
const path = require("node:path");
const core = require(path.join(__dirname, "..", "sudoku-core.js"));
const logic = require(path.join(__dirname, "..", "sudoku-logic.js"));
const T = require(path.join(__dirname, "..", "sudoku-tutorial.js"));
const C = T.CELLS;

// 튜토리얼 판: 유일해, 쉬운 기법만으로 풀림, 정답과 단서 일치
assert.equal(core.countSolutions([...T.PUZZLE], 2), 1);
const g = logic.gradePuzzle([...T.PUZZLE]);
assert.ok(g.solved && g.level <= 2, "튜토리얼 판은 싱글 기법으로 풀려야 한다");
T.PUZZLE.forEach((v, i) => { if (v) assert.equal(v, T.SOLUTION[i]); });

const at = (r, c) => r * 9 + c;
const row = (r) => [...Array(9)].map((_, c) => at(r, c));
const col = (c) => [...Array(9)].map((_, r) => at(r, c));
const box = (b) => [...Array(9)].map((_, k) => at(Math.floor(b / 3) * 3 + Math.floor(k / 3), (b % 3) * 3 + (k % 3)));
const holes = (v, cells) => cells.filter((i) => !v[i]);
const v = [...T.PUZZLE];
const fill = (i) => { v[i] = T.SOLUTION[i]; };

// 단계 순서대로 조건을 확인한다.
assert.deepEqual(holes(v, row(0)), [C.CELL_ROW], "가로줄 단계");
fill(C.CELL_ROW);
assert.deepEqual(holes(v, row(8)), [C.CELL_ROW2], "가로줄 스스로 찾기");
fill(C.CELL_ROW2);
assert.deepEqual(holes(v, col(8)), [C.CELL_COL], "세로줄 단계");
fill(C.CELL_COL);
assert.deepEqual(holes(v, box(6)), [C.CELL_BOX], "3×3 칸 단계");
fill(C.CELL_BOX);
// 두 방향: 2행 빈칸은 2개, 그 칸 후보는 하나(세로줄 때문에)
assert.deepEqual(holes(v, row(2)).sort((a, b) => a - b), [C.CELL_TWO, C.CELL_TWO_REST].sort((a, b) => a - b));
assert.deepEqual(T.candidates(v, C.CELL_TWO), [T.SOLUTION[C.CELL_TWO]]);
assert.ok(col(C.CELL_TWO % 9).some((k) => v[k] === 6), "세로줄에 6이 있어야 한다");
fill(C.CELL_TWO); fill(C.CELL_TWO_REST);
// 5 찾기: 가운데 칸에서 5가 갈 수 있는 빈칸은 하나
const fives = holes(v, box(4)).filter((i) => !row(Math.floor(i / 9)).some((k) => v[k] === 5) && !col(i % 9).some((k) => v[k] === 5));
assert.deepEqual(fives, [C.CELL_CROSS]);
assert.ok(holes(v, row(4)).length >= 2, "5 찾기 칸은 가로줄 싱글이 아니어야 한다");
fill(C.CELL_CROSS);
// 후보 지우기: 줄·칸마다 빈칸이 둘 이상인데 후보는 하나
const n = C.CELL_NAKED;
assert.deepEqual(T.candidates(v, n), [6]);
assert.ok(holes(v, row(Math.floor(n / 9))).length >= 2 && holes(v, col(n % 9)).length >= 2 && holes(v, box(Math.floor(Math.floor(n / 9) / 3) * 3 + Math.floor((n % 9) / 3))).length >= 2);
fill(n);
// 메모: 후보 6, 9
assert.deepEqual(T.candidates(v, C.MEMO_CELL), [6, 9]);
console.log("Tutorial steps passed.");
