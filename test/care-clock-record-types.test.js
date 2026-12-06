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
  expect(clockMarkers(html)).toContainEqual(expect.objectContaining({ start: 360, time: "06:00", emoji: "🤱" }));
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

const clockMarkers = (html) => [...html.matchAll(/<g\b[^>]*\bclass="care-band-marker [^"]+"[^>]*>[\s\S]*?<\/g>/g)]
  .map(([markup]) => {
    const start = Number(markup.match(/\bdata-start="(\d+)"/)[1]);
    const [, x, y] = markup.match(/transform="translate\(([-\d.]+) ([-\d.]+)\)"/).map(Number);
    const time = markup.match(/<text\b[^>]*\bclass="care-band-record-time"[^>]*>([^<]+)<\/text>/)?.[1];
    const emoji = markup.match(/<text\b[^>]*\bclass="care-band-record-symbol"[^>]*>([^<]+)<\/text>/)?.[1];
    return { start, x, y, time, emoji, markup };
  });

function boxAttributes(markup, className) {
  const element = markup.match(new RegExp(`<rect\\b[^>]*\\bclass="${className}"[^>]*>`))[0];
  return Object.fromEntries(["x", "y", "width", "height"].map((name) => [name, Number(element.match(new RegExp(`\\b${name}="([^"]+)"`))[1])]));
}

function intersects(a, b) {
  const epsilon = 0.05;
  return a.x + a.width > b.x + epsilon && b.x + b.width > a.x + epsilon
    && a.y + a.height > b.y + epsilon && b.y + b.height > a.y + epsilon;
}

function markerBounds(marker) {
  const { x, y, markup } = marker;
  const label = boxAttributes(markup, "care-band-record-time-bg");
  return [{ x: x - 10, y: y - 10, width: 20, height: 20 }, { ...label, x: x + label.x, y: y + label.y }];
}

function expectClearClock(html, markers) {
  expect(html).not.toMatch(/care-band-time-groups|care-band-record-minute|시계에 다 담지 못한 기록/);
  const svg = html.match(/<svg\b[^>]*\bclass="care-clock care-band-dial"[^>]*>/)[0];
  const [x, y, width, height] = svg.match(/\bviewBox="([^"]+)"/)[1].trim().split(/\s+/).map(Number);
  const bounds = markers.map(markerBounds);
  for (const [i, pair] of bounds.entries()) {
    for (const box of pair) {
      expect(box.x).toBeGreaterThanOrEqual(x - 0.05);
      expect(box.y).toBeGreaterThanOrEqual(y - 0.05);
      expect(box.x + box.width).toBeLessThanOrEqual(x + width + 0.05);
      expect(box.y + box.height).toBeLessThanOrEqual(y + height + 0.05);
      expect(bounds.slice(0, i).flat().some((other) => intersects(box, other))).toBe(false);
    }
  }
}

test("a solitary record has its actual time beside the emoji and no grouped row", () => {
  const clock = clockContext(["formula"]);
  clock.context.renderDailyCareClock([{ ...entries[0], time: "02:10" }]);
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers).toEqual([expect.objectContaining({ start: 130, time: "02:10", emoji: "🍼" })]);
  expectClearClock(html, markers);
});

test("five simultaneous records and the nearby different time each retain their own time and emoji on the clock", () => {
  const categories = ["formula", "pumped", "solid", "diaper", "health", "sleep"];
  const clock = clockContext(categories);
  const breakfast = [
    { ...entries[3], time: "09:00" },
    { ...entries[5], time: "09:05", diaperKind: "대변" },
    { ...entries[0], time: "09:00" },
    { ...entries[1], time: "09:00" },
    { ...entries[5], id: "urine", time: "09:00" },
    { ...entries[6], id: "med", time: "09:00", title: "약 복용 · 검수약", note: "개별 복용 메모" },
    entries[4],
  ];
  for (const records of [breakfast, [...breakfast].reverse()]) {
    clock.context.renderDailyCareClock(records);
    const html = clock.content.innerHTML, markers = clockMarkers(html);
    const pairs = (start) => markers.filter((marker) => marker.start === start).map(({ time, emoji }) => [time, emoji]);
    expect(pairs(540)).toHaveLength(5);
    expect(pairs(540)).toEqual(expect.arrayContaining(["🍼", "🥛", "🥣", "💧", "💊"].map((emoji) => ["09:00", emoji])));
    expect(pairs(545)).toEqual([["09:05", "💩"]]);
    expect(markers.some(({ start, x, y }) => start === 540 && Math.hypot(x - 180, y - 180) > 138)).toBe(true);
    expectClearClock(html, markers);
    expect(html).not.toContain("개별 복용 메모");
    expect(html).toContain('class="care-band-range sleep" data-start="720" data-duration="90"');
    expect(html).toContain("총 수유량 120밀리리터");
  }
});

