import { expect, test } from "vitest";
import type { MemberView } from "../src/core/gathering/gathering.ts";
import { benches, groups } from "../src/components/seating.ts";

const m = (nickname: string, status: MemberView["status"], leaveAtSec?: number): MemberView => ({ id: nickname, nickname, status, leaveAtSec, manual: false, mine: false });

test("급한 상태부터 묶고, 같은 상태는 이른 시각부터 보여준다", () => {
  const list = [m("a", "departed", 1), m("b", "relaxed", 9), m("c", "unavailable"), m("d", "relaxed", 5), m("e", "leave_now", 3), m("f", "missed", 2), m("g", "prepare", 4), m("h", "passed", 0)];
  expect(groups(list).map((g) => [g.status, g.members.map((x) => x.nickname).join("")])).toEqual([["leave_now", "e"], ["prepare", "g"], ["relaxed", "db"], ["unavailable", "c"], ["missed", "f"], ["passed", "h"], ["departed", "a"]]);
});
test("일곱 명까지 한 줄, 그보다 많으면 두 줄로 나눠 앉는다", () => {
  const sizes = (n: number) => benches(Array.from({ length: n }, (_, i) => i)).map((b) => b.length);
  expect([1, 7, 8, 11, 13].map(sizes)).toEqual([[1], [7], [4, 4], [6, 5], [7, 6]]);
});
