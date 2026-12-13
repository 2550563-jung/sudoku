-- 스도쿠 백엔드 전체 스키마 (공유 프로젝트로 이전, 2026-12-13)
-- 이전 프로젝트(wxaufxqcanqsksntllsw)의 실제 스키마를 읽어 옮겼다. 이 파일 하나로
-- 빈 프로젝트에 스도쿠 백엔드를 처음부터 만들 수 있다. (이전 마이그레이션들은 기록용)
--
-- 이전 프로젝트와 달라진 점
-- 1. 요청 제한: 예전에는 authenticator 역할의 pgrst.db_pre_request 전역 훅으로 걸었다.
--    공유 프로젝트에서 그렇게 하면 다른 앱의 모든 요청에도 영향을 주므로, 각 스도쿠
--    RPC 안에서 private.sudoku_rate_limit() 를 호출하도록 바꿨다.
-- 2. 랭킹은 항상 등록된다(경쟁 모드도 rank_opt_in 과 관계없이 등록).
-- 3. 경쟁 모드 극한 점수 배율을 클라이언트·싱글과 같은 4로 맞췄다(이전 서버는 3).
-- 4. 관리자 권한은 비밀번호 Edge Function 대신 sudoku_admins 허용 목록으로 확인한다.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ===== 테이블 =====
create table if not exists public.sudoku_rooms (
  room_code text not null,
  mode text not null,
  difficulty text not null,
  status text default 'waiting'::text not null,
  puzzle smallint[] not null,
  solution smallint[] not null,
  board smallint[] not null,
  host_player_id uuid not null,
  mistakes smallint default 0 not null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz default now() not null,
  expires_at timestamptz default (now() + '06:00:00'::interval) not null,
  constraint sudoku_rooms_pkey primary key (room_code),
  constraint sudoku_rooms_board_check check (cardinality(board) = 81),
  constraint sudoku_rooms_difficulty_check check (difficulty = any (array['veryEasy','easy','medium','hard','expert','master','extreme'])),
  constraint sudoku_rooms_mistakes_check check (mistakes between 0 and 3),
  constraint sudoku_rooms_mode_check check (mode = 'competition'),
  constraint sudoku_rooms_puzzle_check check (cardinality(puzzle) = 81),
  constraint sudoku_rooms_room_code_check check (room_code ~ '^[A-F0-9]{8}$'),
  constraint sudoku_rooms_solution_check check (cardinality(solution) = 81),
  constraint sudoku_rooms_status_check check (status = any (array['waiting','playing','finished']))
);

create table if not exists public.sudoku_room_players (
  player_id uuid default gen_random_uuid() not null,
  room_code text not null,
  nickname text not null,
  token_hash text not null,
  "values" smallint[] not null,
  mistakes smallint default 0 not null,
  progress smallint default 0 not null,
  score integer default 0 not null,
  joined_at timestamptz default now() not null,
  finished_at timestamptz,
  left_at timestamptz,
  rank_opt_in boolean default true not null,
  wrong_attempts jsonb default '{}'::jsonb not null,
  constraint sudoku_room_players_pkey primary key (player_id),
  constraint sudoku_room_players_room_code_nickname_key unique (room_code, nickname),
  constraint sudoku_room_players_room_code_fkey foreign key (room_code) references public.sudoku_rooms(room_code) on delete cascade,
  constraint sudoku_room_players_mistakes_check check (mistakes between 0 and 3),
  constraint sudoku_room_players_nickname_check check (char_length(nickname) between 2 and 16),
  constraint sudoku_room_players_progress_check check (progress between 0 and 81),
  constraint sudoku_room_players_score_check check (score >= 0),
  constraint sudoku_room_players_values_check check (cardinality("values") = 81)
);
create index if not exists sudoku_room_players_room_code_idx on public.sudoku_room_players (room_code);

create table if not exists public.sudoku_rankings (
  id bigint generated always as identity,
  player_id uuid not null,
  nickname text not null,
  mode text not null,
  difficulty text not null,
  score integer not null,
  seconds integer not null,
  mistakes smallint not null,
  created_at timestamptz default now() not null,
  constraint sudoku_rankings_pkey primary key (id),
  constraint sudoku_rankings_difficulty_check check (difficulty = any (array['veryEasy','easy','medium','hard','expert','master','extreme'])),
  constraint sudoku_rankings_mistakes_check check (mistakes between 0 and 3),
  constraint sudoku_rankings_mode_check check (mode = any (array['single','competition'])),
  constraint sudoku_rankings_nickname_check check (char_length(nickname) between 2 and 64),
  constraint sudoku_rankings_score_check check (score > 0),
  constraint sudoku_rankings_seconds_check check (seconds >= 0)
);
create index if not exists sudoku_rankings_board_idx on public.sudoku_rankings (mode, difficulty, score desc, seconds, created_at);
create index if not exists sudoku_rankings_nickname_score_idx on public.sudoku_rankings (nickname, score desc);

