import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, test, vi } from "vitest";

const app = readFileSync("app.js", "utf8");
const adaptive = readFileSync("adaptive-feeding.js", "utf8");
const section = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));

function harness() {
  const nodes = new Map();
  const node = (selector) => {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: "", options: [], add(option) { this.options.push(option); },
      classList: { add() {}, remove() {}, toggle() {} }, removeAttribute() {},
      open: false,
      showModal() { this.open = true; }, close() { this.open = false; }, querySelectorAll: () => [],
    });
    return nodes.get(selector);
  };
  const context = {
    document: { querySelector: node, querySelectorAll: () => [] }, $: node,
    localStorage: { getItem: () => "breast", setItem: vi.fn() },
    Option: function(text, value) { this.textContent = text; this.value = value; },
    activeBaby: () => ({ id: "baby", name: "합성 아기" }), openBabyDialog: vi.fn(), toast: vi.fn(),
    openGrowthQuick: vi.fn(), quickGrowthSaveInProgress: false, activeQuickPresets: [], activeQuickCategory: "",
    state: { activeBabyId: "baby", activeView: "growth", growthEntries: [] },
    bootstrapRequestId: 1, uid: () => "new-synthetic", GROWTH_STORAGE_KEY: "synthetic-only",
    dispatchGrowthEntrySaved: vi.fn(), renderGrowth: vi.fn(), showGrowthComplete: vi.fn(),
    window: { scrollX: 0, scrollY: 0 }, growthDialogReturnPosition: null,
    growthPhotoDraft: {}, resetGrowthPhotoDraft: vi.fn(), syncGrowthFields: vi.fn(),
    renderGrowthPhotoPreview: vi.fn(), focusOnDesktop: vi.fn(),
    dateKey: () => "2000-01-01", formatDuration: (minutes) => `${minutes}분`, escapeHtml: String,
  };
  vm.createContext(context);
  vm.runInContext(section("function quickPresets(", "function openGrowthQuick("), context);
  vm.runInContext(`${adaptive.slice(0, adaptive.indexOf("  const baseTodaySummary"))}
    globalThis.quickState = { directPreset, bottlePreset, updateDirectMinutes, updateEntryDraft, renderQuick,
      selectSide(side) { directSide = side; renderQuick(); }, setSource, selectSolidFood, updateVolume,
    };
  })();`, context);
  vm.runInContext(section("function openGrowthDialog(", "function syncGrowthFields("), context);
  vm.runInContext(section("function syncGrowthFields(", "function openBabyDialog("), context);
  vm.runInContext(section("async function saveGrowthPresetFromEvent(", "function defaultGrowthTitle("), context);
  return { context, node };
}

test("new direct feeding starts at ten minutes for every side and resets on reopening", async () => {
  const { context, node } = harness();
  const existing = Object.freeze({ id: "existing", feedingMinutes: 37 });
  context.state.growthEntries.push(existing);
  context.openGrowthQuick("수유·이유식");
  for (const side of ["왼쪽", "오른쪽", "양쪽"]) {
    context.quickState.selectSide(side);
    expect(context.activeQuickPresets[0]).toMatchObject({ feedingSide: side, feedingMinutes: 10 });
    expect(node("#quickPresetGrid").innerHTML).toContain(`${side} 10분 기록하기`);
  }
  context.quickState.updateDirectMinutes(5);
  expect(context.activeQuickPresets[0].feedingMinutes).toBe(15);
  context.openGrowthQuick("수유·이유식");
  expect(context.activeQuickPresets[0]).toMatchObject({ feedingSide: "왼쪽", feedingMinutes: 10 });
  await context.saveGrowthPresetFromEvent({ target: { closest: () => ({ dataset: { presetIndex: "0" } }) } });
  expect(context.state.growthEntries.at(-1)).toMatchObject({ feedingMinutes: 10, feedingMl: null });
  expect(context.state.growthEntries[0]).toBe(existing);
  expect(existing.feedingMinutes).toBe(37);
  for (const source of ["formula", "pumped"]) expect(context.quickState.bottlePreset(source).feedingMl).toBe(100);
});

test("detailed new feeding defaults to ten minutes without changing other categories", () => {
  const { context, node } = harness();
  context.openGrowthDialog(null, "수유·이유식");
  expect(Number(node("#growthFeedingMinutes").value)).toBe(10);
  expect(node("#growthFeedingMl").value).toBe("");
  expect(node("#growthSleepMinutes").value).toBe("");
  for (const category of ["수면", "기저귀", "성장"]) {
    context.openGrowthDialog(null, category);
    expect(node("#growthFeedingMinutes").value).toBe("");
  }
  node("#growthCategory").value = "수유·이유식";
  context.syncGrowthFields();
  expect(Number(node("#growthFeedingMinutes").value)).toBe(10);
  node("#growthFeedingMinutes").value = "15";
  context.syncGrowthFields();
  expect(node("#growthFeedingMinutes").value).toBe("15");
});

