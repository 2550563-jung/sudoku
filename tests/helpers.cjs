"use strict";
// app.js 의 transformedPair 와 같은 대칭 변환(숫자 바꾸기, 밴드/스택·행/열 섞기, 전치)
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function transform(puzzle, solution) {
  const digits = [0, ...shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])];
  const rows = shuffle([0, 1, 2]).flatMap((b) => shuffle([0, 1, 2]).map((r) => 3 * b + r));
  const cols = shuffle([0, 1, 2]).flatMap((b) => shuffle([0, 1, 2]).map((c) => 3 * b + c));
  const flip = Math.random() < 0.5;
  const map = (grid) => {
    const out = Array(81).fill(0);
    for (let r = 0; r < 9; r += 1) for (let c = 0; c < 9; c += 1) {
      const sr = flip ? cols[c] : rows[r];
      const sc = flip ? rows[r] : cols[c];
      out[r * 9 + c] = digits[grid[sr * 9 + sc]];
    }
    return out;
  };
  return [map(puzzle), map(solution)];
}
module.exports = { shuffle, transform };
