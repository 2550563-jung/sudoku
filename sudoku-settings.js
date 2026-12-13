(function () {
  "use strict";
  // ⚙ 설정: 튜토리얼 다시 하기, 통계, 게임 도움 옵션, 화면, 화려한 효과.
  // 옵션은 localStorage 에 저장하고 body 클래스로 적용한다(게임 로직과 기록에는 영향 없음).
  const KEY = "sudoku-settings-v1";
  const PROFILE_KEY = "sudoku-profile-v5";
  const STATS_KEY = "sudoku-difficulty-stats-v1";
  const $ = (q) => document.querySelector(q);

  // [키, 기본값, 라벨, 설명, 켜졌을 때(true)/꺼졌을 때 붙일 body 클래스]
  const TOGGLES = {
    help: [
      ["sameHighlight", true, "같은 숫자 강조", "숫자 칸을 누르면 같은 숫자를 진하게 표시", { off: "opt-no-same" }],
      ["peerHighlight", true, "가로·세로·3×3 칸 강조", "선택한 칸과 같은 줄·칸을 옅게 표시", { off: "opt-no-peer" }],
      ["noteMatch", true, "메모 속 같은 숫자 강조", "선택한 숫자를 메모에서도 파랗게 표시", { off: "opt-no-note-match" }],
      ["greenCorrect", true, "맞힌 숫자 초록색", "직접 넣은 맞은 숫자를 초록으로 구분", { off: "opt-no-green" }],
      ["autoNotes", true, "메모 자동 정리", "숫자를 맞히면 같은 줄·칸의 메모에서 그 숫자를 지움", { off: "opt-no-autonotes" }],
      ["showTimer", true, "타이머 보이기", "끄면 시간을 가려 부담 없이 풀기(기록은 그대로 측정)", { off: "opt-hide-timer" }]
    ],
    sound: [
      ["vibrate", false, "진동", "틀리면 짧게 진동(지원하는 폰만)", {}]
    ],
    fancy: [
      ["confetti", true, "완성 축하 폭죽", "퍼즐을 완성하면 화면에 색종이가 터짐", {}],
      ["sparkle", true, "줄·칸 완성 반짝임", "가로줄·세로줄·3×3 칸을 다 채우면 반짝", {}],
      ["pop", true, "숫자 입력 애니메이션", "숫자를 넣을 때 톡 튀어나오는 효과", {}],
      ["animatedBg", false, "움직이는 배경", "테마색 그라데이션이 천천히 흐름", { on: "opt-anim-bg" }],
      ["rainbowBoard", false, "무지개 판 테두리", "게임 판 둘레에 무지개빛이 돎", { on: "opt-rainbow" }],
      ["neonNumbers", false, "네온 숫자", "판 숫자에 은은한 빛 번짐", { on: "opt-neon" }]
    ]
  };
  const ALL = [...TOGGLES.help, ...TOGGLES.sound, ...TOGGLES.fancy];
  const FONT = [["small", "작게"], ["normal", "보통"], ["large", "크게"]];

  function load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { saved = {}; }
    const out = { fontSize: FONT.some(([k]) => k === saved.fontSize) ? saved.fontSize : "normal" };
    ALL.forEach(([k, d]) => { out[k] = typeof saved[k] === "boolean" ? saved[k] : d; });
    return out;
  }
  let settings = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(settings));

  function apply() {
    const b = document.body;
    ALL.forEach(([k, , , , cls]) => {
      if (cls.off) b.classList.toggle(cls.off, !settings[k]);
      if (cls.on) b.classList.toggle(cls.on, Boolean(settings[k]));
    });
    FONT.forEach(([k]) => b.classList.toggle(`opt-font-${k}`, settings.fontSize === k && k !== "normal"));
  }

  // ---------- 진동: 기존 효과음 함수를 감싼다 ----------
  function wrapSound() {
    const original = window.playSound;
    if (typeof original !== "function" || original.__settingsWrapped) return;
    const wrapped = function (name) {
      if (settings.vibrate && navigator.vibrate) {
        if (name === "wrong") navigator.vibrate([60, 40, 60]);
        else if (name === "place") navigator.vibrate(12);
      }
      return original.apply(this, arguments);
    };
    wrapped.__settingsWrapped = true;
    window.playSound = wrapped;
  }

  // ---------- 화려한 효과 ----------
  function confetti() {
    if (!settings.confetti || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = document.createElement("div"); layer.className = "fx-confetti"; layer.setAttribute("aria-hidden", "true");
    const colors = ["var(--accent)", "#f43f5e", "#f59e0b", "#10b981", "#8b5cf6", "#06b6d4", "#facc15"];
    layer.innerHTML = Array.from({ length: 70 }, (_, i) => `<i style="--x:${(i * 53) % 100}vw;--dx:${((i * 37) % 60) - 30}vw;--r:${(i * 97) % 720}deg;--d:${(i % 10) * .06}s;--t:${1.6 + (i % 7) * .18}s;background:${colors[i % colors.length]}"></i>`).join("");
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 3200);
  }
  let prevValues = null;
  let prevComplete = new Set();
  function boardEffects() {
    const cells = [...document.querySelectorAll("#board .cell")];
    if (cells.length !== 81) return;
    const values = cells.map((c) => (c.querySelector(".notes-grid") ? 0 : Number(c.textContent) || 0));
    const okAt = (i) => values[i] && !cells[i].classList.contains("bad");
    // 숫자 입력 애니메이션
    if (prevValues && settings.pop) values.forEach((v, i) => { if (v && v !== prevValues[i]) cells[i].classList.add("fx-pop"); });
    // 줄·칸 완성 반짝임
    const units = [];
    for (let k = 0; k < 9; k += 1) {
      units.push(["r" + k, [...Array(9)].map((_, c) => k * 9 + c)]);
      units.push(["c" + k, [...Array(9)].map((_, r) => r * 9 + k)]);
      units.push(["b" + k, [...Array(9)].map((_, j) => (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + (j % 3))]);
    }
    const complete = new Set(units.filter(([, idx]) => idx.every(okAt)).map(([id]) => id));
    if (prevValues && settings.sparkle) {
      units.forEach(([id, idx]) => {
        if (complete.has(id) && !prevComplete.has(id)) idx.forEach((i, n) => { cells[i].style.setProperty("--fx-delay", `${n * 35}ms`); cells[i].classList.add("fx-sparkle"); });
      });
    }
    prevValues = values; prevComplete = complete;
  }
  function watchBoard() {
    const board = $("#board"); if (!board) return;
    new MutationObserver(() => boardEffects()).observe(board, { childList: true });
    // 새 게임이 시작되면 이전 판 기준을 버린다.
    const game = $("#gameScreen");
    if (game) new MutationObserver(() => { if (game.classList.contains("hidden")) { prevValues = null; prevComplete = new Set(); } }).observe(game, { attributes: true, attributeFilter: ["class"] });
    const result = $("#resultScreen");
    if (result) new MutationObserver(() => { if (!result.classList.contains("hidden") && $("#resultEyebrow")?.textContent.trim() === "CLEAR") confetti(); }).observe(result, { attributes: true, attributeFilter: ["class"] });
  }

  // ---------- 통계 요약 ----------
  function statsHtml() {
    let p = {}; let d = {};
    try { p = JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; } catch { p = {}; }
    try { d = JSON.parse(localStorage.getItem(STATS_KEY)) || {}; } catch { d = {}; }
    let level = 1, xp = Number(p.xp) || 0; while (xp >= 500 * level) { xp -= 500 * level; level += 1; }
    const wins = (Number(p.wins) || 0) + (Number(p.onlineWins) || 0);
    const played = (Number(p.played) || 0) + (Number(p.onlinePlayed) || 0);
    const fmt = (sec) => (sec ? `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}` : "-");
    const tiles = [["레벨", `Lv. ${level}`], ["플레이", `${played}판`], ["승리", `${wins}판`], ["승률", played ? `${Math.round((wins / played) * 100)}%` : "-"], ["최고 점수", Math.max(Number(p.maxScore) || 0, Number(p.onlineBestScore) || 0).toLocaleString()], ["최고 연승", `${Number(p.bestStreak) || 0}`], ["무실수 승리", `${Number(p.perfectWins) || 0}`], ["현재 연승", `${Number(p.streak) || 0}`]];
    const names = [["easy", "쉬움"], ["medium", "보통"], ["hard", "어려움"], ["expert", "전문가"], ["master", "마스터"], ["extreme", "극한"]];
    let prog = {}; try { prog = JSON.parse(localStorage.getItem("sudoku-progression-v2")) || {}; } catch { prog = {}; }
    const rows = names.map(([k, n]) => { const s = d[k] || {}; return `<tr><td>${n}</td><td>${s.wins || 0}</td><td>${s.wins ? fmt(Math.round(s.totalSeconds / s.wins)) : "-"}</td><td>${fmt(s.bestSeconds || 0)}</td><td>${prog.perfect?.[k] ? "★" : "-"}</td></tr>`; }).join("");
    return `<div class="settings-stats">${tiles.map(([a, b]) => `<div><small>${a}</small><strong>${b}</strong></div>`).join("")}</div>
      <table class="settings-table"><thead><tr><th>난이도</th><th>완료</th><th>평균</th><th>최고</th><th>완벽</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ---------- 설정 창 ----------
  function toggleRow([k, , label, desc]) {
    return `<label class="settings-row"><span><strong>${label}</strong><small>${desc}</small></span><input type="checkbox" class="settings-switch" data-key="${k}" ${settings[k] ? "checked" : ""}></label>`;
  }
  function open() {
    close();
    const soundOn = $("#soundToggle")?.getAttribute("aria-pressed") !== "false";
    const layout = document.querySelector("#layoutControl button.active")?.dataset.layout || "auto";
    const o = document.createElement("div"); o.id = "settingsOverlay"; o.className = "settings-overlay";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "settingsTitle");
    o.innerHTML = `<div class="settings-panel">
      <div class="settings-head"><h2 id="settingsTitle">⚙ 설정</h2><button id="settingsClose" type="button" aria-label="닫기">✕</button></div>
      <section class="settings-section"><h3>튜토리얼</h3>
        <button id="settingsTutorial" class="primary wide" type="button">📘 튜토리얼 다시 하기</button></section>
      <section class="settings-section"><h3>통계</h3>${statsHtml()}
        <button id="settingsFullStats" class="secondary wide" type="button">자세한 통계 보기</button></section>
      <section class="settings-section"><h3>소리 · 진동</h3>
        <label class="settings-row"><span><strong>효과음</strong><small>입력·정답·오답 소리</small></span><input type="checkbox" class="settings-switch" id="settingsSound" ${soundOn ? "checked" : ""}></label>
        ${TOGGLES.sound.map(toggleRow).join("")}</section>
      <section class="settings-section"><h3>게임 도움</h3>${TOGGLES.help.map(toggleRow).join("")}</section>
      <section class="settings-section"><h3>화면</h3>
        <div class="settings-row"><span><strong>판 숫자 크기</strong></span><div class="segmented settings-seg" id="settingsFont">${FONT.map(([k, n]) => `<button type="button" data-font="${k}" class="${settings.fontSize === k ? "active" : ""}">${n}</button>`).join("")}</div></div>
        <div class="settings-row"><span><strong>화면 배치</strong></span><div class="segmented settings-seg" id="settingsLayout">${[["auto", "자동"], ["portrait", "세로"], ["landscape", "가로"]].map(([k, n]) => `<button type="button" data-layout-pick="${k}" class="${layout === k ? "active" : ""}">${n}</button>`).join("")}</div></div>
        <button id="settingsTheme" class="secondary wide" type="button">🎨 색상 테마 고르기</button></section>
      <section class="settings-section fancy"><h3>✨ 화려한 효과</h3>${TOGGLES.fancy.map(toggleRow).join("")}
        <button id="settingsPreview" class="secondary wide" type="button">🎉 효과 미리 보기</button></section>
      <section class="settings-section"><h3>초기화</h3>
        <button id="settingsReset" class="secondary wide" type="button">설정을 기본값으로 되돌리기</button>
        <small class="muted">게임 기록·해금·계정 정보는 지워지지 않습니다.</small></section>
    </div>`;
    document.body.appendChild(o);
    document.body.classList.add("settings-open");
    o.addEventListener("click", (e) => { if (e.target === o) close(); });
    o.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    o.querySelector("#settingsClose").addEventListener("click", close);
    o.querySelector("#settingsTutorial").addEventListener("click", () => { close(); window.SudokuTutorial?.open(); });
    o.querySelector("#settingsFullStats").addEventListener("click", () => { close(); $("#openStats")?.click(); });
    o.querySelector("#settingsSound").addEventListener("change", (e) => { const now = $("#soundToggle")?.getAttribute("aria-pressed") !== "false"; if (now !== e.target.checked) $("#soundToggle")?.click(); });
    o.querySelectorAll(".settings-switch[data-key]").forEach((input) => input.addEventListener("change", () => { settings[input.dataset.key] = input.checked; save(); apply(); }));
    o.querySelectorAll("[data-font]").forEach((btn) => btn.addEventListener("click", () => { settings.fontSize = btn.dataset.font; save(); apply(); o.querySelectorAll("[data-font]").forEach((x) => x.classList.toggle("active", x === btn)); }));
    o.querySelectorAll("[data-layout-pick]").forEach((btn) => btn.addEventListener("click", () => { document.querySelector(`#layoutControl button[data-layout="${btn.dataset.layoutPick}"]`)?.click(); o.querySelectorAll("[data-layout-pick]").forEach((x) => x.classList.toggle("active", x === btn)); }));
    o.querySelector("#settingsTheme").addEventListener("click", () => { close(); const t = $("#themeToggle"); if (t && t.getAttribute("aria-expanded") !== "true") t.click(); $("#themePanel")?.scrollIntoView({ block: "nearest" }); });
    o.querySelector("#settingsPreview").addEventListener("click", () => { const keep = settings.confetti; settings.confetti = true; confetti(); settings.confetti = keep; });
    o.querySelector("#settingsReset").addEventListener("click", () => { localStorage.removeItem(KEY); settings = load(); apply(); open(); });
    o.querySelector("#settingsClose").focus({ preventScroll: true });
  }
  function close() { document.getElementById("settingsOverlay")?.remove(); document.body.classList.remove("settings-open"); }

  function addButton() {
    if ($("#settingsButton")) return;
    const btn = document.createElement("button");
    btn.id = "settingsButton"; btn.type = "button"; btn.className = "settings-button"; btn.setAttribute("aria-label", "설정");
    btn.innerHTML = '<span aria-hidden="true">⚙</span><b>설정</b>';
    btn.addEventListener("click", open);
    const actions = document.querySelector(".topbar-actions");
    actions?.appendChild(btn);
  }

  function init() {
    apply(); wrapSound(); addButton(); watchBoard();
    window.SudokuSettings = { open, close, get: () => ({ ...settings }), confetti: (force) => { const keep = settings.confetti; if (force) settings.confetti = true; confetti(); settings.confetti = keep; } };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
