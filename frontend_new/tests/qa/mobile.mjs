import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright";
import { assessAiChatComposerNavigationGutter } from "./ai-chat-layout.ts";
import { installTelegramFixture } from "./telegram-fixture.mjs";

const PROFILES = [
  { id: "iphone-12-pro", width: 390, height: 844, safeAreaBottom: 34, safeAreaTop: 48 },
  { id: "iphone-15", width: 393, height: 852, safeAreaBottom: 34, safeAreaTop: 48 },
  { id: "iphone-15-pro-max", width: 430, height: 932, safeAreaBottom: 34, safeAreaTop: 48 },
  { id: "iphone-se", width: 375, height: 667, safeAreaBottom: 0, safeAreaTop: 24 },
];
const COLOR_SCHEMES = ["dark", "light"];
const LONG_CATEGORY_NAME = "GroceriesAndHouseholdSuppliesForTheEntireFamilyIncludingBulkPurchasesAndPantryRestocks";
const LONG_CATEGORY_PHRASE = "Transport and long-distance travel for work, family visits, and holidays";
const LONG_TAG_NAME = "very-long-system-generated-filter-tag-that-must-never-overflow-the-phone-screen";
const LONG_DRILLDOWN_TAG = "analytics-transaction-tag".repeat(40);
const LONG_UNBROKEN_TEXT = "ReceiptConfirmationCode".repeat(8);
const TELEGRAM_HOST_CONTROLS_MIN_TOP_PX = 96;
const FOCUSED_FIELD_MAX_TOP_PX = 192;
const THEME_PALETTES = {
  dark: {
    canvas: "rgb(13, 24, 33)",
    foreground: "rgb(245, 247, 250)",
    surface: "rgb(23, 35, 52)",
  },
  light: {
    canvas: "rgb(246, 248, 251)",
    foreground: "rgb(15, 23, 42)",
    surface: "rgb(255, 255, 255)",
  },
};

function buildFixtures() {
  const createdAt = new Date().toISOString();
  const categories = [
    {
      id: 401,
      name: LONG_CATEGORY_PHRASE,
      type: "EXPENSE",
      color: "#3b82f6",
      icon: "directions_car",
      parentCategoryId: null,
      orderIndex: 1,
      createdAt,
    },
    ...Array.from({ length: 12 }, (_, index) => ({
      id: 403 + index,
      name: `Mobile QA category ${index + 1}`,
      type: "EXPENSE",
      color: "#8b5cf6",
      icon: "category",
      parentCategoryId: null,
      orderIndex: index + 3,
      createdAt,
    })),
    {
      id: 402,
      name: LONG_CATEGORY_NAME,
      type: "EXPENSE",
      color: "#22c55e",
      icon: null,
      parentCategoryId: null,
      orderIndex: 2,
      createdAt,
    },
    {
      id: 420,
      name: "Mobile QA grouped category",
      type: "EXPENSE",
      color: "#a855f7",
      icon: "category",
      parentCategoryId: null,
      orderIndex: 2.5,
      createdAt,
    },
    {
      id: 421,
      name: "Mobile QA sub-category",
      type: "EXPENSE",
      color: "#a855f7",
      icon: "shopping_cart",
      parentCategoryId: 420,
      orderIndex: 2.6,
      createdAt,
    },
  ];
  const transactions = [
    {
      id: 9001,
      userId: 123456789,
      transactionDate: createdAt,
      amount: -12000,
      note: "Mobile QA transport payment",
      categoryId: 401,
      tags: ["commute", "qa", "travel", "mobile", "extra"],
      currency: "AED",
      smsText: null,
      messageId: null,
      createdAt,
      category: categories[0],
    },
    {
      id: 9002,
      userId: 123456789,
      transactionDate: createdAt,
      amount: -128.35,
      note: "Mobile QA grocery payment with a deliberately long description",
      categoryId: 402,
      tags: ["household", LONG_TAG_NAME],
      currency: "AED",
      smsText: null,
      messageId: null,
      createdAt,
      category: categories.find((category) => category.id === 402) ?? null,
    },
    {
      id: 9003,
      userId: 123456789,
      transactionDate: createdAt,
      amount: 17.5,
      note: "Mobile QA uncategorized payment",
      categoryId: null,
      tags: [],
      currency: "AED",
      smsText: null,
      messageId: null,
      createdAt,
      category: null,
    },
  ];

  return { categories, transactions };
}

async function installApiFixtures(page) {
  const { categories, transactions } = buildFixtures();
  const month = transactions[0].transactionDate.slice(0, 7);
  const transactionResponse = {
    data: transactions,
    hasMore: false,
    skip: 0,
    take: 50,
    totalCount: transactions.length,
  };
  const summaryResponse = {
    totalIncome: "17.50",
    totalExpenses: "12128.35",
    balance: "-12110.85",
    transactionCount: transactions.length,
  };
  const categoryBreakdownResponse = {
    data: [
      {
        categoryId: 401,
        categoryName: LONG_CATEGORY_PHRASE,
        categoryIcon: "directions_car",
        categoryColor: "#3b82f6",
        amount: "12000.00",
        transactionCount: 1,
        share: 0.9894,
      },
      {
        categoryId: 402,
        categoryName: LONG_CATEGORY_NAME,
        categoryIcon: null,
        categoryColor: "#22c55e",
        amount: "128.35",
        transactionCount: 1,
        share: 0.0106,
      },
    ],
  };
  const tagBreakdownResponse = {
    data: [
      {
        tag: "commute",
        amount: "12000.00",
        transactionCount: 1,
        share: 0.9894,
      },
      {
        tag: "qa",
        amount: "12000.00",
        transactionCount: 1,
        share: 0.9894,
      },
      {
        tag: LONG_DRILLDOWN_TAG,
        amount: "128.35",
        transactionCount: 1,
        share: 0.0106,
      },
    ],
  };
  const monthlyBreakdownResponse = {
    data: [
      {
        month,
        income: "17.50",
        expenses: "12128.35",
        balance: "-12110.85",
      },
    ],
  };

  await page.route(/\/api\/categories(?:\?.*)?$/, async (route) => {
    await route.fulfill({ contentType: "application/json", status: 200, body: JSON.stringify(categories) });
  });
  await page.route(/\/api\/tags(?:\?.*)?$/, async (route) => {
    await route.fulfill({
      contentType: "application/json",
      status: 200,
      body: JSON.stringify([
        "commute",
        "qa",
        "travel",
        "mobile",
        "extra",
        "household",
        ...Array.from({ length: 118 }, (_, index) => `mobile-qa-tag-${index + 1}`),
        LONG_TAG_NAME,
      ]),
    });
  });
  await page.route(/\/api\/transactions(?:\?.*)?$/, async (route) => {
    await route.fulfill({ contentType: "application/json", status: 200, body: JSON.stringify(transactionResponse) });
  });
  await page.route(/\/api\/transactions\/9002$/, async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({ status: 422, contentType: "text/plain", body: LONG_UNBROKEN_TEXT });
      return;
    }
    await route.fallback();
  });
  await page.route(/\/api\/transactions\/summary(?:\?.*)?$/, async (route) => {
    await route.fulfill({ contentType: "application/json", status: 200, body: JSON.stringify(summaryResponse) });
  });
  await page.route(/\/api\/transactions\/by-categories(?:\?.*)?$/, async (route) => {
    await route.fulfill({ contentType: "application/json", status: 200, body: JSON.stringify(categoryBreakdownResponse) });
  });
  await page.route(/\/api\/transactions\/by-tags(?:\?.*)?$/, async (route) => {
    await route.fulfill({ contentType: "application/json", status: 200, body: JSON.stringify(tagBreakdownResponse) });
  });
  await page.route(/\/api\/transactions\/by-months(?:\?.*)?$/, async (route) => {
    await route.fulfill({ contentType: "application/json", status: 200, body: JSON.stringify(monthlyBreakdownResponse) });
  });
  await page.route(/\/api\/chat$/, async (route) => {
    const payload = JSON.parse(route.request().postData() ?? "{}") ?? {};
    await route.fulfill({
      contentType: "application/json",
      status: 200,
      body: JSON.stringify({
        version: "v1",
        kind: "answer",
        message: [
          `Mobile QA answer: ${String(payload.message ?? "")}`,
          "### Spending summary",
          "Total: **AED 120** for *July*.",
          "- Groceries\n- Restaurants",
          "1. Compare June\n2. Review July",
          "Supporting detail.\n".repeat(64),
        ].join("\n\n"),
        visual: {
          kind: "bar",
          title: `Spending by category: ${LONG_CATEGORY_NAME}`,
          period: { fromDate: "2025-01-01", label: "2025 to 2026", toDate: "2026-12-31" },
          items: Array.from({ length: 20 }, (_, index) => ({
            label: `Category ${index + 1}`,
            values: [{ label: "Transaction count", value: { value: `${index + 1}.00`, display: `${index + 1} transactions` } }],
          })),
        },
      }),
    });
  });
}

