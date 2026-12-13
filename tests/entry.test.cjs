const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require("node:path").join(__dirname, "..", "sudoku-entry-v26.js"), "utf8");

async function run(type, previousScreen, startedBeforeLoad = false) {
  const local = new Map([["sudoku-game-v5", "saved-game"]]);
  const session = new Map(previousScreen ? [["sudoku-last-screen-v1", previousScreen]] : []);
  let continueVisible = false;
  const listeners = {};
  const storage = (map) => ({ getItem: (key) => map.has(key) ? map.get(key) : null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) });
  vm.runInNewContext(source, {
    performance: { getEntriesByType: () => [{ type }] },
    localStorage: storage(local), sessionStorage: storage(session), queueMicrotask,
    window: { addEventListener: (name, handler) => { listeners[name] = handler; } },
    setTimeout, document: { readyState: "loading", querySelector: (selector) => selector === "#continueGame" ? { classList: { remove: () => { continueVisible = true; } } } : null }
  });
  if (startedBeforeLoad) local.set("sudoku-game-v5", "new-game");
  listeners.load?.();
  await new Promise(queueMicrotask);
  return { gameAvailable: local.has("sudoku-game-v5"), continueVisible, stored: local.get("sudoku-game-v5") };
}

(async () => {
  assert.deepEqual(await run("navigate", null), { gameAvailable: true, continueVisible: true, stored: "saved-game" });
  assert.deepEqual(await run("reload", "other"), { gameAvailable: true, continueVisible: true, stored: "saved-game" });
  assert.deepEqual(await run("reload", "game"), { gameAvailable: true, continueVisible: false, stored: "saved-game" });
  // 페이지 로드가 끝나기 전에 새 게임을 시작했다면 예전 게임으로 덮어쓰지 않는다.
  assert.deepEqual(await run("navigate", null, true), { gameAvailable: true, continueVisible: false, stored: "new-game" });
  console.log("Sudoku entry v26 reload rules passed.");
})();
