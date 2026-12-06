import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, test } from "vitest";

const read = (file) => readFileSync(file, "utf8");
const adaptive = read("adaptive-feeding.js");
const typeOf = adaptive.slice(adaptive.indexOf("  function typeOf(entry)"), adaptive.indexOf("\n  function entries()"));
const splitSource = read("feeding-pattern-split.js");
const recordEmoji = splitSource.slice(0, splitSource.indexOf("\n\n(() => {"));
const dailyClock = splitSource.slice(splitSource.indexOf("  renderDailyCareClock = function renderSplitDailyCareClock"), splitSource.indexOf("\n\n  renderWeeklyCarePattern"));
const app = read("app.js");
const clockPoint = app.slice(app.indexOf("function clockPoint("), app.indexOf("\n\nfunction renderDailyCareClock"));
const emphasis = read("care-time-emphasis.js");
const intakeSource = read("daily-intake-summary.js");
const dailyTotals = intakeSource.slice(intakeSource.indexOf("  function feedingKind"), intakeSource.indexOf("\n\n  function metric"));
const compactSource = read("compact-family.js");
const summaryStart = compactSource.indexOf("  const renderSummary = () => {");
const renderSummary = compactSource.slice(summaryStart, compactSource.indexOf("\n  const previousRender", summaryStart));
const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const rowFor = (html, id) => html.match(new RegExp(`<button\\b(?=[^>]*data-care-entry-id="${id}")[\\s\\S]*?<\\/button>`))?.[0] || "";
const entries = [
  { id: "f", date: "2000-01-01", time: "00:00", category: "수유·이유식", feedingType: "분유", feedingMl: 120, title: "분유 수유" },
  { id: "p", date: "2000-01-01", time: "03:00", category: "수유·이유식", feedingType: "유축모유", feedingMl: 90, feedingMinutes: 12, title: "유축모유 수유" },
  { id: "b", date: "2000-01-01", time: "06:00", category: "수유·이유식", feedingType: "모유", feedingSide: "왼쪽", feedingMinutes: 18, title: "모유 수유" },
  { id: "s", date: "2000-01-01", time: "09:00", category: "수유·이유식", feedingType: "이유식", feedingMl: 60, title: "이유식" },
  { id: "z", date: "2000-01-01", time: "12:00", category: "수면", sleepMinutes: 90, title: "낮잠" },
  { id: "d", date: "2000-01-01", time: "15:00", category: "기저귀", diaperKind: "소변", title: "기저귀" },
  { id: "h<&", date: "2000-01-01", time: "18:00", category: "건강·병원", temperature: 37.4, title: "열 <체크>" },
  { id: "x", date: "2000-01-01", time: "20:00", category: "기타", title: "숨김" },
  { id: "old", date: "2000-01-02", time: "21:00", category: "건강·병원", title: "다른 날짜" },
];

function clockContext(categories) {
  const elements = { "#carePatternDateLabel": {}, "#carePatternDateNav [data-pattern-day='1']": {}, "#carePatternContent": {} };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(categories), growthCareType: null,
    document: { querySelector: (selector) => elements[selector] },
    parseDate: (day) => new Date(`${day}T12:00:00`), dateKey: (date) => date.toISOString().slice(0, 10),
    formatDuration: (minutes) => `${minutes}분`, escapeHtml, activeBaby: () => null,
  };
  vm.createContext(context);
  vm.runInContext(`${recordEmoji}\n${typeOf}\ngrowthCareType = typeOf;\n${clockPoint}\n${dailyClock}`, context);
  return { context, content: elements["#carePatternContent"] };
}

function timeList(categories, records = entries) {
  const content = { innerHTML: "clock", appended: [], appendChild(element) { this.appended.push(element); } };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(categories), growthCareType: null,
    renderDailyCareClock() { content.innerHTML = "clock"; }, renderGrowth() {}, formatDuration: (minutes) => `${minutes}분`, escapeHtml,
    document: { querySelector: () => content, createElement: () => ({ setAttribute() {} }) },
  };
  vm.createContext(context);
  vm.runInContext(`${recordEmoji}\n${typeOf}\ngrowthCareType = typeOf;\n${emphasis}`, context);
  context.renderDailyCareClock(records);
  return content.appended[0].innerHTML;
}