async function launchBrowserWithFallback() {
  const options = {
    headless: true,
    args: ["--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-gpu"],
  };

  try {
    return await chromium.launch({ ...options, channel: "chrome" });
  } catch {
    return await chromium.launch(options);
  }
}

async function screenshot(page, directory, name) {
  await page.screenshot({ path: resolve(directory, `${name}.png`), fullPage: false });
}

async function assertNoHorizontalOverflow(page, label) {
  const result = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    viewportWidth: window.innerWidth,
    overflowingElements: [...document.querySelectorAll("body *")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          className: element.className instanceof SVGAnimatedString ? element.className.baseVal : String(element.className ?? ""),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          tagName: element.tagName.toLowerCase(),
          testId: element.getAttribute("data-testid"),
        };
      })
      .filter((element) => element.left < -1 || element.right > window.innerWidth + 1)
      .slice(0, 6),
    scrollWidth: document.documentElement.scrollWidth,
  }));

  const availableWidth = Math.max(result.clientWidth, result.viewportWidth);
  if (result.scrollWidth > availableWidth + 1) {
    throw new Error(
      `${label}: horizontal overflow (${result.scrollWidth}px > ${availableWidth}px): ${JSON.stringify(result.overflowingElements)}.`,
    );
  }
}

async function assertPanelHasNoHorizontalOverflow(panel, label) {
  const { clientWidth, scrollWidth } = await panel.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  if (scrollWidth > clientWidth + 1) {
    throw new Error(`${label}: horizontal overflow (${scrollWidth}px > ${clientWidth}px).`);
  }
}

async function assertThemeSurface(page, selector, expectedColor, label) {
  const actualColor = await page.locator(selector).evaluate((element) => window.getComputedStyle(element).backgroundColor);
  if (actualColor !== expectedColor) {
    throw new Error(`${label}: expected ${expectedColor}, received ${actualColor}.`);
  }
}

async function assertThemePalette(page, colorScheme) {
  const palette = THEME_PALETTES[colorScheme];
  const root = await page.locator('[data-testid="app-shell-root"]').evaluate((element) => {
    const styles = window.getComputedStyle(element);
    return {
      backgroundColor: styles.backgroundColor,
      color: styles.color,
      theme: document.documentElement.dataset.mtTheme,
    };
  });

  if (root.theme !== colorScheme || root.backgroundColor !== palette.canvas || root.color !== palette.foreground) {
    throw new Error(`Shared ${colorScheme} palette is not applied to the application shell: ${JSON.stringify(root)}.`);
  }
}

async function assertNativeDateControlContained(page, selector, label) {
  const result = await page.locator(selector).evaluate((input) => {
    const owner = input.closest("[data-native-date-control]");
    if (!owner) {
      return { hasOwner: false };
    }

    const inputRect = input.getBoundingClientRect();
    const ownerRect = owner.getBoundingClientRect();
    const inputStyles = window.getComputedStyle(input);
    const ownerStyles = window.getComputedStyle(owner);
    const display = owner.querySelector('[data-testid$="-display"]');

    return {
      displayIsPresent: display instanceof HTMLElement,
      hasOwner: true,
      inputBoxSizing: inputStyles.boxSizing,
      inputWithinOwner: inputRect.left >= ownerRect.left - 1 && inputRect.right <= ownerRect.right + 1,
      nativeInputOpacity: inputStyles.opacity,
      ownerOverflowX: ownerStyles.overflowX,
      ownerPosition: ownerStyles.position,
    };
  });

  if (
    !result.hasOwner ||
    !result.displayIsPresent ||
    result.inputBoxSizing !== "border-box" ||
    !result.inputWithinOwner ||
    result.nativeInputOpacity !== "0" ||
    result.ownerOverflowX !== "hidden" ||
    result.ownerPosition !== "relative"
  ) {
    throw new Error(`${label}: date field must render its own bounded visual surface and keep the native picker input transparent within it: ${JSON.stringify(result)}.`);
  }
}

async function assertDateFocusDoesNotMovePage(page, selector, label) {
  const initialPosition = await page.evaluate(() => {
    const main = document.querySelector('[data-testid="app-shell-main"]');
    if (!(main instanceof HTMLElement)) {
      throw new Error("Application scroll container is not available.");
    }

    main.scrollTop = 0;
    window.scrollTo(0, 0);
    return {
      documentScrollTop: document.scrollingElement?.scrollTop ?? 0,
      mainScrollTop: main.scrollTop,
    };
  });

  await page.locator(selector).evaluate((input) => input.focus({ preventScroll: true }));
  await page.waitForTimeout(250);

  const positionAfterFocus = await page.evaluate(() => ({
    documentScrollTop: document.scrollingElement?.scrollTop ?? 0,
    mainScrollTop: document.querySelector('[data-testid="app-shell-main"]')?.scrollTop ?? null,
  }));
  if (
    initialPosition.documentScrollTop !== 0 ||
    initialPosition.mainScrollTop !== 0 ||
    positionAfterFocus.documentScrollTop > 1 ||
    positionAfterFocus.mainScrollTop === null ||
    positionAfterFocus.mainScrollTop > 1
  ) {
    throw new Error(`${label}: focusing a native date control moved the page: ${JSON.stringify({ initialPosition, positionAfterFocus })}.`);
  }
}

