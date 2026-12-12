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
const medicationReader = app.slice(app.indexOf("function readGrowthMedication("), app.indexOf("\n\nfunction restoreGrowthPosition("));
const emphasis = read("care-time-emphasis.js");
const intakeSource = read("daily-intake-summary.js");
const dailyTotals = intakeSource.slice(intakeSource.indexOf("  function feedingKind"), intakeSource.indexOf("\n\n  function metric"));
const compactSource = read("compact-family.js");
const summaryStart = compactSource.indexOf("  const renderSummary = () => {");
const renderSummary = compactSource.slice(summaryStart, compactSource.indexOf("\n  const previousRender", summaryStart));
const ringSource = read("care-ring-timeline.js");
const entryEditorStart = ringSource.indexOf("  const openCareEntryEditor = (event) => {");
const entryEditor = ringSource.slice(entryEditorStart, ringSource.indexOf("\n\n", entryEditorStart));
const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const rowFor = (html, id, attribute = "data-care-entry-id") => html.match(new RegExp(`<button\\b(?=[^>]*${attribute}="${id}")[\\s\\S]*?<\\/button>`))?.[0] || "";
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
  const listeners = new Map();
  const label = { textContent: "" };
  const detail = { textContent: "", hidden: true };
  const announcement = { textContent: "" };
  const selectionFields = {
    ".care-band-selection-label": label,
    ".care-band-selection-detail": detail,
    ".care-band-selection-announcement": announcement,
  };
  const opened = [];
  const selection = {
    get textContent() { return [label.textContent, detail.textContent].filter(Boolean).join("\n"); },
    querySelector: (selector) => selectionFields[selector],
    setAttribute(attribute, value) { this[attribute] = String(value); },
    removeAttribute(attribute) {
      if (attribute === "data-care-entry-id") delete this.dataset.careEntryId;
      else delete this[attribute];
    },
    closest(selector) { return selector === "[data-care-entry-id]" && this.dataset.careEntryId ? this : null; },
    hidden: true,
    dataset: {},
  };
  const markerNodes = [];
  const dial = {
    addEventListener: (event, handler) => listeners.set(event, handler),
    contains: (marker) => markerNodes.includes(marker),
    querySelector: (selector) => dial.querySelectorAll(selector)[0] || null,
    querySelectorAll: (selector) => selector.includes('aria-pressed="true"')
      ? markerNodes.filter((marker) => marker.getAttribute("aria-pressed") === "true")
      : markerNodes,
  };
  const content = {
    querySelector: (selector) => ({ ".care-band-dial": dial, ".care-band-selection": selection, ...selectionFields })[selector],
    get innerHTML() { return this.markup; },
    set innerHTML(markup) {
      this.markup = markup;
      selection.hidden = true;
      delete selection.dataset.careEntryId;
      delete selection.dataset.medicationGroupId;
      label.textContent = detail.textContent = announcement.textContent = "";
      markerNodes.length = 0;
      for (const marker of clockMarkers(markup)) {
        const attributes = new Map([["aria-pressed", "false"], ["data-marker-index", marker.index]]);
        const node = {
          dataset: { markerIndex: marker.index },
          getAttribute: (attribute) => attributes.get(attribute),
          setAttribute: (attribute, value) => attributes.set(attribute, value),
          closest: (selector) => selector === "[data-marker-index]" || selector === ".care-band-marker" ? node : null,
          querySelector: (selector) => selector === ".care-band-record-symbol" ? { textContent: marker.emoji } : null,
        };
        markerNodes.push(node);
      }
    },
  };
  const elements = { "#carePatternDateLabel": {}, "#carePatternDateNav [data-pattern-day='1']": {}, "#carePatternContent": content };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(categories), growthCareType: null,
    document: { querySelector: (selector) => elements[selector] },
    parseDate: (day) => new Date(`${day}T12:00:00`), dateKey: (date) => date.toISOString().slice(0, 10),
    formatDuration: (minutes) => `${minutes}분`, escapeHtml, activeBaby: () => null,
    state: { growthEntries: entries }, openGrowthDialog: (entry) => opened.push(entry), toast() {},
  };
  vm.createContext(context);
  vm.runInContext(`${medicationReader}\n${recordEmoji}\n${typeOf}\ngrowthCareType = typeOf;\n${clockPoint}\n${dailyClock}\n${entryEditor}\nthis.editCareEntry = openCareEntryEditor;`, context);
  const press = (position, key, timeStamp) => {
    const event = { target: markerNodes[position], key, timeStamp, detail: timeStamp === undefined ? 0 : 1, preventDefault() {} };
    listeners.get(key === undefined ? "click" : "keydown")(event);
    return selection.textContent;
  };
  const editSelected = () => {
    if (!selection.hidden && !selection.disabled) context.editCareEntry({ target: selection });
  };
  selection.click = editSelected;
  return { context, content, markerNodes, press, selection, opened, editSelected };
}

