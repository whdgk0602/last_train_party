import { Planner } from "../../components/Planner.tsx";
import { readCatalog } from "../../core/timetable/store.ts";

export default function Page() { return <Planner catalog={readCatalog()} />; }