test("core quick presets use ten minutes and keep bottle amounts and sleep presets", () => {
  const context = { formatDuration: (minutes) => `${minutes}분` };
  vm.createContext(context);
  vm.runInContext(section("function quickPresets(", "function openGrowthQuick("), context);
  const feeding = context.quickPresets("수유·이유식");
  expect(feeding.filter((preset) => preset.feedingType === "모유").map((preset) => preset.feedingMinutes)).toEqual([10, 10, 10]);
  expect(feeding.filter((preset) => preset.feedingMl).map((preset) => preset.feedingMl)).toEqual([80, 100, 120]);
  expect(context.quickPresets("수면").map((preset) => preset.sleepMinutes)).toEqual([30, 60, 90, 120, 180, 480]);
});

test("meal and medication shortcuts preselect a fresh record without carrying over feeding values", () => {
  const { context, node } = harness();
  context.openGrowthDialog(null, "수유·이유식", "solid");
  expect(node("#growthFeedingType").value).toBe("이유식");
  expect(node("#growthFeedingMinutes").value).toBe("");
  node("#growthFeedingMl").value = "40";
  context.openGrowthDialog(null, "건강·병원", "medicine");
  expect(node("#growthSymptom").value).toBe("약 복용");
  expect(node("#growthFeedingMl").value).toBe("");
  expect(node("#growthTemperature").value).toBe("");
  context.openGrowthDialog(null, "수유·이유식");
  expect(node("#growthSymptom").value).toBe("");
  expect(Number(node("#growthFeedingMinutes").value)).toBe(10);
});

test("diaper choices update the current draft and only Record saves it", async () => {
  const { context, node } = harness();
  const presets = context.quickPresets("기저귀");
  const buttons = presets.map(({ diaperKind }) => ({
    dataset: { diaperKind }, classList: { toggle: vi.fn() }, setAttribute: vi.fn(),
  }));
  const group = { querySelectorAll: () => buttons, addEventListener: vi.fn() };
  const label = {};
  const grid = { querySelector: (selector) => selector === ".diaper-kind-options" ? group : label };
  context.activeQuickCategory = "기저귀";
  node("#quickLogDialog").showModal();
  context.renderDiaperQuick(grid, presets);
  expect(context.activeQuickPresets[0].diaperKind).toBe("소변");
  const clickChoice = group.addEventListener.mock.calls.find(([type]) => type === "click")[1];
  const both = buttons.find((button) => button.dataset.diaperKind === "소변·대변");
  clickChoice({ target: { closest: () => both } });
  expect(label.textContent).toBe("소변·대변 기록하기");
  expect(both.setAttribute).toHaveBeenLastCalledWith("aria-pressed", "true");
  expect(context.activeQuickPresets).toHaveLength(1);
  expect(context.state.growthEntries).toHaveLength(0);
  const selected = context.activeQuickPresets[0];
  expect(selected.kind).toBe("diaper");
  await context.saveGrowthPresetFromEvent({ target: { closest: () => ({ dataset: { presetIndex: "0" } }) } });
  expect(context.state.growthEntries).toHaveLength(1);
  expect(context.state.growthEntries[0]).toMatchObject({ category: "기저귀", diaperKind: "소변·대변" });
  context.openGrowthDialog(null, "기저귀", selected.kind, selected);
  expect(node("#growthCategory").value).toBe("기저귀");
  expect(node("#growthDiaperKind").value).toBe("소변·대변");
});

test("editing a diaper record retains its original type and a new blank form has none", () => {
  const { context, node } = harness();
  const existing = Object.freeze({ id: "old-diaper", title: "기저귀 교체", category: "기저귀", diaperKind: "대변", date: "2000-01-01", time: "12:30" });
  context.openGrowthDialog(existing);
  expect(node("#growthDiaperKind").value).toBe("대변");
  expect(node("#growthTime").value).toBe("12:30");
  context.openGrowthDialog(null, "기저귀");
  expect(node("#growthDiaperKind").value).toBe("");
});

test("solid food saves the default porridge and quantity immediately", async () => {
  const { context } = harness();
  context.quickState.setSource("solid");
  context.openGrowthQuick("수유·이유식");
  await context.saveGrowthPresetFromEvent({ target: { closest: () => ({ dataset: { presetIndex: "0" } }) } });
  expect(context.state.growthEntries).toHaveLength(1);
  expect(context.state.growthEntries[0]).toMatchObject({
    title: "미음", feedingType: "이유식", category: "수유·이유식",
    feedingMl: 100, feedingMinutes: null, note: "미음 · 100cc",
  });
});

