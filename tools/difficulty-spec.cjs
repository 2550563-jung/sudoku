"use strict";
// 난이도 선별 기준. 아래 조건을 "모두" 만족하는 퍼즐만 채택한다.
// holes : 빈칸 수. 서버(supabase 마이그레이션)가 난이도별로 검사하는 값과 같아야 한다.
// level : 풀이에 꼭 필요한 최고 기법 단계 범위 (sudoku-logic.js 참고)
// top   : 최고 단계 기법이 필요한 라운드 수 범위
// score : 종합 점수 범위. 난이도끼리 겹치지 않고 사이에 간격을 둔다.
// width : 평균 병목도(그 시점에 바로 채울 수 있는 칸 수) 범위. 작을수록 어렵다.
module.exports = [
  { key: "veryEasy", holes: 32, level: [1, 1], top: [1, 99], score: [0, 6], width: [12, 99] },
  { key: "easy", holes: 38, level: [1, 2], top: [1, 99], score: [8, 20], width: [4.5, 8] },
  { key: "medium", holes: 45, level: [3, 3], top: [1, 2], score: [30, 40], width: [3.5, 5.5] },
  { key: "hard", holes: 50, level: [4, 4], top: [2, 3], score: [55, 75], width: [3, 5] },
  { key: "expert", holes: 54, level: [5, 5], top: [2, 3], score: [90, 130], width: [2.6, 4.5] },
  { key: "master", holes: 57, level: [6, 6], top: [2, 4], score: [160, 240], width: [2.3, 4] },
  { key: "extreme", holes: 60, level: [7, 7], top: [1, 99], score: [260, 99999], width: [1.5, 3.8] }
];
