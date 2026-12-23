// 로컬 DB와 Next.js를 함께 켠다. `start`를 붙이면 배포용 빌드를 켠다. 데이터는 .data/에 남는다.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { startLocalDb } from "./local-db.ts";

mkdirSync(".data", { recursive: true });
const db = await startLocalDb({ port: 5433, dir: ".data/pg" });
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...(process.argv.length > 2 ? process.argv.slice(2) : ["dev"])], { stdio: "inherit", env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? db.url } });
process.on("SIGINT", () => next.kill());
next.on("exit", async (code) => { await db.stop(); process.exit(code ?? 0); });
