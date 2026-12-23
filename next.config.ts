import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  headers: async () => ["/m/:path*", "/api/:path*"].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }, { key: "Referrer-Policy", value: "no-referrer" }] })),
  // 시간표는 실행 중에 파일로 읽으므로 배포 묶음에 직접 넣어야 한다.
  outputFileTracingIncludes: { "/*": ["./data/timetable/**"] },
};
export default config;
