import { dayTypeOf, type ServiceDay } from "../service-day/service-day.ts";
import type { Dataset } from "../timetable/types.ts";
import { buildNetwork, type Network } from "./network.ts";
import { findBest, type Ride } from "./search.ts";

export interface JourneyLeg {
  tripId: string; lineId: string; trainNo: string; headsign: string;
  fromStopId: string; toStopId: string; departureSec: number; arrivalSec: number;
}
export interface JourneyTransfer { fromStopId: string; toStopId: string; officialSec?: number; appliedSec: number; estimated: boolean }
export interface Journey { legs: JourneyLeg[]; transfers: JourneyTransfer[]; minTransferSlackSec?: number }

export type Warning = "estimated_transfer" | "origin_partial_data" | "home_partial_data";
export type UnavailableReason = "same_station" | "no_route" | "data_problem";
interface Common { serviceDate: string; datasetVersion: string; warnings: Warning[] }
export type LastTrainResult =
  | (Common & { status: "ok"; journey: Journey; earlierJourney?: Journey })
  | (Common & { status: "unavailable"; reason: UnavailableReason });

function toJourney(net: Network, rides: Ride[]): Journey {
  const { stops, trips } = net.dataset;
  const legs = rides.map(({ board, alight }): JourneyLeg => {
    const trip = trips[net.trip[board]];
    const part = trip.parts.findLast((p) => p.from <= net.seq[board])!;
    return {
      tripId: trip.id, lineId: trip.line, trainNo: part.trainNo, headsign: part.dest,
      fromStopId: stops[net.from[board]].id, toStopId: stops[net.to[alight]].id,
      departureSec: net.dep[board], arrivalSec: net.arr[alight],
    };
  });
  const transfers = rides.slice(1).map(({ board }, i): JourneyTransfer => {
    const from = net.to[rides[i].alight], to = net.from[board];
    return { fromStopId: stops[from].id, toStopId: stops[to].id, ...net.transfer(from, to) };
  });
  if (!transfers.length) return { legs, transfers };
  return { legs, transfers, minTransferSlackSec: Math.min(...transfers.map((t, i) => legs[i + 1].departureSec - legs[i].arrivalSec - t.appliedSec)) };
}

export type Planner = (originStation: string, homeStation: string, serviceDate: string) => LastTrainResult;

export function createPlanner(dataset: Dataset): Planner {
  const networks = new Map<ServiceDay, Network>();
  const networkOf = (day: ServiceDay) => networks.get(day) ?? networks.set(day, buildNetwork(dataset, day)).get(day)!;
  const stopCount = new Map<string, number>();
  for (const s of dataset.stops) stopCount.set(s.station, (stopCount.get(s.station) ?? 0) + 1);

  return (origin, home, serviceDate) => {
    for (const s of [origin, home]) if (!stopCount.has(s)) throw new Error(`모르는 역: ${s}`);
    const common: Common = { serviceDate, datasetVersion: dataset.version, warnings: [] };
    const unavailable = (reason: UnavailableReason): LastTrainResult => ({ ...common, status: "unavailable", reason });
    if (origin === home) return unavailable("same_station");
    const day = dayTypeOf(serviceDate);
    if (!day) return unavailable("data_problem");
    const net = networkOf(day);
    const served = (s: string) => net.stopsOf.get(s)?.length ?? 0;
    if (!served(origin) || !served(home)) return unavailable("data_problem");
    if (served(origin) < stopCount.get(origin)!) common.warnings.push("origin_partial_data");
    if (served(home) < stopCount.get(home)!) common.warnings.push("home_partial_data");

    const rides = findBest(net, origin, home);
    if (!rides) return unavailable("no_route");
    const last = rides.at(-1)!.alight;
    const earlier = findBest(net, origin, home, { departBefore: net.dep[rides[0].board], arriveBefore: net.arr[last], notFinalTrip: net.trip[last] });
    const journey = toJourney(net, rides), earlierJourney = earlier && toJourney(net, earlier);
    if ([journey, earlierJourney].some((j) => j?.transfers.some((t) => t.estimated))) common.warnings.push("estimated_transfer");
    return { ...common, status: "ok", journey, earlierJourney };
  };
}
