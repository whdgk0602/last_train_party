import { Home } from "../components/Home.tsx";
import { readCatalog } from "../core/timetable/store.ts";

export default function Page() { return <Home catalog={readCatalog()} />; }