test("daily intake totals use shared feeding types and exclude solid food", () => {
  const context = { carePatternDate: "2000-01-01", growthCareType: null };
  vm.createContext(context);
  vm.runInContext(`${typeOf}\ngrowthCareType = typeOf;\n${dailyTotals}`, context);
  expect(context.dailyFeedingTotals(entries)).toEqual({ formulaMl: 120, pumpedMl: 90, formulaCount: 1, pumpedCount: 1, breastMinutes: 18, breastCount: 1 });
});

test("compact daily summary excludes solids and non-direct feeding minutes", () => {
  let metrics;
  const grid = { replaceChildren(...items) { metrics = items.map((item) => item.children.map((child) => child.textContent)); } };
  const summary = { querySelector: (selector) => selector === "time" ? {} : grid };
  const context = {
    summary, dateKey: () => "2000-01-01", activeBabyEntries: () => entries,
    window: { FAMILY_DATA: { splitSleepEntries: (items) => items } },
    formatDuration: (minutes) => `${minutes}분`,
    document: { createElement: () => ({ append(...children) { this.children = children; } }) },
    $: () => ({ textContent: "" }),
  };
  vm.createContext(context);
  vm.runInContext(`${typeOf}\ngrowthCareType = typeOf;\n${renderSummary}\nrenderSummary();`, context);
  expect(metrics).toEqual([["수유량", "120mL"], ["직수", "18분"], ["수면", "90분"]]);
});

test("daily clock and editable time list share all care record types and category filters", () => {
  const kinds = ["formula", "pumped", "breast", "solid", "sleep", "diaper", "health"];
  const labels = ["분유", "유축", "직수", "이유식", "수면", "기저귀", "건강"];
  const clock = clockContext(kinds);
  clock.context.renderDailyCareClock(entries);
  let html = clock.content.innerHTML;
  for (let i = 0; i < kinds.length; i++) {
    if (["sleep", "breast"].includes(kinds[i])) expect(html).toContain(`class="care-band-range ${kinds[i]}"`);
    else expect(html).toContain(`class="care-band-marker ${kinds[i]}"`);
    expect(html).toContain(labels[i]);
  }
  for (const tooltip of ["00:00 분유 120mL", "03:00 유축 90mL", "06:00 직수 왼쪽 · 18분", "09:00 이유식 60mL", "12:00 수면 90분", "15:00 기저귀 소변", "18:00 건강 열 &lt;체크&gt; · 37.4°C"]) expect(html).toContain(tooltip);
  expect(html).toContain('class="care-band-range breast" data-start="360" data-duration="18"');
  expect(html).toContain('<g class="care-band-marker breast" data-start="360" transform="translate(291.9 184.4)">');
  expect(html).toContain('aria-hidden="true">🤱</text>');
  expect(html.indexOf('class="care-band-range sleep"')).toBeLessThan(html.indexOf('class="care-band-marker breast"'));
  expect(html).toContain('class="care-band-range sleep" data-start="720" data-duration="90"');
  expect(html).toContain('class="care-band-marker pumped"');
  for (const symbol of ["🍼", "🥛", "🥣", "🩺"]) expect(html).toContain(`aria-hidden="true">${symbol}</text>`);
  expect(html).not.toContain('class="care-band-range pumped"');
  expect(html).toContain('aria-label="선택한 날 수유 합계"');
  expect(html).toContain("총 수유량 120밀리리터");
  expect(html).not.toContain("숨김");
  expect(html).not.toContain("다른 날짜");

  html = timeList(kinds);
  for (const [id, emoji] of [["f", "🍼"], ["p", "🥛"], ["b", "🤱"], ["s", "🥣"], ["z", "💤"], ["d", "💧"], ["h&lt;&amp;", "🩺"]]) {
    expect(rowFor(html, id)).toContain(emoji);
  }
  expect(html.indexOf('data-care-entry-id="h&lt;&amp;"')).toBeLessThan(html.indexOf('data-care-entry-id="d"'));
  expect(html).toMatch(/aria-label="18:00 건강 열 &lt;체크&gt; · 37\.4°C 기록 수정"/);
  expect(html).toContain("열 &lt;체크&gt; · 37.4°C");
  expect(html).toContain('aria-haspopup="dialog"');
  for (const label of labels) expect(html).toContain(`<strong>${label}</strong>`);
  expect(html).toContain("왼쪽 · 18분");
  expect(html).not.toContain("다른 날짜");
  expect(html).not.toContain("숨김");

  clock.context.carePatternCategories.delete("pumped");
  clock.context.renderDailyCareClock(entries);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker pumped"');
  expect(clock.content.innerHTML).toContain('class="care-band-marker breast"');
  expect(clock.content.innerHTML).toContain("총 수유량 120밀리리터");
  expect(clock.content.innerHTML).toContain("유축 90밀리리터");
  clock.context.carePatternCategories.delete("breast");
  clock.context.renderDailyCareClock(entries);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker breast"');
  html = timeList(kinds.filter((kind) => kind !== "pumped"));
  expect(html).not.toContain('data-care-entry-id="p"');
  expect(html).toContain('data-care-entry-id="s"');
  expect(html).not.toContain("🥛");
});

