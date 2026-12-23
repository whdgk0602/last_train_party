import { test } from "vitest";
import { checkBatch } from "./random-check.ts";

test("무작위 시간표 250개가 완전 탐색과 같다 (묶음 2)", () => checkBatch(2), 60_000);
