(function (root) {
  "use strict";
  // 따라 하며 배우는 튜토리얼. 실제 게임 상태·랭킹·기록과는 완전히 분리된 연습 판에서 진행한다.
  // 처음 실행할 때 한 번 자동으로 열리고, 설정에서 다시 열 수 있으며, 언제든 건너뛸 수 있다.
  const DONE_KEY = "sudoku-tutorial-done-v1";
  const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179".split("").map(Number);
  const at = (r, c) => r * 9 + c;
  // 단계별 목표 칸
  const CELL_ROW = at(0, 4);   // 0행에서 유일한 빈칸 → 7
  const CELL_COL = at(4, 8);   // 8열에서 유일한 빈칸 → 1
  const CELL_BOX = at(7, 1);   // 왼쪽 아래 3×3 칸에서 유일한 빈칸 → 8
  const CELL_CROSS = at(4, 4); // 가운데 3×3 칸에서 5가 들어갈 수 있는 유일한 칸
  const CROSS_NUMBER = 5;
  const EXTRA_HOLES = [at(3, 4), at(5, 3), at(4, 0), at(6, 4), at(1, 1), at(1, 2), at(2, 6), at(2, 7), at(8, 5), at(5, 1), at(3, 6), at(4, 6)];
  const HOLES = [CELL_ROW, CELL_COL, CELL_BOX, CELL_CROSS, ...EXTRA_HOLES];
  const PUZZLE = SOLUTION.map((v, i) => (HOLES.includes(i) ? 0 : v));
  const rowOf = (i) => Math.floor(i / 9), colOf = (i) => i % 9;
  const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
  const rowCells = (r) => [...Array(9)].map((_, c) => at(r, c));
  const colCells = (c) => [...Array(9)].map((_, r) => at(r, c));
  const boxCells = (b) => [...Array(9)].map((_, k) => at(Math.floor(b / 3) * 3 + Math.floor(k / 3), (b % 3) * 3 + (k % 3)));

  let s = null; // 진행 상태

  function candidates(values, i) {
    if (values[i]) return [];
    const seen = new Set([...rowCells(rowOf(i)), ...colCells(colOf(i)), ...boxCells(boxOf(i))].map((k) => values[k]));
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !seen.has(n));
  }
  function memoTarget(values) {
    // 후보가 2~3개인 빈칸을 메모 연습 칸으로 고른다.
    const holes = HOLES.filter((i) => !values[i]);
    const scored = holes.map((i) => [i, candidates(values, i).length]).filter(([, n]) => n >= 2).sort((a, b) => a[1] - b[1]);
    return scored.length ? scored[0][0] : holes[0];
  }
  const sound = (name) => { try { root.playSound?.(name); } catch { /* 소리는 없어도 된다 */ } };

  const STEPS = [
    { title: "스도쿠에 오신 것을 환영해요", text: "스도쿠는 9×9 판의 빈칸에 1부터 9까지 숫자를 채우는 퍼즐이에요. 아래 규칙 세 가지만 알면 됩니다.", next: true },
    { title: "규칙 1 · 가로줄", text: "강조된 가로줄(행)처럼, 모든 가로줄에는 1~9가 한 번씩만 들어가요.", area: () => rowCells(0), next: true },
    { title: "규칙 2 · 세로줄", text: "모든 세로줄(열)에도 1~9가 한 번씩만 들어가요.", area: () => colCells(8), next: true },
    { title: "규칙 3 · 3×3 칸", text: "굵은 선으로 나뉜 3×3 칸 9개에도 각각 1~9가 한 번씩만 들어가요.", area: () => boxCells(6), next: true },
    {
      title: "직접 해 보기 · 가로줄",
      text: "이 가로줄에는 7만 빠져 있어요. 반짝이는 칸을 누른 다음, 아래 숫자 7을 누르세요.",
      area: () => rowCells(0), focus: CELL_ROW, done: (st) => st.values[CELL_ROW] === SOLUTION[CELL_ROW]
    },
    {
      title: "직접 해 보기 · 세로줄",
      text: "이번엔 스스로 찾아보세요. 이 세로줄에 1~9 중 없는 숫자는 무엇일까요? 반짝이는 칸에 넣어 보세요.",
      hint: "세로줄의 숫자를 위에서부터 세어 보세요. 1이 없어요.",
      area: () => colCells(8), focus: CELL_COL, done: (st) => st.values[CELL_COL] === SOLUTION[CELL_COL]
    },
    {
      title: "직접 해 보기 · 3×3 칸",
      text: "이 3×3 칸에서 빠진 숫자를 찾아 반짝이는 칸에 넣어 보세요.",
      hint: "이 칸에는 9, 6, 1, 2, 7, 3, 4, 5가 있어요. 남은 숫자는 8이에요.",
      area: () => boxCells(6), focus: CELL_BOX, done: (st) => st.values[CELL_BOX] === SOLUTION[CELL_BOX]
    },
    {
      title: "요령 · 들어갈 자리 찾기",
      text: "빈칸이 여러 개일 땐 숫자 하나를 골라 '어디에 들어갈 수 있나'를 봐요. 가운데 3×3 칸에 5를 넣어 볼게요. 진하게 표시된 5가 있는 가로줄에는 5를 또 넣을 수 없어요(회색 줄). 그러면 5가 들어갈 수 있는 칸은 하나만 남아요!",
      hint: "회색으로 막히지 않은 빈칸은 반짝이는 칸 하나뿐이에요. 5를 넣으세요.",
      area: () => boxCells(4), cross: () => [...rowCells(3), ...rowCells(5)], number: CROSS_NUMBER,
      focus: CELL_CROSS, done: (st) => st.values[CELL_CROSS] === SOLUTION[CELL_CROSS]
    },
    { title: "틀리면?", text: "틀린 숫자는 빨갛게 표시돼요. 실제 게임에서는 실수 1회로 기록되고, 3회가 되면 실패해요. 튜토리얼에서는 실수가 기록되지 않으니 마음껏 연습하세요.", next: true },
    {
      title: "메모 사용하기",
      text: "확실하지 않을 때는 후보를 메모해 둬요. 아래 '✎ 메모'를 켜고, 반짝이는 칸에 들어갈 수 있는 후보 숫자를 모두 눌러 보세요.",
      memo: true, done: (st) => { const want = candidates(st.values, st.memoCell); return want.length && want.every((n) => st.notes[st.memoCell].includes(n)); }
    },
    { title: "그 밖의 도구", text: "✎ 메모를 다시 누르면 숫자 입력으로 돌아와요. ⌫ 지우기는 칸을 비우고, ↶ 되돌리기는 방금 한 동작을 취소해요. 💡 힌트는 칸 하나의 답을 알려 줘요(극한 난이도에는 힌트가 없어요).", next: true },
    { title: "같은 숫자 보기", text: "숫자가 있는 칸을 누르면 판에 있는 같은 숫자와 메모가 진하게 강조돼요. 어떤 숫자가 어디 있는지 한눈에 볼 수 있어요. 아무 숫자 칸이나 눌러 보세요.", next: true },
    { title: "마지막 · 직접 완성하기", text: "이제 남은 빈칸을 모두 채워 판을 완성해 보세요. 막히면 💡 힌트를 눌러도 돼요.", free: true, done: (st) => st.values.every((v, i) => v === SOLUTION[i]) },
    { title: "튜토리얼 완료!", text: "잘했어요! 이제 '쉬움'부터 시작해 보세요. 각 난이도를 실수·힌트 없이 제한 시간 안에 완료하면 다음 난이도가 열리고, 아주 빠르게·아주 많이·메모 없이 연속으로 깨면 ★완벽을 받아요. 튜토리얼은 ⚙ 설정에서 언제든 다시 볼 수 있어요.", finish: true }
  ];

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function open() {
    close(false);
    s = { step: 0, values: [...PUZZLE], notes: Array.from({ length: 81 }, () => []), selected: -1, memo: false, history: [], memoCell: -1, wrongTries: 0 };
    s.memoCell = memoTarget(s.values);
    const overlay = el("div", "tutorial-overlay"); overlay.id = "tutorialOverlay";
    overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-labelledby", "tutorialTitle");
    overlay.innerHTML = `
      <div class="tutorial-card">
        <div class="tutorial-head"><span id="tutorialProgress"></span><button id="tutorialSkip" type="button">건너뛰기 ✕</button></div>
        <div class="tutorial-bubble"><h2 id="tutorialTitle"></h2><p id="tutorialText"></p><p id="tutorialHint" class="tutorial-hint"></p>
          <div class="tutorial-nav"><button id="tutorialPrev" type="button">이전</button><button id="tutorialNext" class="primary" type="button">다음</button></div></div>
        <div class="tutorial-board-wrap"><div id="tutorialBoard" class="tutorial-board" aria-label="연습 판"></div></div>
        <div class="tutorial-tools">
          <button id="tutorialUndo" type="button">↶<small>되돌리기</small></button>
          <button id="tutorialErase" type="button">⌫<small>지우기</small></button>
          <button id="tutorialMemo" type="button">✎<small>메모</small></button>
          <button id="tutorialHintBtn" type="button">💡<small>힌트</small></button>
        </div>
        <div id="tutorialPad" class="tutorial-pad"></div>
      </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add("tutorial-open");
    const board = overlay.querySelector("#tutorialBoard");
    for (let i = 0; i < 81; i += 1) {
      const b = el("button", "tcell"); b.type = "button"; b.dataset.i = String(i);
      if (colOf(i) === 2 || colOf(i) === 5) b.classList.add("box-right");
      if (rowOf(i) === 2 || rowOf(i) === 5) b.classList.add("box-bottom");
      b.addEventListener("click", () => { s.selected = i; sound("select"); render(); });
      board.appendChild(b);
    }
    const pad = overlay.querySelector("#tutorialPad");
    for (let n = 1; n <= 9; n += 1) { const b = el("button", "", String(n)); b.type = "button"; b.addEventListener("click", () => input(n)); pad.appendChild(b); }
    overlay.querySelector("#tutorialSkip").addEventListener("click", () => close(true));
    overlay.querySelector("#tutorialNext").addEventListener("click", next);
    overlay.querySelector("#tutorialPrev").addEventListener("click", () => { if (s.step > 0) { s.step -= 1; s.wrongTries = 0; render(); } });
    overlay.querySelector("#tutorialMemo").addEventListener("click", () => { s.memo = !s.memo; sound("note"); render(); });
    overlay.querySelector("#tutorialErase").addEventListener("click", erase);
    overlay.querySelector("#tutorialUndo").addEventListener("click", undo);
    overlay.querySelector("#tutorialHintBtn").addEventListener("click", hint);
    overlay.addEventListener("keydown", (e) => { if (/^[1-9]$/.test(e.key)) input(Number(e.key)); else if (e.key === "Escape") close(true); else if (e.key === "Backspace" || e.key === "Delete") erase(); });
    render();
    overlay.querySelector("#tutorialNext").focus({ preventScroll: true });
  }

  function step() { return STEPS[s.step]; }
  function editable(i) { return i >= 0 && PUZZLE[i] === 0; }
  function push() { s.history.push({ values: [...s.values], notes: s.notes.map((n) => [...n]) }); if (s.history.length > 200) s.history.shift(); }

  function input(n) {
    if (!s || !editable(s.selected)) return;
    const i = s.selected;
    push();
    if (s.memo) {
      if (s.values[i]) return;
      const notes = s.notes[i]; const k = notes.indexOf(n);
      if (k >= 0) notes.splice(k, 1); else notes.push(n);
      notes.sort(); sound("note");
    } else {
      s.values[i] = n; s.notes[i] = [];
      if (n === SOLUTION[i]) {
        sound("place");
        // 맞힌 숫자는 같은 행·열·칸 메모에서 지운다.
        [...rowCells(rowOf(i)), ...colCells(colOf(i)), ...boxCells(boxOf(i))].forEach((k) => { s.notes[k] = s.notes[k].filter((v) => v !== n); });
      } else { sound("wrong"); s.wrongTries += 1; }
    }
    checkStep(); render();
  }
  function erase() { if (!s || !editable(s.selected)) return; push(); s.values[s.selected] = 0; s.notes[s.selected] = []; sound("erase"); render(); }
  function undo() { if (!s || !s.history.length) return; const h = s.history.pop(); s.values = h.values; s.notes = h.notes; sound("tap"); render(); }
  function hint() {
    if (!s) return;
    const cur = step();
    let i = cur.focus ?? (editable(s.selected) && s.values[s.selected] !== SOLUTION[s.selected] ? s.selected : HOLES.find((k) => s.values[k] !== SOLUTION[k]));
    if (cur.memo) { s.notes[s.memoCell] = candidates(s.values, s.memoCell); sound("hint"); checkStep(); render(); return; }
    if (i == null || i < 0) return;
    push(); s.values[i] = SOLUTION[i]; s.notes[i] = []; s.selected = i; sound("hint"); checkStep(); render();
  }
  function checkStep() {
    const cur = step();
    if (cur.done && cur.done(s)) {
      setTimeout(() => { if (s && step() === cur) { s.step += 1; s.wrongTries = 0; if (step().memo) s.memoCell = memoTarget(s.values); sound("start"); render(); } }, 650);
    }
  }
  function next() {
    const cur = step();
    if (cur.finish) return close(true);
    if (cur.done && !cur.done(s)) return; // 직접 해야 넘어가는 단계
    s.step = Math.min(STEPS.length - 1, s.step + 1); s.wrongTries = 0;
    if (step().memo) s.memoCell = memoTarget(s.values);
    sound("select"); render();
  }

  function render() {
    const o = document.getElementById("tutorialOverlay"); if (!o || !s) return;
    const cur = step();
    o.querySelector("#tutorialProgress").textContent = `튜토리얼 ${s.step + 1} / ${STEPS.length}`;
    o.querySelector("#tutorialTitle").textContent = cur.title;
    o.querySelector("#tutorialText").textContent = cur.text;
    o.querySelector("#tutorialHint").textContent = cur.hint && s.wrongTries >= 1 ? `도움말: ${cur.hint}` : "";
    const nextBtn = o.querySelector("#tutorialNext");
    const waiting = Boolean(cur.done) && !cur.done(s);
    nextBtn.textContent = cur.finish ? "쉬움 시작하기" : waiting ? "직접 해 보세요" : "다음";
    nextBtn.disabled = waiting;
    o.querySelector("#tutorialPrev").disabled = s.step === 0;
    o.querySelector("#tutorialMemo").classList.toggle("active", s.memo);
    const area = new Set(cur.area ? cur.area() : []);
    const cross = new Set(cur.cross ? cur.cross() : []);
    const focus = cur.memo ? s.memoCell : cur.focus;
    const selVal = s.selected >= 0 ? s.values[s.selected] : 0;
    o.querySelectorAll(".tcell").forEach((b) => {
      const i = Number(b.dataset.i), v = s.values[i];
      b.className = "tcell" + (colOf(i) === 2 || colOf(i) === 5 ? " box-right" : "") + (rowOf(i) === 2 || rowOf(i) === 5 ? " box-bottom" : "");
      if (PUZZLE[i]) b.classList.add("given");
      if (area.has(i)) b.classList.add("area");
      if (cross.has(i)) b.classList.add("cross");
      if (cur.number && v === cur.number) b.classList.add("number");
      if (i === focus && !(cur.done && cur.done(s))) b.classList.add("focus");
      if (i === s.selected) b.classList.add("selected");
      if (v && !PUZZLE[i]) b.classList.add(v === SOLUTION[i] ? "ok" : "bad");
      if (selVal && v === selVal) b.classList.add("same");
      b.textContent = "";
      if (v) b.textContent = String(v);
      else if (s.notes[i].length) {
        const g = el("span", "tnotes");
        for (let n = 1; n <= 9; n += 1) { const x = el("span", selVal === n ? "match" : "", s.notes[i].includes(n) ? String(n) : ""); g.appendChild(x); }
        b.appendChild(g);
      }
      b.setAttribute("aria-label", `${rowOf(i) + 1}행 ${colOf(i) + 1}열 ${v || "빈 칸"}`);
    });
  }

  function close(markDone) {
    const o = document.getElementById("tutorialOverlay");
    if (o) o.remove();
    document.body.classList.remove("tutorial-open");
    if (markDone) { try { localStorage.setItem(DONE_KEY, "1"); } catch { /* 저장 실패는 무시 */ } }
    s = null;
  }

  function autoStart() {
    let done = false;
    try { done = localStorage.getItem(DONE_KEY) === "1"; } catch { done = true; }
    const playing = document.querySelector("#gameScreen") && !document.querySelector("#gameScreen").classList.contains("hidden");
    if (!done && !playing && !document.getElementById("tutorialOverlay")) open();
  }

  const api = { open, close, isDone: () => localStorage.getItem(DONE_KEY) === "1", PUZZLE, SOLUTION, STEPS_COUNT: STEPS.length, candidates };
  root.SudokuTutorial = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(autoStart, 300));
    else setTimeout(autoStart, 300);
  }
})(typeof window !== "undefined" ? window : globalThis);
