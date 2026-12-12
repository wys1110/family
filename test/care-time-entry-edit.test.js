import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, test } from "vitest";

const script = readFileSync("care-time-emphasis.js", "utf8");
const style = readFileSync("care-time-emphasis.css", "utf8");
const clockMode = readFileSync("care-ring-timeline.js", "utf8");

test("원형 시계 아래 시간별 기록을 수정 가능한 버튼으로 렌더링한다", () => {
  expect(script).toContain('return `<button type="button" class="care-time-row ${type}"');
  expect(script).toContain('"data-medication-group-id" : "data-care-entry-id"');
  expect(script).toContain('aria-haspopup="dialog"');
  expect(script).toContain("기록 수정");
  expect(script).not.toContain('<article class="care-time-row ${type}">');
});

test("시간별 기록을 기본으로 접고, 같은 화면을 다시 그릴 때 펼친 상태를 유지한다", () => {
  let disclosure;
  const content = {
    querySelector: () => disclosure,
    appendChild: (node) => { disclosure = node; },
  };
  const context = vm.createContext({
    renderDailyCareClock: () => { disclosure = undefined; },
    renderGrowth() {},
    document: {
      querySelector: () => content,
      createElement: (tagName) => ({ tagName }),
    },
    carePatternDate: "2026-12-06",
    growthCareType: () => "formula",
    carePatternCategories: new Set(["formula"]),
    careRecordEmoji: () => "🍼",
    groupGrowthMedications: (entries) => entries.map((entry) => [entry]),
    escapeHtml: (value) => value,
  });
  const entries = [{ id: "demo-entry", date: "2026-12-06", time: "08:30", feedingMl: 100 }];
  vm.runInContext(script, context);

  context.renderDailyCareClock(entries);
  expect(disclosure).toMatchObject({ tagName: "details", open: false });
  expect(disclosure.innerHTML).toContain('<summary class="care-time-list-heading">');
  expect(disclosure.innerHTML).toContain('data-care-entry-id="demo-entry"');

  disclosure.open = true;
  context.renderDailyCareClock(entries);
  expect(disclosure.open).toBe(true);
  expect(disclosure.innerHTML).toContain("08:30");
});

test("시간별 기록 버튼은 모바일 터치와 키보드 포커스 피드백을 제공한다", () => {
  expect(style).toContain("width:100%");
  expect(style).toContain("touch-action:manipulation");
  expect(style).toContain("-webkit-appearance:none");
  expect(style).toContain(".care-time-row:active");
  expect(style).toContain(".care-time-row:focus-visible");
});

test("수유 기록은 시계 타임라인을 기본으로 열고, 기존 선형 목록도 선택할 수 있다", () => {
  expect(clockMode).toContain('const CARE_DAY_MODE_KEY = "family-care-day-mode-v2"');
  expect(clockMode).toContain('saved : "clock"');
  expect(clockMode).toContain('>시계 타임라인</button>');
  expect(clockMode).toContain('data-care-day-mode="timeline"');
});

test("the daily renderer uses the new mode before rendering without depending on focus", () => {
  const adaptive = readFileSync("adaptive-feeding.js", "utf8");
  const modeStart = clockMode.indexOf("  renderCarePattern = function renderCarePatternWithDayMode");
  const modeEnd = clockMode.indexOf("\n\n  const carePatternContent", modeStart);
  const adaptiveStart = adaptive.indexOf("  renderDailyCareClock = function adaptiveDailyCarePattern");
  const adaptiveEnd = adaptive.indexOf("\n\n  renderWeeklyCarePattern", adaptiveStart);
  const append = [];
  let mode = "timeline";
  let pressed = "clock";
  const context = vm.createContext({
    document: {
      activeElement: null,
      querySelector: () => pressed === "timeline" ? {} : null,
    },
    localStorage: { getItem: () => "clock" },
    ensureSleepControls() {},
    ensureDayModeControl() {},
    updateDayModeControl: () => { pressed = mode; },
    baseRenderCarePattern(entries) { return context.renderDailyCareClock(entries); },
    baseDailyCarePattern: () => append.push("clock"),
    renderAdaptiveDailyTimeline: () => append.push("timeline"),
    window: { FAMILY_DATA: { splitSleepEntries: (items) => items } },
  });
  vm.runInContext(clockMode.slice(modeStart, modeEnd) + adaptive.slice(adaptiveStart, adaptiveEnd), context);
  context.renderCarePattern([]);
  mode = "clock";
  context.renderCarePattern([]);
  mode = "timeline";
  context.renderCarePattern([]);
  expect(append).toEqual(["timeline", "clock", "timeline"]);
});

test("return to today renders the local current day and leaves other patterns alone", () => {
  const app = readFileSync("app.js", "utf8");
  const first = app.indexOf("function changeCarePatternDate");
  const last = app.indexOf("\n\nfunction renderCarePattern", first);
  const label = { focus: (settings) => rendered.push(settings) };
  const rendered = [];
  const rows = [{ id: "growth-fixture" }];
  const button = { hasAttribute: (name) => name === "data-pattern-today" };
  const event = { target: { closest: () => button } };
  const context = vm.createContext({
    carePatternView: "week",
    carePatternDate: "2026-12-02",
    dateKey: () => "2026-12-06",
    activeBabyEntries: () => rows,
    renderCarePattern: (entries) => rendered.push(entries),
    $: () => label,
  });
  vm.runInContext(app.slice(first,last), context);
  context.changeCarePatternDate(event);
  expect(rendered).toEqual([]);
  context.carePatternView = "day";
  context.changeCarePatternDate(event);
  expect(context.carePatternDate).toBe("2026-12-06");
  expect(rendered).toEqual([rows, { preventScroll: true }]);
  context.changeCarePatternDate(event);
  expect(rendered).toHaveLength(2);
});
