// 개발과 테스트에 쓰는 로컬 PostgreSQL. 실제 서비스와 같은 드라이버와 마이그레이션을 쓴다.
// 실행: node scripts/local-db.ts [포트] [저장 폴더]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const MIGRATIONS = join(import.meta.dirname, "../supabase/migrations");

export async function startLocalDb({ port, dir }: { port: number; dir?: string }) {
  const fresh = !dir || !existsSync(join(dir, "PG_VERSION"));
  const db = await PGlite.create(dir);
  if (fresh) for (const f of readdirSync(MIGRATIONS).sort()) await db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 10 });
  await server.start();
  return { url: `postgres://postgres@127.0.0.1:${port}/postgres`, stop: async () => { await server.stop(); await db.close(); } };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { url } = await startLocalDb({ port: Number(process.argv[2] ?? 5433), dir: process.argv[3] });
  console.log(`로컬 DB: ${url}`);
}