test("poop records use stool markers in the care clock and editable time list", () => {
  const records = [
    { id: "poop-midnight", date: "2000-01-01", time: "00:00", category: "기저귀", diaperKind: "대변 <b>확인</b>", title: "대변 기록" },
    { id: "poop-mixed", date: "2000-01-01", time: "12:00", category: "기저귀", diaperKind: "소변·대변", title: "혼합" },
    { id: "urine", date: "2000-01-01", time: "06:00", category: "기저귀", diaperKind: "소변", title: "소변" },
    { id: "empty", date: "2000-01-01", time: "07:00", category: "기저귀", diaperKind: "", title: "기록" },
    { id: "other-date", date: "2000-01-02", time: "08:00", category: "기저귀", diaperKind: "대변", title: "다른 날짜" },
    { id: "health", date: "2000-01-01", time: "09:00", category: "건강·병원", diaperKind: "대변", title: "건강 기록" },
  ];
  const categories = ["diaper", "health"];
  const clock = clockContext(categories);
  clock.context.renderDailyCareClock(records);
  const clockHtml = clock.content.innerHTML;
  expect(clockHtml.match(/class="care-band-marker diaper"/g)).toHaveLength(4);
  expect(clockHtml.match(/💩/g)).toHaveLength(2);
  expect(clockHtml).toContain('aria-hidden="true">💧</text>');
  expect(clockHtml).toContain('aria-hidden="true">🧷</text>');
  expect(clockHtml).toContain("대변 &lt;b&gt;확인&lt;/b&gt;");
  expect(clockHtml).not.toContain("<b>확인</b>");

  const html = timeList(categories, records);
  for (const [id, emoji] of [["poop-midnight", "💩"], ["poop-mixed", "💩"], ["urine", "💧"], ["empty", "🧷"]]) {
    expect(rowFor(html, id)).toContain(emoji);
    expect(rowFor(html, id).match(new RegExp(emoji, "g"))).toHaveLength(1);
  }
  expect(rowFor(html, "poop-midnight")).toContain('aria-haspopup="dialog"');
  expect(rowFor(html, "poop-midnight")).toContain('aria-label="00:00 기저귀 대변 &lt;b&gt;확인&lt;/b&gt; 기록 수정"');
  expect(html.match(/💩/g)).toHaveLength(2);
  expect(html).toContain("대변 &lt;b&gt;확인&lt;/b&gt;");
  expect(html).not.toContain("<b>확인</b>");
  expect(html).not.toContain('data-care-entry-id="other-date"');

  clock.context.carePatternCategories.delete("diaper");
  clock.context.renderDailyCareClock(records);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker diaper"');
  const filteredList = timeList(["health"], records);
  expect(filteredList).not.toContain("💩");
  expect(filteredList).not.toContain("💧");
  expect(filteredList).not.toContain("🧷");
});

