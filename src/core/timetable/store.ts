import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Report } from "./normalize.ts";
import type { Dataset } from "./types.ts";

export const TIMETABLE_DIR = "data/timetable";
/** 지금 쓰는 시간표. 검증을 통과했을 때만 바뀐다. */
export interface Current { version: string; file: string; validAt: string; sources: { file: string; sha256: string }[]; report: Report }

export const readCurrent = (dir = TIMETABLE_DIR): Current => JSON.parse(readFileSync(join(dir, "current.json"), "utf8"));
export const readDataset = (dir = TIMETABLE_DIR, file = readCurrent(dir).file): Dataset => JSON.parse(gunzipSync(readFileSync(join(dir, file))).toString("utf8"));
