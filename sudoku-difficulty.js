(function (root) {
  "use strict";

  // 난이도별 퍼즐은 tools/ 의 오프라인 생성기가 풀이 기법 기준으로 엄격하게
  // 선별해 sudoku-puzzle-bank.js 에 저장한다. 실행 중에는 그중 하나를 골라
  // 숫자 바꾸기·행/열 섞기·전치 같은 대칭 변환을 적용한다. 대칭 변환은 빈칸 수,
  // 유일해, 필요한 풀이 기법을 바꾸지 않으므로 난이도는 그대로 유지된다.
  const VERSION = 1;
  const LAST_KEY = "sudoku-last-seed-v1";
  const ORDER = ["veryEasy", "easy", "medium", "hard", "expert", "master", "extreme"];

  function decode(text) {
    return String(text).split("").map(Number);
  }

  function pickIndex(difficulty, length) {
    let last = {};
    try { last = JSON.parse(root.localStorage?.getItem(LAST_KEY)) || {}; } catch { last = {}; }
    let index = Math.floor(Math.random() * length);
    // 바로 직전 판과 같은 원본은 피한다.
    if (length > 1 && index === last[difficulty]) index = (index + 1 + Math.floor(Math.random() * (length - 1))) % length;
    try {
      last[difficulty] = index;
      root.localStorage?.setItem(LAST_KEY, JSON.stringify(last));
    } catch { /* 저장 공간이 없어도 게임은 계속한다. */ }
    return index;
  }

  function pickPair(difficulty, transform) {
    const bank = root.SudokuPuzzleBank?.[difficulty];
    if (!Array.isArray(bank) || !bank.length) return null;
    const index = pickIndex(difficulty, bank.length);
    const entry = bank[index];
    const puzzle = decode(entry[0]);
    const solution = decode(entry[1]);
    const [nextPuzzle, nextSolution] = typeof transform === "function" ? transform(puzzle, solution) : [puzzle, solution];
    return { puzzle: nextPuzzle, solution: nextSolution, seed: index, score: entry[2] };
  }

  const api = Object.freeze({ VERSION, ORDER, pickPair });
  root.SudokuDifficulty = api;

  if (typeof root.createGame === "function") {
    const baseCreateGame = root.createGame;
    root.createGame = function createGradedGame(difficulty) {
      const key = ORDER.includes(difficulty) ? difficulty : "medium";
      const picked = pickPair(key, root.transformedPair);
      if (!picked) return baseCreateGame(key);
      const counter = root.SudokuCore?.countSolutions;
      if (counter && counter(picked.puzzle, 2) !== 1) return baseCreateGame(key);
      return {
        solution: picked.solution,
        puzzle: picked.puzzle,
        values: [...picked.puzzle],
        given: picked.puzzle.map(Boolean),
        notes: Array.from({ length: 81 }, () => []),
        selected: -1,
        mistakes: 0,
        seconds: 0,
        paused: false,
        notesMode: false,
        history: [],
        difficulty: key,
        finished: false,
        hints: key === "extreme" ? 0 : 1 + Math.floor(4 * Math.random()),
        hintsUsed: 0,
        selectedHintUsed: false,
        solutionVerified: true,
        wrongAttempts: {},
        startedAt: Date.now(),
        rating: { version: VERSION, seed: picked.seed, score: picked.score }
      };
    };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