test("breast and sleep without positive durations render centered instant markers", () => {
  const clock = clockContext(["breast", "sleep"]);
  clock.context.renderDailyCareClock([
    { date: "2000-01-01", time: "03:00", category: "수유·이유식", feedingType: "모유", title: "직수" },
    { date: "2000-01-01", time: "09:00", category: "수면", sleepMinutes: 0, title: "짧은 잠" },
  ]);
  const html = clock.content.innerHTML;
  expect(html).toContain('<g class="care-band-marker breast" data-start="180" transform="translate(259.2 100.8)">');
  expect(html).toContain('<g class="care-band-marker sleep" data-start="540" transform="translate(259.2 259.2)">');
  expect(html).toContain('aria-hidden="true">🤱</text>');
  expect(html).toContain('aria-hidden="true">💤</text>');
  expect(html).not.toContain('class="care-band-range breast"');
  expect(html).not.toContain('class="care-band-range sleep"');
});

function plottedMarkers(html) {
  const tags = html.match(/<g class="care-band-marker [^"]+"[^>]*>/g) || [];
  return tags.map((tag) => {
    const start = Number(tag.match(/data-start="(\d+)"/)[1]);
    const [, x, y] = tag.match(/transform="translate\(([-\d.]+) ([-\d.]+)\)"/).map(Number);
    return { start, x, y, radius: Math.hypot(x - 180, y - 180) };
  });
}

function checkMarkerClearance(html, markers) {
  const [, left, top, width, height] = html.match(/<svg class="care-clock care-band-dial"[^>]*viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).map(Number);
  // The existing record badges have a 10-unit radius. Check their edges, not just the centres.
  for (let i = 0; i < markers.length; i++) {
    const { x, y } = markers[i];
    expect(x - 10).toBeGreaterThanOrEqual(left);
    expect(x + 10).toBeLessThanOrEqual(left + width);
    expect(y - 10).toBeGreaterThanOrEqual(top);
    expect(y + 10).toBeLessThanOrEqual(top + height);
    for (const other of markers.slice(0, i)) {
      expect(Math.hypot(x - other.x, y - other.y)).toBeGreaterThanOrEqual(20);
    }
  }
}

test.each([
  ["same kind", [entries[0], entries[0]]],
  ["same diaper kind", [entries[5], entries[5]]],
  ["different kinds", [entries[0], entries[5]]],
  ["duration and instant", [entries[2], entries[0]]],
  ["several kinds", [entries[0], entries[1], entries[3], entries[5], entries[6]]],
])("coincident clock markers preserve the time and fan out only on collision: %s", (_, records) => {
  const categories = ["formula", "pumped", "breast", "solid", "sleep", "diaper", "health"];
  const clock = clockContext(categories);
  for (const time of ["00:00", "06:00", "09:00", "12:00", "18:00", "23:59"]) {
    const synthetic = records.map((entry, index) => ({ ...entry, id: `synthetic-${index}`, time }));
    clock.context.renderDailyCareClock(synthetic);
    const html = clock.content.innerHTML;
    const markers = plottedMarkers(html);
    const [hour, minute] = time.split(":").map(Number);
    const start = hour * 60 + minute;
    expect(markers.map((marker) => marker.start)).toEqual(synthetic.map(() => start));
    checkMarkerClearance(html, markers);
    const inside = markers.filter((marker) => marker.radius < 138);
    const outside = markers.filter((marker) => marker.radius >= 138);
    expect(inside).toHaveLength(1);
    expect(inside[0].radius).toBeCloseTo(112, 0);
    const offsets = outside.map(({ x, y, radius }) => {
      expect(radius - 10).toBeGreaterThan(138);
      const angle = Math.atan2(x - 180, 180 - y) * 180 / Math.PI;
      return (angle - start / 4 + 540) % 360 - 180;
    });
    expect(offsets.every((angle) => Math.abs(angle) <= 20)).toBe(true);
    if (records.length === 5) {
      const anchor = start / 4 * Math.PI / 180;
      expect(inside[0].x).toBeCloseTo(180 + 112 * Math.sin(anchor), 0);
      expect(inside[0].y).toBeCloseTo(180 - 112 * Math.cos(anchor), 0);
      expect(Math.min(...offsets)).toBeLessThan(-1);
      expect(Math.max(...offsets)).toBeGreaterThan(1);
    }
    const list = timeList(categories, synthetic);
    for (const entry of synthetic) expect(rowFor(list, entry.id)).toContain(time);
    expect(html).toContain(`총 수유량 ${synthetic.filter((entry) => entry.feedingType === "분유").reduce((sum, entry) => sum + entry.feedingMl, 0)}밀리리터`);
  }
});

