import postgres from "postgres";

// 화면별로 따로 묶여도 연결을 하나만 만들도록 전역에 둔다.
const shared = globalThis as { __db?: postgres.Sql };

export function db(): postgres.Sql {
  if (!shared.__db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL이 없습니다");
    const local = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
    // 로컬 DB(PGlite)는 여러 연결이 한 세션을 나눠 써서 질의가 섞인다. 연결을 하나만 쓴다.
    // Neon은 공인 인증서를 쓰므로 서버 이름까지 확인한다. 연결 풀러에서 문제가 없도록 준비된 문장은 쓰지 않는다.
    shared.__db = postgres(url, { prepare: false, max: local ? 1 : 3, idle_timeout: 20, connect_timeout: 8, ssl: local ? false : "verify-full", onnotice: () => {} });
  }
  return shared.__db;
}
export async function closeDb() { await shared.__db?.end(); shared.__db = undefined; }