create table if not exists public.sudoku_account_profiles (
  user_id uuid not null,
  profile jsonb default '{}'::jsonb not null,
  progression jsonb default '{}'::jsonb not null,
  difficulty_stats jsonb default '{}'::jsonb not null,
  updated_at timestamptz default now() not null,
  constraint sudoku_account_profiles_pkey primary key (user_id),
  constraint sudoku_account_profiles_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table if not exists public.sudoku_admins (
  user_id uuid not null,
  note text,
  created_at timestamptz default now() not null,
  constraint sudoku_admins_pkey primary key (user_id),
  constraint sudoku_admins_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table if not exists private.sudoku_rate_limits (
  scope text not null,
  client_hash text not null,
  window_started_at timestamptz not null,
  request_count integer default 1 not null,
  expires_at timestamptz not null,
  constraint sudoku_rate_limits_pkey primary key (scope, client_hash, window_started_at),
  constraint sudoku_rate_limits_request_count_check check (request_count > 0)
);
create index if not exists sudoku_rate_limits_expires_at_idx on private.sudoku_rate_limits (expires_at);

create table if not exists private.sudoku_single_runs (
  run_id uuid default gen_random_uuid() not null,
  token_hash text not null,
  nickname text not null,
  difficulty text not null,
  puzzle smallint[] not null,
  solution smallint[] not null,
  started_at timestamptz default clock_timestamp() not null,
  expires_at timestamptz default (clock_timestamp() + '06:00:00'::interval) not null,
  submitted_at timestamptz,
  score integer,
  elapsed_seconds integer,
  constraint sudoku_single_runs_pkey primary key (run_id),
  constraint sudoku_single_runs_difficulty_check check (difficulty = any (array['veryEasy','easy','medium','hard','expert','master','extreme'])),
  constraint sudoku_single_runs_nickname_check check (char_length(nickname) between 2 and 16),
  constraint sudoku_single_runs_puzzle_check check (cardinality(puzzle) = 81),
  constraint sudoku_single_runs_solution_check check (cardinality(solution) = 81)
);
create index if not exists sudoku_single_runs_expires_at_idx on private.sudoku_single_runs (expires_at) where submitted_at is null;

-- ===== 행 수준 보안 =====
alter table public.sudoku_rooms enable row level security;
alter table public.sudoku_room_players enable row level security;
alter table public.sudoku_rankings enable row level security;
alter table public.sudoku_account_profiles enable row level security;
alter table public.sudoku_admins enable row level security;

revoke all on public.sudoku_rooms, public.sudoku_room_players, public.sudoku_rankings, public.sudoku_admins from anon, authenticated;
revoke all on public.sudoku_account_profiles from anon;
grant select, insert, update on public.sudoku_account_profiles to authenticated;

drop policy if exists "sudoku account profiles select own" on public.sudoku_account_profiles;
drop policy if exists "sudoku account profiles insert own" on public.sudoku_account_profiles;
drop policy if exists "sudoku account profiles update own" on public.sudoku_account_profiles;
create policy "sudoku account profiles select own" on public.sudoku_account_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "sudoku account profiles insert own" on public.sudoku_account_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "sudoku account profiles update own" on public.sudoku_account_profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ===== 내부 함수 =====
create or replace function private.sudoku_rate_limit(p_scope text, p_limit integer, p_window_seconds integer)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_headers_text text := current_setting('request.headers', true);
  v_headers jsonb := case when coalesce(v_headers_text, '') ~ '^\s*\{' then v_headers_text::jsonb else '{}'::jsonb end;
  v_ip text;
  v_client_hash text;
  v_window_start timestamptz;
  v_count integer;
begin
  v_ip := coalesce(nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), ''), 'unknown');
  v_client_hash := encode(extensions.digest(v_ip, 'sha256'), 'hex');
  v_window_start := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds);

  delete from private.sudoku_rate_limits
  where scope = p_scope and client_hash = v_client_hash and expires_at <= clock_timestamp();

  insert into private.sudoku_rate_limits (scope, client_hash, window_started_at, request_count, expires_at)
  values (p_scope, v_client_hash, v_window_start, 1, v_window_start + make_interval(secs => p_window_seconds))
  on conflict (scope, client_hash, window_started_at)
  do update set request_count = private.sudoku_rate_limits.request_count + 1
  returning request_count into v_count;

  if v_count > p_limit then
    raise sqlstate 'PGRST' using
      message = jsonb_build_object(
        'code', 'SUDOKU_RATE_LIMIT',
        'message', '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
        'details', format('%s초 단위 요청 한도를 초과했습니다.', p_window_seconds),
        'hint', '잠시 기다린 뒤 다시 시도해 주세요.'
      )::text,
      detail = jsonb_build_object(
        'status', 429,
        'status_text', 'Too Many Requests',
        'headers', jsonb_build_object('Retry-After', greatest(1,
          ceil(extract(epoch from (v_window_start + make_interval(secs => p_window_seconds) - clock_timestamp()))))::integer)
      )::text;
  end if;
