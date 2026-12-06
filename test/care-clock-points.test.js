import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, test } from "vitest";

const source = readFileSync("feeding-pattern-split.js", "utf8");
const emojiHelper = source.slice(0, source.indexOf("\n\n(() => {"));
const splitType = source.slice(source.indexOf("  function splitCareType"), source.indexOf("\n\n  const originalQuickPresets"));
const rendererStart = source.indexOf("  renderDailyCareClock = function renderSplitDailyCareClock");
const rendererEnd = source.indexOf("\n\n  renderWeeklyCarePattern", rendererStart);
const renderer = source.slice(rendererStart, rendererEnd);
const app = readFileSync("app.js", "utf8");
const pointHelper = app.slice(app.indexOf("function clockPoint("), app.indexOf("\n\nfunction renderDailyCareClock"));
const medicationReader = app.slice(app.indexOf("function readGrowthMedication("), app.indexOf("\n\nfunction restoreGrowthPosition("));

test("current time keeps an accessible time and only draws a guide and dot", () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${pointHelper}
${emojiHelper}`, context);

  const html = context.careCurrentTimeMarker(new Date(2000, 0, 1, 10, 18));

  expect(html).toContain('class="care-band-current-time"');
  expect(html).toContain('data-current-minute="618"');
  expect(html).toContain('aria-label="현재 시각 10시 18분"');
  expect(html).toMatch(/class="care-band-now-guide" x1="[\d.]+" y1="[\d.]+" x2="[\d.]+" y2="[\d.]+"/);
  expect(html).toMatch(/class="care-band-now-dot"[^>]+r="[\d.]+"/);
  expect(html).not.toMatch(/<text|care-band-now-label/);
});

test("current time dotted guide points to the actual minute inside the wider band", () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${pointHelper}
${emojiHelper}`, context);
  const css = readFileSync("feeding-pattern-split.css", "utf8");
  const radius = Number(renderer.match(/class="care-band-track"[^>]+r="([\d.]+)"/)[1]);
  const bandWidth = Number(css.match(/\.care-band-track\s*\{[^}]*stroke-width:\s*([\d.]+)/)[1]);
  const cap = Number(css.match(/\.care-band-now-guide\s*\{[^}]*stroke-width:\s*([\d.]+)/)[1]) / 2;
  expect(bandWidth).toBeGreaterThan(70);
  for (const minute of [0, 360, 618, 720, 913, 1080, 1439]) {
    const html = context.careCurrentTimeMarker(new Date(2000, 0, 1, 0, minute));
    const [, x1, y1, x2, y2] = html.match(/class="care-band-now-guide" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/).map(Number);
    const [, cx, cy, dotRadius] = html.match(/class="care-band-now-dot" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/).map(Number);
    expect(Math.hypot(x1 - 180, y1 - 180) - cap).toBeGreaterThanOrEqual(radius - bandWidth / 2);
    expect(Math.hypot(x2 - 180, y2 - 180) + cap).toBeLessThanOrEqual(radius + bandWidth / 2);
    expect(Math.hypot(x2 - x1, y2 - y1)).toBeGreaterThan(35);
    expect(Math.hypot(cx - 180, cy - 180) + dotRadius).toBeLessThanOrEqual(radius + bandWidth / 2);
    const expectedDot = context.clockPoint(minute / 4, Math.hypot(cx - 180, cy - 180));
    expect(cx).toBeCloseTo(expectedDot.x, 0);
    expect(cy).toBeCloseTo(expectedDot.y, 0);
  }
});

test("crowded midnight and midday records leave room for the moon and sun", () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(`${pointHelper}\n${emojiHelper}`, context);
  const records = Array.from({ length: 56 }, (_, index) => ({
    start: ((index < 28 ? 0 : 720) + (index % 28) - 14 + 1440) % 1440,
  }));
  const periods = vm.runInContext("careClockPeriods", context);
  const groups = context.careClockEmojiLayout(records);
  expect(groups.flatMap(({ records }) => records)).toHaveLength(records.length);
  for (const { point } of groups) {
    for (const { x, y } of periods) {
      expect(Math.hypot(point.x - x, point.y - y)).toBeGreaterThanOrEqual(25);
    }
  }
});

