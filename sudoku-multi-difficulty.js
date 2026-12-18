// 멀티플레이 대기실: 실력 차이가 나는 두 사람이 각자 난이도를 따로 고른다.
// 서버 sudoku_set_my_difficulty_v1 이 내 퍼즐을 검사해서 저장한다. 시작 전(대기 중)에만 바꿀 수 있다.
(function () {
  "use strict";
  const sel = document.getElementById("myDifficulty");
  if (!sel || typeof DIFFICULTIES === "undefined") return;
  const SESSION_KEY = "sudoku-online-session-v1";
  const db = window.supabase.createClient("https://nkeeayhodmauifevmaga.supabase.co", "sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW", { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  DIFFICULTIES.forEach(([key, label]) => { const o = document.createElement("option"); o.value = key; o.textContent = label; sel.appendChild(o); });
  const nameOf = key => (DIFFICULTIES.find(d => d[0] === key) || [key, key])[1];
  const msg = (t, bad) => { const m = document.getElementById("lobbyMessage"); if (m) { m.textContent = t; m.classList.toggle("error", !!bad); } };
  let busy = false;
  // 대기실이 다시 그려질 때 선택 칸을 지금 내 난이도에 맞춘다
  const label = document.getElementById("lobbyDifficulty");
  if (label) new MutationObserver(() => {
    if (busy) return;
    const hit = DIFFICULTIES.find(d => d[1] === label.textContent.trim());
    if (hit && sel.value !== hit[0]) sel.value = hit[0];
  }).observe(label, { childList: true, characterData: true, subtree: true });
  sel.addEventListener("change", async () => {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { s = null; }
    if (!s?.roomCode) return msg("방 정보를 찾지 못했어요. 다시 들어와 주세요.", true);
    const key = sel.value;
    busy = true; sel.disabled = true; msg("내 퍼즐을 바꾸는 중…");
    try {
      const g = createGame(key);
      const { error } = await db.rpc("sudoku_set_my_difficulty_v1", { p_room_code: s.roomCode, p_player_id: s.playerId, p_session_token: s.token, p_difficulty: key, p_puzzle: g.puzzle, p_solution: g.solution });
      if (error) throw error;
      if (label) label.textContent = nameOf(key);
      msg(`내 난이도를 '${nameOf(key)}'(으)로 바꿨어요.`);
    } catch (e) {
      msg(String(e?.message || "난이도를 바꾸지 못했어요."), true);
    } finally { busy = false; sel.disabled = false; }
  });
})();