test("solid food selection and volume survive switching tabs and save through the growth record handler", async () => {
  const { context, node } = harness();
  const { setSource, selectSolidFood, updateVolume, renderQuick } = context.quickState;
  setSource("solid");
  context.openGrowthQuick("수유·이유식");
  selectSolidFood("소고기 쌀죽");
  updateVolume(-10);
  expect(context.activeQuickPresets[0].feedingMl).toBe(90);
  updateVolume(10);
  updateVolume(10);
  setSource("formula");
  renderQuick();
  expect(context.activeQuickPresets[0].feedingMl).toBe(100);
  setSource("solid");
  renderQuick();
  const draft = context.activeQuickPresets[0];
  expect(draft).toMatchObject({ title: "소고기 쌀죽", feedingMl: 110, recordNote: "소고기 쌀죽 · 110cc" });
  context.openGrowthDialog(null, "수유·이유식", "solid", draft);
  expect(node("#growthEntryTitle").value).toBe("소고기 쌀죽");
  expect(node("#growthFeedingMl").value).toBe(110);
  expect(node("#growthNote").value).toBe("소고기 쌀죽 · 110cc");
  expect(node("#growthFeedingMinutes").value).toBe("");
  await context.saveGrowthPresetFromEvent({ target: { closest: () => ({ dataset: { presetIndex: "0" } }) } });
  expect(context.state.growthEntries.at(-1)).toMatchObject({
    category: "수유·이유식", feedingType: "이유식", title: "소고기 쌀죽",
    feedingMl: 110, feedingMinutes: null, note: "소고기 쌀죽 · 110cc",
  });
  context.openGrowthQuick("수유·이유식");
  expect(context.activeQuickPresets[0]).toMatchObject({ title: "미음", feedingMl: 100 });
});

test("editing a past solid food record preserves its free-text food and original units", () => {
  const { context, node } = harness();
  const entry = Object.freeze({
    id: "old-solid", category: "수유·이유식", feedingType: "이유식", title: "이유식 기록",
    date: "2000-01-01", time: "12:30", feedingMl: null, note: "감자 퓌레 · 30g",
  });
  context.openGrowthDialog(entry);
  expect(node("#growthEntryTitle").value).toBe("이유식 기록");
  expect(node("#growthNote").value).toBe("감자 퓌레 · 30g");
  expect(node("#growthFeedingMl").value).toBe("");
});

test("medication requires a name and a dose with units and saves both fields", async () => {
  const { context, node } = harness();
  const submit = node("#quickPresetGrid .feeding-save-button");
  context.quickState.setSource("medicine");
  context.openGrowthQuick("수유·이유식");
  expect(submit.disabled).toBe(true);
  node("#feedingQuickName").value = "약 이름";
  node("#feedingQuickPortion").value = "30";
  context.quickState.updateEntryDraft();
  expect(submit.disabled).toBe(true);
  node("#feedingQuickPortion").value = "반 포";
  context.quickState.updateEntryDraft();
  expect(submit.disabled).toBe(false);
  context.openGrowthDialog(null, "건강·병원", "medicine", context.activeQuickPresets[0]);
  expect(node("#growthNote").value).toBe("약 이름 · 반 포");
  expect(node("#growthFeedingMinutes").value).toBe("");
  submit.dataset = { presetIndex: "0" };
  await context.saveGrowthPresetFromEvent({ target: { closest: () => submit } });
  expect(context.state.growthEntries.at(-1)).toMatchObject({
    category: "건강·병원", title: "약 복용 기록", feedingMl: null,
    note: "약 이름 · 반 포", feedingMinutes: null,
  });
  context.openGrowthQuick("수유·이유식");
  expect(node("#feedingQuickName").value).toBe("");
  expect(node("#feedingQuickPortion").value).toBe("");
  expect(submit.disabled).toBe(true);
});

test.each([37, 10, null, 0])("editing preserves stored minutes %s and the recorded clock time", (minutes) => {
  const { context, node } = harness();
  const entry = Object.freeze({ id: "existing", category: "수유·이유식", feedingType: "모유", feedingMinutes: minutes, feedingMl: 120, time: "09:43", date: "2000-01-01" });
  context.openGrowthDialog(entry);
  expect(node("#growthFeedingMinutes").value).toBe(minutes || "");
  expect(node("#growthTime").value).toBe("09:43");
  expect(node("#growthFeedingMl").value).toBe(120);
  expect(entry.feedingMinutes).toBe(minutes);
  context.openGrowthQuick("수유·이유식");
  expect(entry.feedingMinutes).toBe(minutes);
});
