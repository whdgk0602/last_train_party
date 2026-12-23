import { describe, expect, test } from "vitest";
import { roomTitle, shareText, summarize, type MemberView } from "../src/core/gathering/gathering.ts";

const at = (h: number, m: number) => (h * 60 + m) * 60;
const m = (nickname: string, leaveAtSec: number | undefined, status: MemberView["status"]): MemberView => ({ id: nickname, nickname, leaveAtSec, status, manual: false, mine: false });
const 현우 = m("현우", at(23, 40), "relaxed"), 민수 = m("민수", at(23, 18), "prepare"), 지연 = m("지연", at(23, 31), "relaxed"), 모름 = m("수빈", undefined, "unavailable");
const names = (l: MemberView[]) => l.map((x) => x.nickname);

describe("첫 출발", () => {
  test("가장 이른 사람과 나머지를 순서대로 준다", () => {
    const s = summarize([현우, 민수, 지연]);
    expect(names(s.first)).toEqual(["민수"]); expect(names(s.next)).toEqual(["지연", "현우"]); expect(s.unknown).toEqual([]);
  });
  test("출발했거나 놓쳤거나 입력한 시각이 지난 사람은 뺀다", () => {
    const s = summarize([{ ...민수, status: "departed" }, { ...지연, status: "missed" }, m("가", at(22, 0), "passed"), 현우]);
    expect(names(s.first)).toEqual(["현우"]); expect(names(s.missed)).toEqual(["지연"]);
  });
  test("시각이 같으면 함께 첫 출발이다", () => expect(names(summarize([민수, { ...지연, leaveAtSec: 민수.leaveAtSec }]).first)).toEqual(["민수", "지연"]));
  test("시각을 모르는 사람을 조용히 빼지 않는다", () => expect(names(summarize([민수, 모름]).unknown)).toEqual(["수빈"]));
  test("시각을 몰라도 이미 출발했으면 경고하지 않는다", () => expect(summarize([민수, { ...모름, status: "departed" }]).unknown).toEqual([]));
});

describe("복사할 글", () => {
  test("기획서 예시와 같다", () => expect(shareText("금요일 모임", [현우, 민수, 지연])).toBe("[금요일 모임] 첫 출발 23:18 민수\n다음 23:31 지연 · 23:40 현우\n시간표 기준이라 실제 운행과 다를 수 있어요"));
  test("시각을 모르는 사람이 있으면 같은 경고를 넣는다", () => expect(shareText("송년회", [민수, 모름])).toBe("[송년회] 확인된 사람 중 첫 출발 23:18 민수\n수빈 님의 시각을 몰라요. 더 일찍 나가야 할 수 있어요.\n시간표 기준이라 실제 운행과 다를 수 있어요"));
  test("자정이 지난 시각은 실제 시각으로 쓴다", () => expect(shareText("모임", [m("가", at(24, 7), "relaxed")])).toContain("첫 출발 00:07 가"));
  test("막차를 놓친 사람을 알린다", () => expect(shareText("모임", [{ ...민수, status: "missed" }, 현우])).toContain("민수 님은 계산된 지하철 막차를 타기 어려워요"));
  test("남은 사람이 없으면 첫 출발을 쓰지 않는다", () => expect(shareText("모임", [{ ...민수, status: "departed" }])).toBe("[모임] 모두 출발했어요"));
});

test("모임 이름이 없으면 운행일로 부른다", () => { expect(roomTitle("", "2026-12-25")).toBe("금요일 밤 모임"); expect(roomTitle("송년회", "2026-12-25")).toBe("송년회"); });
