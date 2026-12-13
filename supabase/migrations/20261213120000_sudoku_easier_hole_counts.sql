-- v42: 난이도별 빈칸 수를 한 단계씩 낮춤 (tools/difficulty-spec.cjs 와 같아야 함)
-- 매우 쉬움 26, 쉬움 32, 보통 38, 어려움 44, 전문가 50, 마스터 54, 극한 57
-- 캐시된 예전 앱(v41 이하)이 바로 끊기지 않도록 예전 빈칸 수도 당분간 함께 허용한다.
create or replace function private.sudoku_validate_puzzle(p_difficulty text, p_puzzle smallint[], p_solution smallint[])
returns void
language plpgsql
stable
set search_path to ''
as $function$
declare
  v_expected_holes integer;
  v_legacy_holes integer;
begin
  v_expected_holes := case p_difficulty
    when 'veryEasy' then 26 when 'easy' then 32 when 'medium' then 38 when 'hard' then 44
    when 'expert' then 50 when 'master' then 54 when 'extreme' then 57 else null end;
  v_legacy_holes := case p_difficulty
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
  if (select count(*) from generate_series(1, 81) s where p_puzzle[s] = 0) not in (v_expected_holes, v_legacy_holes) then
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
