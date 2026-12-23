import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Station } from "../stations/catalog.ts";
import type { Report } from "./normalize.ts";
import type { LinkReport } from "./tago.ts";
import type { Dataset } from "./types.ts";

export const TIMETABLE_DIR = "data/timetable";
/** 지금 쓰는 시간표. 검증을 통과했을 때만 바뀐다. */
export interface Current { version: string; file: string; validAt: string; sources: { file: string; sha256: string }[]; report: Report; linked: Record<string, LinkReport> }

// 배포할 때 이 폴더만 묶이도록 경로를 고정해 둔다.
const read = (file: string) => readFileSync(join(process.cwd(), "data", "timetable", file));
export const readCurrent = (): Current => JSON.parse(read("current.json").toString("utf8"));
export const readDataset = (): Dataset => JSON.parse(gunzipSync(read(readCurrent().file)).toString("utf8"));
export const readCatalog = (): Station[] => JSON.parse(read("stations.json").toString("utf8"));