end;
$function$;

create or replace function private.sudoku_candidate_is_valid(p_board smallint[], p_cell integer, p_value smallint)
returns boolean
language plpgsql
immutable strict
set search_path to ''
as $function$
declare
  v_index integer;
  v_row_start integer;
  v_column integer;
  v_box_start integer;
  v_box_row integer;
  v_box_column integer;
begin
  if p_cell not between 1 and 81 or p_value not between 1 and 9 then
    return false;
  end if;
  v_row_start := ((p_cell - 1) / 9) * 9 + 1;
  for v_index in v_row_start..v_row_start + 8 loop
    if v_index <> p_cell and p_board[v_index] = p_value then
      return false;
    end if;
  end loop;
  v_column := (p_cell - 1) % 9 + 1;
  for v_index in 0..8 loop
    if v_column + v_index * 9 <> p_cell and p_board[v_column + v_index * 9] = p_value then
      return false;
    end if;
  end loop;
  v_box_start := ((p_cell - 1) / 27) * 27 + (((p_cell - 1) % 9) / 3) * 3 + 1;
  for v_box_row in 0..2 loop
    for v_box_column in 0..2 loop
      v_index := v_box_start + v_box_row * 9 + v_box_column;
      if v_index <> p_cell and p_board[v_index] = p_value then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$function$;

create or replace function private.sudoku_count_solutions(p_board smallint[], p_limit integer default 2)
returns integer
language plpgsql
immutable strict
set search_path to ''
as $function$
declare
  v_cell integer;
  v_best_cell integer := 0;
  v_best_mask integer := 0;
  v_best_candidate_count integer := 10;
  v_row_start integer;
  v_column integer;
  v_box_start integer;
  v_index integer;
  v_box_row integer;
  v_box_column integer;
  v_used integer;
  v_mask integer;
  v_mask_copy integer;
  v_candidate_count integer;
  v_candidate integer;
  v_next smallint[];
  v_solution_count integer := 0;
begin
  if p_limit <= 0 or array_ndims(p_board) <> 1 or array_lower(p_board, 1) <> 1 or array_upper(p_board, 1) <> 81 then
    return 0;
  end if;
  for v_cell in 1..81 loop
    if p_board[v_cell] is null or p_board[v_cell] not between 0 and 9 then
      return 0;
    end if;
    if p_board[v_cell] <> 0 then
      continue;
    end if;
    v_used := 0;
    v_row_start := ((v_cell - 1) / 9) * 9 + 1;
    for v_index in v_row_start..v_row_start + 8 loop
      if p_board[v_index] > 0 then
        v_used := v_used | (1 << p_board[v_index]::integer);
      end if;
    end loop;
    v_column := (v_cell - 1) % 9 + 1;
    for v_index in 0..8 loop
      if p_board[v_column + v_index * 9] > 0 then
        v_used := v_used | (1 << p_board[v_column + v_index * 9]::integer);
      end if;
    end loop;
    v_box_start := ((v_cell - 1) / 27) * 27 + (((v_cell - 1) % 9) / 3) * 3 + 1;
    for v_box_row in 0..2 loop
      for v_box_column in 0..2 loop
        v_index := v_box_start + v_box_row * 9 + v_box_column;
        if p_board[v_index] > 0 then
          v_used := v_used | (1 << p_board[v_index]::integer);
        end if;
      end loop;
    end loop;
    v_mask := 1022 & ~v_used;
    if v_mask = 0 then
      return 0;
    end if;
    v_candidate_count := 0;
    v_mask_copy := v_mask;
    while v_mask_copy > 0 loop
      v_candidate_count := v_candidate_count + (v_mask_copy & 1);
      v_mask_copy := v_mask_copy >> 1;
    end loop;
    if v_candidate_count < v_best_candidate_count then
      v_best_cell := v_cell;
      v_best_mask := v_mask;
      v_best_candidate_count := v_candidate_count;
      if v_candidate_count = 1 then
        exit;
      end if;
    end if;
  end loop;
  if v_best_cell = 0 then
    return 1;
  end if;
  for v_candidate in 1..9 loop
    if (v_best_mask & (1 << v_candidate)) <> 0 then
      v_next := p_board;
      v_next[v_best_cell] := v_candidate::smallint;
      v_solution_count := v_solution_count + private.sudoku_count_solutions(v_next, p_limit - v_solution_count);
      if v_solution_count >= p_limit then
        return v_solution_count;
      end if;
    end if;
  end loop;
  return v_solution_count;
