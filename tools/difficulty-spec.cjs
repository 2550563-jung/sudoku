"use strict";
// 난이도 선별 기준. 아래 조건을 "모두" 만족하는 퍼즐만 채택한다.
// holes : 빈칸 수. 서버(supabase 마이그레이션)가 난이도별로 검사하는 값과 같아야 한다.
// level : 풀이에 꼭 필요한 최고 기법 단계 범위 (sudoku-logic.js 참고)
// top   : 최고 단계 기법이 필요한 라운드 수 범위
// score : 종합 점수 범위. 난이도끼리 겹치지 않고 사이에 간격을 둔다.
// width : 평균 병목도(그 시점에 바로 채울 수 있는 칸 수) 범위. 작을수록 어렵다.
// v42: 체감 난이도가 높다는 의견에 따라 빈칸 수와 필요 기법을 한 단계씩 낮췄다.
//      (예전 쉬움 → 보통, 예전 어려움 → 전문가, 예전 전문가 → 마스터, 예전 마스터 → 극한 기준)
// v43: 극한은 그대로 두고 나머지는 빈칸을 3개씩 더 줄였다.
module.exports = [
  { key: "veryEasy", holes: 23, level: [1, 1], top: [1, 99], score: [0, 5], width: [13, 99] },
  { key: "easy", holes: 29, level: [1, 1], top: [1, 99], score: [6, 9], width: [6.5, 11] },
  { key: "medium", holes: 35, level: [1, 2], top: [1, 99], score: [10, 20], width: [4.5, 8] },
  { key: "hard", holes: 41, level: [3, 3], top: [1, 2], score: [28, 40], width: [3.5, 6] },
  { key: "expert", holes: 47, level: [4, 4], top: [2, 3], score: [55, 75], width: [3, 5] },
  { key: "master", holes: 51, level: [5, 5], top: [2, 3], score: [90, 130], width: [2.6, 4.5] },
  { key: "extreme", holes: 57, level: [6, 6], top: [2, 4], score: [160, 240], width: [2.3, 4] }
];
