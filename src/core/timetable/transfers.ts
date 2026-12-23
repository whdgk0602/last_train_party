import type { OfficialTransfer, Stop } from "./types.ts";

export interface TransferTime { officialSec?: number; appliedSec: number; estimated: boolean }

const SAME_LINE_SEC = 120;
const UNKNOWN_SEC = 480;
// 조정 가능한 초기 가정: 공식 시간의 1.3배 + 1분. 부동소수 오차를 피하려고 정수로 계산한다.
const applied = (sec: number) => Math.ceil((sec * 13) / 10) + 60;

export function makeTransferLookup(official: OfficialTransfer[]): (from: Stop, to: Stop) => TransferTime {
  const table = new Map(official.map((t) => [`${t.station}|${t.from}|${t.to}`, t.sec]));
  return (from, to) => {
    if (from.line === to.line) return { appliedSec: SAME_LINE_SEC, estimated: false };
    const direct = table.get(`${from.station}|${from.line}|${to.line}`);
    if (direct !== undefined) return { officialSec: direct, appliedSec: applied(direct), estimated: false };
    const reverse = table.get(`${from.station}|${to.line}|${from.line}`);
    if (reverse !== undefined) return { officialSec: reverse, appliedSec: applied(reverse), estimated: true };
    return { appliedSec: UNKNOWN_SEC, estimated: true };
  };
}
