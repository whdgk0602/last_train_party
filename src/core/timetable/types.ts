import type { ServiceDay } from "../service-day/service-day.ts";

/** 노선별 승강장. 같은 station을 가진 stop끼리 환승할 수 있다. */
export interface Stop { id: string; line: string; name: string; station: string }

/** [stops 배열의 위치, 도착 초, 출발 초]. 초는 운행일 00:00 기준이다. */
export type StopTime = [stop: number, arr: number, dep: number];

/** 이어 달리는 열차는 하나로 합친다. parts는 각 번호가 시작되는 정차 위치다. */
export interface TripPart { from: number; trainNo: string; dest: string }
export interface Trip { id: string; line: string; day: ServiceDay; stops: StopTime[]; parts: TripPart[] }

export interface OfficialTransfer { station: string; from: string; to: string; sec: number }

export interface Dataset { version: string; stops: Stop[]; trips: Trip[]; transfers: OfficialTransfer[] }