test("several busy parts of a day still have one emoji and timestamp per record", () => {
  const clock = clockContext(["diaper"]);
  const times = ["17:45", "09:00", "13:20", "17:45", "09:04"];
  const records = times.map((time, i) => ({ ...entries[5], time, id: `group-${i}` }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers.map(({ time }) => time).sort()).toEqual([...times].sort());
  expect(markers.every(({ emoji }) => emoji === "💧")).toBe(true);
  expectClearClock(html, markers);
});

test("23:59 and 00:01 have separate times and filtering leaves a correctly placed solitary emoji", () => {
  const clock = clockContext(["diaper", "health"]);
  const records = [{ ...entries[5], time: "23:59" }, { ...entries[6], time: "00:01" }];
  clock.context.renderDailyCareClock(records);
  let html = clock.content.innerHTML;
  let markers = clockMarkers(html);
  expect(markers.map(({ start, time }) => [start, time]).sort((a, b) => a[0] - b[0]))
    .toEqual([[1, "00:01"], [1439, "23:59"]]);
  expectClearClock(html, markers);
  clock.context.carePatternCategories.delete("diaper");
  clock.context.renderDailyCareClock(records);
  html = clock.content.innerHTML;
  markers = clockMarkers(html);
  expect(markers).toHaveLength(1);
  const [marker] = markers;
  expect(marker).toMatchObject({ start: 1, time: "00:01", emoji: "🩺" });
  const angle = 0.25 * Math.PI / 180;
  expect(marker.x).toBeCloseTo(180 + 112 * Math.sin(angle), 0);
  expect(marker.y).toBeCloseTo(180 - 112 * Math.cos(angle), 0);
});

test("simultaneous health records show their own familiar icons and escape markup", () => {
  const clock = clockContext(["health"]);
  const records = ["약 복용 기록", "약 복용 · 검수약", "검진 <i>확인</i>"].map((title, index) =>
    ({ ...entries[6], id: `sample-${index}`, title, note: "합성 메모 <img src=x>" }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML, markers = clockMarkers(html);
  expect(markers.map(({ time, emoji }) => [time, emoji]).sort()).toEqual([["18:00", "💊"], ["18:00", "💊"], ["18:00", "🩺"]]);
  expect(html).not.toMatch(/<img src=x>|<i>확인<\/i>|합성 메모/);
  expectClearClock(html, markers);
  const list = timeList(["health"], records);
  for (const record of records) expect(rowFor(list, record.id)).toContain("18:00");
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
  const groups = clockMarkers(clock.content.innerHTML).map((record) => {
    const { x, y, markup } = record;
    const box = boxAttributes(markup, "care-band-record-time-bg");
    return {
      transform: { baseVal: { getItem: () => ({ matrix: { e: x, f: y } }) } },
      querySelector: () => ({ getAttribute: (attribute) => box[attribute] }),
      bounds: markerBounds(record),
    };
  });
  function intersectsBadge(html) {
    const box = boxAttributes(html, "care-band-now-label");
    return groups.some(({ bounds }) => bounds.some((obstacle) => intersects(box, obstacle)));
  }
  expect(intersectsBadge(clock.content.innerHTML)).toBe(false);
  const marker = { parentElement: { querySelectorAll: () => groups } };
  clock.context.document.querySelector = () => marker;
  // Exercise a full rotation so the test covers both the emoji and its new adjacent label.
  let avoided = 0;
  for (let offset = 1; offset <= 1440; offset++) {
    minute = offset;
    const date = new clock.context.Date();
    if (intersectsBadge(clock.context.careCurrentTimeMarker(date))) avoided++;
    clock.context.refreshCurrentTimeMarker();
    expect(marker.outerHTML).toContain(`data-current-minute="${date.getHours() * 60 + date.getMinutes()}"`);
    expect(intersectsBadge(marker.outerHTML)).toBe(false);
  }
  expect(avoided).toBeGreaterThan(0);
});

test("eighty records on one minute remain individually represented and respect filters", () => {
  const clock = clockContext(["health"]);
  const records = Array.from({ length: 80 }, (_, index) => ({ ...entries[6], id: `dense-${index}`, time: "12:00", title: `합성 <기록-${index}>` }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers).toHaveLength(80);
  expect(markers.every(({ start, time, emoji }) => start === 720 && time === "12:00" && emoji === "🩺")).toBe(true);
  expectClearClock(html, markers);
  const list = timeList(["health"], records);
  for (const record of records) expect(rowFor(list, record.id)).toContain(escapeHtml(record.title));
  clock.context.carePatternCategories.clear();
  clock.context.renderDailyCareClock(records);
  expect(clockMarkers(clock.content.innerHTML)).toEqual([]);
  expectClearClock(clock.content.innerHTML, []);
});

test("timestamp layout terminates for every minute on a saturated clock", () => {
  const clock = clockContext(["diaper"]);
  clock.context.dayOfRecords = Array.from({ length: 1440 }, (_, minute) => ({
    ...entries[5], id: `minute-${minute}`,
    time: `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`,
  }));
  vm.runInContext("renderDailyCareClock(dayOfRecords)", clock.context, { timeout: 1500 });
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html).sort((a, b) => a.start - b.start);
  expect(markers).toHaveLength(1440);
  expect(markers.map(({ time }) => time)).toEqual(clock.context.dayOfRecords.map(({ time }) => time));
  expect(markers.every(({ emoji }) => emoji === "💧")).toBe(true);
  expect(html).not.toContain("care-band-time-groups");
});
