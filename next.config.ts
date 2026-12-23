import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // 시간표는 실행 중에 파일로 읽으므로 배포 묶음에 직접 넣어야 한다.
  outputFileTracingIncludes: { "/*": ["./data/timetable/**"] },
};
export default config;