function timeList(categories, records = entries) {
  const content = {
    innerHTML: "clock", appended: [],
    querySelector: () => null,
    appendChild(element) { this.appended.push(element); },
  };
  const context = {
    carePatternDate: "2000-01-01", carePatternCategories: new Set(categories), growthCareType: null,
    renderDailyCareClock() { content.innerHTML = "clock"; }, renderGrowth() {}, formatDuration: (minutes) => `${minutes}분`, escapeHtml,
    document: { querySelector: () => content, createElement: () => ({}) },
  };
  vm.createContext(context);
  vm.runInContext(`${medicationReader}\n${recordEmoji}\n${typeOf}\ngrowthCareType = typeOf;\n${emphasis}`, context);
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
  for (const label of ["00:00 분유", "03:00 유축모유", "06:00 직수", "09:00 이유식", "15:00 소변", "18:00 건강"]) {
    expect(html).toContain(`aria-label="${label}"`);
  }
  for (const tooltip of ["06:00 직수 왼쪽 · 18분", "12:00 수면 90분"]) expect(html).toContain(`<title>${tooltip}</title>`);
  expect(html).toContain('class="care-band-range breast" data-start="360" data-duration="18"');
  expect(clockMarkers(html)).toContainEqual(expect.objectContaining({ start: 360, time: "06:00", emoji: "🤱" }));
  expect(html).toContain('aria-hidden="true">🤱</text>');
  expect(html.indexOf('class="care-band-range sleep"')).toBeLessThan(html.indexOf('class="care-band-marker breast"'));
  expect(html).toContain('class="care-band-range sleep" data-start="720" data-duration="90"');
  expect(html).toContain('class="care-band-marker pumped"');
  for (const symbol of ["🍼", "🥛", "🥣", "🩺"]) expect(html).toContain(`aria-hidden="true">${symbol}</text>`);
  expect(html).not.toContain('class="care-band-range pumped"');
  expect(html).toContain('aria-label="선택한 날 수유 합계"');
  expect(html).toContain("분유 120밀리리터");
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
  expect(clock.content.innerHTML).toContain("분유 120밀리리터");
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
  expect(clockHtml).toContain('aria-label="00:00 대변"');
  expect(clockHtml).toContain('aria-label="12:00 소변·대변"');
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
  expect(clockMarkers(html)).toEqual([
    expect.objectContaining({ start: 180, time: "03:00", emoji: "🤱" }),
    expect.objectContaining({ start: 540, time: "09:00", emoji: "💤" }),
  ]);
  expectClearClock(html, clockMarkers(html));
  expect(html).toContain('aria-hidden="true">🤱</text>');
  expect(html).toContain('aria-hidden="true">💤</text>');
  expect(html).not.toContain('class="care-band-range breast"');
  expect(html).not.toContain('class="care-band-range sleep"');
});

const clockMarkers = (html) => [...html.matchAll(/<g\b[^>]*\bclass="care-band-marker [^"]+"[^>]*>[\s\S]*?<\/g>/g)]
  .map(([markup]) => {
    const start = Number(markup.match(/\bdata-start="(\d+)"/)[1]);
    const [, x, y] = markup.match(/transform="translate\(([-\d.]+) ([-\d.]+)\)"/).map(Number);
    const time = markup.match(/\baria-label="[^"]*?(\d\d:\d\d)/)?.[1];
    const emoji = markup.match(/<text\b[^>]*\bclass="care-band-record-symbol"[^>]*>([^<]+)<\/text>/)?.[1];
    const index = markup.match(/\bdata-marker-index="(\d+)"/)?.[1];
    const count = Number(markup.match(/\bdata-record-count="(\d+)"/)?.[1]);
    const markerCircle = markup.match(/<circle\b[^>]*\bclass="care-band-record-background"[^>]*>/)?.[0];
    const radius = Number(markerCircle?.match(/\br="([\d.]+)"/)?.[1]);
    return { start, x, y, time, emoji, index, count, radius, markup };
  });

