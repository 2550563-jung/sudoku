const assert = require("node:assert/strict");
const fs = require("node:fs");

const source = fs.readFileSync(require("node:path").join(__dirname, "..", "sudoku-mastery-v24.js"), "utf8");
const expected = [
  ["veryEasy", "튜토리얼", "3 \\* 60"], ["easy", "쉬움", "3 \\* 60"],
  ["medium", "보통", "5 \\* 60"], ["hard", "어려움", "6 \\* 60"],
  ["expert", "전문가", "9 \\* 60"], ["master", "마스터", "12 \\* 60"],
  ["extreme", "극한", "16 \\* 60"],
];

for (const [key, label, limit] of expected) {
  assert.match(source, new RegExp(`\\["${key}", "${label}", ${limit}\\]`));
}
assert.match(source, /seconds <= DIFFICULTIES\[index\]\[2\] && hints === 0\)/);
assert.doesNotMatch(source, /UNLOCK_CLEARS/);
for (const [key, many] of [["easy", 50], ["medium", 70], ["hard", 90], ["expert", 110], ["master", 130], ["extreme", 150]]) assert.match(source, new RegExp(`${key}: \\{ speed: \\d+, many: ${many}, streak: \\d+ \\}`));
assert.match(source, /id="accountUsername"/);
assert.match(source, /sudoku_is_admin_v1/);
assert.doesNotMatch(source, /admin-auth|sudokuAdminCode/);
assert.doesNotMatch(source, /12201220/);
assert.doesNotMatch(source, /가입 확인 메일/);
console.log("Sudoku mastery v26 limits and username UI passed.");
