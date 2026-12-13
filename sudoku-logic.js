(function (root) {
  "use strict";

  // 사람이 쓰는 풀이 기법만으로 퍼즐을 풀어 보고, 반드시 필요했던 가장 어려운
  // 기법의 단계를 난이도로 돌려준다. 항상 가장 쉬운 기법부터 시도하므로
  // 결과 단계는 "이 퍼즐을 풀려면 최소한 이 기법이 필요하다"는 뜻이다.
  //
  // 1 히든 싱글 · 2 네이키드 싱글 · 3 포인팅/클레이밍(교차 소거)
  // 4 네이키드/히든 페어·트리플·쿼드 · 5 X-윙, 스워드피시, XY-윙, XYZ-윙
  // 6 해파리(젤리피시), 단순 색칠, XY-체인 · 7 강제 체인(가정 후 모순 확인)

  const ALL = 0x3fe;
  const UNITS = [];
  for (let r = 0; r < 9; r += 1) UNITS.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c += 1) UNITS.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b += 1) {
    const r0 = Math.floor(b / 3) * 3;
    const c0 = (b % 3) * 3;
    UNITS.push(Array.from({ length: 9 }, (_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3)));
  }
  const ROW = (i) => Math.floor(i / 9);
  const COL = (i) => i % 9;
  const BOX = (i) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);
  const PEERS = Array.from({ length: 81 }, (_, i) => {
    const set = new Set([...UNITS[ROW(i)], ...UNITS[9 + COL(i)], ...UNITS[18 + BOX(i)]]);
    set.delete(i);
    return [...set];
  });
  const PEER_SET = PEERS.map((list) => {
    const flags = new Uint8Array(81);
    list.forEach((p) => { flags[p] = 1; });
    return flags;
  });
  const sees = (a, b) => a !== b && PEER_SET[a][b] === 1;

  function popcount(mask) {
    let count = 0;
    for (let m = mask; m; m &= m - 1) count += 1;
    return count;
  }
  function digitsOf(mask) {
    const list = [];
    for (let d = 1; d <= 9; d += 1) if (mask & (1 << d)) list.push(d);
    return list;
  }
  function combinations(list, size, start = 0, prefix = [], out = []) {
    if (prefix.length === size) { out.push([...prefix]); return out; }
    for (let i = start; i < list.length; i += 1) {
      prefix.push(list[i]);
      combinations(list, size, i + 1, prefix, out);
      prefix.pop();
    }
    return out;
  }

  function createState(puzzle) {
    if (!Array.isArray(puzzle) || puzzle.length !== 81) return null;
    const state = { values: new Int8Array(81), cand: new Uint16Array(81), broken: false };
    for (let i = 0; i < 81; i += 1) state.cand[i] = ALL;
    for (let i = 0; i < 81; i += 1) {
      const d = Number(puzzle[i]);
      if (!d) continue;
      if (!Number.isInteger(d) || d < 1 || d > 9 || !(state.cand[i] & (1 << d))) return null;
      place(state, i, d);
    }
    return state;
  }
  function cloneState(state) {
    return { values: Int8Array.from(state.values), cand: Uint16Array.from(state.cand), broken: false };
  }
  function place(state, index, digit) {
    state.values[index] = digit;
    state.cand[index] = 0;
    const bit = 1 << digit;
    for (const p of PEERS[index]) {
      if (state.values[p] === digit) state.broken = true;
      state.cand[p] &= ~bit;
    }
  }
  function eliminate(state, index, mask) {
    if (state.values[index] || !(state.cand[index] & mask)) return false;
    state.cand[index] &= ~mask;
    return true;
  }
  function isSolved(state) {
    for (let i = 0; i < 81; i += 1) if (!state.values[i]) return false;
    return true;
  }
  function hasContradiction(state) {
    if (state.broken) return true;
    for (let i = 0; i < 81; i += 1) if (!state.values[i] && !state.cand[i]) return true;
    for (const unit of UNITS) {
      let seen = 0;
      for (const i of unit) seen |= state.values[i] ? 1 << state.values[i] : state.cand[i];
      if (seen !== ALL) return true;
    }
    return false;
  }

  // 모든 기법은 현재 판을 바꾸지 않고 훑어서 찾은 결과를 out 에 모은다.
  // 같은 라운드에서 찾은 결과를 한꺼번에 반영하므로, 판을 회전·전치하거나
  // 숫자를 바꿔도 풀이 과정과 점수가 똑같이 나온다(대칭 불변).
  function newFindings() { return { elims: new Map(), places: new Map() }; }
  function addElim(out, state, i, mask) {
    if (state.values[i]) return;
    const hit = state.cand[i] & mask;
    if (hit) out.elims.set(i, (out.elims.get(i) || 0) | hit);
  }
  function addPlace(out, i, d) { if (!out.places.has(i)) out.places.set(i, d); }
  const hasFindings = (out) => out.elims.size > 0 || out.places.size > 0;
  function applyFindings(state, out) {
    for (const [i, d] of out.places) {
      if (state.values[i]) { if (state.values[i] !== d) state.broken = true; continue; }
      if (!(state.cand[i] & (1 << d))) { state.broken = true; continue; }
      place(state, i, d);
    }
    for (const [i, mask] of out.elims) eliminate(state, i, mask);
  }

  // ---- 1·2단계: 싱글 ----
  function hiddenSingle(state, out) {
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d += 1) {
        const bit = 1 << d;
        let at = -1;
        let count = 0;
        for (const i of unit) {
          if (state.values[i] === d) { count = -1; break; }
          if (state.cand[i] & bit) { at = i; count += 1; }
        }
        if (count === 1) addPlace(out, at, d);
      }
    }
  }
  function nakedSingle(state, out) {
    for (let i = 0; i < 81; i += 1) {
      if (!state.values[i] && popcount(state.cand[i]) === 1) addPlace(out, i, digitsOf(state.cand[i])[0]);
    }
  }

  // ---- 3단계: 교차 소거 ----
  function lockedCandidates(state, out) {
    for (let b = 0; b < 9; b += 1) {
      const box = UNITS[18 + b];
      for (let d = 1; d <= 9; d += 1) {
        const bit = 1 << d;
        const cells = box.filter((i) => state.cand[i] & bit);
        if (cells.length < 2) continue;
        if (new Set(cells.map(ROW)).size === 1) {
          for (const i of UNITS[ROW(cells[0])]) if (BOX(i) !== b) addElim(out, state, i, bit);
        }
        if (new Set(cells.map(COL)).size === 1) {
          for (const i of UNITS[9 + COL(cells[0])]) if (BOX(i) !== b) addElim(out, state, i, bit);
        }
      }
    }
    for (let u = 0; u < 18; u += 1) {
      for (let d = 1; d <= 9; d += 1) {
        const bit = 1 << d;
        const cells = UNITS[u].filter((i) => state.cand[i] & bit);
        if (cells.length < 2 || new Set(cells.map(BOX)).size !== 1) continue;
        for (const i of UNITS[18 + BOX(cells[0])]) if (!UNITS[u].includes(i)) addElim(out, state, i, bit);
      }
    }
  }

  // ---- 4단계: 부분집합 ----
  function nakedSubset(state, out, size) {
    for (const unit of UNITS) {
      const open = unit.filter((i) => !state.values[i] && popcount(state.cand[i]) <= size);
      if (open.length < size) continue;
      for (const combo of combinations(open, size)) {
        let union = 0;
        for (const i of combo) union |= state.cand[i];
        if (popcount(union) !== size) continue;
        for (const i of unit) if (!combo.includes(i)) addElim(out, state, i, union);
      }
    }
  }
  function hiddenSubset(state, out, size) {
    for (const unit of UNITS) {
      const digits = [];
      for (let d = 1; d <= 9; d += 1) {
        const n = unit.filter((i) => state.cand[i] & (1 << d)).length;
        if (n >= 2 && n <= size) digits.push(d);
      }
      if (digits.length < size) continue;
      for (const combo of combinations(digits, size)) {
        const mask = combo.reduce((m, d) => m | (1 << d), 0);
        const cells = unit.filter((i) => state.cand[i] & mask);
        if (cells.length !== size) continue;
        for (const i of cells) addElim(out, state, i, ALL & ~mask);
      }
    }
  }
  function subsets(state, out) {
    for (let size = 2; size <= 4; size += 1) {
      nakedSubset(state, out, size);
      hiddenSubset(state, out, size);
    }
  }

  // ---- 5·6단계: 피시 ----
  function fish(state, out, size) {
    for (let d = 1; d <= 9; d += 1) {
      const bit = 1 << d;
      for (const byRow of [true, false]) {
        const lines = [];
        for (let k = 0; k < 9; k += 1) {
          const spots = UNITS[byRow ? k : 9 + k].filter((i) => state.cand[i] & bit).map(byRow ? COL : ROW);
          if (spots.length >= 2 && spots.length <= size) lines.push([k, spots]);
        }
        if (lines.length < size) continue;
        for (const combo of combinations(lines, size)) {
          const cover = new Set();
          combo.forEach(([, spots]) => spots.forEach((x) => cover.add(x)));
          if (cover.size !== size) continue;
          const base = new Set(combo.map(([k]) => k));
          for (const c of cover) {
            for (const i of UNITS[byRow ? 9 + c : c]) {
              if (!base.has(byRow ? ROW(i) : COL(i))) addElim(out, state, i, bit);
            }
          }
        }
      }
    }
  }

  // ---- 5단계: 윙 ----
  function bivalueCells(state) {
    const list = [];
    for (let i = 0; i < 81; i += 1) if (!state.values[i] && popcount(state.cand[i]) === 2) list.push(i);
    return list;
  }
  function xyWing(state, out) {
    const bivalue = bivalueCells(state);
    for (const pivot of bivalue) {
      const [a, b] = digitsOf(state.cand[pivot]);
      const wings = bivalue.filter((w) => sees(pivot, w));
      for (const x of wings) {
        const mx = state.cand[x];
        if (!(mx & (1 << a)) || (mx & (1 << b))) continue;
        const c = digitsOf(mx & ~(1 << a))[0];
        const target = (1 << b) | (1 << c);
        for (const y of wings) {
          if (y === x || state.cand[y] !== target) continue;
          for (let i = 0; i < 81; i += 1) if (i !== pivot && sees(i, x) && sees(i, y)) addElim(out, state, i, 1 << c);
        }
      }
    }
  }
  function xyzWing(state, out) {
    for (let pivot = 0; pivot < 81; pivot += 1) {
      const pm = state.cand[pivot];
      if (state.values[pivot] || popcount(pm) !== 3) continue;
      const wings = PEERS[pivot].filter((w) => !state.values[w] && popcount(state.cand[w]) === 2 && (state.cand[w] & ~pm) === 0);
      for (let m = 0; m < wings.length; m += 1) {
        for (let n = m + 1; n < wings.length; n += 1) {
          const x = wings[m];
          const y = wings[n];
          if (state.cand[x] === state.cand[y] || (state.cand[x] | state.cand[y]) !== pm) continue;
          const common = state.cand[x] & state.cand[y];
          for (const i of PEERS[pivot]) if (i !== x && i !== y && sees(i, x) && sees(i, y)) addElim(out, state, i, common);
        }
      }
    }
  }

  // ---- 6단계: 단순 색칠 ----
  function simpleColoring(state, out) {
    for (let d = 1; d <= 9; d += 1) {
      const bit = 1 << d;
      const links = new Map();
      for (const unit of UNITS) {
        const cells = unit.filter((i) => state.cand[i] & bit);
        if (cells.length !== 2) continue;
        const [p, q] = cells;
        if (!links.has(p)) links.set(p, []);
        if (!links.has(q)) links.set(q, []);
        links.get(p).push(q);
        links.get(q).push(p);
      }
      const color = new Map();
      for (const start of links.keys()) {
        if (color.has(start)) continue;
        const groups = [[], []];
        const stack = [start];
        color.set(start, 0);
        while (stack.length) {
          const cell = stack.pop();
          groups[color.get(cell)].push(cell);
          for (const next of links.get(cell)) {
            if (!color.has(next)) { color.set(next, 1 - color.get(cell)); stack.push(next); }
          }
        }
        if (groups[0].length + groups[1].length < 4) continue;
        const inGroup = new Set([...groups[0], ...groups[1]]);
        for (const g of [0, 1]) {
          if (groups[g].some((a, k) => groups[g].some((b, j) => j > k && sees(a, b)))) {
            for (const cell of groups[g]) addElim(out, state, cell, bit);
          }
        }
        for (let i = 0; i < 81; i += 1) {
          if (!(state.cand[i] & bit) || inGroup.has(i)) continue;
          if (groups[0].some((a) => sees(a, i)) && groups[1].some((b) => sees(b, i))) addElim(out, state, i, bit);
        }
      }
    }
  }

  // ---- 6단계: XY-체인 ----
  function xyChain(state, out) {
    const bivalue = bivalueCells(state);
    if (bivalue.length < 3) return;
    const MAX = 8;
    const used = new Uint8Array(81);
    for (const start of bivalue) {
      for (const startDigit of digitsOf(state.cand[start])) {
        // start 가 startDigit 이 아니면, 체인을 따라 끝 칸이 startDigit 이 된다.
        const firstOut = digitsOf(state.cand[start] & ~(1 << startDigit))[0];
        used.fill(0);
        used[start] = 1;
        const walk = (cell, carried, length) => {
          if (length >= MAX) return;
          for (const next of bivalue) {
            if (used[next] || !sees(cell, next) || !(state.cand[next] & (1 << carried))) continue;
            const outDigit = digitsOf(state.cand[next] & ~(1 << carried))[0];
            used[next] = 1;
            if (outDigit === startDigit && length + 1 >= 3) {
              for (let i = 0; i < 81; i += 1) {
                if (!used[i] && sees(i, start) && sees(i, next)) addElim(out, state, i, 1 << startDigit);
              }
            }
            walk(next, outDigit, length + 1);
            used[next] = 0;
          }
        };
        walk(start, firstOut, 1);
      }
    }
  }

  // ---- 7단계: 강제 체인(가정 → 싱글·교차 소거 전파 → 모순이면 후보 제거) ----
  function propagateBasic(state) {
    for (let guard = 0; guard < 100; guard += 1) {
      if (hasContradiction(state)) return false;
      if (isSolved(state)) return true;
      let progressed = false;
      for (const run of [hiddenSingle, nakedSingle, lockedCandidates]) {
        const out = newFindings();
        run(state, out);
        if (hasFindings(out)) { applyFindings(state, out); progressed = true; break; }
      }
      if (!progressed) return true;
    }
    return !hasContradiction(state);
  }
  function forcingChain(state, out) {
    for (let i = 0; i < 81; i += 1) {
      if (state.values[i]) continue;
      for (const d of digitsOf(state.cand[i])) {
        const trial = cloneState(state);
        place(trial, i, d);
        if (!propagateBasic(trial)) addElim(out, state, i, 1 << d);
      }
    }
  }

  const TECHNIQUES = [
    { id: "hiddenSingle", level: 1, label: "히든 싱글", run: hiddenSingle },
    { id: "nakedSingle", level: 2, label: "네이키드 싱글", run: nakedSingle },
    { id: "lockedCandidates", level: 3, label: "교차 소거", run: lockedCandidates },
    { id: "subsets", level: 4, label: "페어·트리플", run: subsets },
    { id: "xWing", level: 5, label: "X-윙", run: (s, o) => fish(s, o, 2) },
    { id: "xyWing", level: 5, label: "XY-윙", run: xyWing },
    { id: "xyzWing", level: 5, label: "XYZ-윙", run: xyzWing },
    { id: "swordfish", level: 5, label: "스워드피시", run: (s, o) => fish(s, o, 3) },
    { id: "simpleColoring", level: 6, label: "단순 색칠", run: simpleColoring },
    { id: "xyChain", level: 6, label: "XY-체인", run: xyChain },
    { id: "jellyfish", level: 6, label: "젤리피시", run: (s, o) => fish(s, o, 4) },
    { id: "forcingChain", level: 7, label: "강제 체인", run: forcingChain }
  ];

  // 지금 바로 둘 수 있는 싱글(히든+네이키드) 칸 수. 적을수록 막히는 구간이다.
  function singlesWidth(state) {
    const cells = new Set();
    for (let i = 0; i < 81; i += 1) if (!state.values[i] && popcount(state.cand[i]) === 1) cells.add(i);
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d += 1) {
        const bit = 1 << d;
        let at = -1;
        let count = 0;
        for (const i of unit) {
          if (state.values[i] === d) { count = -1; break; }
          if (state.cand[i] & bit) { at = i; count += 1; }
        }
        if (count === 1) cells.add(at);
      }
    }
    return cells.size;
  }

  // 단계별 가중치. 어려운 기법 한 번이 쉬운 기법 여러 번보다 크게 반영된다.
  const LEVEL_WEIGHT = [0, 1, 2, 8, 14, 28, 45, 80];

  function gradePuzzle(puzzle, options = {}) {
    const maxLevel = Number(options.maxLevel) || 7;
    const state = createState(puzzle);
    const result = {
      solved: false, level: 0, steps: 0, used: {}, levelSteps: [0, 0, 0, 0, 0, 0, 0, 0],
      topSteps: 0, stuckSteps: 0, widthSum: 0, widthSamples: 0, avgWidth: 0, score: 0, values: null
    };
    if (!state || hasContradiction(state)) return result;
    const techniques = TECHNIQUES.filter((t) => t.level <= maxLevel);
    for (let guard = 0; guard < 2000 && !isSolved(state); guard += 1) {
      const width = singlesWidth(state);
      result.widthSum += width;
      result.widthSamples += 1;
      if (width === 0) result.stuckSteps += 1;
      let progressed = false;
      for (const technique of techniques) {
        const out = newFindings();
        technique.run(state, out);
        if (!hasFindings(out)) continue;
        applyFindings(state, out);
        progressed = true;
        result.steps += 1;
        result.level = Math.max(result.level, technique.level);
        result.levelSteps[technique.level] += 1;
        result.used[technique.id] = (result.used[technique.id] || 0) + 1;
        break;
      }
      if (!progressed || hasContradiction(state)) break;
    }
    result.solved = isSolved(state) && !hasContradiction(state);
    result.values = Array.from(state.values);
    result.topSteps = result.levelSteps[result.level] || 0;
    result.avgWidth = result.widthSamples ? result.widthSum / result.widthSamples : 0;
    // 종합 점수: 기법 가중합 + 싱글이 하나도 없어 막힌 횟수 + 좁은 병목 보정.
    let score = 0;
    for (let lv = 1; lv <= 7; lv += 1) score += LEVEL_WEIGHT[lv] * result.levelSteps[lv];
    score += 6 * result.stuckSteps;
    score += Math.round(40 / Math.max(1, result.avgWidth));
    result.score = score;
    return result;
  }

  const api = Object.freeze({ LEVEL_WEIGHT, TECHNIQUES: TECHNIQUES.map(({ id, level, label }) => ({ id, level, label })), gradePuzzle });
  root.SudokuLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
