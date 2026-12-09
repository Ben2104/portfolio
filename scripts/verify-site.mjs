// Browser verification loop for the portfolio. Drives real Chrome through Playwright, clicks around,
// asserts the behaviour the redesign promises and saves screenshots to look at.
//
//   node scripts/verify-site.mjs                      # http://localhost:3100, 1440 + 390
//   node scripts/verify-site.mjs --url http://localhost:3000 --out .verify
//
// Exit code is the number of failed checks, so it can sit in a fix-and-rerun loop.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const arg = (k, d) => {
  const i = process.argv.indexOf("--" + k);
  return i > -1 ? process.argv[i + 1] : d;
};
const URL_ = arg("url", "http://localhost:3100");
const OUT = arg("out", ".verify");
const SECTIONS = ["top", "intro", "about", "education", "skills", "experience", "selected", "contact"];
const RAIL = ["Home", "Intro", "About", "Education", "Skills", "Experience", "Projects", "Contact"];

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  -> " + detail : ""));
};

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

async function open(width, height, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...opts });
  // the Next dev badge sits over the bottom-left of the page and swallows clicks; it does not exist in production
  await ctx.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const s = document.createElement("style");
      s.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(s);
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });
  return { ctx, page, errors };
}

async function checkHistory(page, tag, reduced = false) {
  const section = page.locator("#experience");
  await section.evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "start" }));
  const orbit = section.getByRole("navigation", { name: "Work experience timeline" });
  const roles = [
    ["Teaching Assistant", "De Anza College", "Sep 2023 – Jun 2024"],
    ["Tech Support Volunteer", "De Anza College", "Dec 2023 – Jun 2024"],
    ["Instructional Student Assistant", "CSULB", "Aug 2025 – Present"],
    ["Webmaster", "ACM at CSULB", "Jan – May 2026"],
    ["Software Engineering Intern", "DFM Europe", "May – Aug 2026"],
    ["Project Manager", "AI Club at CSULB", "Jun 2026 – Present"],
    ["Full Stack Developer", "Netsservice", "Aug 2026 – Present"],
  ];
  const buttons = orbit.getByRole("button");
  check(`experience (${tag}): one button per role`, await buttons.count() === roles.length);
  if (reduced) {
    check(`experience (${tag}): reduced motion shows the role number without a canvas`,
      await orbit.locator(".xp__number").isVisible() && await page.locator("canvas").count() === 0);
  } else {
    const canvas = orbit.locator('[data-ready="1"] canvas');
    await canvas.waitFor({ timeout: 15000 });
    const transparent = await canvas.evaluate((el) => {
      const gl = el.getContext("webgl2");
      return gl?.getContextAttributes()?.alpha && gl.getParameter(gl.COLOR_CLEAR_VALUE)[3] === 0;
    });
    check(`experience (${tag}): the only canvas renders with a transparent background`,
      transparent && await page.locator("canvas").count() === 1);
  }
  const dir = OUT + "/" + tag.replace(" ", "-");
  mkdirSync(dir, { recursive: true });
  for (const [i, [role, org, dates]] of roles.entries()) {
    const position = String(i + 1).padStart(2, "0");
    const button = buttons.nth(i);
    if (i > 0 && reduced) {
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
    } else if (i > 0) {
      await section.evaluate((el, fraction) => window.scrollTo({
        top: window.scrollY + el.getBoundingClientRect().top + fraction * (el.offsetHeight - innerHeight),
        behavior: "instant",
      }), i / (roles.length - 1));
    }
    await section.getByRole("heading", { name: role, exact: true }).waitFor();
    check(`experience (${tag}): ${position} ${role}, ${org}, ${dates}`,
      await button.getAttribute("aria-current") === "step" &&
      await button.getAttribute("aria-label") === `Role ${i + 1} of 7, ${role}, ${org}` &&
      (await button.innerText()).startsWith(position) &&
      (await section.locator("article .mono").textContent()).startsWith(org + " · ") &&
      (await section.locator(".xp__when").textContent()) === `Role ${position} / 07 · ${dates}` &&
      (await orbit.locator(".xp__number").textContent()) === position);
    if (reduced && i === 0) await button.focus();
    if (i === 0 || i === roles.length - 1) {
      await settle(page, 900);
      await page.screenshot({ path: `${dir}/experience-${position}.png` });
    }
  }
  await buttons.first().click();
  await section.getByRole("heading", { name: roles[0][0], exact: true }).waitFor();
  check(`experience (${tag}): selecting the first marker returns to the oldest role`,
    await buttons.first().getAttribute("aria-current") === "step");
}

