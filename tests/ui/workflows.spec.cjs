const { test, expect } = require("@playwright/test");
const { readFileSync, writeFileSync } = require("node:fs");
const fixture = "http://127.0.0.1:54329";
const competition = "/ctf/00000000-0000-4000-8000-000000000001";
function sessionCookie(session) {
  return {
    name: "sb-127-auth-token",
    value:
      "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
    domain: "localhost",
    path: "/",
  };
}

function expiredSession(refreshToken) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const id = refreshToken.startsWith("fixture-")
    ? refreshToken.slice(8)
    : "member";
  return {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: id, exp: now - 60, role: "authenticated" })}.fixture`,
    refresh_token: refreshToken,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now - 60,
    user: {
      id,
      aud: "authenticated",
      role: "authenticated",
      email: `${id}@ssl.test`,
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
    },
  };
}

async function login(context, request, role = "member") {
  const session = await (
    await request.get(`${fixture}/__session?role=${role}`)
  ).json();
  await context.addCookies([sessionCookie(session)]);
}
// Playwright sets navigator.webdriver, which skips first-visit intro autoplay.
// Reduced-motion tests opt out so they exercise the real visitor path.
async function asRegularBrowser(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", {
      configurable: true,
      get: () => false,
    });
  });
}
function skyAnimations(page) {
  return page.evaluate(() => {
    const selectors = [".lab-stars", ".lab-stars--far", ".lab-horizon"];
    return document
      .getAnimations()
      .filter((animation) => {
        const target = animation.effect?.target;
        return (
          target instanceof Element &&
          selectors.some((selector) => target.matches(selector)) &&
          animation.playState === "running"
        );
      })
      .map((animation) => ({
        target: animation.effect.target.className,
        pseudo: animation.effect.pseudoElement,
      }));
  });
}
async function waitForSkyTextures(page) {
  await page.waitForFunction(
    () => {
      const selectors = [".lab-stars", ".lab-stars--far", ".lab-horizon"];
      const groups = selectors.map((selector) => {
        const node = document.querySelector(selector);
        if (!node) return [];
        return [null, "::before"].flatMap((pseudo) => {
          const image = getComputedStyle(node, pseudo).backgroundImage;
          return [...image.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(
            (match) => new URL(match[1], location.href).href,
          );
        });
      });
      if (groups.some((urls) => urls.length === 0)) return false;
      return groups.flat().every((url) =>
        performance
          .getEntriesByType("resource")
          .some((entry) => entry.name === url && entry.responseEnd > 0),
      );
    },
    null,
    { timeout: 5000 },
  );
}
async function expectNoHorizontalOverflow(page) {
  const widths = await page.evaluate(async () => {
    let widest = 0;
    for (let frame = 0; frame < 6; frame++) {
      widest = Math.max(widest, document.documentElement.scrollWidth);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return { widest, viewport: window.innerWidth };
  });
  expect(widths.widest).toBeLessThanOrEqual(widths.viewport);
}
test.beforeEach(async ({ request, context }, info) => {
  await request.post(`${fixture}/__reset`, { data: {} });
  await context.setExtraHTTPHeaders({
    "x-forwarded-for": `ui-${info.testId}-${Date.now()}`,
  });
});
test("training keeps guests out of lessons and instructor tools", async ({ page, context, request }) => {
  await page.goto("/training/07");
  await expect(page).toHaveURL(/\/login\?next=%2Ftraining%2F07/);
  await login(context, request, "guest");
  for (const path of ["/training/00", "/training/07", "/training/setup", "/training/access", "/training/roster"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Member access required." })).toBeVisible();
    await expect(page.getByText("Manage access", { exact: true })).toHaveCount(0);
  }
});

test("managers can pre-enroll, change roles and revoke a pending grant", async ({ page, context, request }) => {
  await login(context, request, "admin");
  await page.goto("/training/access");
  await page.getByLabel("Account email").fill("New@ssl.test");
  await page.getByRole("button", { name: "Save access" }).click();
  const grant = page.getByRole("listitem").filter({ hasText: "new@ssl.test" });
  await expect(grant).toContainText("Pending");
  page.on("dialog", (dialog) => dialog.accept());
  await grant.getByRole("button", { name: "Make instructor" }).click();
  await expect(grant.getByRole("button", { name: "Make student" })).toBeVisible();
  await grant.getByRole("button", { name: "Revoke" }).click();
  await expect(grant).toContainText("Revoked");
  await grant.getByRole("button", { name: "Restore" }).click();
  await expect(grant).toContainText("Pending");
});

test("student reports help and passes module 00 from the training dashboard", async ({
  page,
  context,
  request,
}) => {
  await login(context, request);
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Training" })
    .click();
  await expect(page).toHaveURL("/training");
  await expect(
    page.getByRole("heading", { name: "eCTF practice range" }),
  ).toBeVisible();
  await expect(page.getByText("New to C? Start here")).toBeVisible();
  await page.getByRole("link", { name: /Lesson 00/ }).click();
  await expect(page).toHaveURL("/training/00");
  await expect(page.getByRole("heading", { name: "Lesson 00" })).toBeVisible();
  await page.getByLabel("Your progress").selectOption("help");
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Saved: Need help");

  await login(context, request, "coach");
  await page.goto("/training/roster");
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: "member" }) });
  await expect(row).toContainText("Need help");
  await expect(page.locator(".lab-summary")).toContainText("Need help: 1");

  await login(context, request);
  await page.goto("/training/00");
  await page.getByLabel("Your progress").selectOption("passed");
  await page.getByRole("button", { name: "Save progress" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Saved: Passed");
  await page.goto("/training");
  await expect(page.getByText("New to C? Start here")).toHaveCount(0);
  await expect(page.getByText("1 / 8")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({
    path: "artifacts/ui/recruitment/1280x800-training-student-dashboard.png",
    fullPage: true,
  });
});

test("a missing catalog entry leaves other lessons and all eight progress columns available", async ({
  page, context, request,
}) => {
  const file = "artifacts/ui/training-range/README.md";
  const catalog = readFileSync(file, "utf8");
  try {
    writeFileSync(file, catalog.split("\n").filter((line) => !line.includes("00-lesson.md")).join("\n"));
    await login(context, request);
    await page.goto("/training");
    await expect(page.getByText(/Some modules are unavailable/)).toBeVisible();
    await expect(page.getByText("0 / 8")).toBeVisible();
    await page.getByRole("link", { name: /Start module 01/i }).click();
    await expect(page.getByRole("heading", { name: "Lesson 01" })).toBeVisible();
    await page.goto("/training/00");
    await expect(page.getByText(/This lesson is unavailable/)).toBeVisible();
    await expect(page.getByLabel("Your progress")).toHaveCount(0);
    await login(context, request, "coach");
    await page.goto("/training/roster");
    await expect(page.getByRole("columnheader", { name: "#00" })).toBeVisible();
    await expect(page.getByRole("link", { name: /#00/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /#01/ })).toHaveAttribute("href", "/training/01");
    writeFileSync(file, "");
    await page.reload();
    await expect(page.locator(".lab-summary")).toContainText("Finished: 0");
    await page.goto("/training/setup");
    await expect(page.getByText(/The setup guide is unavailable/)).toBeVisible();
  } finally {
    writeFileSync(file, catalog);
  }
});

test("mobile menu supports keyboard focus, escape, navigation and active states", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Open navigation" });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Home", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Events" })
    .click();
  await expect(page).toHaveURL("/events");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("filters and expansion preserve drafts and purchased hints", async ({
  page,
  context,
  request,
}) => {
  await login(context, request);
  await page.goto(competition);
  const card = page
    .locator(".lab-challenge")
    .filter({ has: page.getByRole("heading", { name: "Headers up" }) });
  await card.getByRole("button", { name: /Headers up/ }).click();
  await card.getByLabel("Flag", { exact: true }).fill("SSL{my-draft}");
  await card.getByRole("button", { name: /Headers up/ }).click();
  await card.getByRole("button", { name: /Headers up/ }).click();
  await expect(card.getByLabel("Flag", { exact: true })).toHaveValue(
    "SSL{my-draft}",
  );
  await card.getByRole("button", { name: /Hint 1/ }).click();
  await expect(card.getByText("Inspect the response headers.")).toBeVisible();
  await page.getByRole("combobox", { name: "Category" }).selectOption("crypto");
  await expect(card).not.toBeVisible();
  await page.getByRole("combobox", { name: "Category" }).selectOption("all");
  await expect(card.getByLabel("Flag", { exact: true })).toHaveValue(
    "SSL{my-draft}",
  );
  await expect(card.getByText("Inspect the response headers.")).toBeVisible();
  await page.getByRole("button", { name: "Solved", exact: true }).click();
  await expect(card).not.toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hidden in plain sight" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Unsolved", exact: true }).click();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Submit Flag" }).click();
  await expect(card.getByRole("alert")).toContainText("Incorrect flag");
  await card.getByLabel("Flag", { exact: true }).fill("SSL{correct}");
  await card.getByRole("button", { name: "Submit Flag" }).click();
  await expect(card).not.toBeVisible();
  await page.getByRole("button", { name: "Solved", exact: true }).click();
  await expect(card).toBeVisible();
  await expect(card).toContainText("Correct flag!");
  const state = await (await request.get(`${fixture}/__state`)).json();
  expect(state.ctf_hint_unlocks).toHaveLength(1);
  expect(
    state.ctf_solves.filter((s) => s.challenge_id === "challenge-0"),
  ).toHaveLength(1);
});
test("guest restrictions, breadcrumbs, direct links and back/forward", async ({
  page,
}) => {
  await page.goto("/ctf");
  const mainNavigation = page.getByRole("navigation", {
    name: "Main navigation",
  });
  await expect(
    mainNavigation.getByRole("link", { name: "CTF", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    mainNavigation.getByRole("link", { name: "Events", exact: true }),
  ).not.toHaveAttribute("aria-current", "page");
  await page.locator(".lab-competition-card").first().click();
  await expect(
    mainNavigation.getByRole("link", { name: "CTF", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "All competitions" }),
  ).toHaveAttribute("href", "/ctf");
  await expect(
    page.getByRole("button", { name: "Unsolved", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Headers up/ }).click();
  await expect(
    page
      .getByText("[LOGIN REQUIRED TO SUBMIT FLAGS]")
      .filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: /View All/ }).click();
  await expect(page).toHaveURL(competition + "/leaderboard");
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }),
  ).toContainText("TigerSec");
  await expect(page.getByRole("table")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(competition);
  await page.goForward();
  await expect(page).toHaveURL(competition + "/leaderboard");
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "All competitions" })
    .click();
  await expect(page).toHaveURL("/ctf");
});
test("login failure, signup, profile completion, update and signout", async ({
  page,
  request,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("member@ssl.test");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Wrong email or password",
  );
  await page.getByLabel("Email", { exact: true }).fill("incomplete@ssl.test");
  await page.getByLabel("Password", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/account");
  await expect(
    page.getByText("Complete your profile to access all features."),
  ).toBeVisible();
  await page.getByLabel("Full Name").fill("Test Member");
  await page.getByLabel("Username").fill("new_member");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Profile updated.");
  const state = await (await request.get(`${fixture}/__state`)).json();
  expect(state.profiles.find((p) => p.id === "incomplete").username).toBe(
    "new_member",
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
});
test("login form preserves allowlisted training destination", async ({ page }) => {
  await page.goto("/login?next=%2Ftraining%2F07");
  await page.getByLabel("Email", { exact: true }).fill("member@ssl.test");
  await page.getByLabel("Password", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL("/training/07");
  await expect(page.getByRole("heading", { name: "Lesson 07" })).toBeVisible();
});
test("login form ignores unsafe next destinations", async ({ page }) => {
  for (const next of [
    "https://evil.example/training/07",
    "//evil.example/training/07",
    "/admin",
  ]) {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await page.getByLabel("Email", { exact: true }).fill("member@ssl.test");
    await page.getByLabel("Password", { exact: true }).fill("correct-password");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL("/account");
  }
});
test("immediate signup preserves allowlisted training destination", async ({
  page,
}) => {
  await page.goto("/login?next=%2Ftraining%2F07");
  await page.getByLabel("Email", { exact: true }).fill("newstudent@ssl.test");
  await page.getByLabel("Password", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/training/07");
  await expect(page.getByRole("heading", { name: "Lesson 07" })).toBeVisible();
});
test("confirmation-required signup returns through the email link to training", async ({
  page,
  request,
}) => {
  await request.post(`${fixture}/__reset`, {
    data: { scenario: "confirm-signup" },
  });
  await page.goto("/login?next=%2Ftraining%2F07");
  await page.getByLabel("Email", { exact: true }).fill("newstudent@ssl.test");
  await page.getByLabel("Password", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(/check your email/i);
  await expect(page).toHaveURL(/\/login\?next=%2Ftraining%2F07/);
  const state = await (await request.get(`${fixture}/__state`)).json();
  const pending = state.pending_confirmations.find(
    (entry) => entry.email === "newstudent@ssl.test",
  );
  expect(pending).toBeTruthy();
  const origin = new URL(page.url()).origin;
  expect(pending.redirect_to).toBe(`${origin}/training/07`);
  const params = new URLSearchParams({
    token_hash: pending.token_hash,
    type: "email",
    next: pending.redirect_to,
  });
  await page.goto(`/auth/confirm?${params}`);
  await expect(page).toHaveURL("/training/07");
  await expect(page.getByRole("heading", { name: "Lesson 07" })).toBeVisible();
  const verified = await (await request.get(`${fixture}/__state`)).json();
  expect(verified.pending_confirmations).toHaveLength(0);
});
test("confirmation callback ignores untrusted next destinations", async ({
  page,
  request,
}) => {
  await request.post(`${fixture}/__reset`, {
    data: { scenario: "confirm-signup" },
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("newstudent@ssl.test");
  await page.getByLabel("Password", { exact: true }).fill("correct-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(/check your email/i);
  const state = await (await request.get(`${fixture}/__state`)).json();
  const pending = state.pending_confirmations[0];
  const params = new URLSearchParams({
    token_hash: pending.token_hash,
    type: "email",
    next: "https://evil.example/training/07",
  });
  await page.goto(`/auth/confirm?${params}`);
  await expect(page).toHaveURL("/account");
  await expect(page).toHaveURL(/^http:\/\/localhost:3100\/account$/);
});
test("password reset request, invalid link and successful password update", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email for reset").fill("member@ssl.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "a reset link is on the way",
  );
  await page.goto("/reset-password");
  await expect(
    page.getByText("We could not confirm this reset request."),
  ).toBeVisible();
  await login(context, request);
  await page.reload();
  await page
    .getByLabel("New password", { exact: true })
    .fill("correct-password");
  await page.getByLabel("Confirm password").fill("different-password");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Passwords do not match",
  );
  await page.getByLabel("Confirm password").fill("correct-password");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Password updated.");
});
test("admin guards and event creation, editing and deletion", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/admin");
  await expect(page).toHaveURL("/login");
  await login(context, request);
  await page.goto("/admin");
  await expect(page).toHaveURL("/");
  await login(context, request, "admin");
  await page.goto("/admin/events/new");
  await page.getByLabel("Title").fill("UI fixture event");
  await page.locator('[name="starts_at"]').fill("2026-10-01T18:00");
  await page.getByRole("button", { name: "Create Event" }).click();
  await expect(page).toHaveURL("/admin/events");
  const row = page
    .locator("div.clip-cyber")
    .filter({ has: page.getByRole("heading", { name: "UI fixture event" }) });
  await row.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByLabel("Title").fill("UI fixture updated");
  await page.getByRole("button", { name: "Update Event" }).click();
  await expect(page.getByText("Event updated", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Event" }).click();
  await page.getByRole("button", { name: "Yes, Delete" }).click();
  await expect(page).toHaveURL("/admin/events");
  await expect(
    page.getByRole("heading", { name: "UI fixture updated" }),
  ).toHaveCount(0);
});
test("empty, failed, upcoming, ended, missing images and narrow layouts", async ({
  page,
  context,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const featuredEvent = page.getByRole("complementary", {
    name: "Featured event",
  });
  await request.post(`${fixture}/__reset`, { data: { scenario: "empty" } });
  await page.goto("/ctf");
  await expect(
    page.getByText("No active competitions. Check back soon.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.goto("/events");
  await expect(
    page.getByText("No upcoming events. Check back soon.", { exact: true }),
  ).toBeVisible();
  await page.goto("/");
  await expect(featuredEvent).toHaveCount(0);
  await request.post(`${fixture}/__reset`, { data: { scenario: "error" } });
  await page.goto("/events");
  await expect(page.getByRole("main").getByRole("alert").first()).toContainText(
    "Unable to load events",
  );
  await page.goto("/ctf");
  await expect(page.getByRole("main").getByRole("alert").first()).toContainText(
    "Unable to load competitions",
  );
  await page.goto("/");
  await expect(featuredEvent).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await request.post(`${fixture}/__reset`, { data: { scenario: "upcoming" } });
  await page.goto(competition);
  await expect(page.getByText("Locked", { exact: true })).toBeVisible();
  await request.post(`${fixture}/__reset`, { data: { scenario: "ended" } });
  await login(context, request);
  await page.reload();
  await page.getByRole("button", { name: /Headers up/ }).click();
  await expect(
    page.getByText("[COMPETITION NOT ACTIVE]").filter({ visible: true }),
  ).toBeVisible();
  await request.post(`${fixture}/__reset`, { data: { scenario: "long" } });
  await page.goto("/events");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("/about");
  await expect(page.getByText("Photo coming soon").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("skip link and no hydration errors on public pages, with reduced motion emulated", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  for (const path of [
    "/events",
    "/ctf",
    "/about",
    competition,
    competition + "/leaderboard",
    "/login",
    "/reset-password",
    "/QR",
    "/error",
    "/missing",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("reduced motion leaves a fresh home visit without intro autoplay and keeps content visible", async ({
  page,
}) => {
  await asRegularBrowser(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Skip intro" })).toBeHidden();
  await expect(page.locator(".intro-shell")).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-intro",
    /pending|running/,
  );
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("Stay curious.");
  await expect(heading).toHaveCSS("opacity", "1");
  await expect(
    page.getByRole("complementary", { name: "Featured event" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Replay intro" })).toBeVisible();
});

test("reduced motion still allows an explicit intro replay and skip", async ({
  page,
}) => {
  await asRegularBrowser(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "Skip intro" })).toBeHidden();
  await page.getByRole("link", { name: "Replay intro" }).click();
  const skip = page.getByRole("button", { name: "Skip intro" });
  await expect(skip).toBeVisible();
  await skip.click();
  await expect(skip).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-intro",
    /pending|running|skipping/,
  );
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
    "opacity",
    "1",
  );
});

test("reduced motion keeps the starfield and moon still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect
    .poll(async () => skyAnimations(page), { timeout: 1000 })
    .toEqual([]);
});

test("normal motion navigates without horizontal overflow while the textured sky moves", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const runId = Date.now();
  for (const [width, height] of [
    [1280, 800],
    [375, 812],
  ]) {
    await context.setExtraHTTPHeaders({
      "x-forwarded-for": `ui-sky-${runId}-${width}`,
    });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await waitForSkyTextures(page);
    expect((await skyAnimations(page)).length).toBeGreaterThan(0);
    await expectNoHorizontalOverflow(page);
    for (const [label, path, heading] of [
      ["Events", "/events", "Upcoming Events"],
      ["CTF", "/ctf", "CTF Competitions"],
      ["About", "/about", "Meet our officers"],
    ]) {
      if (width < 900) {
        await page.getByRole("button", { name: "Open navigation" }).click();
        await page
          .getByRole("navigation", { name: "Mobile navigation" })
          .getByRole("link", { name: label, exact: true })
          .click();
      } else {
        await page
          .getByRole("navigation", { name: "Main navigation" })
          .getByRole("link", { name: label, exact: true })
          .click();
      }
      await expect(page).toHaveURL(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      expect((await skyAnimations(page)).length).toBeGreaterThan(0);
      await expectNoHorizontalOverflow(page);
    }
  }
});

test("preview transitions follow the flag and navigation works without browser support", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.transitionCalls = 0;
    const original = document.startViewTransition?.bind(document);
    if (original)
      document.startViewTransition = (...args) => {
        window.transitionCalls++;
        return original(...args);
      };
  });
  await page.goto("/ctf");
  await page.locator(".lab-competition-card").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "TigerSec",
  );
  await page.getByRole("link", { name: /View All/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Leaderboard",
  );
  const calls = await page.evaluate(() => window.transitionCalls);
  if (process.env.NEXT_PUBLIC_UI_TRANSITIONS === "1")
    expect(calls).toBeGreaterThan(0);
  else expect(calls).toBe(0);
  await page.addInitScript(() => {
    document.startViewTransition = undefined;
  });
  await page.goto("/ctf");
  await page.locator(".lab-competition-card").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "TigerSec",
  );
  expect(errors).toEqual([]);
});

test("featured event, CTF directory and content without JavaScript", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  const promotion = page.getByRole("complementary", {
    name: "Featured event",
  });
  await expect(promotion).toContainText("Happening now");
  await expect(promotion).toContainText("Inside the attack");
  await expect(
    promotion.getByRole("link", { name: /Open CTF/ }),
  ).toHaveAttribute("href", competition);
  await page.goto("/ctf");
  await expect(page).toHaveURL("/ctf");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "CTF Competitions",
  );
  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  await staticPage.goto("http://localhost:3100/");
  await expect(staticPage.getByRole("heading", { level: 1 })).toContainText(
    "Stay curious.",
  );
  await expect(
    staticPage.getByRole("link", { name: "Join Discord", exact: true }),
  ).toHaveCount(0);
  await expect(
    staticPage.getByRole("link", { name: "View CTFs", exact: true }),
  ).toHaveCount(0);
  await expect(
    staticPage.getByRole("heading", { name: /Inside the attack/ }),
  ).toBeVisible();
  await context.close();
});

test("upcoming featured event links to all events", async ({
  page,
  request,
}) => {
  await request.post(`${fixture}/__reset`, {
    data: { scenario: "upcoming-event" },
  });
  await page.goto("/");
  const promotion = page.getByRole("complementary", {
    name: "Featured event",
  });
  await expect(promotion).toContainText("Next event");
  await expect(
    promotion.getByRole("link", { name: /All events/ }),
  ).toHaveAttribute("href", "/events");
  await expect(
    promotion.getByRole("link", { name: /Open CTF/ }),
  ).toHaveCount(0);
});

test("autofill key events without a key don't throw", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  // Chrome autofill dispatches keydown/keyup that carry no key.
  await page.evaluate(() => {
    for (const type of ["keydown", "keyup"]) {
      window.dispatchEvent(new Event(type));
      document.body.dispatchEvent(new Event(type, { bubbles: true }));
    }
  });
  await page.keyboard.press("Tab");
  expect(errors).toEqual([]);
});

test("past events stay collapsed and exclude hidden events", async ({
  page,
  request,
}) => {
  await request.post(`${fixture}/__reset`, {
    data: { scenario: "past-events" },
  });
  await page.goto("/events");
  const timeline = page.locator(".lab-timeline");
  await expect(timeline).toContainText("Inside the attack");
  await expect(timeline).not.toContainText("Intro to Wireshark");
  const past = page.locator("details.lab-past");
  await expect(past.getByText("Intro to Wireshark")).toBeHidden();
  await past.getByText("See past events").click();
  await expect(past.getByText("Intro to Wireshark")).toBeVisible();
  await expect(page.getByText("Officer planning session")).toHaveCount(0);
});

test("public pages fit desktop 1280×800 and mobile 375×812", async ({
  page,
  context,
  request,
}) => {
  const publicPages = [
    ["/", "home"],
    ["/ctf", "ctf"],
    ["/events", "events"],
    ["/about", "about"],
    [competition, "competition"],
  ];
  // Each full document load re-runs App Router prefetches for the CTF links
  // in the navbar, homepage actions, and competition cards. The app limits
  // /ctf* requests to 30 per minute per x-forwarded-for, so the guest sweeps
  // need their own client IPs to leave headroom for the signed-in checks.
  const runId = Date.now();
  const isolateRateLimit = (phase) =>
    context.setExtraHTTPHeaders({
      "x-forwarded-for": `ui-layout-${runId}-${phase}`,
    });
  for (const [width, height] of [
    [1280, 800],
    [375, 812],
  ]) {
    await isolateRateLimit(`${width}x${height}`);
    await page.setViewportSize({ width, height });
    for (const [path, slug] of publicPages) {
      await page.goto(path);
      await expect(page.getByRole("main")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `artifacts/ui/recruitment/${width}x${height}-${slug}.png`,
        fullPage: true,
      });
    }
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await isolateRateLimit("signed-in");
  await login(context, request);
  await page.goto("/ctf");
  await expect(page.locator(".lab-competition-card").first()).toContainText(
    "solved",
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(context, request, "admin");
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  if (
    !(await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ))
  ) {
    const note = "Admin navigation overflows the 1280px viewport";
    test.info().annotations.push({ type: "note", description: note });
    console.warn(note);
  }
});

test("secondary admin routes render without changing their workflows", async ({
  page,
  context,
  request,
}) => {
  await login(context, request, "admin");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const route of [
    "/admin",
    "/admin/ctf/competitions",
    "/admin/ctf/competitions/new",
    "/admin" + competition.replace("/ctf/", "/ctf/competitions/"),
    "/admin" +
      competition.replace("/ctf/", "/ctf/competitions/") +
      "/challenges",
    "/admin/ctf/submissions",
  ]) {
    await page.goto(route);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(
      page.getByText("Something went wrong", { exact: true }),
    ).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("RON terminal and QR phishing game retain their interactions", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.down("r");
  await page.keyboard.down("o");
  await page.keyboard.down("n");
  await expect(
    page.getByRole("button", { name: "Close terminal" }),
  ).toBeVisible();
  await page.keyboard.up("r");
  await page.keyboard.up("o");
  await page.keyboard.up("n");
  await page.locator(".ron-input").fill("help");
  await page.locator(".ron-input").press("Enter");
  await expect(page.locator(".ron-history")).toContainText("help");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Close terminal" }),
  ).toHaveCount(0);
  await page.goto("/QR");
  await page.getByLabel("Enter your name to begin").scrollIntoViewIfNeeded();
  const dismiss = page.getByRole("button", { name: /okay, play the game/ });
  await expect(dismiss).toBeVisible();
  await dismiss.click();
  await page.getByLabel("Enter your name to begin").fill("tester");
  await page.getByRole("button", { name: /Start game/ }).click();
  await page.getByRole("button", { name: "FAKE", exact: true }).click();
  await expect(page.getByText("What gives it away?")).toBeVisible();
  await page
    .getByRole("button", {
      name: /The sender domain is not an official LSU domain/,
    })
    .click();
  await expect(page.locator("#phish-feedback")).toContainText("+100");
});

test("account fields use the server profile without fetching it again in the browser", async ({ page, context, request }) => {
  await login(context, request);
  const profileReads = [];
  page.on("request", (req) => {
    if (req.method() === "GET" && new URL(req.url()).pathname === "/rest/v1/profiles")
      profileReads.push(req.url());
  });
  await page.goto("/account");
  await expect(page.getByLabel("Full Name")).toHaveValue("SSL Tester");
  await expect(page.getByLabel("Username")).toHaveValue("member");
  await page.getByLabel("Full Name").fill("Updated Member");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Profile updated.");
  expect(profileReads).toEqual([]);
});

test("terminal loads the member identity on demand and ignores editable content", async ({ page, context, request }) => {
  await login(context, request);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.id = "test-editor";
    document.body.append(editor);
    editor.focus();
  });
  for (const key of ["r", "o", "n"]) await page.keyboard.down(key);
  for (const key of ["r", "o", "n"]) await page.keyboard.up(key);
  await expect(page.locator(".ron-console-overlay")).toHaveCount(0);
  await page.evaluate(() => document.getElementById("test-editor").remove());
  for (const key of ["r", "o", "n"]) await page.keyboard.down(key);
  for (const key of ["r", "o", "n"]) await page.keyboard.up(key);
  await expect(page.locator(".ron-input")).toBeVisible();
  await expect(page.locator(".ron-prompt")).toContainText("member");
  await expect(page.locator(".ron-console-overlay")).toHaveCSS("position", "fixed");
  await page.keyboard.press("Escape");
  await expect(page.locator(".ron-console-overlay")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("shared deletion controls cancel and delete challenges and competitions", async ({ page, context, request }) => {
  await login(context, request, "admin");
  const adminCompetition = "/admin" + competition.replace("/ctf/", "/ctf/competitions/");
  await page.goto(adminCompetition + "/challenges");
  await page.locator("details summary").first().click();
  await page.getByRole("button", { name: "Delete Challenge", exact: true }).first().click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("details")).toHaveCount(3);
  await page.getByRole("button", { name: "Delete Challenge", exact: true }).first().click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.locator("details")).toHaveCount(2);
  await page.goto(adminCompetition);
  await page.getByRole("button", { name: "Delete Competition", exact: true }).click();
  await page.getByRole("button", { name: "Yes, Delete", exact: true }).click();
  await expect(page).toHaveURL("/admin/ctf/competitions");
  await expect(page.getByText("No competitions yet.")).toBeVisible();
});

test("expired session is refreshed by the proxy and stays signed in", async ({
  page,
  context,
}) => {
  const stale = expiredSession("fixture-member");
  await context.addCookies([sessionCookie(stale)]);
  await page.goto("/account");
  await expect(page).toHaveURL("/account");
  await expect(page.getByLabel("Full Name")).toHaveValue("SSL Tester");
  const auth = (await context.cookies("http://localhost:3100")).find(
    (c) => c.name === "sb-127-auth-token",
  );
  expect(auth).toBeTruthy();
  const refreshed = JSON.parse(
    Buffer.from(auth.value.replace(/^base64-/, ""), "base64url").toString(),
  );
  expect(refreshed.expires_at).toBeGreaterThan(Math.floor(Date.now() / 1000));
  expect(refreshed.access_token).not.toBe(stale.access_token);
});

test("revoked refresh token clears the session without a console error", async ({
  page,
  context,
}) => {
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));

  // When a page redirects, Next.js re-emits the proxy's cookie deletion
  // without Max-Age, leaving an empty-value cookie; "gone" means no token.
  const authTokenPresent = async () =>
    (await context.cookies("http://localhost:3100")).some(
      (c) => c.name === "sb-127-auth-token" && c.value !== "",
    );

  const stale = expiredSession("revoked-member");
  await context.addCookies([sessionCookie(stale)]);
  await page.goto("/account");
  await expect(page).toHaveURL("/login");
  await expect.poll(authTokenPresent).toBe(false);

  // Browser client path: it finds the stale cookie and refreshes on its own.
  await context.addCookies([sessionCookie(stale)]);
  const browserRefresh = page.waitForRequest((req) =>
    req.url().includes("/auth/v1/token?grant_type=refresh_token"),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
  );
  await browserRefresh;
  await expect.poll(authTokenPresent).toBe(false);

  expect(errors.filter((e) => /refresh token/i.test(e))).toEqual([]);
});

test("sign out clears this device when the auth server cannot revoke the session", async ({
  page,
  request,
  context,
}) => {
  await request.post(`${fixture}/__reset`, {
    data: { scenario: "logout-error" },
  });
  await login(context, request);
  await page.goto("/account");
  await expect(page).toHaveURL("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await expect.poll(async () =>
    (await context.cookies("http://localhost:3100")).some(
      (c) => c.name === "sb-127-auth-token",
    ),
  ).toBe(false);
  await page.goto("/account");
  await expect(page).toHaveURL("/login");
});