end;
$function$;

create or replace function private.sudoku_snapshot(p_room_code text, p_player_id uuid)
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'room', jsonb_build_object(
      'room_code', r.room_code, 'mode', r.mode, 'difficulty', r.difficulty, 'status', r.status,
      'puzzle', to_jsonb(r.puzzle), 'board', to_jsonb(r.board), 'mistakes', r.mistakes,
      'host_player_id', r.host_player_id, 'started_at', r.started_at, 'finished_at', r.finished_at,
      'created_at', r.created_at
    ),
    'me', (
      select jsonb_build_object(
        'player_id', me.player_id, 'nickname', me.nickname, 'values', to_jsonb(me.values),
        'mistakes', me.mistakes, 'progress', me.progress, 'score', me.score, 'finished_at', me.finished_at
      )
      from public.sudoku_room_players me
      where me.player_id = p_player_id and me.room_code = r.room_code
    ),
    'players', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'player_id', p.player_id, 'nickname', p.nickname, 'mistakes', p.mistakes,
          'progress', p.progress, 'score', p.score, 'finished_at', p.finished_at
        )
        order by p.score desc, p.finished_at asc nulls last, p.joined_at asc
      )
      from public.sudoku_room_players p
      where p.room_code = r.room_code
    ), '[]'::jsonb)
  )
  from public.sudoku_rooms r
  where r.room_code = upper(trim(p_room_code));
$function$;

create or replace function private.sudoku_valid_token(p_room_code text, p_player_id uuid, p_token text)
returns boolean
language sql
stable security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.sudoku_room_players p
    where p.room_code = upper(trim(p_room_code))
      and p.player_id = p_player_id
      and p.left_at is null
      and p.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  );
$function$;

create or replace function private.sudoku_validate_puzzle(p_difficulty text, p_puzzle smallint[], p_solution smallint[])
returns void
language plpgsql
stable
set search_path to ''
as $function$
declare
  v_expected_holes integer;
begin
  v_expected_holes := case p_difficulty
    when 'veryEasy' then 32 when 'easy' then 38 when 'medium' then 45 when 'hard' then 50
    when 'expert' then 54 when 'master' then 57 when 'extreme' then 60 else null end;
  if v_expected_holes is null then
    raise exception '지원하지 않는 난이도입니다.';
  end if;
  if p_puzzle is null or p_solution is null
     or array_ndims(p_puzzle) <> 1 or array_lower(p_puzzle, 1) <> 1 or array_upper(p_puzzle, 1) <> 81
     or array_ndims(p_solution) <> 1 or array_lower(p_solution, 1) <> 1 or array_upper(p_solution, 1) <> 81 then
    raise exception '퍼즐 데이터가 올바르지 않습니다.';
  end if;
  if exists (
    select 1 from generate_series(1, 81) s
    where p_solution[s] is null or p_solution[s] not between 1 and 9
       or p_puzzle[s] is null or p_puzzle[s] not between 0 and 9
       or (p_puzzle[s] <> 0 and p_puzzle[s] <> p_solution[s])
  ) then
    raise exception '퍼즐과 해답 데이터가 올바르지 않습니다.';
  end if;
  if (select count(*) from generate_series(1, 81) s where p_puzzle[s] = 0) <> v_expected_holes then
    raise exception '난이도와 빈칸 수가 일치하지 않습니다.';
  end if;
  if exists (
    select 1 from generate_series(0, 8) row_number
    where (select count(distinct p_solution[row_number * 9 + column_number + 1]) from generate_series(0, 8) column_number) <> 9
  ) or exists (
    select 1 from generate_series(0, 8) column_number
    where (select count(distinct p_solution[row_number * 9 + column_number + 1]) from generate_series(0, 8) row_number) <> 9
  ) or exists (
    select 1 from generate_series(0, 8) box_number
    where (
      select count(distinct p_solution[((box_number / 3) * 3 + cell_number / 3) * 9 + (box_number % 3) * 3 + cell_number % 3 + 1])
      from generate_series(0, 8) cell_number
    ) <> 9
  ) then
    raise exception '올바른 스도쿠 해답이 아닙니다.';
  end if;
  if private.sudoku_count_solutions(p_puzzle, 2) <> 1 then
    raise exception '해답이 하나로 확정되는 퍼즐만 사용할 수 있습니다.';
  end if;