async function openArchive(page) {
  await page.getByRole("link", { name: /View all 10 projects/ }).click();
  await page.waitForURL("**/projects");
}

async function settle(page, ms = 1300) {
  await page.waitForTimeout(ms);
}

async function shotSections(page, dir, tag) {
  mkdirSync(dir, { recursive: true });
  for (const id of SECTIONS) {
    const el = page.locator("#" + id);
    if (!(await el.count())) continue;
    await page.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "instant", block: "start" }), id);
    await settle(page, 1100);
    await page.screenshot({ path: dir + "/" + tag + "-" + id + ".png" });
  }
}

// ---------- desktop ----------
{
  const { ctx, page, errors } = await open(1440, 900);
  await page.goto(URL_, { waitUntil: "networkidle" });
  await settle(page, 1800);

  // live date: matches the visitor's clock
  const shown = await page.locator("[data-live-date]").innerText();
  const expected = await page.evaluate(() => {
    const d = new Date();
    return new Intl.DateTimeFormat("en-US", { month: "long" }).format(d) + " / " + d.getFullYear();
  });
  check("hero date equals the live month / year", shown.trim().toLowerCase() === expected.toLowerCase(), shown.trim() + " vs " + expected);

  // nav: fixed and visible at every scroll depth
  const navTop = async () => (await page.locator("nav.gn").boundingBox())?.y;
  const t0 = await navTop();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await settle(page, 500);
  const t1 = await navTop();
  check("nav stays fixed at the top while scrolling", t0 !== undefined && t1 !== undefined && Math.abs(t1 - t0) < 12, t0 + " -> " + t1);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await settle(page, 400);

  // nav: every item scrolls to its section and becomes current
  for (let i = 0; i < RAIL.length; i++) {
    await page.getByRole("link", { name: RAIL[i], exact: true }).first().click();
    await page.waitForFunction((id) => {
      const current = document.querySelector("nav.gn a[aria-current=location]");
      const section = document.getElementById(id);
      return current?.hash === "#" + id && section && Math.abs(section.getBoundingClientRect().top) < 60;
    }, SECTIONS[i], { timeout: 15000 }).catch(() => {});
    const cur = await page.locator("nav.gn a[aria-current='location']").textContent().catch(() => "");
    const id = SECTIONS[i];
    const top = await page.evaluate((s) => document.getElementById(s)?.getBoundingClientRect().top, id);
    check("nav -> " + RAIL[i], cur === RAIL[i] && top !== undefined && Math.abs(top) < 60, "current=" + cur + " top=" + Math.round(top));
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const currentNav = page.locator("nav.gn a[aria-current=location]");
  await currentNav.filter({ hasText: /^Home$/ }).waitFor();

  // next / previous arrows step through the sections
  await page.getByRole("button", { name: "Next section" }).click();
  await currentNav.filter({ hasText: /^Intro$/ }).waitFor();
  const afterNext = await page.locator("nav.gn a[aria-current='location']").textContent();
  await page.getByRole("button", { name: "Previous section" }).click();
  await currentNav.filter({ hasText: /^Home$/ }).waitFor();
  const afterPrev = await page.locator("nav.gn a[aria-current='location']").textContent();
  check("next / previous arrows move one section", afterNext === "Intro" && afterPrev === "Home", afterNext + " / " + afterPrev);

  check("home omits Open source", await page.locator("#opensource, nav.gn a[href='#opensource']").count() === 0);
  await checkHistory(page, "1440");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("no horizontal overflow at 1440", overflow <= 0, "overflow=" + overflow);

  await shotSections(page, OUT + "/1440", "d");
  check("no console or page errors at 1440", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- live date follows the calendar ----------
{
  const { ctx, page } = await open(1440, 900);
  await page.clock.install({ time: new Date(2026, 11, 31, 23, 59, 50) });
  await page.goto(URL_, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  const before = (await page.locator("[data-live-date]").innerText()).trim();
  await page.clock.runFor(20000);
  await page.waitForTimeout(300);
  const after = (await page.locator("[data-live-date]").innerText()).trim();
  check("hero date rolls over at midnight (Dec 2026 -> Jan 2027)", before.toLowerCase() === "december / 2026" && after.toLowerCase() === "january / 2027", before + " -> " + after);
  await ctx.close();
}

// ---------- mobile ----------
{
  const { ctx, page, errors } = await open(390, 844, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(URL_, { waitUntil: "networkidle" });
  await settle(page, 1800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("no horizontal overflow at 390", overflow <= 0, "overflow=" + overflow);
  await checkHistory(page, "390");
  await shotSections(page, OUT + "/390", "m");
  check("no console or page errors at 390", errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// ---------- projects on mobile and wide displays ----------
for (const width of [390, 2560]) {
  const { ctx, page, errors } = await open(width, width > 1000 ? 1440 : 844, { reducedMotion: "reduce" });
  await page.goto(URL_, { waitUntil: "networkidle" });
  await checkHistory(page, width + " reduced", true);
  mkdirSync(OUT + "/" + width, { recursive: true });
  if (width > 1000) await page.screenshot({ path: OUT + "/2560/experience.png" });

  await openArchive(page);
  check(`archive (${width}): home and experience links stay visible`,
    await page.getByRole("link", { name: "Home" }).isVisible() &&
    await page.getByRole("link", { name: "Work experience" }).isVisible());
  check(`archive (${width}): opens the dedicated archive screen`,
    await page.getByRole("heading", { name: "Project archive" }).isVisible());
  const row = page.getByRole("list", { name: "Projects", exact: true });
  const cards = row.getByRole("listitem");
  check(`archive (${width}): all ten projects appear`, await cards.count() === 10);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: OUT + "/" + width + "/archive.png" });
  check(`archive (${width}): no horizontal overflow`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("button", { name: "Team builds" }).click();
  await page.getByRole("button", { name: "Automation" }).click();
  check(`archive (${width}): empty filter combination shows an empty state`,
    await cards.count() === 0 && await page.getByText("No projects match this pair of filters.").isVisible());
  await page.getByRole("button", { name: "Solo builds" }).click();
  const filtered = await cards.allTextContents();
  check(`archive (${width}): collection and category filters combine`, filtered.length > 0 &&
    filtered.length < 10 && filtered.every((card) => card.includes("Automation") && card.includes("Solo build")));

  await cards.first().getByRole("link", { name: /View case study/ }).click();
  await page.waitForURL(/\/projects\/[^/]+$/);
  check(`archive (${width}): project links open a case study`, await page.getByRole("heading", { level: 1 }).isVisible());
  await page.getByRole("link", { name: "Back to archive" }).last().click();
  await page.waitForURL("**/projects");

  check(`archive (${width}): no retired timeline or canvas`,
    await page.getByText("Interactive experience timeline", { exact: true }).count() === 0 &&
    await page.locator("#experience-tunnel, .xp__orbit, canvas").count() === 0);
  check(`archive (${width}): no console or page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log("\n" + (results.length - failed) + "/" + results.length + " checks passed. Screenshots in " + OUT);
process.exit(failed);