function expectClearClock(html, markers) {
  expect(html).not.toMatch(/care-band-record-time|care-band-time-groups|care-band-record-minute|시계에 다 담지 못한 기록/);
  const svg = html.match(/<svg\b[^>]*\bclass="care-clock care-band-dial"[^>]*>/)[0];
  const [left, top, width, height] = svg.match(/\bviewBox="([^"]+)"/)[1].trim().split(/\s+/).map(Number);
  const css = read("feeding-pattern-split.css");
  const track = html.match(/<circle\b[^>]*\bclass="care-band-track"[^>]*>/)[0];
  const trackRadius = Number(track.match(/\br="([\d.]+)"/)[1]);
  const bandWidth = Number(css.match(/\.care-band-track\s*\{[^}]*stroke-width:\s*([\d.]+)/)[1]);
  for (const [index, marker] of markers.entries()) {
    const { x, y, radius } = marker;
    const distance = Math.hypot(x - 180, y - 180);
    expect(radius).toBeGreaterThan(0);
    expect(distance - radius + 0.2).toBeGreaterThanOrEqual(trackRadius - bandWidth / 2);
    expect(distance + radius - 0.2).toBeLessThanOrEqual(trackRadius + bandWidth / 2);
    expect(x - radius).toBeGreaterThanOrEqual(left);
    expect(y - radius).toBeGreaterThanOrEqual(top);
    expect(x + radius).toBeLessThanOrEqual(left + width);
    expect(y + radius).toBeLessThanOrEqual(top + height);
    expect(markers.slice(0, index).every((other) =>
      Math.hypot(x - other.x, y - other.y) >= radius + other.radius - 0.1)).toBe(true);
  }
}

test("a solitary emoji reveals its time, kind, and recorded amount before clearing", () => {
  const clock = clockContext(["formula", "diaper"]);
  clock.context.renderDailyCareClock([{ ...entries[0], time: "02:10" }]);
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers).toEqual([expect.objectContaining({ start: 130, time: "02:10", emoji: "🍼", count: 1 })]);
  expectClearClock(html, markers);
  expect(clock.selection.textContent).toBe("");
  expect(clock.selection.hidden).toBe(true);
  expect(clock.selection.dataset.careEntryId).toBeUndefined();
  expect(clock.press(0, "Enter")).toBe("02:10 분유\n120mL");
  expect(clock.markerNodes[0].getAttribute("aria-pressed")).toBe("true");
  expect(clock.selection.hidden).toBe(false);
  expect(clock.selection.dataset.careEntryId).toBe("f");
  expect(clock.selection["aria-label"]).toContain("기록 수정");
  expect(clock.press(0, " ")).toBe("");
  expect(clock.markerNodes[0].getAttribute("aria-pressed")).toBe("false");
  expect(clock.selection.hidden).toBe(true);
  expect(clock.selection.dataset.careEntryId).toBeUndefined();
  expect(clock.press(0)).toBe("02:10 분유\n120mL");
  clock.context.renderDailyCareClock([{ ...entries[5], time: "04:10", diaperKind: "대변" }]);
  expect(clock.selection.textContent).toBe("");
  expect(clock.press(0)).toBe("04:10 대변");
});

test("a fast second pointer tap edits the first visible record while slower repeats keep selecting", () => {
  const clock = clockContext(["formula"]);
  const records = Array.from({ length: 15 }, (_, index) => ({
    ...entries[0], id: `dense-${index}`, time: "09:00", feedingMl: 100 + index,
  }));
  clock.context.state.growthEntries = records;
  clock.context.renderDailyCareClock(records);
  const markers = clockMarkers(clock.content.innerHTML);
  const position = markers.findIndex((marker) => marker.count > 1);

  clock.press(position, undefined, 100);
  const first = clock.selection.dataset.careEntryId;
  expect(clock.opened).toHaveLength(0);
  clock.press(position, undefined, 250);
  expect(clock.selection.dataset.careEntryId).toBe(first);
  expect(clock.opened.map((entry) => entry.id)).toEqual([first]);

  clock.press(position, undefined, 1000);
  const next = clock.selection.dataset.careEntryId;
  expect(next).toBeDefined();
  expect(next).not.toBe(first);
  clock.press(position, undefined, 1150);
  expect(clock.opened.map((entry) => entry.id)).toEqual([first, next]);

  clock.press(position, "Escape");
  clock.press(position, undefined, 2000);
  clock.press(position, undefined, 2400);
  expect(clock.selection.dataset.careEntryId).toBe(next);
  expect(clock.opened).toHaveLength(2);
});

