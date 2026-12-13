"use strict";
// 사용법: node tools/build-bank.cjs <생성 결과 JSON 폴더>
// generate-bank-part.cjs 결과(bank-<난이도>.json)를 검증한 뒤 sudoku-puzzle-bank.js 로 묶는다.
const fs = require("node:fs");
const path = require("node:path");
const G = require("./puzzle-gen-lib.cjs");
const SPECS = require("./difficulty-spec.cjs");
const dir = process.argv[2];
const bank = {};
for (const spec of SPECS) {
  const rows = JSON.parse(fs.readFileSync(path.join(dir, `bank-${spec.key}.json`), "utf8"));
  const seen = new Set();
  bank[spec.key] = [];
  for (const row of rows) {
    const p = row.p.split("").map(Number);
    const s = row.s.split("").map(Number);
    if (seen.has(row.p) || !G.meetsSpec(p, spec) || p.some((v, i) => v && v !== s[i])) continue;
    if (G.core.analyzePuzzle(p, 2).solution.join("") !== row.s) continue;
    seen.add(row.p);
    bank[spec.key].push([row.p, row.s, G.logic.gradePuzzle(p).score]);
  }
  bank[spec.key].sort((a, b) => a[2] - b[2]);
  console.log(spec.key, bank[spec.key].length);
}
const body = Object.entries(bank).map(([key, rows]) => `    ${key}: [\n${rows.map((r) => `      ["${r[0]}", "${r[1]}", ${r[2]}]`).join(",\n")}\n    ]`).join(",\n");
const out = `(function (root) {
  "use strict";
  // 자동 생성 파일: node tools/build-bank.cjs 로 다시 만든다. 직접 고치지 말 것.
  // 항목: [퍼즐(0=빈칸), 정답, 종합 점수]. 선별 기준은 tools/difficulty-spec.cjs 참고.
  root.SudokuPuzzleBank = Object.freeze({
${body}
  });
  if (typeof module !== "undefined" && module.exports) module.exports = root.SudokuPuzzleBank;
})(typeof window !== "undefined" ? window : globalThis);
`;
fs.writeFileSync(path.join(__dirname, "..", "sudoku-puzzle-bank.js"), out);
