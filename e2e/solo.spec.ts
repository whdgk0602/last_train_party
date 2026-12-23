import { expect, test, type Page } from "@playwright/test";

const at = (page: Page, iso: string) => page.clock.install({ time: new Date(`${iso}+09:00`) });
async function pick(page: Page, side: "지금 있는 곳" | "집 근처", name: string) {
  await page.getByRole("button", { name: side }).click();
  await page.getByRole("searchbox", { name: "역 이름" }).fill(name);
  await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").click();
}
async function plan(page: Page, from = "강남", to = "모란") {
  await page.goto("/solo");
  await pick(page, "지금 있는 곳", from);
  await pick(page, "집 근처", to);
  await page.getByRole("button", { name: "나갈 시각 보기" }).click();
}

test("강남→모란: 나갈 시각, 경로, 근거를 보여준다", async ({ page }) => {
  await at(page, "2026-12-23T22:00:00");
  await plan(page);
  // 24:10 열차 - 도보 10분 - 진입 3분 - 여유 10분
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("23:47에 나가세요");
  await expect(page.getByRole("status")).toHaveText("아직 여유 있어요");
  await expect(page.getByText("1시간 47분 남음")).toBeVisible();
  const map = page.getByRole("list").first();
  await expect(map).toContainText("2호선 성수행 타기");
  await expect(map).toContainText("갈아타기 5분, 남는 시간 9분");
  await expect(map).toContainText("승강장까지 3분(가정)");
  await expect(map).toContainText("00:59");
  await page.getByText("한 편 이른 경로는 23:36에 나가요").click();
  await expect(page.getByText("00:16")).toBeVisible();
  await expect(page.getByText("실제와 다를 수 있어요")).toBeVisible();
});

test("시간이 흐르면 상태가 바뀐다", async ({ page }) => {
  await at(page, "2026-12-23T23:10:00");
  await plan(page);
  const status = page.getByRole("status");
  await expect(status).toHaveText("아직 여유 있어요");
  await page.clock.runFor("08:00"); await expect(status).toHaveText("슬슬 준비하세요");
  await page.clock.runFor("30:00"); await expect(status).toHaveText("지금 출발하세요");
  await page.clock.runFor("10:00"); await expect(status).toHaveText("계산된 지하철 막차를 타기 어려워요");
  await page.getByRole("button", { name: "출발했어요" }).click(); await expect(status).toHaveText("출발했어요");
  await page.getByRole("button", { name: "출발 취소" }).click(); await expect(status).toHaveText("계산된 지하철 막차를 타기 어려워요");
});

test("자정이 지나도 전날 밤으로 계산한다", async ({ page }) => {
  await at(page, "2026-12-26T00:30:00");
  await page.goto("/solo");
  await expect(page.getByLabel("날짜")).toHaveValue("2026-12-25");
  await expect(page.getByText(/자정이 지났지만 12월 25일 금요일 밤/)).toBeVisible();
  await expect(page.getByText(/주말·공휴일 시간표/)).toBeVisible();
});

test("지원하지 않는 역은 이유를 알리고 직접 입력으로 잇는다", async ({ page }) => {
  await at(page, "2026-12-23T22:00:00");
  await page.goto("/solo");
  await page.getByRole("button", { name: "집 근처" }).click();
  await page.getByRole("searchbox").fill("문산");
  await expect(page.getByText("아직 지원하지 않는 노선이에요.")).toBeVisible();
  await page.getByRole("button", { name: "시각 직접 입력" }).first().click();
  await page.getByLabel("나갈 시각").fill("00:20");
  await page.getByRole("button", { name: "나갈 시각 보기" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("00:20에 나가세요");
  await expect(page.getByText("경로와 막차는 확인하지 않았어요")).toBeVisible();
});

test("주말에 시간표가 없는 1호선 역은 고를 수 없다", async ({ page }) => {
  await at(page, "2026-12-26T20:00:00");
  await page.goto("/solo");
  await page.getByRole("button", { name: "집 근처" }).click();
  await page.getByRole("searchbox").fill("의정부");
  await expect(page.getByText("이 날은 유효한 시간표가 없어요.").first()).toBeVisible();
});

test("평일에 고른 역을 주말로 바꾸면 계산할 수 없다고 알린다", async ({ page }) => {
  await at(page, "2026-12-23T20:00:00");
  await page.goto("/solo");
  await pick(page, "지금 있는 곳", "강남"); await pick(page, "집 근처", "의정부");
  await page.getByLabel("날짜").fill("2026-12-26");
  await page.getByRole("button", { name: "나갈 시각 보기" }).click();
  await expect(page.getByRole("status")).toHaveText("계산할 수 없어요");
  await expect(page.getByRole("button", { name: "나갈 시각 직접 입력" })).toBeVisible();
});

test("가까운 역: 허용하면 찾고, 좌표를 서버로 보내지 않는다", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]); await context.setGeolocation({ latitude: 37.4979, longitude: 127.0276 });
  const sent: string[] = []; page.on("request", (r) => sent.push(r.url() + (r.postData() ?? "")));
  await page.goto("/solo");
  await page.getByRole("button", { name: "지금 있는 곳" }).click();
  await page.getByRole("button", { name: "내 위치에서 가까운 역 찾기" }).click();
  await page.getByRole("button", { name: /강남.*걸어서/ }).first().click();
  await expect(page.getByRole("button", { name: "지금 있는 곳" })).toContainText("강남");
  await expect(page.getByLabel("역까지 걷는 시간")).not.toHaveValue("10");
  await pick(page, "집 근처", "모란"); await page.getByRole("button", { name: "나갈 시각 보기" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("에 나가세요");
  expect(sent.filter((s) => /37\.49|127\.02/.test(s))).toEqual([]);
});

test("가까운 역: 거부해도 검색으로 계속한다", async ({ page }) => {
  await page.goto("/solo");
  await page.getByRole("button", { name: "지금 있는 곳" }).click();
  await page.getByRole("button", { name: "내 위치에서 가까운 역 찾기" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "역 이름으로 찾아주세요" })).toBeVisible();
  await page.getByRole("searchbox").fill("강남");
  await expect(page.getByRole("dialog").getByRole("listitem").first()).toContainText("강남");
});

test("서버에 연결할 수 없으면 다시 할 일을 알려준다", async ({ page }) => {
  await page.route("**/api/last-train", (r) => r.abort());
  await plan(page);
  await expect(page.getByText("막차를 계산하지 못했어요")).toBeVisible();
});