test("rapid taps on different markers and keyboard repeats do not open the editor", () => {
  const clock = clockContext(["formula", "pumped"]);
  const records = entries.slice(0, 2);
  clock.context.state.growthEntries = records;
  clock.context.renderDailyCareClock(records);

  clock.press(0, undefined, 100);
  clock.press(1, undefined, 250);
  expect(clock.selection.dataset.careEntryId).toBe("p");
  clock.press(1, " ");
  expect(clock.selection.hidden).toBe(true);
  clock.press(1, "Enter");
  expect(clock.selection.dataset.careEntryId).toBe("p");
  expect(clock.opened).toHaveLength(0);
});

test("the center opens the selected original record, and a day or filter change clears it", () => {
  const clock = clockContext(["formula", "health"]);
  const formula = { ...entries[0], time: "09:00" };
  const health = { ...entries[6], time: "09:00" };
  const medicine = { ...health, id: "med-legacy", title: "약 복용 기록", note: "급히 남긴 설사약 · 반 포" };
  const nextDay = { ...formula, id: "next-day", date: "2000-01-02" };
  const records = [formula, health, medicine, nextDay];
  clock.context.state.growthEntries = records;
  clock.context.renderDailyCareClock(records);
  clock.editSelected();
  expect(clock.opened).toEqual([]);
  const markers = clockMarkers(clock.content.innerHTML);
  clock.press(markers.findIndex(({ emoji }) => emoji === "💊"));
  expect(clock.selection.textContent).toBe("09:00 약\n급히 남긴 설사약 · 반 포");
  clock.editSelected();
  expect(clock.opened).toEqual([medicine]);
  clock.press(markers.findIndex(({ emoji }) => emoji === "🩺"));
  expect(clock.selection.dataset.careEntryId).toBe("h<&");
  clock.editSelected();
  expect(clock.opened).toEqual([medicine, health]);

  clock.context.carePatternCategories.delete("health");
  clock.context.renderDailyCareClock(records);
  expect(clock.selection.hidden).toBe(true);
  expect(clock.selection.dataset.careEntryId).toBeUndefined();
  clock.editSelected();
  expect(clock.opened).toHaveLength(2);
  clock.press(0);
  expect(clock.selection.dataset.careEntryId).toBe(formula.id);
  clock.context.carePatternDate = nextDay.date;
  clock.context.renderDailyCareClock(records);
  expect(clock.selection.hidden).toBe(true);
  expect(clock.selection.dataset.careEntryId).toBeUndefined();
  clock.press(0);
  clock.editSelected();
  expect(clock.opened).toEqual([medicine, health, nextDay]);

  clock.context.renderDailyCareClock([{ ...nextDay, id: undefined }]);
  expect(clock.press(0)).toBe("09:00 분유\n120mL");
  expect(clock.selection.disabled).toBe(true);
  expect(clock.selection.dataset.careEntryId).toBeUndefined();
  clock.editSelected();
  expect(clock.opened).toHaveLength(3);
});

test("selected records show saved quantities in their units, with no guessed amount", () => {
  for (const [entry, result] of [
    [entries[1], "03:00 유축모유\n90mL"],
    [entries[2], "06:00 직수\n왼쪽 18분"],
    [{ ...entries[3], note: "미음 · 60cc" }, "09:00 이유식\n60cc"],
    [{ ...entries[3], note: "미음 · 50cc" }, "09:00 이유식\n60mL"],
    [{ ...entries[3], feedingMl: null, note: "쌀미음 30g" }, "09:00 이유식\n30g"],
    [{ ...entries[3], feedingMl: null, note: "먹은 양 기억 안 남" }, "09:00 이유식"],
    [entries[6], "18:00 건강\n37.4°C"],
    [{ ...entries[6], title: "약 복용 · 검수약", note: "약 이름: 검수약\n먹인 양: 2 mL\n기타 합성 메모" }, "18:00 약\n검수약 · 2 mL"],
    [{ ...entries[6], title: "약 복용 기록", note: "이전 검수약 · 반 포" }, "18:00 약\n이전 검수약 · 반 포"],
  ]) {
    const clock = clockContext(["pumped", "breast", "solid", "health"]);
    clock.context.renderDailyCareClock([entry]);
    expect(clock.selection.textContent).toBe("");
    expect(clock.press(0)).toBe(result);
  }
});

