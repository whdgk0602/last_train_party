import { Planner } from "../components/Planner.tsx";
import { readCatalog } from "../core/timetable/store.ts";

export default function Home() {
  return <Planner catalog={readCatalog()} />;
}