async function assertWithinViewport(page, selector, label) {
  const box = await page.locator(selector).boundingBox();
  const viewport = await page.evaluate(() => ({ height: window.innerHeight, width: window.innerWidth }));

  if (!box || !viewport || box.x < 0 || box.y < 0 || box.x + box.width > viewport.width || box.y + box.height > viewport.height) {
    throw new Error(`${label}: ${selector} is not fully reachable in the viewport.`);
  }
}

async function assertBelowTelegramTopInset(page, selector, label) {
  const [box, insets] = await Promise.all([
    page.locator(selector).boundingBox(),
    page.evaluate(() => {
      const styles = window.getComputedStyle(document.documentElement);
      const telegramContentSafeTop = styles.getPropertyValue("--tg-content-safe-area-inset-top").trim();
      const moneyTrackSafeTop = styles.getPropertyValue("--mt-safe-area-inset-top").trim();

      return {
        moneyTrackSafeTop,
        safeTop: Number.parseFloat(telegramContentSafeTop),
        telegramContentSafeTop,
      };
    }),
  ]);

  const requiredTop = Math.max(insets.safeTop, TELEGRAM_HOST_CONTROLS_MIN_TOP_PX);
  if (!box || !Number.isFinite(insets.safeTop) || box.y < requiredTop) {
    throw new Error(
      `${label}: ${selector} is inside the Telegram service-control inset (${JSON.stringify({ box, requiredTop, ...insets })}).`,
    );
  }
}

async function assertDoesNotOverlap(page, upperSelector, lowerSelector, label) {
  const [upper, lower] = await Promise.all([
    page.locator(upperSelector).boundingBox(),
    page.locator(lowerSelector).boundingBox(),
  ]);

  if (!upper || !lower) {
    throw new Error(`${label}: expected controls were not rendered.`);
  }

  const overlaps = upper.x < lower.x + lower.width && upper.x + upper.width > lower.x && upper.y < lower.y + lower.height && upper.y + upper.height > lower.y;
  if (overlaps) {
    throw new Error(`${label}: ${upperSelector} overlaps ${lowerSelector}: ${JSON.stringify({ upper, lower })}.`);
  }
}

async function assertScrollable(page, selector, label, required = true) {
  const result = await page.locator(selector).evaluate((element) => {
    const scrollTopBefore = element.scrollTop;
    element.scrollTop = element.scrollHeight;
    const styles = window.getComputedStyle(element);
    const dialog = element.closest('[role="dialog"]');
    const dialogStyles = dialog ? window.getComputedStyle(dialog) : null;
    const dialogRect = dialog?.getBoundingClientRect();
    return {
      clientHeight: element.clientHeight,
      dialogHeight: dialogRect?.height ?? null,
      dialogMaxHeight: dialogStyles?.maxHeight ?? null,
      maxHeight: styles.maxHeight,
      stableViewportHeight: window.getComputedStyle(document.documentElement).getPropertyValue("--mt-viewport-stable-height"),
      scrollHeight: element.scrollHeight,
      scrollTopAfter: element.scrollTop,
      scrollTopBefore,
    };
  });

  const canScroll = result.scrollHeight > result.clientHeight && result.scrollTopAfter > result.scrollTopBefore;
  if (required && !canScroll) {
    throw new Error(`${label}: expected a usable scroll region, received ${JSON.stringify(result)}.`);
  }

  return canScroll;
}

async function assertTransactionAmountEditorFits(page, label) {
  const input = page.locator("#transaction-edit-amount");
  const amountToMeasure = "-150000.00";
  await input.fill(amountToMeasure);

  const result = await input.evaluate((element) => {
    if (!(element instanceof HTMLInputElement)) {
      return { isInput: false };
    }

    const styles = window.getComputedStyle(element);
    const context = document.createElement("canvas").getContext("2d");
    if (!context) {
      return { isInput: true, canMeasureText: false };
    }

    context.font = `${styles.fontWeight} ${styles.fontSize} ${styles.fontFamily}`;
    const textWidth = context.measureText(element.value).width;
    const lineHeight = Number.parseFloat(styles.lineHeight);
    const rect = element.getBoundingClientRect();

    return {
      canMeasureText: true,
      inputHeight: rect.height,
      inputWidth: rect.width,
      isInput: true,
      lineHeight,
      lineHeightIsExplicit: styles.lineHeight !== "normal",
      textWidth,
    };
  });

  if (
    !result.isInput ||
    !result.canMeasureText ||
    !result.lineHeightIsExplicit ||
    !Number.isFinite(result.lineHeight) ||
    Math.abs(result.inputHeight - result.lineHeight) > 1 ||
    result.textWidth > result.inputWidth
  ) {
    throw new Error(
      `${label}: the amount cursor needs a bounded text line and ${amountToMeasure} must fit without clipping: ${JSON.stringify(result)}.`,
    );
  }
}

async function assertAiChatFixedComposition(page, label) {
  const result = await page.evaluate(() => {
    const main = document.querySelector('[data-testid="app-shell-main"]');
    const header = document.querySelector('[data-testid="ai-chat-header"]');
    const composer = document.querySelector('[data-testid="ai-chat-composer"]');
    const input = document.querySelector('[data-testid="ai-chat-input"]');
    const navigation = document.querySelector('[data-testid="app-shell-nav"]');
    const reset = document.querySelector('[data-testid="ai-chat-reset-trigger"]');
    const send = document.querySelector('[data-testid="ai-chat-send"]');
    const timeline = document.querySelector('[data-testid="ai-chat-timeline"]');
    if (
      !(main instanceof HTMLElement) ||
      !(header instanceof HTMLElement) ||
      !(composer instanceof HTMLElement) ||
      !(input instanceof HTMLTextAreaElement) ||
      !(navigation instanceof HTMLElement) ||
      !(timeline instanceof HTMLElement)
    ) {
      return { controlsPresent: false };
    }

    main.scrollTop = 0;
    const headerBefore = header.getBoundingClientRect();
    const composerBefore = composer.getBoundingClientRect();
    const navigationRect = navigation.getBoundingClientRect();
    timeline.scrollTop = timeline.scrollHeight;
    const headerAfter = header.getBoundingClientRect();
    const composerAfter = composer.getBoundingClientRect();
    const bodyText = document.body.innerText;
    const rootStyles = window.getComputedStyle(document.documentElement);

    return {
      composerAboveNavigation: composerAfter.bottom <= navigationRect.top + 1,
      composerNavigationGap: navigationRect.top - composerAfter.bottom,
      composerStayedFixed: Math.abs(composerBefore.top - composerAfter.top) < 1,
      controlsPresent: true,
      headerStayedFixed: Math.abs(headerBefore.top - headerAfter.top) < 1,
      inputSkipsOuterFocusScroll: input.dataset.skipFocusPosition === "true",
      mainOverflowY: window.getComputedStyle(main).overflowY,
      mainScrollTop: main.scrollTop,
      pageGutterCssValue: rootStyles.getPropertyValue("--mt-page-gutter").trim(),
      pageGutterPx: Number.parseFloat(rootStyles.fontSize),
      pageScrollTop: window.scrollY,
      resetHasNoVisibleText: reset?.textContent?.trim() === "",
      sendHasNoVisibleText: send?.textContent?.trim() === "",
      timelineCanScroll: timeline.scrollHeight > timeline.clientHeight && timeline.scrollTop > 0,
      timelineOverflowY: window.getComputedStyle(timeline).overflowY,
      unwantedChromeAbsent:
        !bodyText.includes("Conversation") &&
        !bodyText.includes("Enter to send, Shift+Enter for a new line.") &&
        !bodyText.includes("How much did I spend this month?"),
    };
  });
  const gutter = assessAiChatComposerNavigationGutter(result);

  if (
    !result.controlsPresent ||
    !result.composerAboveNavigation ||
    !gutter.valid ||
    !result.composerStayedFixed ||
    !result.headerStayedFixed ||
    !result.inputSkipsOuterFocusScroll ||
    result.mainOverflowY !== "hidden" ||
    result.mainScrollTop !== 0 ||
    Math.abs(result.pageScrollTop) > 4 ||
    !result.resetHasNoVisibleText ||
    !result.sendHasNoVisibleText ||
    !result.timelineCanScroll ||
    result.timelineOverflowY !== "auto" ||
    !result.unwantedChromeAbsent
  ) {
    throw new Error(`${label}: compact fixed-shell chat composition failed: ${JSON.stringify({ gutter, result })}.`);
  }

  return gutter;
}

