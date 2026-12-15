-- 보안 경고 해결: private 테이블에도 행 보안을 켭니다.
-- (이 표들은 SECURITY DEFINER 함수만 쓰므로 동작은 그대로입니다.)
alter table private.sudoku_rate_limits enable row level security;
alter table private.sudoku_single_runs enable row level security;

-- 게임 모음 공용 골드: 검증된 완료 판을 로그인한 사람이 한 번 받을 수 있게 표시하는 칸
-- (실제 함수 public.hub_sudoku_claim 은 게임 모음 DB 마이그레이션에 있습니다.)
alter table private.sudoku_single_runs add column if not exists hub_claimed boolean not null default false;