test("adjacent times across midnight share space and filtered records return to their exact time", () => {
  const clock = clockContext(["diaper", "health"]);
  const synthetic = [
    { ...entries[5], time: "23:59" },
    { ...entries[6], time: "00:01" },
  ];
  clock.context.renderDailyCareClock(synthetic);
  const both = plottedMarkers(clock.content.innerHTML);
  expect(both.map(({ start }) => start).sort((a, b) => a - b)).toEqual([1, 1439]);
  checkMarkerClearance(clock.content.innerHTML, both);
  expect(both.filter(({ radius }) => radius < 138)).toHaveLength(1);
  clock.context.carePatternCategories.delete("diaper");
  clock.context.renderDailyCareClock(synthetic);
  const filtered = plottedMarkers(clock.content.innerHTML);
  expect(filtered).toHaveLength(1);
  const [record] = filtered;
  const angle = 0.25 * Math.PI / 180;
  expect(record.start).toBe(1);
  expect(record.x).toBeCloseTo(180 + 112 * Math.sin(angle), 0);
  expect(record.y).toBeCloseTo(180 - 112 * Math.cos(angle), 0);
});

test("the live minute badge stays readable beside crowded records on render and on the following tick", () => {
  const clock = clockContext(["formula"]);
  let minute = 0;
  clock.context.Date = class extends Date {
    constructor() { super(2000, 0, 1, 9, minute); }
  };
  clock.context.dateKey = () => clock.context.carePatternDate;
  const records = Array.from({ length: 5 }, (_, i) => ({ ...entries[0], id: `minute-${i}`, time: "09:00" }));
  clock.context.renderDailyCareClock(records);
  const points = plottedMarkers(clock.content.innerHTML);

  function badgeTouchesRecord(html) {
    const [, left, top] = html.match(/class="care-band-now-label" x="([-\d.]+)" y="([-\d.]+)"/).map(Number);
    return points.some(({ x, y }) => x + 10 > left && x - 10 < left + 46 && y + 10 > top && y - 10 < top + 20);
  }
  expect(badgeTouchesRecord(clock.context.careCurrentTimeMarker(new clock.context.Date()))).toBe(true);
  expect(badgeTouchesRecord(clock.content.innerHTML)).toBe(false);

  const groups = points.map(({ x, y }) => {
    const baseVal = { getItem: () => ({ matrix: { e: x, f: y } }) };
    return { transform: { baseVal } };
  });
  const marker = { parentElement: { querySelectorAll: () => groups } };
  clock.context.document.querySelector = () => marker;
  minute = 1;
  clock.context.refreshCurrentTimeMarker();
  expect(marker.outerHTML).toContain('data-current-minute="541"');
  expect(badgeTouchesRecord(marker.outerHTML)).toBe(false);
});

test("dense clocks retain every record through an escaped overflow list and respect filters", () => {
  const clock = clockContext(["health"]);
  const records = Array.from({ length: 80 }, (_, index) => ({ id: `dense-${index}`, date: "2000-01-01", time: "12:00", category: "건강·병원", title: `합성 <기록-${index}>` }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  expect(html).toContain('aria-label="시계에 다 담지 못한 기록"');
  expect((html.match(/class="care-band-marker health"/g) || []).length + (html.match(/<li>/g) || []).length).toBe(80);
  const recordNames = [...html.matchAll(/<(?:title|li)>[^<]*합성 &lt;기록-(\d+)&gt;[^<]*<\//g)].map((match) => Number(match[1]));
  expect(recordNames.sort((a, b) => a - b)).toEqual(records.map((_, index) => index));
  expect(html).not.toContain("합성 <기록-");
  clock.context.carePatternCategories.clear();
  clock.context.renderDailyCareClock(records);
  expect(clock.content.innerHTML).not.toContain('class="care-band-marker health"');
  expect(clock.content.innerHTML).not.toContain("시계에 다 담지 못한 기록");
});
