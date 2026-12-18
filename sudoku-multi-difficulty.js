// 멀티플레이 대기실: 방장이 참가자마다 난이도를 따로 정한다 (실력 차이 맞추기).
// 서버 sudoku_set_player_difficulty_v1 이 방장인지, 대기 중인지 확인하고 그 사람 퍼즐을 바꾼다.
(function () {
  "use strict";
  const box = document.getElementById("hostDiffBox"), list = document.getElementById("hostDiffList");
  if (!box || !list || typeof DIFFICULTIES === "undefined") return;
  const SESSION_KEY = "sudoku-online-session-v1";
  const db = window.supabase.createClient("https://nkeeayhodmauifevmaga.supabase.co", "sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW", { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const nameOf = key => (DIFFICULTIES.find(d => d[0] === key) || [key, key])[1];
  const msg = (t, bad) => { const m = document.getElementById("lobbyMessage"); if (m) { m.textContent = t; m.classList.toggle("error", !!bad); } };
  const session = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } };
  let busy = false, shown = "";
  function render(snap, s) {
    const room = snap?.room, players = snap?.players || [];
    const host = room && room.status === "waiting" && room.host_player_id === s.playerId;
    box.classList.toggle("hidden", !host);
    if (!host) { shown = ""; return; }
    const sig = players.map(p => p.player_id + ":" + p.difficulty).join(",");
    if (sig === shown || busy) return;
    shown = sig; list.innerHTML = "";
    players.forEach(p => {
      const row = document.createElement("label"); row.className = "field";
      const span = document.createElement("span"); span.textContent = p.nickname + (p.player_id === room.host_player_id ? " (방장)" : "");
      const sel = document.createElement("select");
      DIFFICULTIES.forEach(([key, label]) => { const o = document.createElement("option"); o.value = key; o.textContent = label; sel.appendChild(o); });
      sel.value = p.difficulty;
      sel.addEventListener("change", () => change(p, sel));
      row.append(span, sel); list.appendChild(row);
    });
  }
  async function change(p, sel) {
    const s = session(); if (!s?.roomCode) return msg("방 정보를 찾지 못했어요. 다시 들어와 주세요.", true);
    const key = sel.value; busy = true; sel.disabled = true; msg(`${p.nickname} 님 퍼즐을 바꾸는 중…`);
    try {
      const g = createGame(key);
      const { data, error } = await db.rpc("sudoku_set_player_difficulty_v1", { p_room_code: s.roomCode, p_player_id: s.playerId, p_session_token: s.token, p_target: p.player_id, p_difficulty: key, p_puzzle: g.puzzle, p_solution: g.solution });
      if (error) throw error;
      msg(`${p.nickname} 님 난이도를 '${nameOf(key)}'(으)로 정했어요.`);
      busy = false; shown = ""; render(data, s);
      if (p.player_id === s.playerId) { const l = document.getElementById("lobbyDifficulty"); if (l) l.textContent = nameOf(key); }
    } catch (e) { msg(String(e?.message || "난이도를 바꾸지 못했어요."), true); sel.value = p.difficulty; }
    finally { busy = false; sel.disabled = false; }
  }
  async function poll() {
    const lobby = document.getElementById("lobbyScreen");
    if (lobby && !lobby.hidden && !busy) {
      const s = session();
      if (s?.roomCode) {
        const { data } = await db.rpc("sudoku_room_state_v1", { p_room_code: s.roomCode, p_player_id: s.playerId, p_session_token: s.token });
        if (data) render(data, s);
      }
    } else if (lobby?.hidden) shown = "";
    setTimeout(poll, 2000);
  }
  poll();
})();
