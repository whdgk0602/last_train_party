import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e", fullyParallel: true, workers: 4, reporter: "line", timeout: 20_000,
  // 설치된 Chrome을 쓴다. 휴대폰 화면 크기로 확인한다.
  use: { ...devices["Pixel 7"], channel: "chrome", baseURL: "http://localhost:3100", locale: "ko-KR", timezoneId: "Asia/Seoul" },
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: false },
});
