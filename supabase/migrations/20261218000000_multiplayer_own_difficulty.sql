-- 멀티플레이: 실력이 다른 두 사람을 위해 참가자마다 자기 난이도(자기 퍼즐)를 고를 수 있게 한다.
-- 값이 없으면 지금처럼 방 퍼즐을 같이 푼다. 먼저 자기 퍼즐을 다 푼 사람이 이긴다.
alter table public.sudoku_room_players
  add column if not exists difficulty text,
  add column if not exists puzzle smallint[],
  add column if not exists solution smallint[];

-- 대기실에서 내 난이도 바꾸기
create or replace function public.sudoku_set_my_difficulty_v1(p_room_code text, p_player_id uuid, p_session_token text, p_difficulty text, p_puzzle smallint[], p_solution smallint[])
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_code text := upper(trim(p_room_code));
  v_room public.sudoku_rooms;
begin
  perform private.sudoku_rate_limit('set_difficulty', 40, 600);
  if not private.sudoku_valid_token(v_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  select * into v_room from public.sudoku_rooms where room_code = v_code for update;
  if not found or v_room.status <> 'waiting' then
    raise exception '대기 중일 때만 난이도를 바꿀 수 있습니다.';
  end if;
  perform private.sudoku_validate_puzzle(p_difficulty, p_puzzle, p_solution);
  update public.sudoku_room_players
  set difficulty = p_difficulty, puzzle = p_puzzle, solution = p_solution, values = p_puzzle,
      progress = 0, mistakes = 0, wrong_attempts = '{}'::jsonb
  where room_code = v_code and player_id = p_player_id;
  return private.sudoku_snapshot(v_code, p_player_id);
end;
$$;
revoke all on function public.sudoku_set_my_difficulty_v1(text, uuid, text, text, smallint[], smallint[]) from public;
grant execute on function public.sudoku_set_my_difficulty_v1(text, uuid, text, text, smallint[], smallint[]) to anon, authenticated;

-- 스냅샷: room.puzzle/difficulty 는 "내" 퍼즐·난이도, 참가자 목록에 각자 난이도와 빈칸 수
create or replace function private.sudoku_snapshot(p_room_code text, p_player_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'room', jsonb_build_object(
      'room_code', r.room_code, 'mode', r.mode,
      'difficulty', coalesce(mine.difficulty, r.difficulty), 'room_difficulty', r.difficulty, 'status', r.status,
      'puzzle', to_jsonb(coalesce(mine.puzzle, r.puzzle)), 'board', to_jsonb(coalesce(mine.puzzle, r.board)), 'mistakes', r.mistakes,
      'host_player_id', r.host_player_id, 'started_at', r.started_at, 'finished_at', r.finished_at,
      'created_at', r.created_at
    ),
    'me', (
      select jsonb_build_object(
        'player_id', me.player_id, 'nickname', me.nickname, 'values', to_jsonb(me.values),
        'mistakes', me.mistakes, 'progress', me.progress, 'score', me.score, 'finished_at', me.finished_at,
        'difficulty', coalesce(me.difficulty, r.difficulty)
      )
      from public.sudoku_room_players me
      where me.player_id = p_player_id and me.room_code = r.room_code
    ),
    'players', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'player_id', p.player_id, 'nickname', p.nickname, 'mistakes', p.mistakes,
          'progress', p.progress, 'score', p.score, 'finished_at', p.finished_at,
          'difficulty', coalesce(p.difficulty, r.difficulty),
          'holes', (select count(*) from unnest(coalesce(p.puzzle, r.puzzle)) x where x = 0)
        )
        order by p.score desc, p.finished_at asc nulls last, p.joined_at asc
      )
      from public.sudoku_room_players p
      where p.room_code = r.room_code
    ), '[]'::jsonb)
  )
  from public.sudoku_rooms r
  left join public.sudoku_room_players mine on mine.room_code = r.room_code and mine.player_id = p_player_id
  where r.room_code = upper(trim(p_room_code));
$$;

-- 숫자 놓기: 내 퍼즐이 있으면 그걸로 검사·점수
create or replace function public.sudoku_place_number_v1(p_room_code text, p_player_id uuid, p_session_token text, p_cell integer, p_value smallint)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_code text := upper(trim(p_room_code));
  v_room public.sudoku_rooms;
  v_player public.sudoku_room_players;
  v_puzzle smallint[];
  v_solution smallint[];
  v_difficulty text;
  v_values smallint[];
  v_mistakes smallint;
  v_progress smallint;
  v_seconds integer;
  v_score integer;
  v_multiplier numeric;
  v_wrong_attempts jsonb;
  v_attempt_key text;
  v_accepted boolean := false;
  v_mistake_added boolean := false;
