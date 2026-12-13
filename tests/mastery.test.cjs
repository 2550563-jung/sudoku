const assert = require("node:assert/strict");
const fs = require("node:fs");

const source = fs.readFileSync(require("node:path").join(__dirname, "..", "sudoku-mastery-v24.js"), "utf8");
const expected = [
  ["veryEasy", "매우 쉬움", "3 \\* 60"], ["easy", "쉬움", "4 \\* 60"],
  ["medium", "보통", "6 \\* 60"], ["hard", "어려움", "8 \\* 60"],
  ["expert", "전문가", "11 \\* 60"], ["master", "마스터", "14 \\* 60"],
  ["extreme", "극한", "18 \\* 60"],
];

for (const [key, label, limit] of expected) {
  assert.match(source, new RegExp(`\\["${key}", "${label}", ${limit}\\]`));
}
assert.match(source, /id="accountUsername"/);
assert.match(source, /sudoku_is_admin_v1/);
assert.doesNotMatch(source, /admin-auth|sudokuAdminCode/);
assert.doesNotMatch(source, /12201220/);
assert.doesNotMatch(source, /가입 확인 메일/);
console.log("Sudoku mastery v26 limits and username UI passed.");
