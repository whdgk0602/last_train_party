import { devices, expect, test, type Browser, type Page } from "@playwright/test";

/** 상태가 실제 시각에 따라 달라지지 않도록 일주일 넘게 남은 수요일을 쓴다. */
const DATE = (() => { const d = new Date(Date.now() + 7 * 86_400_000); while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
/** 휴대폰마다 IP를 다르게 해서 테스트를 반복해도 호출 제한에 걸리지 않게 한다. */
const phone = async (browser: Browser) => (await browser.newContext({ ...devices["Pixel 7"], locale: "ko-KR", timezoneId: "Asia/Seoul", permissions: ["clipboard-read", "clipboard-write"], extraHTTPHeaders: { "x-forwarded-for": `test-${Math.random()}` } })).newPage();
const clip = (page: Page) => page.evaluate(() => navigator.clipboard.readText().then((t) => t.replace(/\r\n/g, "\n")));
async function station(page: Page, side: string, name: string) {
  await page.getByRole("button", { name: side }).click();
  await page.getByRole("searchbox").fill(name);
  await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").click();
}
async function create(page: Page) {
  await page.goto("/");
  await station(page, "모임 장소", "강남");
  await page.getByLabel("모임 이름").fill("송년회");
  await page.getByLabel("날짜").fill(DATE);
  await page.getByRole("button", { name: "모임 만들기" }).click();
  await expect(page.getByText("송년회")).toBeVisible();
  return page.url();
}
async function join(page: Page, name: string, home: string) {
  await page.getByLabel("별명").fill(name);
  await station(page, "집 근처", home);
  await page.getByRole("button", { name: "참여하기" }).click();
  await expect(page.getByRole("heading", { name: /^나는 / })).toBeVisible();
}
const people = (page: Page) => page.getByRole("region", { name: "참여자" }).getByRole("listitem");
const group = (page: Page, status: string) => page.getByRole("region", { name: "참여자" }).getByRole("list", { name: status });

test("두 사람이 참여하고, 먼저 갈 사람이 출발하면 다음 사람으로 넘어간다", async ({ browser }) => {
  test.setTimeout(45_000);
  const a = await phone(browser), b = await phone(browser);
  const url = await create(a);
  await join(a, "민수", "모란"); // 23:47
  await b.goto(url);
  const received: string[] = []; b.on("response", async (r) => { if (r.url().includes("/api/")) received.push(await r.text().catch(() => "")); });
  await join(b, "지연", "정왕");
  await expect(people(b)).toHaveCount(2);
  await expect(people(b).nth(0)).toContainText("지연 (나)"); await expect(people(b).nth(1)).toContainText("민수");
  expect(received.join("")).toContain("정왕"); expect(received.join("")).not.toContain("모란");
  await expect(b.getByRole("button", { name: "모임 정보 바꾸기" })).toHaveCount(0);

  await b.getByRole("button", { name: "출발했어요" }).click();
  await expect(b.getByRole("button", { name: "출발 취소" })).toBeVisible();
  await expect(group(a, "출발했어요")).toContainText("지연", { timeout: 15_000 }); // 새로 고치지 않아도 10초 안에 바뀐다
  await expect(a.getByRole("heading", { level: 2 }).first()).toContainText("민수 님이 23:47에 먼저 일어나요");

  await a.getByRole("button", { name: "결과 복사" }).click();
  await expect(a.getByText("결과를 복사했어요")).toBeVisible();
  expect(await clip(a)).toBe("[송년회] 첫 출발 23:47 민수\n시간표 기준이라 실제 운행과 다를 수 있어요");

  await b.getByRole("button", { name: "출발 취소" }).click();
  await b.getByRole("button", { name: "모임에서 나가기" }).click(); await b.getByRole("dialog", { name: "모임에서 나가기" }).getByRole("button", { name: "모임에서 나가기" }).click();
  await expect(people(b)).toHaveCount(1); await expect(b.getByRole("button", { name: "참여하기" })).toBeVisible();
});

test("시각을 모르는 사람이 있으면 제목과 복사한 글에서 알린다", async ({ browser }) => {
  const a = await phone(browser), b = await phone(browser);
  const url = await create(a); await join(a, "민수", "모란");
  await b.goto(url);
  await b.getByLabel("별명").fill("지연"); await station(b, "집 근처", "강남"); await b.getByRole("button", { name: "참여하기" }).click();
  await expect(b.getByText("확인된 사람 중 첫 출발")).toBeVisible();
  await expect(b.getByText("지연 님의 시각을 몰라요. 더 일찍 나가야 할 수 있어요.")).toBeVisible();
  await b.getByRole("button", { name: "결과 복사" }).click(); await expect(b.getByText("결과를 복사했어요")).toBeVisible();
  expect(await clip(b)).toContain("지연 님의 시각을 몰라요");
  // 직접 입력으로 바꾸면 경고가 사라진다
  await b.getByRole("button", { name: "내 정보 바꾸기" }).click();
  await b.getByText("나갈 시각 직접 입력").click();
  await b.getByLabel("나갈 시각", { exact: true }).fill("22:30"); await b.getByRole("button", { name: "내 정보 저장" }).click();
  await expect(b.getByRole("heading", { level: 2 }).first()).toContainText("지연 님이 22:30에 먼저 일어나요"); await expect(b.getByText("님의 시각을 몰라요")).toHaveCount(0);
  await expect(people(b).first()).toContainText("직접 입력");
});

test("복구 링크로 다른 브라우저에서 이어 쓰고, 주소에서 토큰이 사라진다", async ({ browser }) => {
  const a = await phone(browser), c = await phone(browser);
  await create(a); await join(a, "민수", "모란");
  await a.getByRole("button", { name: "내 링크 복사" }).click(); await expect(a.getByText("내 링크를 복사했어요")).toBeVisible();
  const link = await clip(a); expect(link).toMatch(/\/m\/[\w-]{32}#member=[\w-]{32}$/);
  const requested: string[] = []; c.on("request", (r) => requested.push(r.url()));
  await c.goto(link);
  await expect(c.getByRole("heading", { name: "나는 23:47에 나가요" })).toBeVisible();
  expect(c.url()).not.toContain("#"); expect(requested.join()).not.toContain(link.split("=")[1]);
  await expect(c.getByRole("region", { name: "방장 메뉴" })).toHaveCount(0);
  const [cookie] = await c.context().cookies(new URL(link).origin + `/api/rooms/${link.match(/m\/([\w-]+)/)![1]}`);
  expect(cookie).toMatchObject({ name: "member", httpOnly: true, secure: true, sameSite: "Lax" });
  // 새로 만들면 이전 링크는 못 쓴다
  await a.reload(); await a.getByRole("button", { name: "내 링크 만들기" }).click(); await a.getByRole("dialog").getByRole("button", { name: "내 링크 만들기" }).click(); await expect(a.getByRole("button", { name: "내 링크 복사" })).toBeVisible();
  const d = await phone(browser); await d.goto(link); await expect(d.getByText("더 이상 쓸 수 없는 링크예요")).toBeVisible();
});

test("방장은 모임을 바꾸고 지운다", async ({ browser }) => {
  const a = await phone(browser), b = await phone(browser);
  const url = await create(a); await b.goto(url);
  await a.getByRole("button", { name: "모임 정보 바꾸기" }).click(); 
  // 안에서 연 역 고르기를 닫아도 바꾸던 창은 남는다
  await a.getByRole("button", { name: "모임 장소" }).click(); await a.getByRole("dialog", { name: "모임 장소의 역" }).getByRole("button", { name: "닫기" }).click();
  await a.getByLabel("모임 이름").fill("신년회"); await a.getByRole("button", { name: "모임 정보 저장" }).click();
  await expect(a.getByText("신년회")).toBeVisible();
  await a.getByRole("button", { name: "모임 지우기" }).click(); await a.getByRole("dialog").getByRole("button", { name: "모임 지우기" }).click();
  await expect(a.getByText("모임을 지웠어요")).toBeVisible(); await b.reload(); await expect(b.getByText("모임을 찾을 수 없어요")).toBeVisible();
});

test("모임 날 밤이 지나면 끝난 모임으로 안내한다", async ({ page }) => {
  const view = (now: string) => ({ now, dataDate: "2026-12-23", isHost: false, room: { title: "송년회", date: "2026-12-23", origin: "강남", walk: 10 }, members: [] });
  let now = "2026-12-23T18:59:00Z"; // 새벽 3시 59분
  await page.route("**/api/rooms/**", (r) => r.fulfill({ json: view(now) }));
  await page.goto(`/m/${"x".repeat(32)}`); await expect(page.getByRole("button", { name: "참여하기" })).toBeVisible();
  now = "2026-12-23T19:00:00Z"; await page.reload(); await expect(page.getByText("12월 23일 수요일 밤 모임이었어요")).toBeVisible();
});

test("캘린더 파일은 로그인 정보 없이 전용 주소로 열린다", async ({ browser, playwright }) => {
  const a = await phone(browser); await create(a); await join(a, "민수", "모란");
  const [res] = await Promise.all([a.waitForResponse((r) => r.url().endsWith("/calendar") && r.request().method() === "POST"), a.getByRole("button", { name: "캘린더에 추가" }).click()]);
  const { url } = await res.json(); const anon = await playwright.request.newContext({ baseURL: new URL(a.url()).origin });
  const file = await anon.get(url); expect(file.headers()["content-type"]).toBe("text/calendar; charset=utf-8");
  const text = await file.text(); expect(text).toContain("SUMMARY:송년회 나갈 시각"); expect(text).not.toContain("모란");
  expect((await anon.get("/api/calendar/nope")).status()).toBe(404);
});

test("데모에서 시각을 바꾸면 상태와 첫 출발이 바뀐다", async ({ page }) => {
  await page.goto("/demo");
  const head = page.getByRole("heading", { level: 2 }).first(), at = (time: string) => page.locator("fieldset:visible").getByText(time);
  await expect(head).toContainText("민수 님이 23:09에 먼저 일어나요"); await expect(people(page)).toHaveCount(4); await expect(group(page, "슬슬 준비하세요")).toContainText("민수 (나)");
  await at("23:10").click(); await expect(group(page, "지금 출발하세요")).toContainText("민수 (나)");
  await page.getByRole("button", { name: "출발했어요" }).click(); await expect(head).toContainText("지연 님이 23:25에 먼저 일어나요");
  await page.getByRole("button", { name: "출발 취소" }).click(); await at("23:22").click(); await expect(page.getByText("민수 님은 계산된 지하철 막차를 타기 어려워요")).toBeVisible();
  await expect(page.getByRole("group", { name: "데모용 시각" })).toBeVisible();
});

test("같은 곳에서 방을 너무 많이 만들면 막는다", async ({ request }) => {
  const make = () => request.post("/api/rooms", { data: { title: "", date: DATE, origin: "강남", walk: 10 }, headers: { "x-forwarded-for": ip } }), ip = `limit-${Math.random()}`;
  for (let i = 0; i < 10; i++) expect((await make()).status()).toBe(200);
  expect((await make()).status()).toBe(429);
});

test("모임 페이지는 검색에 잡히지 않는다", async ({ request }) => {
  const r = await request.get("/m/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");
  expect(r.headers()["x-robots-tag"]).toBe("noindex"); expect(r.headers()["referrer-policy"]).toBe("no-referrer");
});