end;
$function$;

create or replace function private.sudoku_validate_room_puzzle()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  perform private.sudoku_validate_puzzle(new.difficulty, new.puzzle, new.solution);
  if new.board is null or array_ndims(new.board) <> 1 or array_lower(new.board, 1) <> 1 or array_upper(new.board, 1) <> 81
     or exists (
       select 1 from generate_series(1, 81) s
       where new.board[s] is null or new.board[s] not between 0 and 9
          or (new.puzzle[s] <> 0 and new.board[s] <> new.puzzle[s])
     ) then
    raise exception '게임 보드 데이터가 올바르지 않습니다.';
  end if;
  return new;
end;
$function$;

drop trigger if exists sudoku_validate_room_puzzle on public.sudoku_rooms;
create trigger sudoku_validate_room_puzzle
  before insert or update of difficulty, puzzle, solution on public.sudoku_rooms
  for each row execute function private.sudoku_validate_room_puzzle();

-- ===== 공개 RPC =====
create or replace function public.sudoku_create_room_v1(p_mode text, p_difficulty text, p_nickname text, p_puzzle smallint[], p_solution smallint[])
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_code text;
  v_player_id uuid := gen_random_uuid();
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_nickname text := trim(p_nickname);
  v_try integer := 0;
begin
  perform private.sudoku_rate_limit('create_room', 12, 600);
  if p_mode is distinct from 'competition' then
    raise exception '현재는 경쟁 모드만 지원합니다.';
  end if;
  if p_difficulty is null or p_difficulty not in ('veryEasy', 'easy', 'medium', 'hard', 'expert', 'master', 'extreme') then
    raise exception '지원하지 않는 난이도입니다.';
  end if;
  if v_nickname is null or char_length(v_nickname) not between 2 and 16 then
    raise exception '닉네임은 2~16자여야 합니다.';
  end if;
  if p_puzzle is null or p_solution is null
     or array_ndims(p_puzzle) <> 1 or array_lower(p_puzzle, 1) <> 1 or array_upper(p_puzzle, 1) <> 81
     or array_ndims(p_solution) <> 1 or array_lower(p_solution, 1) <> 1 or array_upper(p_solution, 1) <> 81 then
    raise exception '퍼즐 데이터가 올바르지 않습니다.';
  end if;
  if exists (
    select 1 from generate_series(1, 81) s
    where p_solution[s] is null or p_solution[s] not between 1 and 9
       or p_puzzle[s] is null or p_puzzle[s] not between 0 and 9
       or (p_puzzle[s] <> 0 and p_puzzle[s] <> p_solution[s])
  ) then
    raise exception '퍼즐과 해답이 일치하지 않습니다.';
  end if;

  loop
    v_try := v_try + 1;
    v_code := upper(substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 8));
    begin
      insert into public.sudoku_rooms (room_code, mode, difficulty, puzzle, solution, board, host_player_id)
      values (v_code, p_mode, p_difficulty, p_puzzle, p_solution, p_puzzle, v_player_id);
      exit;
    exception
      when unique_violation then
        if v_try >= 8 then
          raise exception '방 코드를 만들지 못했습니다. 다시 시도해 주세요.';
        end if;
    end;
  end loop;

  insert into public.sudoku_room_players (player_id, room_code, nickname, token_hash, values)
  values (v_player_id, v_code, v_nickname, encode(extensions.digest(v_token, 'sha256'), 'hex'), p_puzzle);

  return jsonb_build_object('player_id', v_player_id, 'session_token', v_token, 'snapshot', private.sudoku_snapshot(v_code, v_player_id));
end;
$function$;

