"use strict";
// index.html 이 불러오는 로컬 파일이 서비스 워커 캐시 목록(sw.js)에 같은 버전으로 있는지 확인한다.
const fs = require("node:fs");
const index = fs.readFileSync("index.html", "utf8");
const sw = fs.readFileSync("sw.js", "utf8");
const readme = fs.readFileSync("README.md", "utf8");
const cache = (sw.match(/const CACHE = "sudoku-v(\d+)";/) || [])[1];
const problems = [];
if (!cache) problems.push("sw.js 에서 CACHE 버전을 찾지 못했습니다.");
const refs = [...index.matchAll(/(?:src|href)="([^"#:]+\?v=\d+)"/g)].map((m) => m[1]);
for (const ref of refs) {
  if (!sw.includes(`"./${ref}"`)) problems.push(`sw.js 캐시 목록에 없음: ${ref}`);
  if (/\.(js|css)\?/.test(ref) && !ref.endsWith(`?v=${cache}`)) problems.push(`캐시 버전(${cache})과 다른 주소: ${ref}`);
  const file = ref.split("?")[0];
  if (!fs.existsSync(file)) problems.push(`파일 없음: ${file}`);
}
if (/<script[^>]+src="https?:/.test(index)) problems.push("index.html 이 외부 스크립트를 불러옵니다(오프라인 실행 불가).");
if (!readme.includes(`sudoku-v${cache}`)) problems.push(`README.md 에 캐시 버전 sudoku-v${cache} 표기가 없습니다.`);
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`asset check passed: ${refs.length} files, cache sudoku-v${cache}`);