async function runProfile(browser, profile, colorScheme, artifactDirectory, frontendBaseUrl) {
  const context = await browser.newContext({
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    viewport: { width: profile.width, height: profile.height },
  });
  await installTelegramFixture(context, {
    colorScheme,
    safeAreaBottom: profile.safeAreaBottom,
    safeAreaTop: profile.safeAreaTop,
    viewportHeight: profile.height,
    viewportStableHeight: profile.height,
  });

  const page = await context.newPage();
  const profileDirectory = resolve(artifactDirectory, colorScheme, profile.id);
  mkdirSync(profileDirectory, { recursive: true });
  const consoleErrors = [];
  const failedRequests = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", (request) => {
    failedRequests.push(`${request.method()} ${request.url()} -> ${request.failure()?.errorText ?? "failed"}`);
  });

  try {
    await installApiFixtures(page);

    await page.goto(`${frontendBaseUrl}/`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-testid="tx-mobile-row-9001"]', { timeout: 30000 });
    if (!(await page.locator('[data-testid="tx-mobile-row-9001"]').getByText("+2", { exact: true }).isVisible())) {
      throw new Error("Mobile transaction cards must disclose tags beyond the first three.");
    }
    await assertThemePalette(page, colorScheme);
    await assertNoHorizontalOverflow(page, "transactions");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("tx-mobile-row-9002"), "transaction row with a long category");
    const customNavCount = await page.locator('[data-testid="app-shell-nav"]').count();
    if (customNavCount !== 1) {
      throw new Error("Telegram primary screens must render the persistent bottom navigation.");
    }
    await assertWithinViewport(page, '[data-testid="app-shell-nav"]', "transactions navigation");
    await assertBelowTelegramTopInset(page, ".mt-balance-card", "transactions primary page");
    const mobileEditLabelCount = await page.locator('[data-testid="tx-mobile-row-9001"]').getByText("Edit", { exact: true }).count();
    const amountIntegrity = await page.locator('[data-testid="tx-mobile-amount-9001"]').evaluate((element) => {
      const styles = window.getComputedStyle(element);
      return {
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        whiteSpace: styles.whiteSpace,
      };
    });
    const uncategorizedControl = page.locator('[data-testid="tx-mobile-category-9003"]');
    const selectedCategoryWithoutIconControl = page.locator('[data-testid="tx-mobile-category-9002"]');
    if (
      mobileEditLabelCount !== 0 ||
      amountIntegrity.whiteSpace !== "nowrap" ||
      amountIntegrity.scrollWidth > amountIntegrity.clientWidth ||
      (await uncategorizedControl.textContent())?.trim() !== "?" ||
      (await uncategorizedControl.getAttribute("aria-label")) !== "Choose category for transaction 9003" ||
      (await selectedCategoryWithoutIconControl.textContent())?.trim() !== "G" ||
      (await selectedCategoryWithoutIconControl.getAttribute("aria-label")) !== "Change category for transaction 9002" ||
      (await page.locator('[data-testid="tx-mobile-category-initials-9002"]').count()) !== 1
    ) {
      throw new Error(
        `Transaction card affordances regressed: ${JSON.stringify({ mobileEditLabelCount, amountIntegrity, uncategorizedLabel: await uncategorizedControl.getAttribute("aria-label"), uncategorizedText: await uncategorizedControl.textContent(), selectedCategoryWithoutIconLabel: await selectedCategoryWithoutIconControl.getAttribute("aria-label"), selectedCategoryWithoutIconText: await selectedCategoryWithoutIconControl.textContent() })}.`,
      );
    }
    await screenshot(page, profileDirectory, "transactions");

    await page.click('[data-testid="transactions-filters-toggle"]');
    await assertNativeDateControlContained(page, "#transactions-from-date", "transactions from-date control");
    await assertNativeDateControlContained(page, "#transactions-to-date", "transactions to-date control");
    await page.fill('#transactions-from-date', '2026-07-01');
    await page.click('[data-testid="transactions-from-date-clear"]');
    if (await page.inputValue('#transactions-from-date')) {
      throw new Error("Transactions date clear action must reset its own date field.");
    }
    if (
      (await page.locator('[data-testid="tx-filter-open-category"]').count()) !== 1 ||
      (await page.locator('[data-testid="tx-filter-open-tags"]').count()) !== 1
    ) {
      throw new Error("Transactions filters must expose one clear category selector and one clear tag selector.");
    }
    await page.click('[data-testid="tx-filter-open-category"]');
    await page.waitForSelector('[data-testid="tx-category-page"]', { timeout: 15000 });
    await page.getByRole("searchbox", { name: "Search categories" }).fill(LONG_CATEGORY_NAME);
    await assertNoHorizontalOverflow(page, "filter category selector");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("tx-category-scroll"), "filter category choices");
    await page.getByRole("button", { name: `Select category ${LONG_CATEGORY_NAME}`, exact: true }).click();
    await page.getByRole("button", { name: "Confirm Selection" }).click();
    await page.waitForSelector('[data-testid="tx-category-page"]', { state: "hidden", timeout: 15000 });
    const categoryFilter = page.getByTestId("tx-filter-open-category");
    await categoryFilter.getByText(LONG_CATEGORY_NAME, { exact: true }).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow(page, "transactions with a long category filter");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("app-shell-main"), "transactions with a long category filter");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("transactions-filters-card"), "selected category filter");
    await categoryFilter.scrollIntoViewIfNeeded();
    await screenshot(page, profileDirectory, "long-category-filter");
    await page.getByRole("button", { name: "Clear category filter" }).click();

    await page.click('[data-testid="tx-filter-open-tags"]');
    await page.waitForSelector('[data-testid="tx-tags-page"]', { timeout: 15000 });
    await page.fill('[data-testid="tx-tags-search"]', "very-long-system-generated-filter-tag");
    await assertNoHorizontalOverflow(page, "filter tag selector");
    if ((await page.locator('[data-testid="tx-tags-add-from-search"]').count()) !== 0) {
      throw new Error("Transaction filter tag selector must not create unknown tags.");
    }
    await page.getByRole("button", { name: `Add ${LONG_TAG_NAME} tag`, exact: true }).click();
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("tx-tags-page"), "filter picker with a long selected tag");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="tx-tags-page"]', { state: "hidden", timeout: 15000 });

    await page.click('[data-testid="tx-mobile-category-9001"]');
    await page.waitForSelector('[data-testid="tx-category-page"]', { timeout: 15000 });
    await assertThemeSurface(page, '[data-testid="tx-category-page"]', THEME_PALETTES[colorScheme].canvas, "Category selector canvas");
    if (await page.locator('[data-testid="app-shell-nav"]').count()) {
      throw new Error("Nested full-page routes must use Telegram BackButton instead of the primary navigation.");
    }
    await assertBelowTelegramTopInset(page, '[data-testid="tx-category-search"]', "category selector");
    await assertNoHorizontalOverflow(page, "category selector");
    await assertScrollable(page, '[data-testid="tx-category-scroll"]', "category selector");
    await assertWithinViewport(page, '[data-testid="tx-category-update"]', "category selector action");
    if (
      (await page.locator('[data-testid="tx-category-expand-401"]').count()) !== 0 ||
      (await page.locator('[data-testid="tx-category-selection-marker-401"]').count()) !== 1
    ) {
      throw new Error("Leaf category must not render an expand chevron and must retain its selected marker.");
    }
    const groupedCategoryExpander = page.locator('[data-testid="tx-category-expand-420"]');
    if ((await groupedCategoryExpander.getAttribute("aria-label"))?.startsWith("Expand")) {
      await groupedCategoryExpander.click();
    }
    const subcategoryGap = await page.locator('[data-testid="tx-category-option-421"]').evaluate((element) => {
      const [icon, label] = Array.from(element.children);
      if (!icon || !label) {
        return null;
      }

      return label.getBoundingClientRect().left - icon.getBoundingClientRect().right;
    });
    if (subcategoryGap === null || subcategoryGap < 8) {
      throw new Error(`Sub-category icons and labels must have a clear visual gap; received ${subcategoryGap}px.`);
    }
    await page.evaluate(() => {
      document.querySelector('[data-testid="tx-category-option-421"]')?.scrollIntoView({ block: "nearest" });
    });
    await screenshot(page, profileDirectory, "category-selector");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="tx-category-page"]', { state: "hidden", timeout: 15000 });
    if (await page.locator('[data-testid="app-shell-nav"]').count() !== 1) {
      throw new Error("Primary bottom navigation was not restored after Telegram BackButton return.");
    }

    const emptyTagChip = page.locator('[data-testid="tx-mobile-row-9003"]').getByRole('button', { name: /No tags/i });
    const tagBadge = page.getByRole("button", { name: "#commute. Edit tags for transaction 9001", exact: true });
    const chipSize = await emptyTagChip.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      fontSize: getComputedStyle(element).fontSize,
    }));
    const badgeSize = await tagBadge.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      fontSize: getComputedStyle(element).fontSize,
    }));
    if (Math.abs(chipSize.height - badgeSize.height) > 1 || chipSize.fontSize !== badgeSize.fontSize) {
      throw new Error(`Empty tag chip must match tag badge size: ${JSON.stringify({ chipSize, badgeSize })}`);
    }
    await emptyTagChip.tap();
    await page.waitForSelector('[data-testid="tx-tags-page"]', { timeout: 15000 });
    await assertThemeSurface(page, '[data-testid="tx-tags-page"]', THEME_PALETTES[colorScheme].canvas, "Tag selector canvas");
    await assertBelowTelegramTopInset(page, '[data-testid="tx-tags-search"]', "tag selector");
    await assertNoHorizontalOverflow(page, "tag selector");
    await assertScrollable(page, '[data-testid="tx-tags-scroll"]', "tag selector");
    await assertWithinViewport(page, '[data-testid="tx-tags-update"]', "tag selector action");
    await screenshot(page, profileDirectory, "tag-selector");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="tx-tags-page"]', { state: "hidden", timeout: 15000 });

    await tagBadge.tap();
    await page.waitForSelector('[data-testid="tx-tags-page"]', { timeout: 15000 });
    for (const tag of ["commute", "qa", "travel", "mobile", "extra"]) {
      await page.getByTestId("tx-tags-scroll")
        .getByRole("button", { name: `Remove ${tag} tag`, exact: true })
        .waitFor({ state: "visible" });
    }
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="tx-tags-page"]', { state: "hidden", timeout: 15000 });

    await page.getByRole("button", { name: `#${LONG_TAG_NAME}. Edit tags for transaction 9002`, exact: true }).tap();
    const longTagPicker = page.getByTestId("tx-tags-page");
    const selectedLongTag = longTagPicker.getByRole("button", { name: `Remove ${LONG_TAG_NAME} tag`, exact: true }).first();
    await selectedLongTag.waitFor({ state: "visible" });
    await assertPanelHasNoHorizontalOverflow(longTagPicker, "quick tag picker with a long selected tag");
    await selectedLongTag.tap();
    await longTagPicker.getByRole("button", { name: `Add ${LONG_TAG_NAME} tag`, exact: true }).waitFor({ state: "visible" });
    await page.getByRole("searchbox", { name: "Search tags" }).fill(LONG_UNBROKEN_TEXT);
    const addTagButton = page.getByTestId("tx-tags-add-from-search");
    await addTagButton.waitFor({ state: "visible" });
    await assertPanelHasNoHorizontalOverflow(addTagButton, "add a long new tag");
    await longTagPicker.getByTestId("tx-tags-update").click();
    const updateError = longTagPicker.getByRole("alert");
    await updateError.getByText(LONG_UNBROKEN_TEXT, { exact: true }).waitFor({ state: "visible" });
    await assertPanelHasNoHorizontalOverflow(updateError, "tag update alert with an unbroken error message");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await longTagPicker.waitFor({ state: "hidden" });

    await page.click('[data-testid="tx-mobile-edit-9001"]');
    await page.waitForSelector('[data-testid="tx-edit-page"]', { timeout: 15000 });
    await assertThemeSurface(page, '[data-testid="tx-edit-page"]', THEME_PALETTES[colorScheme].canvas, "Transaction editor canvas");
    await assertBelowTelegramTopInset(page, '#transaction-edit-currency', "transaction editor");
    await assertNoHorizontalOverflow(page, "transaction editor");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("tx-edit-scroll"), "transaction editor with a long category");
    await assertScrollable(page, '[data-testid="tx-edit-scroll"]', "transaction editor", false);
    await assertWithinViewport(page, '[data-testid="tx-edit-save"]', "transaction editor action");
    await assertTransactionAmountEditorFits(page, "transaction editor amount");
    await screenshot(page, profileDirectory, "transaction-editor-amount");
    await page.getByTestId("tx-edit-open-category").scrollIntoViewIfNeeded();
    await screenshot(page, profileDirectory, "long-category-editor");
    await page.locator('#transaction-edit-note').focus();
    const editorKeyboardViewportHeight = Math.max(420, profile.height - 320);
    await page.setViewportSize({ width: profile.width, height: editorKeyboardViewportHeight });
    await page.evaluate((viewportHeight) => {
      window.__qaTelegram.setViewport({ viewportHeight, viewportStableHeight: window.__qaTelegram.getState().viewportStableHeight });
    }, editorKeyboardViewportHeight);
    await page.waitForFunction((maxTop) => {
      const note = document.getElementById("transaction-edit-note");
      const scrollContainer = note?.closest("[data-focus-scroll-container]");
      if (!note || !scrollContainer || document.activeElement !== note) {
        return false;
      }
      const top = note.getBoundingClientRect().top;
      return scrollContainer.scrollTop > 0 &&
        top >= scrollContainer.getBoundingClientRect().top &&
        top <= maxTop;
    }, FOCUSED_FIELD_MAX_TOP_PX, { timeout: 2000 });
    await page.setViewportSize({ width: profile.width, height: profile.height });
    await page.evaluate((viewportHeight) => {
      window.__qaTelegram.setViewport({ viewportHeight, viewportStableHeight: viewportHeight });
    }, profile.height);
    await screenshot(page, profileDirectory, "transaction-editor");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="tx-edit-page"]', { state: "hidden", timeout: 15000 });

    await page.goto(`${frontendBaseUrl}/analytics`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-testid="analytics-summary-card"]', { timeout: 30000 });
    await assertThemePalette(page, colorScheme);
    await assertThemeSurface(page, '[data-testid="analytics-summary-card"]', THEME_PALETTES[colorScheme].surface, "Analytics card surface");
    await assertNoHorizontalOverflow(page, "analytics");
    await assertNativeDateControlContained(page, "#analytics-from-date", "analytics from-date control");
    await assertNativeDateControlContained(page, "#analytics-to-date", "analytics to-date control");
    await assertDateFocusDoesNotMovePage(page, "#analytics-from-date", "analytics native date picker");
    const [analyticsFromDateBeforeClear, analyticsToDateBeforeClear] = await Promise.all([
      page.inputValue("#analytics-from-date"),
      page.inputValue("#analytics-to-date"),
    ]);
    await page.click('[data-testid="analytics-from-date-clear"]');
    const [analyticsFromDateAfterClear, analyticsToDateAfterClear] = await Promise.all([
      page.inputValue("#analytics-from-date"),
      page.inputValue("#analytics-to-date"),
    ]);
    if (analyticsFromDateAfterClear || analyticsToDateAfterClear !== analyticsToDateBeforeClear) {
      throw new Error(
        `Analytics date clear action must only reset its own field: ${JSON.stringify({ analyticsFromDateAfterClear, analyticsToDateAfterClear, analyticsToDateBeforeClear })}.`,
      );
    }
    const analyticsRefreshes = ["summary", "by-categories", "by-tags", "by-months"].map((resource) =>
      page.waitForResponse((response) => {
        const { pathname, searchParams } = new URL(response.url());
        return response.ok() &&
          pathname === `/api/transactions/${resource}` &&
          searchParams.get("fromDate") === analyticsFromDateBeforeClear &&
          searchParams.get("toDate") === analyticsToDateBeforeClear;
      }),
    );
    await Promise.all([...analyticsRefreshes, page.getByTestId("analytics-preset-current-month").click()]);
    await Promise.all([
      page.getByTestId("analytics-category-item-category-402").waitFor({ state: "visible" }),
      page.getByTestId("analytics-tag-item-commute").waitFor({ state: "visible" }),
      page.getByTestId("analytics-trend-summary-net").waitFor({ state: "visible" }),
    ]);
    await page.evaluate(() => {
      const main = document.querySelector('[data-testid="app-shell-main"]');
      if (main instanceof HTMLElement) {
        main.scrollTop = 0;
      }
      window.scrollTo(0, 0);
    });
    await assertBelowTelegramTopInset(page, '[data-testid="analytics-page"] > div:first-child', "analytics primary page");
    const analyticsOverview = await page.evaluate(() => {
      const metrics = (selector) => {
        const element = document.querySelector(selector);
        if (!element) {
          return null;
        }
        return {
          clientHeight: element.clientHeight,
          scrollHeight: element.scrollHeight,
        };
      };
      const dateRange = document.querySelector('[data-testid="analytics-date-range-card"]');
      const dateInputs = [...document.querySelectorAll('[data-testid="analytics-from-date"], [data-testid="analytics-to-date"]')];
      const presets = document.querySelector('[data-testid="analytics-date-presets"]');
      const summary = document.querySelector('[data-testid="analytics-summary-card"]');
      const summaryContent = document.querySelector('[data-testid="analytics-summary-content"]');
      const trends = document.querySelector('[data-testid="analytics-trends-card"]');
      const trendsContent = document.querySelector('[data-testid="analytics-trends-content"]');
      const dateRangeRect = dateRange?.getBoundingClientRect();

      return {
        categories: metrics('[data-testid="analytics-category-list"]'),
        dateInputsContained: Boolean(dateRangeRect) && dateInputs.every((input) => {
          const rect = input.getBoundingClientRect();
          return rect.left >= dateRangeRect.left - 1 && rect.right <= dateRangeRect.right + 1;
        }),
        presetScrollbarWidth: presets ? window.getComputedStyle(presets).scrollbarWidth : null,
        summaryContentHeight: summaryContent?.getBoundingClientRect().height ?? 0,
        summaryMinHeight: summary ? window.getComputedStyle(summary).minHeight : null,
        tags: metrics('[data-testid="analytics-tag-list"]'),
        trendsContentHeight: trendsContent?.getBoundingClientRect().height ?? 0,
        trendsMinHeight: trends ? window.getComputedStyle(trends).minHeight : null,
      };
    });
    const trendSummaryNet = await page.locator('[data-testid="analytics-trend-summary-net"]').textContent();
    if (
      analyticsOverview.categories?.scrollHeight !== analyticsOverview.categories?.clientHeight ||
      analyticsOverview.tags?.scrollHeight !== analyticsOverview.tags?.clientHeight ||
      !analyticsOverview.dateInputsContained ||
      analyticsOverview.presetScrollbarWidth !== "none" ||
      analyticsOverview.summaryContentHeight <= 0 ||
      analyticsOverview.summaryMinHeight !== "auto" ||
      analyticsOverview.trendsContentHeight <= 0 ||
      analyticsOverview.trendsMinHeight !== "auto" ||
      (await page.locator('[data-testid="analytics-trend-summary"]').count()) !== 1 ||
      (await page.locator('[data-testid^="analytics-trend-item-"][aria-pressed="true"]').count()) !== 1 ||
      !trendSummaryNet?.trim() ||
      trendSummaryNet.includes("Net")
    ) {
      throw new Error(`Analytics overview containment regressed: ${JSON.stringify({ ...analyticsOverview, trendSummaryNet })}.`);
    }
    await page.evaluate(() => {
      document.querySelector('[data-testid="analytics-trends-card"]')?.scrollIntoView({ block: "nearest" });
    });
    await screenshot(page, profileDirectory, "analytics-trends");
    await screenshot(page, profileDirectory, "analytics");

    await page.getByTestId("analytics-category-item-category-402").click();
    await page.waitForSelector('[data-testid="analytics-drilldown-page"]', { timeout: 15000 });
    await assertThemeSurface(page, '[data-testid="analytics-drilldown-page"]', THEME_PALETTES[colorScheme].canvas, "Analytics drilldown canvas");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("analytics-drilldown-page").locator("header"), "analytics drilldown with a long title");
    await page.getByTestId("analytics-drilldown-item-9002").waitFor({ state: "visible" });
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("analytics-drilldown-scroll"), "analytics drilldown with a long transaction tag");
    if (await page.locator('[data-testid="app-shell-nav"]').count()) {
      throw new Error("Analytics drilldown must hide primary navigation while Telegram BackButton is active.");
    }
    await screenshot(page, profileDirectory, "analytics-drilldown");
    const analyticsDrilldownEdit = page.locator('[data-testid^="analytics-drilldown-edit-"]').first();
    await analyticsDrilldownEdit.click();
    await page.waitForSelector('[data-testid="tx-edit-page"]', { timeout: 15000 });
    if (await page.locator('[data-testid="app-shell-nav"]').count()) {
      throw new Error("Analytics transaction editor must use Telegram BackButton instead of the primary navigation.");
    }
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="analytics-drilldown-page"]', { timeout: 15000 });
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="analytics-drilldown-page"]', { state: "hidden", timeout: 15000 });

    await page.click('[data-testid="analytics-category-view-all"]');
    await page.waitForSelector('[data-testid="analytics-category-breakdown-page"]', { timeout: 15000 });
    await assertThemeSurface(page, '[data-testid="analytics-category-breakdown-page"]', THEME_PALETTES[colorScheme].canvas, "Analytics breakdown canvas");
    await assertNoHorizontalOverflow(page, "analytics category breakdown");
    await screenshot(page, profileDirectory, "analytics-category-breakdown");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="analytics-category-breakdown-page"]', { state: "hidden", timeout: 15000 });

    await page.click('[data-testid="analytics-tag-view-all"]');
    await page.waitForSelector('[data-testid="analytics-tag-breakdown-page"]', { timeout: 15000 });
    await assertNoHorizontalOverflow(page, "analytics tag breakdown");
    await screenshot(page, profileDirectory, "analytics-tag-breakdown-list");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="analytics-tag-breakdown-page"]', { state: "hidden", timeout: 15000 });

    await page.getByRole("button").filter({ has: page.getByText(`#${LONG_DRILLDOWN_TAG}`, { exact: true }) }).click();
    await page.waitForSelector('[data-testid="analytics-drilldown-page"]', { timeout: 15000 });
    await page.getByTestId("analytics-drilldown-edit-9001").waitFor({ state: "visible" });
    if (
      (await page.locator('[data-testid="analytics-drilldown-label"]').textContent())?.trim() !== "Spendings by Tag" ||
      (await page.locator('[data-testid^="analytics-drilldown-transaction-category-"]').count()) === 0
    ) {
      throw new Error("Tag drilldown must use the shared category-aware transaction row.");
    }
    await assertNoHorizontalOverflow(page, "analytics tag drilldown");
    await assertWithinViewport(page, '[data-testid="analytics-drilldown-edit-9001"]', "first transaction below a long tag title");
    await screenshot(page, profileDirectory, "analytics-tag-drilldown");
    await page.evaluate(() => window.__qaTelegram.pressBack());
    await page.waitForSelector('[data-testid="analytics-drilldown-page"]', { state: "hidden", timeout: 15000 });

    await page.evaluate(() => {
      ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged"].forEach((event) => {
        window.__qaTelegram.emit(event);
      });
    });
    const telegramState = await page.evaluate(() => window.__qaTelegram.getState());
    const requiredEvents = ["contentSafeAreaChanged", "fullscreenChanged", "safeAreaChanged", "viewportChanged"];
    const hasViewportSubscriptions = requiredEvents.every((event) => telegramState.registeredEvents.includes(event));
    if (
      telegramState.readyCalls < 1 ||
      telegramState.expandCalls < 1 ||
      !hasViewportSubscriptions ||
      telegramState.backButtonShowCalls < 1 ||
      telegramState.disableVerticalSwipesCalls < 1 ||
      telegramState.fullscreenRequests < 1
    ) {
      throw new Error(
        `Telegram fixture did not observe the expected lifecycle and viewport subscriptions: ${JSON.stringify(telegramState)}.`,
      );
    }

    await page.goto(`${frontendBaseUrl}/settings`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-testid="settings-page"]', { timeout: 30000 });
    await assertThemePalette(page, colorScheme);
    await assertBelowTelegramTopInset(page, '[data-testid="settings-page"]', "settings primary page");
    await screenshot(page, profileDirectory, "settings");

    await page.goto(`${frontendBaseUrl}/chat`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-testid="ai-chat-page"]', { timeout: 30000 });
    await assertThemePalette(page, colorScheme);
    await assertBelowTelegramTopInset(page, '[data-testid="ai-chat-page"]', "AI Chat primary page");
    await page.fill('[data-testid="ai-chat-input"]', `mobile composition proof ${LONG_UNBROKEN_TEXT}`);
    await page.click('[data-testid="ai-chat-send"]');
    await page.getByText("Mobile QA answer: mobile composition proof", { exact: false }).waitFor({ state: "visible", timeout: 15000 });
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("ai-chat-message-user"), "AI Chat user message with an unbroken token");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("ai-chat-message-assistant"), "AI Chat response with an unbroken token");
    await assertPanelHasNoHorizontalOverflow(page.getByTestId("ai-chat-visual").locator('[data-slot="card-header"]'), "AI Chat visual with a long title");
    const aiChatLayoutStates = [
      { mode: "full-height", ...await assertAiChatFixedComposition(page, "AI Chat full-height viewport") },
    ];
    const normalHostStableHeight = await page.locator('[data-testid="app-shell-nav"]').evaluate((navigation) =>
      Math.round(navigation.getBoundingClientRect().top),
    );
    await page.evaluate((viewportStableHeight) => {
      window.__qaTelegram.setViewport({ viewportHeight: window.innerHeight, viewportStableHeight });
    }, normalHostStableHeight);
    await page.waitForTimeout(100);
    aiChatLayoutStates.push({
      mode: "normal-host",
      ...await assertAiChatFixedComposition(page, "AI Chat normal-host viewport"),
    });
    await screenshot(page, profileDirectory, "ai-chat-normal-host");
    await page.evaluate((viewportHeight) => {
      window.__qaTelegram.setViewport({ viewportHeight, viewportStableHeight: viewportHeight });
    }, profile.height);
    mkdirSync(profileDirectory, { recursive: true });
    writeFileSync(resolve(profileDirectory, "ai-chat-layout.json"), `${JSON.stringify(aiChatLayoutStates, null, 2)}\n`);
    await assertNoHorizontalOverflow(page, "AI Chat");
    const longBarChart = await page.evaluate(() => {
      const scrollRegion = document.querySelector('[data-testid="ai-chat-visual-bar-scroll"]');
      const barChart = document.querySelector('[data-testid="ai-chat-visual-bar"]');
      if (!(scrollRegion instanceof HTMLElement) || !(barChart instanceof HTMLElement)) {
        return { present: false };
      }
      scrollRegion.scrollLeft = Math.min(120, scrollRegion.scrollWidth - scrollRegion.clientWidth);
      return {
        chartHeight: barChart.getBoundingClientRect().height,
        chartMinimumWidth: barChart.style.minWidth,
        pageHasNoHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        present: true,
        scrollable: scrollRegion.scrollWidth > scrollRegion.clientWidth,
        scrolled: scrollRegion.scrollLeft > 0,
      };
    });
    if (
      !longBarChart.present ||
      !longBarChart.scrollable ||
      !longBarChart.scrolled ||
      !longBarChart.pageHasNoHorizontalOverflow ||
      longBarChart.chartMinimumWidth !== "1440px" ||
      longBarChart.chartHeight > 300
    ) {
      throw new Error(`AI Chat long-bar composition failed: ${JSON.stringify(longBarChart)}.`);
    }

    await page.locator('[data-testid="ai-chat-input"]').focus();
    const chatKeyboardViewportHeight = Math.max(420, profile.height - 320);
    await page.setViewportSize({ width: profile.width, height: chatKeyboardViewportHeight });
    await page.evaluate((viewportHeight) => {
      window.__qaTelegram.setViewport({ viewportHeight, viewportStableHeight: window.__qaTelegram.getState().viewportStableHeight });
    }, chatKeyboardViewportHeight);
    await page.waitForTimeout(250);
    const keyboardComposition = await page.evaluate(() => {
      const composer = document.querySelector('[data-testid="ai-chat-composer"]');
      const input = document.querySelector('[data-testid="ai-chat-input"]');
      const main = document.querySelector('[data-testid="app-shell-main"]');
      return {
        composerBottom: composer?.getBoundingClientRect().bottom ?? null,
        inputFocused: document.activeElement === input,
        mainScrollTop: main instanceof HTMLElement ? main.scrollTop : null,
        navigationVisible: document.querySelector('[data-testid="app-shell-nav"]') !== null,
        viewportHeight: window.innerHeight,
      };
    });
    if (
      !keyboardComposition.inputFocused ||
      keyboardComposition.composerBottom === null ||
      keyboardComposition.composerBottom > keyboardComposition.viewportHeight + 1 ||
      keyboardComposition.mainScrollTop !== 0 ||
      keyboardComposition.navigationVisible
    ) {
      throw new Error(`AI Chat keyboard composition failed: ${JSON.stringify(keyboardComposition)}.`);
    }
    await page.setViewportSize({ width: profile.width, height: profile.height });
    await page.evaluate((viewportHeight) => {
      window.__qaTelegram.setViewport({ viewportHeight, viewportStableHeight: viewportHeight });
    }, profile.height);
    await page.waitForTimeout(100);
    const chartScrolledIntoView = await page.evaluate(() => {
      const barChart = document.querySelector('[data-testid="ai-chat-visual-bar"]');
      if (!(barChart instanceof HTMLElement)) {
        return false;
      }
      const scrollRegion = barChart.parentElement;
      if (scrollRegion instanceof HTMLElement) {
        scrollRegion.scrollLeft = 0;
      }
      barChart.scrollIntoView({ block: "nearest" });
      return true;
    });
    if (!chartScrolledIntoView) {
      throw new Error("AI Chat long-bar chart was missing before screenshot capture.");
    }
    await screenshot(page, profileDirectory, "ai-chat");
    await page.getByTestId("ai-chat-timeline").evaluate((timeline) => { timeline.scrollTop = 0; });
    await screenshot(page, profileDirectory, "ai-chat-markdown");

    return {
      pass: true,
      screenshots: profileDirectory,
      telegram: telegramState,
    };
  } catch (error) {
    await screenshot(page, profileDirectory, "failure").catch(() => undefined);
    return {
      pass: false,
      error: error instanceof Error ? error.message : String(error),
      console_errors: consoleErrors,
      failed_requests: failedRequests,
      screenshots: profileDirectory,
    };
  } finally {
    await context.close();
  }
}

