(function (root) {
  "use strict";
  // 따라 하며 배우는 튜토리얼. 실제 게임 상태·랭킹·기록과는 완전히 분리된 연습 판에서 진행한다.
  // 처음 실행할 때 한 번 자동으로 열리고, 설정에서 다시 열 수 있으며, 언제든 건너뛸 수 있다.
  const DONE_KEY = "sudoku-tutorial-done-v1";
  const REWARD_KEY = "sudoku-tutorial-reward-v1";
  const REWARD_XP = 100;
  const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179".split("").map(Number);
  const at = (r, c) => r * 9 + c;
  // 단계별 목표 칸 (tests/tutorial.test.cjs 가 조건을 검사한다)
  const CELL_ROW = at(0, 4);      // 0행의 유일한 빈칸 → 7 (답을 알려 줌)
  const CELL_ROW2 = at(8, 3);     // 8행의 유일한 빈칸 → 2 (스스로)
  const CELL_COL = at(4, 8);      // 8열의 유일한 빈칸 → 1
  const CELL_BOX = at(7, 1);      // 왼쪽 아래 3×3 칸의 유일한 빈칸 → 8
  const CELL_TWO = at(2, 6);      // 2행에 5·6이 빠졌는데 6열에 6이 있어 → 5
  const CELL_TWO_REST = at(2, 7); // 그러면 나머지 칸은 → 6
  const CELL_CROSS = at(4, 4);    // 가운데 3×3 칸에서 5가 갈 수 있는 유일한 칸
  const CROSS_NUMBER = 5;
  const CELL_NAKED = at(3, 4);    // 줄·칸마다 빈칸이 여럿이지만 후보가 6 하나뿐
  const MEMO_CELL = at(4, 2);     // 후보 2개(6, 9) → 메모 연습
  const EXTRA_HOLES = [at(5, 3), at(4, 0), at(1, 1), at(4, 7), at(4, 6), at(3, 2), at(6, 4), at(1, 3), at(3, 6)];
  const HOLES = [CELL_ROW, CELL_ROW2, CELL_COL, CELL_BOX, CELL_TWO, CELL_TWO_REST, CELL_CROSS, CELL_NAKED, MEMO_CELL, ...EXTRA_HOLES];
  const PUZZLE = SOLUTION.map((v, i) => (HOLES.includes(i) ? 0 : v));
  const rowOf = (i) => Math.floor(i / 9), colOf = (i) => i % 9;
  const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
  const rowCells = (r) => [...Array(9)].map((_, c) => at(r, c));
  const colCells = (c) => [...Array(9)].map((_, r) => at(r, c));
  const boxCells = (b) => [...Array(9)].map((_, k) => at(Math.floor(b / 3) * 3 + Math.floor(k / 3), (b % 3) * 3 + (k % 3)));
  const peers = (i) => [...new Set([...rowCells(rowOf(i)), ...colCells(colOf(i)), ...boxCells(boxOf(i))])];

  const PRAISE = ["잘했어요! 👏", "정답이에요! ✨", "완벽해요! 🎯", "멋져요! 🌟", "바로 그거예요! 👍", "훌륭해요! 💯", "감이 좋네요! 😎", "척척 맞히네요! 🙌"];
  const STEP_PRAISE = ["이 단계 완료! 🎉", "한 단계 더 배웠어요! 🎉", "다음으로 가 볼까요? 🚀"];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // 숫자 뒤 조사: 1·3·6·7·8은 받침이 있다(일, 삼, 육, 칠, 팔).
  const hasFinal = (n) => [1, 3, 6, 7, 8].includes(n);
  const iga = (n) => `${n}${hasFinal(n) ? "이" : "가"}`;
  const eunneun = (n) => `${n}${hasFinal(n) ? "은" : "는"}`;

  let s = null; // 진행 상태

  function candidates(values, i) {
    if (values[i]) return [];
    const seen = new Set(peers(i).map((k) => values[k]));
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !seen.has(n));
  }
  const sound = (name) => { try { root.playSound?.(name); } catch { /* 소리는 없어도 된다 */ } };
  const filled = (i) => (st) => st.values[i] === SOLUTION[i];

  // 단계 정의
  //  next: '다음' 버튼으로 넘어감 / done: 조건을 만족하면 자동으로 넘어감
  //  area: 옅게 강조할 칸, cross: 회색으로 막을 칸, number: 진하게 표시할 숫자, focus: 반짝일 칸
  const STEPS = [
    { id: "choose", title: "스도쿠를 해 본 적 있나요?", text: "처음이라면 규칙부터 차근차근, 규칙을 안다면 푸는 요령부터 시작할 수 있어요.", choose: true },
    { title: "판 살펴보기", text: "스도쿠 판은 가로 9칸 × 세로 9칸, 모두 81칸이에요. 굵은 선은 판을 3×3 크기의 작은 칸 9개로 나눠요. 검은 숫자는 처음부터 주어진 숫자라 바꿀 수 없어요.", next: true },
    { title: "규칙 1 · 가로줄", text: "강조된 가로줄처럼, 모든 가로줄에는 1부터 9까지가 딱 한 번씩 들어가요. 같은 숫자가 두 번 들어가면 안 돼요.", area: () => rowCells(0), next: true },
    { title: "규칙 2 · 세로줄", text: "모든 세로줄에도 1부터 9까지가 딱 한 번씩 들어가요.", area: () => colCells(8), next: true },
    { title: "규칙 3 · 3×3 칸", text: "굵은 선으로 나뉜 3×3 칸 9개에도 각각 1부터 9까지가 딱 한 번씩 들어가요. 이 세 가지가 규칙의 전부예요!", area: () => boxCells(6), next: true },
    {
      title: "첫 숫자 넣기", text: "이 가로줄에는 7만 빠져 있어요. ① 반짝이는 칸을 누르고 ② 아래 숫자 패드에서 7을 누르세요.",
      area: () => rowCells(0), focus: CELL_ROW, done: filled(CELL_ROW)
    },
    {
      title: "스스로 찾기 · 가로줄", text: "이번엔 직접 찾아보세요. 맨 아래 가로줄에 1~9 중 없는 숫자는 무엇일까요?",
      hint: "3, 4, 5, 8, 6, 1, 7, 9가 있어요. 빠진 숫자는 2예요.",
      area: () => rowCells(8), focus: CELL_ROW2, done: filled(CELL_ROW2)
    },
    {
      title: "스스로 찾기 · 세로줄", text: "세로줄도 똑같아요. 이 세로줄에 없는 숫자를 반짝이는 칸에 넣어 보세요.",
      hint: "위에서부터 2, 8, 7, 3, ?, 6, 4, 5, 9 — 빠진 숫자는 1이에요.",
      area: () => colCells(8), focus: CELL_COL, done: filled(CELL_COL)
    },
    {
      title: "스스로 찾기 · 3×3 칸", text: "3×3 칸 안에서도 빠진 숫자를 찾을 수 있어요. 이 칸에 없는 숫자는?",
      hint: "9, 6, 1, 2, 7, 3, 4, 5가 있어요. 빠진 숫자는 8이에요.",
      area: () => boxCells(6), focus: CELL_BOX, done: filled(CELL_BOX)
    },
    { id: "skilled", title: "두 방향 같이 보기", text: "빈칸이 두 개면 어떻게 할까요? 강조된 가로줄에는 5와 6이 빠져 있어요. 그런데 반짝이는 칸의 세로줄을 보면 이미 6(진한 숫자)이 있죠? 그러니 이 칸에는 6이 못 들어가요.", area: () => [...rowCells(2), ...colCells(6)], number: 6, focus: CELL_TWO, next: true },
    {
      title: "두 방향 같이 보기", text: "그럼 반짝이는 칸에 들어갈 숫자는? 넣어 보세요.",
      hint: "5와 6 중 6은 세로줄에 이미 있어요. 그러니 5예요.",
      area: () => rowCells(2), focus: CELL_TWO, done: filled(CELL_TWO)
    },
    {
      title: "남은 칸 채우기", text: "가로줄에 빈칸이 하나 남았어요. 이제 쉽죠?",
      hint: "5를 넣었으니 남은 숫자는 6이에요.",
      area: () => rowCells(2), focus: CELL_TWO_REST, done: filled(CELL_TWO_REST)
    },
    { title: "요령 · 숫자 하나로 자리 찾기 (1/3)", text: "빈칸이 많을 땐 숫자 하나를 정해 '이 숫자가 어디 들어갈 수 있을까?'를 생각해요. 가운데 3×3 칸에는 아직 5가 없어요. 판에 있는 5를 진하게 표시했어요.", area: () => boxCells(4), number: CROSS_NUMBER, next: true },
    { title: "요령 · 숫자 하나로 자리 찾기 (2/3)", text: "5가 이미 있는 가로줄에는 5를 또 넣을 수 없어요. 그 줄을 회색으로 막았어요. 가운데 칸의 빈칸 중 회색이 아닌 곳은 몇 개일까요?", area: () => boxCells(4), cross: () => [...rowCells(3), ...rowCells(5)], number: CROSS_NUMBER, next: true },
    {
      title: "요령 · 숫자 하나로 자리 찾기 (3/3)", text: "맞아요, 하나뿐이에요! 반짝이는 칸에 5를 넣으세요.",
      hint: "회색으로 막히지 않은 빈칸은 반짝이는 칸 하나예요.",
      area: () => boxCells(4), cross: () => [...rowCells(3), ...rowCells(5)], number: CROSS_NUMBER, focus: CELL_CROSS, done: filled(CELL_CROSS)
    },
    { title: "요령 · 후보 지우기 (1/2)", text: "반짝이는 칸은 가로줄·세로줄·3×3 칸 모두 빈칸이 여러 개라 바로 안 보여요. 이럴 땐 이 칸과 같은 줄·칸(강조된 곳)에 이미 있는 숫자를 하나씩 지워 봐요.", area: () => peers(CELL_NAKED), focus: CELL_NAKED, next: true },
    {
      title: "요령 · 후보 지우기 (2/2)", text: "강조된 곳에 있는 숫자를 1~9에서 모두 지우면 딱 하나가 남아요. 그 숫자를 넣어 보세요.",
      hint: "강조된 곳에 1, 2, 3, 4, 5, 7, 8, 9가 있어요. 남는 건 6이에요.",
      area: () => peers(CELL_NAKED), focus: CELL_NAKED, done: filled(CELL_NAKED)
    },
    { title: "틀리면 어떻게 돼요?", text: "틀린 숫자는 빨갛게 표시되고, 왜 틀렸는지(같은 줄에 이미 있는 숫자 등)를 알려 드려요. 실제 게임에서는 틀릴 때마다 실수 1회, 3회가 되면 실패예요. 튜토리얼에서는 마음껏 틀려도 돼요!", next: true },
    {
      title: "메모 사용하기", text: "답이 두 개 중 하나처럼 헷갈릴 땐 후보를 메모해요. ① 아래 '✎ 메모'를 켜고 ② 반짝이는 칸을 누른 뒤 ③ 후보 6과 9를 눌러 보세요.",
      hint: "메모 버튼이 파랗게 켜져 있어야 작은 숫자로 들어가요.",
      focus: MEMO_CELL, memo: true, done: (st) => [6, 9].every((n) => st.notes[MEMO_CELL].includes(n))
    },
    { title: "메모 끄기와 다른 도구", text: "✎ 메모를 한 번 더 누르면 다시 큰 숫자로 입력돼요. ⌫ 지우기는 칸을 비우고, ↶ 되돌리기는 방금 한 동작을 취소해요. 💡 힌트는 칸 하나의 답을 알려 줘요.", next: true },
    {
      title: "같은 숫자 한눈에 보기", text: "숫자가 있는 칸을 누르면 판의 같은 숫자와 메모가 진하게 강조돼요. 아무 숫자 칸이나 눌러 보세요.",
      done: (st) => st.selected >= 0 && st.values[st.selected] > 0
    },
    { title: "실제 게임 화면", text: "실제 게임 위쪽에는 이런 표시가 있어요. 실수는 3번까지, 시간은 계속 흐르고, 힌트는 판마다 1~4개(극한은 0개) 주어져요. 기록은 랭킹에 올라가요.", mock: true, next: true },
    { title: "해금과 ★완벽", text: "처음엔 '쉬움'만 열려 있어요. 실수·힌트 없이 제한 시간 안에 깨면 다음 난이도가 열려요. 아주 빠르게, 아주 많이, 또는 메모·힌트 없이 연속으로 깨면 ★완벽과 특별 색상을 받아요.", next: true },
    { title: "마지막 · 직접 완성하기", text: "배운 걸 모두 써서 남은 빈칸을 채워 판을 완성해 보세요. 막히면 💡 힌트를 눌러도 돼요.", free: true, done: (st) => st.values.every((v, i) => v === SOLUTION[i]) },
    { title: "튜토리얼 수료! 🎓", text: "", finish: true }
  ];
  const stepIndex = (id) => STEPS.findIndex((x) => x.id === id);

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function open() {
    close(false);
    s = { step: 0, values: [...PUZZLE], notes: Array.from({ length: 81 }, () => []), selected: -1, memo: false, history: [], wrongTries: 0, combo: 0, conflict: -1, flash: -1, correct: 0, wrong: 0 };
    const overlay = el("div", "tutorial-overlay"); overlay.id = "tutorialOverlay";
    overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-labelledby", "tutorialTitle");
    overlay.innerHTML = `
      <div class="tutorial-card">
        <div class="tutorial-head"><span id="tutorialProgress"></span><button id="tutorialSkip" type="button">건너뛰기 ✕</button></div>
        <div class="tutorial-bar" aria-hidden="true"><i id="tutorialBarFill"></i></div>
        <div class="tutorial-bubble"><span class="tutorial-mascot" id="tutorialMascot" aria-hidden="true">🙂</span><div class="tutorial-bubble-body"><h2 id="tutorialTitle"></h2><p id="tutorialText"></p><div id="tutorialExtra"></div><p id="tutorialHint" class="tutorial-hint" role="status"></p>
          <div class="tutorial-nav" id="tutorialNav"><button id="tutorialPrev" type="button">이전</button><button id="tutorialNext" class="primary" type="button">다음</button></div></div></div>
        <div class="tutorial-board-wrap"><div id="tutorialBoard" class="tutorial-board" aria-label="연습 판"></div><div id="tutorialToast" class="tutorial-toast" aria-live="polite"></div></div>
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
      b.addEventListener("click", () => { s.selected = i; s.conflict = -1; sound("select"); checkStep(); render(); });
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
  }

  function step() { return STEPS[s.step]; }
  function editable(i) { return i >= 0 && PUZZLE[i] === 0; }
  function push() { s.history.push({ values: [...s.values], notes: s.notes.map((n) => [...n]) }); if (s.history.length > 200) s.history.shift(); }

  let toastTimer = 0;
  function toast(text, kind = "good") {
    const t = document.getElementById("tutorialToast"); if (!t) return;
    t.textContent = text; t.className = `tutorial-toast show ${kind}`;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = "tutorial-toast"; }, 1300);
  }
  function mascot(face) { const m = document.getElementById("tutorialMascot"); if (m) { m.textContent = face; m.classList.remove("bounce"); void m.offsetWidth; m.classList.add("bounce"); } }

  // 틀린 이유: 같은 줄·칸에 같은 숫자가 있으면 그 칸을 짚어 준다.
  function wrongReason(i, n) {
    const where = [["가로줄", rowCells(rowOf(i))], ["세로줄", colCells(colOf(i))], ["3×3 칸", boxCells(boxOf(i))]];
    for (const [name, cells] of where) {
      const k = cells.find((c) => c !== i && s.values[c] === n);
      if (k != null) return { cell: k, text: `같은 ${name}에 이미 ${iga(n)} 있어요. 빨간 테두리 칸을 보세요.` };
    }
    return { cell: -1, text: `${eunneun(n)} 줄과 칸 규칙엔 맞지만 이 칸의 답은 아니에요. 다른 빈칸과 함께 다시 생각해 봐요.` };
  }

  function input(n) {
    if (!s || !editable(s.selected)) { if (s && s.selected < 0) toast("먼저 빈칸을 눌러 주세요", "info"); return; }
    const i = s.selected;
    push();
    s.conflict = -1;
    if (s.memo) {
      if (s.values[i]) return;
      const notes = s.notes[i]; const k = notes.indexOf(n);
      if (k >= 0) notes.splice(k, 1); else notes.push(n);
      notes.sort(); sound("note");
    } else {
      s.values[i] = n; s.notes[i] = [];
      if (n === SOLUTION[i]) {
        sound("place"); s.combo += 1; s.correct += 1; s.flash = i;
        peers(i).forEach((k) => { s.notes[k] = s.notes[k].filter((v) => v !== n); });
        toast(s.combo >= 3 ? `${s.combo}연속 정답! 🔥` : pick(PRAISE), "good"); mascot(s.combo >= 3 ? "🤩" : "😄");
        setHint("");
      } else {
        sound("wrong"); s.combo = 0; s.wrong += 1; s.wrongTries += 1;
        const why = wrongReason(i, n); s.conflict = why.cell;
        toast("앗, 아쉬워요!", "bad"); mascot("🤔");
        setHint(why.text + (step().hint && s.wrongTries >= 1 ? ` 도움말: ${step().hint}` : ""));
      }
    }
    checkStep(); render();
  }
  function setHint(text) { s.hintText = text; }
  function erase() { if (!s || !editable(s.selected)) return; push(); s.values[s.selected] = 0; s.notes[s.selected] = []; s.conflict = -1; sound("erase"); render(); }
  function undo() { if (!s || !s.history.length) return; const h = s.history.pop(); s.values = h.values; s.notes = h.notes; s.conflict = -1; sound("tap"); render(); }
  function hint() {
    if (!s) return;
    const cur = step();
    if (cur.memo) { s.notes[MEMO_CELL] = [6, 9]; s.selected = MEMO_CELL; sound("hint"); toast("후보를 채웠어요 💡", "info"); checkStep(); render(); return; }
    const i = cur.focus ?? (editable(s.selected) && s.values[s.selected] !== SOLUTION[s.selected] ? s.selected : HOLES.find((k) => s.values[k] !== SOLUTION[k]));
    if (i == null || i < 0 || s.values[i] === SOLUTION[i]) return;
    push(); s.values[i] = SOLUTION[i]; s.notes[i] = []; s.selected = i; s.conflict = -1; s.flash = i; sound("hint"); toast("힌트로 채웠어요 💡", "info"); checkStep(); render();
  }
  function checkStep() {
    const cur = step();
    if (cur.done && cur.done(s)) {
      setTimeout(() => {
        if (!s || step() !== cur) return;
        if (!cur.free) toast(pick(STEP_PRAISE), "good");
        advance(1);
      }, 900);
    }
  }
  function advance(by) {
    s.step = Math.min(STEPS.length - 1, s.step + by); s.wrongTries = 0; setHint(""); s.conflict = -1;
    if (step().finish) finish();
    sound(step().finish ? "rank" : "start"); render();
  }
  function next() {
    const cur = step();
    if (cur.finish) { close(true); return; }
    if (cur.choose) return;
    if (cur.done && !cur.done(s)) return;
    sound("select"); advance(1);
  }
  function jump(id) { const k = stepIndex(id); s.step = k; s.wrongTries = 0; setHint(""); sound("start"); render(); }

  function finish() {
    mascot("🥳");
    let rewarded = false;
    try {
      if (localStorage.getItem(REWARD_KEY) !== "1") {
        // 앱의 전역 프로필에 보너스 XP를 한 번만 더한다.
        if (typeof profile !== "undefined" && profile && typeof saveProfile === "function") { profile.xp = (Number(profile.xp) || 0) + REWARD_XP; saveProfile(); if (typeof renderHome === "function") renderHome(); rewarded = true; }
        localStorage.setItem(REWARD_KEY, "1");
      }
      localStorage.setItem(DONE_KEY, "1");
    } catch { /* 저장 실패는 무시 */ }
    s.rewarded = rewarded;
    if (window.SudokuSettings?.confetti) window.SudokuSettings.confetti(true);
  }

  function render() {
    const o = document.getElementById("tutorialOverlay"); if (!o || !s) return;
    const cur = step();
    o.querySelector("#tutorialProgress").textContent = cur.finish ? "튜토리얼 완료" : `${s.step + 1} / ${STEPS.length - 1}단계`;
    o.querySelector("#tutorialSkip").textContent = cur.finish ? "닫기 ✕" : "건너뛰기 ✕";
    o.querySelector("#tutorialBarFill").style.width = `${Math.round((s.step / (STEPS.length - 1)) * 100)}%`;
    o.querySelector("#tutorialTitle").textContent = cur.title;
    o.querySelector("#tutorialText").textContent = cur.text;
    const extra = o.querySelector("#tutorialExtra");
    extra.innerHTML = "";
    if (cur.choose) {
      extra.innerHTML = '<div class="tutorial-choose"><button type="button" class="primary" data-go="new">처음이에요<small>규칙부터 배워요</small></button><button type="button" data-go="skilled">규칙은 알아요<small>푸는 요령부터</small></button></div>';
      extra.querySelector('[data-go="new"]').addEventListener("click", () => advance(1));
      extra.querySelector('[data-go="skilled"]').addEventListener("click", () => {
        // 앞 단계 칸은 미리 채워 두고 요령부터 시작한다.
        [CELL_ROW, CELL_ROW2, CELL_COL, CELL_BOX].forEach((i) => { s.values[i] = SOLUTION[i]; });
        jump("skilled");
      });
    } else if (cur.mock) {
      extra.innerHTML = '<div class="tutorial-mock"><div><small>난이도</small><b>쉬움</b></div><div><small>실수</small><b>0 / 3</b></div><div><small>시간</small><b>01:23</b></div><div><small>힌트</small><b>3</b></div></div>';
    } else if (cur.finish) {
      const acc = s.correct + s.wrong ? Math.round((s.correct / (s.correct + s.wrong)) * 100) : 100;
      extra.innerHTML = `<div class="tutorial-finish"><div class="tutorial-badge">🎓<b>튜토리얼 수료</b></div>
        <div class="tutorial-finish-stats"><span>정답 <b>${s.correct}</b></span><span>정확도 <b>${acc}%</b></span>${s.rewarded ? `<span>보너스 <b>+${REWARD_XP} XP</b></span>` : ""}</div>
        <p>이제 '쉬움'부터 시작해 보세요! 튜토리얼은 ⚙ 설정에서 언제든 다시 볼 수 있어요.</p></div>`;
    }
    o.querySelector("#tutorialText").hidden = !cur.text;
    o.querySelector("#tutorialHint").textContent = s.hintText || "";
    o.querySelector("#tutorialHint").classList.toggle("bad", Boolean(s.hintText));
    o.querySelector("#tutorialNav").hidden = Boolean(cur.choose);
    const nextBtn = o.querySelector("#tutorialNext");
    const waiting = Boolean(cur.done) && !cur.done(s);
    nextBtn.textContent = cur.finish ? "쉬움 시작하기" : waiting ? "직접 해 보세요 👇" : "다음";
    nextBtn.disabled = waiting;
    o.querySelector("#tutorialPrev").disabled = s.step === 0 || cur.finish;
    o.querySelector("#tutorialMemo").classList.toggle("active", s.memo);
    o.querySelector(".tutorial-card").classList.toggle("needs-memo", Boolean(cur.memo) && !s.memo);
    const area = new Set(cur.area ? cur.area() : []);
    const cross = new Set(cur.cross ? cur.cross() : []);
    const focus = cur.focus;
    const selVal = s.selected >= 0 ? s.values[s.selected] : 0;
    o.querySelectorAll(".tcell").forEach((b) => {
      const i = Number(b.dataset.i), v = s.values[i];
      const cls = ["tcell"];
      if (colOf(i) === 2 || colOf(i) === 5) cls.push("box-right");
      if (rowOf(i) === 2 || rowOf(i) === 5) cls.push("box-bottom");
      if (PUZZLE[i]) cls.push("given");
      if (area.has(i)) cls.push("area");
      if (cross.has(i)) cls.push("cross");
      if (cur.number && v === cur.number) cls.push("number");
      if (i === focus && !(cur.done && cur.done(s))) cls.push("focus");
      if (i === s.selected) cls.push("selected");
      if (v && !PUZZLE[i]) cls.push(v === SOLUTION[i] ? "ok" : "bad");
      if (selVal && v === selVal) cls.push("same");
      if (i === s.conflict) cls.push("conflict");
      if (i === s.flash) cls.push("praise");
      b.className = cls.join(" ");
      b.textContent = "";
      if (v) b.textContent = String(v);
      else if (s.notes[i].length) {
        const g = el("span", "tnotes");
        for (let n = 1; n <= 9; n += 1) g.appendChild(el("span", selVal === n ? "match" : "", s.notes[i].includes(n) ? String(n) : ""));
        b.appendChild(g);
      }
      b.setAttribute("aria-label", `${rowOf(i) + 1}행 ${colOf(i) + 1}열 ${v || "빈 칸"}`);
    });
    s.flash = -1;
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

  const api = {
    open, close, isDone: () => localStorage.getItem(DONE_KEY) === "1", PUZZLE, SOLUTION, STEPS_COUNT: STEPS.length, candidates,
    CELLS: { CELL_ROW, CELL_ROW2, CELL_COL, CELL_BOX, CELL_TWO, CELL_TWO_REST, CELL_CROSS, CELL_NAKED, MEMO_CELL }
  };
  root.SudokuTutorial = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(autoStart, 300));
    else setTimeout(autoStart, 300);
  }
})(typeof window !== "undefined" ? window : globalThis);