test("split care clock renders categorized markers and duration ranges at the right times", () => {
  const elements = {
    "#carePatternDateLabel": {},
    "#carePatternDateNav [data-pattern-day='1']": {},
    "#carePatternContent": {},
  };
  const context = {
    carePatternDate: "2000-01-01",
    carePatternCategories: new Set(["formula", "breast", "sleep", "diaper", "health"]),
    document: { querySelector: (selector) => elements[selector] },
    parseDate: (date) => new Date(`${date}T12:00:00`),
    dateKey: (date) => date.toISOString().slice(0, 10),
    formatDuration: (minutes) => `${minutes}분`,
    escapeHtml: (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"),
    activeBaby: () => null,
  };
  vm.createContext(context);
  vm.runInContext(`${medicationReader}\n${emojiHelper}\n${pointHelper}\n${splitType}\ngrowthCareType = splitCareType;\n${renderer}`, context);
  const entries = [
    { date: "2000-01-01", time: "00:00", category: "수유·이유식", feedingType: "젖병", feedingMl: 120, title: "분유" },
    { date: "2000-01-01", time: "06:00", category: "수유·이유식", feedingType: "모유", feedingMinutes: 18, title: "모유" },
    { date: "2000-01-01", time: "02:00", category: "수면", sleepMinutes: 90, title: "수면" },
    { date: "2000-01-01", time: "12:00", category: "기저귀", title: "기저귀" },
    { date: "2000-01-01", time: "18:00", category: "건강·병원", title: "체크 <script>" },
    { date: "2000-01-01", time: "20:00", category: "기타", title: "숨김" },
    { date: "2000-01-02", time: "00:00", category: "건강·병원", title: "다른 날짜" },
  ];
  context.renderDailyCareClock(entries);

  const html = elements["#carePatternContent"].innerHTML;
  const markers = [...html.matchAll(/<g class="care-band-marker (\w+)"([^>]*)>([\s\S]*?)<\/g>/g)]
    .map(([, kind, attributes, body]) => {
      const start = Number(attributes.match(/data-start="(\d+)"/)[1]);
      const [, x, y] = attributes.match(/translate\(([-\d.]+) ([-\d.]+)\)/).map(Number);
      return { kind, start, x, y, attributes, body };
    });
  expect(markers).toHaveLength(4);
  expect(markers.map(({ kind, start }) => [kind, start])).toEqual([
    ["formula", 0], ["breast", 360], ["diaper", 720], ["health", 1080],
  ]);
  for (const { start, x, y, attributes, body } of markers) {
    const time = `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
    expect(attributes).toMatch(/role="button"/);
    expect(attributes).toMatch(/tabindex="0"/);
    expect(attributes).toMatch(/aria-pressed="false"/);
    expect(attributes).toMatch(new RegExp(`aria-label="[^"]*${time}`));
    expect(body).not.toContain(`>${time}</text>`);
    const angle = Math.atan2(x - 180, 180 - y) * 180 / Math.PI;
    const minutesAway = Math.abs((angle * 4 - start + 2160) % 1440 - 720);
    expect(minutesAway).toBeLessThanOrEqual(90);
  }
  expect(html).not.toMatch(/care-band-record-time|care-band-time-groups/);
  const center = html.match(/<button\b[^>]*\bclass="care-band-selection"[^>]*>/)?.[0];
  expect(center).toMatch(/type="button"/);
  expect(center).toMatch(/aria-haspopup="dialog"/);
  expect(center).toMatch(/\bhidden\b/);
  expect(center).not.toContain("data-care-entry-id");
  expect(html).toMatch(/<\/button>\s*<div class="care-band-hint">[\s\S]*이모지를 눌러<br><strong>기록 보기/);
  expect(html).not.toMatch(/care-band-(caption|total|unit)/);
  expect(html).toMatch(/class="care-band-period moon"[^>]+y="86"[^>]+aria-hidden="true"/);
  expect(html).toMatch(/class="care-band-period sun"[^>]+y="252"[^>]+aria-hidden="true"/);
  expect(html).toContain("<strong>120<small>mL</small></strong>");
  for (const symbol of ["🍼", "🧷", "🩺", "🤱"]) expect(html).toContain(`aria-hidden="true">${symbol}</text>`);
  expect(html).toContain('aria-label="18:00 건강"');
  expect(html).toContain('aria-label="00:00 분유"');
  expect(html).toContain("06:00 직수 18분");
  expect(html).not.toContain("<script>");
  expect(html).toContain('<path class="care-band-range breast" data-start="360" data-duration="18"');
  expect(html).toContain('<path class="care-band-range sleep" data-start="120" data-duration="90"');
  expect(html).toContain('class="care-band-marker breast" data-start="360"');
  expect(html.indexOf('class="care-band-range sleep"')).toBeLessThan(html.indexOf('class="care-band-marker breast"'));
  expect(html).toContain("02:00 수면 90분");
  expect(html).not.toContain("숨김");
  expect(html).not.toContain("다른 날짜");
  context.carePatternCategories.delete("formula");
  context.renderDailyCareClock(entries);
  expect(elements["#carePatternContent"].innerHTML).not.toContain('class="care-band-marker formula"');
  expect(elements["#carePatternContent"].innerHTML).toContain("분유 120밀리리터");

  context.renderDailyCareClock(entries.filter((entry) => entry.category === "수면"));
  expect(elements["#carePatternContent"].innerHTML).toContain("시간별 기록에서<br><strong>기록 보기</strong>");
  expect(elements["#carePatternContent"].innerHTML).not.toContain("이모지를 누르면");

  context.renderDailyCareClock([]);
  expect(elements["#carePatternContent"].innerHTML).toContain("<strong>시간 기록 없음</strong>");
  expect(elements["#carePatternContent"].innerHTML).not.toContain("이모지를 누르면");
});

test("duration ranges cross midnight, cap at one day, and invalid durations remain instants", () => {
  const elements = { "#carePatternDateLabel": {}, "#carePatternDateNav [data-pattern-day='1']": {}, "#carePatternContent": {} };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(["breast", "sleep", "health"]),
    document: { querySelector: (selector) => elements[selector] },
    parseDate: (date) => new Date(`${date}T12:00:00`), dateKey: (date) => date.toISOString().slice(0, 10),
    formatDuration: (minutes) => `${minutes}분`, escapeHtml: (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"),
    activeBaby: () => null,
  };
  vm.createContext(context);
  vm.runInContext(`${medicationReader}\n${emojiHelper}\n${pointHelper}\n${splitType}\ngrowthCareType = splitCareType;\n${renderer}`, context);
  context.renderDailyCareClock([
    { date: "2000-01-01", time: "23:30", category: "수유·이유식", feedingType: "모유", feedingMinutes: 90 },
    { date: "2000-01-01", time: "02:00", category: "수유·이유식", feedingType: "모유", feedingMinutes: 1 },
    { date: "2000-01-01", time: "10:00", category: "수유·이유식", feedingType: "모유", feedingMinutes: 2000 },
    { date: "2000-01-01", time: "00:00", category: "수면", sleepMinutes: 1441 },
    ...[0, -2, NaN].map((duration, index) => ({ date: "2000-01-01", time: `0${index + 1}:00`, category: "수면", sleepMinutes: duration })),
    { date: "2000-01-01", time: "24:00", category: "건강·병원", title: "invalid time" },
    { date: "2000-01-01", time: "12:30", category: "건강·병원", title: "<img src=x onerror=alert(1)>" },
  ]);
  const html = elements["#carePatternContent"].innerHTML;
  expect(html.indexOf('class="care-band-range')).toBeLessThan(html.indexOf('class="care-band-marker'));
  expect(html).toContain('class="care-band-range breast" data-start="1410" data-duration="90"');
  expect(html).toContain('class="care-band-range breast" data-start="120" data-duration="1"');
  expect(html).toContain('class="care-band-range breast" data-start="600" data-duration="1440"');
  const markersByStart = (start) => [...html.matchAll(/<g class="care-band-marker [^"]+"([^>]*)>([\s\S]*?)<\/g>/g)]
    .filter(([, attributes]) => attributes.includes(`data-start="${start}"`));
  const expectSelectableRecord = (start, time, emoji) => {
    expect(markersByStart(start).some(([, attributes, body]) =>
      body.includes(emoji) && new RegExp(`aria-label="[^"]*${time}`).test(attributes))).toBe(true);
  };
  expectSelectableRecord(1410, "23:30", "🤱");
  expectSelectableRecord(60, "01:00", "💤");
  expectSelectableRecord(120, "02:00", "🤱");
  expectSelectableRecord(120, "02:00", "💤");
  expectSelectableRecord(600, "10:00", "🤱");
  expectSelectableRecord(180, "03:00", "💤");

  const rangePath = (type) => html.match(new RegExp(`<path class="care-band-range ${type}"[^>]* d="([^"]+)"`))?.[1];
  const overnight = rangePath("breast");
  const overnightSegments = overnight?.match(/^M([\d.-]+) ([\d.-]+) A([\d.]+) [\d.]+ 0 0 1 ([\d.-]+) ([\d.-]+) L([\d.-]+) ([\d.-]+) A([\d.]+) [\d.]+ 0 0 0 ([\d.-]+) ([\d.-]+) Z$/);
  expect(overnightSegments).not.toBeNull();
  const [, x1, y1, outer, x2, y2, x3, y3, inner, x4, y4] = overnightSegments.map(Number);
  expect(outer - inner).toBeGreaterThan(70);
  for (const [minute, radius, x, y] of [[1410, outer, x1, y1], [1500, outer, x2, y2], [1500, inner, x3, y3], [1410, inner, x4, y4]]) {
    expect(x).toBeCloseTo(context.clockPoint(minute / 4, radius).x, 6);
    expect(y).toBeCloseTo(context.clockPoint(minute / 4, radius).y, 6);
  }

  expect(html).toContain('class="care-band-range sleep" data-start="0" data-duration="1440"');
  expect(markersByStart(0)).toHaveLength(0);
  const fullRing = rangePath("sleep");
  expect(fullRing.match(new RegExp(`A${outer} ${outer} 0 1 1`, "g"))).toHaveLength(2);
  expect(fullRing.match(new RegExp(`A${inner} ${inner} 0 1 0`, "g"))).toHaveLength(2);
  expect(html).not.toContain("24:00");
  expect(html).toContain('aria-label="12:30 건강"');
  expect(html).not.toContain("<img src=x onerror=alert(1)>");
});