async function main() {
  const frontendBaseUrl = (process.env.QA_FRONTEND_URL ?? "http://127.0.0.1:4173").replace(/\/$/, "");
  const artifactDirectory = resolve(
    process.env.QA_MOBILE_ARTIFACT_DIR ?? `.codex-tmp/mobile-qa/${new Date().toISOString().replace(/[:.]/g, "-")}`,
  );
  mkdirSync(artifactDirectory, { recursive: true });

  const requestedProfile = process.env.QA_MOBILE_PROFILE;
  const profiles = requestedProfile ? PROFILES.filter((profile) => profile.id === requestedProfile) : PROFILES;
  if (profiles.length === 0) {
    throw new Error(`Unknown QA_MOBILE_PROFILE: ${requestedProfile}`);
  }

  const browser = await launchBrowserWithFallback();
  const results = [];
  try {
    for (const profile of profiles) {
      for (const colorScheme of COLOR_SCHEMES) {
        results.push(await runProfile(browser, profile, colorScheme, artifactDirectory, frontendBaseUrl));
      }
    }
  } finally {
    await browser.close();
  }

  const report = {
    all_pass: results.every((result) => result.pass),
    artifact_directory: artifactDirectory,
    frontend_url: frontendBaseUrl,
    profiles: Object.fromEntries(
      profiles.map((profile, index) => [
        profile.id,
        Object.fromEntries(COLOR_SCHEMES.map((colorScheme, schemeIndex) => [colorScheme, results[index * COLOR_SCHEMES.length + schemeIndex]])),
      ]),
    ),
  };
  const reportFile = process.env.QA_MOBILE_REPORT_FILE;
  if (reportFile) {
    mkdirSync(dirname(reportFile), { recursive: true });
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  }
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.all_pass ? 0 : 1;
}

await main();