create or replace function public.sudoku_join_room_v1(p_room_code text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_code text := upper(trim(p_room_code));
  v_nickname text := trim(p_nickname);
  v_room public.sudoku_rooms;
  v_player_id uuid := gen_random_uuid();
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  perform private.sudoku_rate_limit('join_room', 30, 600);
  if v_code is null or v_code !~ '^[A-F0-9]{8}$' then
    raise exception '방 코드가 올바르지 않습니다.';
  end if;
  if v_nickname is null or char_length(v_nickname) not between 2 and 16 then
    raise exception '닉네임은 2~16자여야 합니다.';
  end if;
  select * into v_room from public.sudoku_rooms where room_code = v_code for update;
  if not found or v_room.expires_at <= now() then
    raise exception '방을 찾을 수 없거나 만료되었습니다.';
  end if;
  if v_room.status <> 'waiting' then
    raise exception '이미 시작된 방입니다.';
  end if;
  if (select count(*) from public.sudoku_room_players where room_code = v_code) >= 2 then
    raise exception '2인 방이 가득 찼습니다.';
  end if;
  insert into public.sudoku_room_players (player_id, room_code, nickname, token_hash, values)
  values (v_player_id, v_code, v_nickname, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_room.puzzle);
  return jsonb_build_object('player_id', v_player_id, 'session_token', v_token, 'snapshot', private.sudoku_snapshot(v_code, v_player_id));
exception
  when unique_violation then
    raise exception '이미 사용 중인 닉네임입니다.';
end;
$function$;

create or replace function public.sudoku_leave_room_v1(p_room_code text, p_player_id uuid, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_code text := upper(trim(p_room_code));
  v_room_status text;
  v_player_finished_at timestamptz;
begin
  perform private.sudoku_rate_limit('leave_room', 60, 600);
  if not private.sudoku_valid_token(v_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  select r.status, p.finished_at into v_room_status, v_player_finished_at
  from public.sudoku_rooms r
  join public.sudoku_room_players p on p.room_code = r.room_code and p.player_id = p_player_id
  where r.room_code = v_code
  for update of r, p;
  if not found then
    raise exception '방 또는 참가자를 찾을 수 없습니다.';
  end if;
  if v_player_finished_at is not null then
    update public.sudoku_room_players set left_at = now() where room_code = v_code and player_id = p_player_id;
    if v_room_status = 'finished'
       and not exists (select 1 from public.sudoku_room_players where room_code = v_code and left_at is null) then
      delete from public.sudoku_rooms where room_code = v_code;
    end if;
    return jsonb_build_object('status', 'left');
  end if;
  delete from public.sudoku_rooms where room_code = v_code;
  return jsonb_build_object('status', 'closed');
end;
$function$;

create or replace function public.sudoku_start_room_v1(p_room_code text, p_player_id uuid, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_code text := upper(trim(p_room_code));
  v_room public.sudoku_rooms;
  v_player_count integer;
begin
  perform private.sudoku_rate_limit('start_room', 60, 600);
  if not private.sudoku_valid_token(v_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  select * into v_room from public.sudoku_rooms where room_code = v_code for update;
  if v_room.host_player_id <> p_player_id then
    raise exception '방장만 게임을 시작할 수 있습니다.';
  end if;
  if v_room.status <> 'waiting' then
    raise exception '대기 중인 방이 아닙니다.';
  end if;
  select count(*) into v_player_count from public.sudoku_room_players where room_code = v_code;
  if v_player_count <> 2 then
    raise exception '두 명이 모두 참가해야 시작할 수 있습니다.';
  end if;
  update public.sudoku_rooms set status = 'playing', started_at = now() where room_code = v_code;
  return private.sudoku_snapshot(v_code, p_player_id);
end;
$function$;

create or replace function public.sudoku_room_state_v1(p_room_code text, p_player_id uuid, p_session_token text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.sudoku_rate_limit('room_state', 600, 600);
  if not private.sudoku_valid_token(p_room_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  return private.sudoku_snapshot(p_room_code, p_player_id);
end;
$function$;

-- 랭킹은 항상 등록되므로 값과 관계없이 true 로 저장한다(기존 클라이언트 호환용).
create or replace function public.sudoku_set_rank_opt_in_v1(p_room_code text, p_player_id uuid, p_session_token text, p_rank_opt_in boolean)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_code text := upper(trim(p_room_code));
begin
  perform private.sudoku_rate_limit('set_rank_opt_in', 60, 600);
  if not private.sudoku_valid_token(v_code, p_player_id, p_session_token) then
    raise exception '참가자 인증에 실패했습니다.';
  end if;
  update public.sudoku_room_players set rank_opt_in = true
  where room_code = v_code and player_id = p_player_id;
  return true;
end;
$function$;

create or replace function public.sudoku_place_number_v1(p_room_code text, p_player_id uuid, p_session_token text, p_cell integer, p_value smallint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_code text := upper(trim(p_room_code));
  v_room public.sudoku_rooms;
  v_player public.sudoku_room_players;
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
  if v_room.puzzle[p_cell + 1] <> 0 then
    raise exception '주어진 숫자는 변경할 수 없습니다.';
  end if;
  select * into v_player from public.sudoku_room_players where room_code = v_code and player_id = p_player_id for update;
  if not found then
    raise exception '참가자를 찾을 수 없습니다.';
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
  elsif p_value = v_room.solution[p_cell + 1] then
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
  where v_room.puzzle[s] = 0 and v_values[s] = v_room.solution[s];

  update public.sudoku_room_players
  set values = v_values, mistakes = v_mistakes, progress = v_progress, wrong_attempts = v_wrong_attempts
  where room_code = v_code and player_id = p_player_id;

  if v_mistakes >= 3 then
    update public.sudoku_room_players set finished_at = coalesce(finished_at, now())
    where room_code = v_code and player_id = p_player_id;
    if not exists (select 1 from public.sudoku_room_players where room_code = v_code and finished_at is null) then
      update public.sudoku_rooms set status = 'finished', finished_at = coalesce(finished_at, now()) where room_code = v_code;
    end if;
  elsif v_values = v_room.solution then
    v_seconds := greatest(0, extract(epoch from (now() - v_room.started_at))::integer);
    v_multiplier := case v_room.difficulty
      when 'veryEasy' then 1 when 'easy' then 1.15 when 'medium' then 1.35 when 'hard' then 1.65
      when 'expert' then 2 when 'master' then 2.4 else 4 end;
    v_score := greatest(100, round(1000 * v_multiplier - least(650, v_seconds * 0.55) - v_mistakes * 130));

    update public.sudoku_room_players set finished_at = now(), score = v_score, progress = v_progress
    where room_code = v_code and player_id = p_player_id;
    update public.sudoku_rooms set status = 'finished', finished_at = now() where room_code = v_code;

    insert into public.sudoku_rankings (player_id, nickname, mode, difficulty, score, seconds, mistakes)
    values (p_player_id, v_player.nickname, 'competition', v_room.difficulty, v_score, v_seconds, v_mistakes);
  end if;

  return private.sudoku_snapshot(v_code, p_player_id)
    || jsonb_build_object('move_result', jsonb_build_object(
      'cell', p_cell, 'value', p_value, 'accepted', v_accepted, 'mistake_added', v_mistake_added,
      'duplicate_wrong', (not v_accepted and not v_mistake_added)
    ));
end;
$function$;

create or replace function public.sudoku_rankings_v1(p_mode text default null, p_difficulty text default null, p_limit integer default 50)
returns table(rank bigint, nickname text, mode text, difficulty text, score integer, seconds integer, mistakes smallint, created_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.sudoku_rate_limit('rankings', 180, 60);
  return query
  select row_number() over (order by r.score desc, r.seconds asc, r.created_at asc) as rank,
    r.nickname, r.mode, r.difficulty, r.score, r.seconds, r.mistakes, r.created_at
  from public.sudoku_rankings r
  where (p_mode is null or r.mode = p_mode)
    and (p_difficulty is null or r.difficulty = p_difficulty)
  order by r.score desc, r.seconds asc, r.created_at asc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$function$;

create or replace function public.sudoku_player_best_score_v1(p_nickname text)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform private.sudoku_rate_limit('player_best_score', 180, 60);
  return (
    select coalesce(max(r.score), 0)::integer
    from public.sudoku_rankings r
    where r.nickname = trim(p_nickname) and char_length(trim(p_nickname)) between 2 and 16
  );
end;
$function$;

create or replace function public.sudoku_start_single_run_v2(p_nickname text, p_difficulty text, p_puzzle smallint[], p_solution smallint[])
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_run_id uuid := gen_random_uuid();
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_nickname text := trim(p_nickname);
  v_started_at timestamptz := clock_timestamp();
begin
  perform private.sudoku_rate_limit('start_single_run', 12, 3600);
  if v_nickname is null or char_length(v_nickname) not between 2 and 16 then
    raise exception '닉네임은 2~16자여야 합니다.';
  end if;
  perform private.sudoku_validate_puzzle(p_difficulty, p_puzzle, p_solution);
  delete from private.sudoku_single_runs
  where expires_at <= clock_timestamp() or submitted_at <= clock_timestamp() - interval '24 hours';
  insert into private.sudoku_single_runs (run_id, token_hash, nickname, difficulty, puzzle, solution, started_at, expires_at)
  values (v_run_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_nickname, p_difficulty, p_puzzle, p_solution,
          v_started_at, v_started_at + interval '6 hours');
  return jsonb_build_object('run_id', v_run_id, 'run_token', v_token, 'started_at', v_started_at);
end;
$function$;

create or replace function public.sudoku_submit_single_score_v2(p_run_id uuid, p_run_token text, p_values smallint[])
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_run private.sudoku_single_runs;
  v_elapsed integer;
  v_minimum integer;
  v_multiplier numeric;
  v_score integer;
begin
  perform private.sudoku_rate_limit('submit_single_score', 12, 3600);
  if p_run_id is null or p_run_token is null or p_values is null
     or array_ndims(p_values) <> 1 or array_lower(p_values, 1) <> 1 or array_upper(p_values, 1) <> 81 then
    raise exception '랭킹 검증 데이터가 올바르지 않습니다.';
  end if;
  select * into v_run from private.sudoku_single_runs where run_id = p_run_id for update;
  if not found or v_run.expires_at <= clock_timestamp() or v_run.submitted_at is not null
     or v_run.token_hash <> encode(extensions.digest(p_run_token, 'sha256'), 'hex') then
    raise exception '랭킹 실행 인증에 실패했습니다.';
  end if;
  if p_values <> v_run.solution then
    raise exception '완성된 정답 보드만 랭킹에 제출할 수 있습니다.';
  end if;
  v_elapsed := greatest(0, floor(extract(epoch from (clock_timestamp() - v_run.started_at)))::integer);
  v_minimum := case v_run.difficulty
    when 'veryEasy' then 10 when 'easy' then 15 when 'medium' then 20 when 'hard' then 25
    when 'expert' then 30 when 'master' then 35 else 45 end;
  if v_elapsed < v_minimum then
    raise exception '비정상적으로 짧은 완료 시간입니다.';
  end if;
  v_multiplier := case v_run.difficulty
    when 'veryEasy' then 1 when 'easy' then 1.15 when 'medium' then 1.35 when 'hard' then 1.65
    when 'expert' then 2 when 'master' then 2.4 else 4 end;
  v_score := greatest(100, round(1000 * v_multiplier - least(650, v_elapsed * 0.55)));
  insert into public.sudoku_rankings (player_id, nickname, mode, difficulty, score, seconds, mistakes)
  values (v_run.run_id, v_run.nickname, 'single', v_run.difficulty, v_score, v_elapsed, 0);
  update private.sudoku_single_runs set submitted_at = clock_timestamp(), score = v_score, elapsed_seconds = v_elapsed
  where run_id = v_run.run_id;
  return jsonb_build_object('score', v_score, 'seconds', v_elapsed);
end;
$function$;

-- 로그인한 계정이 관리자 허용 목록에 있는지 확인한다.
create or replace function public.sudoku_is_admin_v1()
returns boolean
language sql
stable security definer
set search_path to ''
as $function$
  select exists (select 1 from public.sudoku_admins a where a.user_id = (select auth.uid()));
$function$;

-- ===== 실행 권한 =====
revoke all on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.sudoku_create_room_v1(text, text, text, smallint[], smallint[]),
  public.sudoku_join_room_v1(text, text),
  public.sudoku_leave_room_v1(text, uuid, text),
  public.sudoku_start_room_v1(text, uuid, text),
  public.sudoku_room_state_v1(text, uuid, text),
  public.sudoku_set_rank_opt_in_v1(text, uuid, text, boolean),
  public.sudoku_place_number_v1(text, uuid, text, integer, smallint),
  public.sudoku_rankings_v1(text, text, integer),
  public.sudoku_player_best_score_v1(text),
  public.sudoku_start_single_run_v2(text, text, smallint[], smallint[]),
  public.sudoku_submit_single_score_v2(uuid, text, smallint[]),
  public.sudoku_is_admin_v1()
from public, anon, authenticated;
grant execute on function
  public.sudoku_create_room_v1(text, text, text, smallint[], smallint[]),
  public.sudoku_join_room_v1(text, text),
  public.sudoku_leave_room_v1(text, uuid, text),
  public.sudoku_start_room_v1(text, uuid, text),
  public.sudoku_room_state_v1(text, uuid, text),
  public.sudoku_set_rank_opt_in_v1(text, uuid, text, boolean),
  public.sudoku_place_number_v1(text, uuid, text, integer, smallint),
  public.sudoku_rankings_v1(text, text, integer),
  public.sudoku_player_best_score_v1(text),
  public.sudoku_start_single_run_v2(text, text, smallint[], smallint[]),
  public.sudoku_submit_single_score_v2(uuid, text, smallint[])
to anon, authenticated;
grant execute on function public.sudoku_is_admin_v1() to authenticated;