test("five simultaneous records and a nearby different time each have an emoji inside the band", () => {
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
    expect(markers.every((marker) => marker.count === 1)).toBe(true);
    expect(clock.press(markers.findIndex(({ start }) => start === 545))).toBe("09:05 대변");
    expect(clock.press(markers.findIndex(({ emoji }) => emoji === "💊"))).toBe("09:00 약\n검수약");
    expectClearClock(html, markers);
    expect(html).not.toContain("개별 복용 메모");
    expect(html).toContain('class="care-band-range sleep" data-start="720" data-duration="90"');
    expect(html).toContain("분유 120밀리리터");
  }
});

test("several busy parts of a day still have one selectable emoji per record", () => {
  const clock = clockContext(["diaper"]);
  const times = [
    "00:48", "01:35", "03:04", "05:46", "06:30", "07:12", "07:40", "07:45",
    "08:15", "09:05", "10:52", "12:25", "12:25", "13:42", "14:10", "15:35",
    "16:28", "17:15", "18:38", "19:06", "20:40", "21:20", "22:07",
  ];
  const records = times.map((time, i) => ({ ...entries[5], time, id: `group-${i}` }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers.map(({ time }) => time).sort()).toEqual([...times].sort());
  expect(markers.every(({ emoji, count }) => emoji === "💧" && count === 1)).toBe(true);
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
  const radius = Math.hypot(marker.x - 180, marker.y - 180);
  expect(marker.x).toBeCloseTo(180 + radius * Math.sin(angle), 0);
  expect(marker.y).toBeCloseTo(180 - radius * Math.cos(angle), 0);
});

test("simultaneous medicines share a marker while other health records and their icons stay separate", () => {
  const clock = clockContext(["health"]);
  const records = ["약 복용 기록", "약 복용 · 검수약", "검진 <i>확인</i>"].map((title, index) =>
    ({ ...entries[6], id: `sample-${index}`, title, note: "합성 메모 <img src=x>" }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML, markers = clockMarkers(html);
  expect(markers.map(({ time, emoji }) => [time, emoji]).sort()).toEqual([["18:00", "💊"], ["18:00", "🩺"]]);
  expect(html).not.toMatch(/<img src=x>|<i>확인<\/i>|합성 메모/);
  expectClearClock(html, markers);
  const list = timeList(["health"], records);
  expect(rowFor(list, "sample-0", "data-medication-group-id")).toContain("18:00");
  expect(rowFor(list, "sample-2")).toContain("18:00");
  expect(rowFor(list, "sample-1")).toBe("");
});

test("a single same-time selection shows every medicine name and portion on the clock and list", () => {
  const clock = clockContext(["health"]);
  const diarrhea = { ...entries[6], id: "diarrhea", title: "건강 기록", note: "약 이름: 설사약 <예시>\n먹인 양: 반 포\n가족 메모" };
  const fever = { ...entries[6], id: "fever", title: "약 복용 기록", note: "약 이름: 열약" };
  const records = [diarrhea, fever];
  clock.context.state.growthEntries = records;
  clock.context.renderDailyCareClock(records);
  const markers = clockMarkers(clock.content.innerHTML);
  expect(markers.map(({ emoji }) => emoji)).toEqual(["💊"]);
  const selected = clock.press(0);
  expect(selected).toBe("18:00 약 2개\n설사약 <예시> · 열약");

  const list = timeList(["health"], records);
  expect(rowFor(list, diarrhea.id, "data-medication-group-id")).toContain("<strong>약 2개</strong><small>설사약 &lt;예시&gt; · 반 포\n열약</small>");
  expect(list).not.toMatch(/가족 메모|<예시>/);
});

test("the live guide keeps time across a full rotation and disappears on a past date", () => {
  const clock = clockContext(["formula"]);
  let minute = 0;
  clock.context.Date = class extends Date {
    constructor() { super(2000, 0, 1, 9, minute); }
  };
  clock.context.dateKey = (date) => date instanceof clock.context.Date ? "2000-01-01" : date.toISOString().slice(0, 10);
  clock.context.renderDailyCareClock([{ ...entries[0], time: "09:00" }]);
  expect(clock.content.innerHTML).toContain('data-current-minute="540"');
  const marker = { remove() { this.removed = true; } };
  clock.context.document.querySelector = () => marker;
  for (let offset = 1; offset <= 1440; offset++) {
    minute = offset;
    const date = new clock.context.Date();
    clock.context.refreshCurrentTimeMarker();
    expect(marker.outerHTML).toContain(`data-current-minute="${date.getHours() * 60 + date.getMinutes()}"`);
    expect(marker.outerHTML).toContain('class="care-band-now-guide"');
    expect(marker.outerHTML).not.toMatch(/<text|care-band-now-label/);
  }
  clock.context.carePatternDate = "1999-12-31";
  clock.context.refreshCurrentTimeMarker();
  expect(marker.removed).toBe(true);
});

test("eighty records on one minute stay reachable within the clock and respect filters", () => {
  const clock = clockContext(["health"]);
  const records = Array.from({ length: 80 }, (_, index) => ({
    ...entries[6], id: `dense-${index}`, time: "12:00", title: `합성 <기록-${index}>`, temperature: (3600 + index) / 100,
  }));
  clock.context.renderDailyCareClock(records);
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers.length).toBeLessThan(80);
  expect(markers.every(({ start, emoji }) => start === 720 && emoji === "🩺")).toBe(true);
  expect(markers.reduce((count, marker) => count + marker.count, 0)).toBe(80);
  expectClearClock(html, markers);
  const packedIndex = markers.findIndex((marker) => marker.count > 1);
  expect(packedIndex).toBeGreaterThanOrEqual(0);
  const packedCount = markers[packedIndex].count;
  clock.context.state.growthEntries = records;
  const details = Array.from({ length: packedCount }, () => {
    const result = clock.press(packedIndex);
    const selectedId = clock.selection.dataset.careEntryId;
    clock.editSelected();
    expect(clock.opened.at(-1)?.id).toBe(selectedId);
    expect(result).toContain(`${clock.opened.at(-1).temperature}°C`);
    return result;
  });
  expect(details.every((detail) => /12:00 건강/.test(detail))).toBe(true);
  expect(new Set(details).size).toBe(packedCount);
  expect(new Set(clock.opened).size).toBe(packedCount);
  expect(clock.press(packedIndex)).toBe("");
  expect(clock.selection.hidden).toBe(true);
  expect(clock.selection.dataset.careEntryId).toBeUndefined();
  const list = timeList(["health"], records);
  for (const record of records) expect(rowFor(list, record.id)).toContain(escapeHtml(record.title));
  clock.context.carePatternCategories.clear();
  clock.context.renderDailyCareClock(records);
  expect(clock.selection.textContent).toBe("");
  expect(clockMarkers(clock.content.innerHTML)).toEqual([]);
  expectClearClock(clock.content.innerHTML, []);
});

test("cycling to an inspectable record without an ID never retains the previous editor target", () => {
  const clock = clockContext(["formula"]);
  const records = Array.from({ length: 80 }, (_, index) => ({
    ...entries[0], id: index === 79 ? undefined : `formula-${index}`, time: "12:00", feedingMl: index + 1,
  }));
  clock.context.state.growthEntries = records;
  clock.context.renderDailyCareClock(records);
  const markers = clockMarkers(clock.content.innerHTML);
  const readings = markers.flatMap(({ count }, index) => {
    const states = [];
    for (let i = 0; i < count; i += 1) {
      const description = clock.press(index);
      const { disabled, dataset: { careEntryId } } = clock.selection;
      states.push({ description, disabled, careEntryId });
    }
    return states;
  });
  expect(readings.filter(({ disabled }) => disabled)).toEqual([
    { description: expect.stringMatching(/\n80mL$/), disabled: true, careEntryId: undefined },
  ]);
});

test("a saturated day keeps every minute inspectable without expanding the clock", () => {
  const clock = clockContext(["diaper"]);
  clock.context.dayOfRecords = Array.from({ length: 1440 }, (_, minute) => ({
    ...entries[5], id: `minute-${minute}`,
    time: `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`,
  }));
  vm.runInContext("renderDailyCareClock(dayOfRecords)", clock.context, { timeout: 1500 });
  const html = clock.content.innerHTML;
  const markers = clockMarkers(html);
  expect(markers.length).toBeLessThan(1440);
  expect(markers.reduce((count, marker) => count + marker.count, 0)).toBe(1440);
  expect(markers.every(({ emoji }) => emoji === "💧")).toBe(true);
  expectClearClock(html, markers);
  const times = markers.flatMap(({ count }, index) =>
    Array.from({ length: count }, () => clock.press(index).match(/\d\d:\d\d/)?.[0]));
  expect(times.sort()).toEqual(clock.context.dayOfRecords.map(({ time }) => time));
});