begin
  perform private.sudoku_rate_limit('place_number', 240, 600);
  if p_cell is null or p_value is null or p_cell not between 0 and 80 or p_value not between 0 and 9 then
    raise exception '입력값이 올바르지 않습니다.';
  end if;
  if not private.sudoku_valid_token(v_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  select * into v_room from public.sudoku_rooms where room_code = v_code for update;
  if not found or v_room.status <> 'playing' then
    raise exception '진행 중인 게임이 아닙니다.';
  end if;
  select * into v_player from public.sudoku_room_players where room_code = v_code and player_id = p_player_id for update;
  if not found then
    raise exception '참가자를 찾을 수 없습니다.';
  end if;
  v_puzzle := coalesce(v_player.puzzle, v_room.puzzle);
  v_solution := coalesce(v_player.solution, v_room.solution);
  v_difficulty := coalesce(v_player.difficulty, v_room.difficulty);
  if v_puzzle[p_cell + 1] <> 0 then
    raise exception '주어진 숫자는 변경할 수 없습니다.';
  end if;
  if v_player.finished_at is not null then
    raise exception '이미 종료된 플레이입니다.';
  end if;

  v_values := v_player.values;
  v_mistakes := v_player.mistakes;
  v_wrong_attempts := coalesce(v_player.wrong_attempts, '{}'::jsonb);

  if p_value = 0 then
    v_values[p_cell + 1] := 0;
    v_accepted := true;
  elsif p_value = v_solution[p_cell + 1] then
    v_values[p_cell + 1] := p_value;
    v_accepted := true;
  else
    v_attempt_key := p_cell::text || ':' || p_value::text;
    if not (v_wrong_attempts ? v_attempt_key) then
      v_wrong_attempts := v_wrong_attempts || jsonb_build_object(v_attempt_key, true);
      v_mistakes := least(3, v_mistakes + 1);
      v_mistake_added := true;
    end if;
  end if;

  select count(*)::smallint into v_progress
  from generate_series(1, 81) s
  where v_puzzle[s] = 0 and v_values[s] = v_solution[s];

  update public.sudoku_room_players
  set values = v_values, mistakes = v_mistakes, progress = v_progress, wrong_attempts = v_wrong_attempts
  where room_code = v_code and player_id = p_player_id;

  if v_mistakes >= 3 then
    update public.sudoku_room_players set finished_at = coalesce(finished_at, now())
    where room_code = v_code and player_id = p_player_id;
    if not exists (select 1 from public.sudoku_room_players where room_code = v_code and finished_at is null) then
      update public.sudoku_rooms set status = 'finished', finished_at = coalesce(finished_at, now()) where room_code = v_code;
    end if;
  elsif v_values = v_solution then
    v_seconds := greatest(0, extract(epoch from (now() - v_room.started_at))::integer);
    v_multiplier := case v_difficulty
      when 'veryEasy' then 1 when 'easy' then 1.15 when 'medium' then 1.35 when 'hard' then 1.65
      when 'expert' then 2 when 'master' then 2.4 else 4 end;
    v_score := greatest(100, round(1000 * v_multiplier - least(650, v_seconds * 0.55) - v_mistakes * 130));

    update public.sudoku_room_players set finished_at = now(), score = v_score, progress = v_progress
    where room_code = v_code and player_id = p_player_id;
    update public.sudoku_rooms set status = 'finished', finished_at = now() where room_code = v_code;

    insert into public.sudoku_rankings (player_id, nickname, mode, difficulty, score, seconds, mistakes)
    values (p_player_id, v_player.nickname, 'competition', v_difficulty, v_score, v_seconds, v_mistakes);
  end if;

  return private.sudoku_snapshot(v_code, p_player_id)
    || jsonb_build_object('move_result', jsonb_build_object(
      'cell', p_cell, 'value', p_value, 'accepted', v_accepted, 'mistake_added', v_mistake_added,
      'duplicate_wrong', (not v_accepted and not v_mistake_added)
    ));
end;
$$;

-- (변경) 방장만 참가자별 난이도를 정한다: 위의 sudoku_set_my_difficulty_v1 대신
drop function if exists public.sudoku_set_my_difficulty_v1(text, uuid, text, text, smallint[], smallint[]);
create or replace function public.sudoku_set_player_difficulty_v1(p_room_code text, p_player_id uuid, p_session_token text, p_target uuid, p_difficulty text, p_puzzle smallint[], p_solution smallint[])
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_code text := upper(trim(p_room_code));
  v_room public.sudoku_rooms;
begin
  perform private.sudoku_rate_limit('set_difficulty', 60, 600);
  if not private.sudoku_valid_token(v_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  select * into v_room from public.sudoku_rooms where room_code = v_code for update;
  if not found or v_room.status <> 'waiting' then
    raise exception '대기 중일 때만 난이도를 바꿀 수 있습니다.';
  end if;
  if v_room.host_player_id <> p_player_id then
    raise exception '방장만 난이도를 정할 수 있습니다.';
  end if;
  if not exists (select 1 from public.sudoku_room_players where room_code = v_code and player_id = p_target) then
    raise exception '참가자를 찾을 수 없습니다.';
  end if;
  perform private.sudoku_validate_puzzle(p_difficulty, p_puzzle, p_solution);
  update public.sudoku_room_players
  set difficulty = p_difficulty, puzzle = p_puzzle, solution = p_solution, values = p_puzzle,
      progress = 0, mistakes = 0, wrong_attempts = '{}'::jsonb
  where room_code = v_code and player_id = p_target;
  return private.sudoku_snapshot(v_code, p_player_id);
end;
$$;
revoke all on function public.sudoku_set_player_difficulty_v1(text, uuid, text, uuid, text, smallint[], smallint[]) from public;
grant execute on function public.sudoku_set_player_difficulty_v1(text, uuid, text, uuid, text, smallint[], smallint[]) to anon, authenticated;
