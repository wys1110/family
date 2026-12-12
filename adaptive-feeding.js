(() => {
  const KEY = "family-feeding-quick-source-v1";
  const SOURCES = {
    breast: { hint: "방향과 수유 시간을 선택하세요.", label: "직수", title: "모유 수유", type: "모유" },
    pumped: { hint: "유축모유는 수유량 합계에서 따로 기록해요.", label: "유축모유", title: "유축모유 수유", type: "유축모유" },
    formula: { hint: "아기가 실제로 먹은 분유량을 기록하세요.", label: "분유", title: "분유 수유", type: "분유" },
    solid: { hint: "음식을 고르고 실제로 먹은 양을 조절하세요.", label: "이유식", title: "이유식 기록", type: "이유식" },
    medicine: { hint: "약 이름을 여러 개 고르거나 직접 입력하세요.", label: "약", title: "약 복용 기록", type: "" },
  };
  const sourceOrder = Object.keys(SOURCES);
  const careKinds = ["formula", "pumped", "breast", "solid", "sleep", "diaper", "health"];
  const SOLID_FOODS = ["미음", "소고기 쌀죽"];
  const MEDICINE_EXAMPLES = ["지사제", "해열제"];
  const SOLID_MAX_ML = 3000;
  const DEFAULT_VOLUME_ML = 100;
  const VOLUME_STEP_ML = 10;
  const MIN_VOLUME_ML = 10;
  const BOTTLE_MAX_ML = 300;
  const DIRECT_DEFAULT_MINUTES = { 왼쪽: 10, 오른쪽: 10, 양쪽: 10 };
  const DIRECT_STEP_MINUTES = 5;
  const DIRECT_MIN_MINUTES = 5;
  const DIRECT_MAX_MINUTES = 120;
  let source = readSource();
  let volumes;
  let solidFood;
  resetQuickVolumes();
  let directSide = "왼쪽";
  let directMinutes = { ...DIRECT_DEFAULT_MINUTES };
  let medicineDraft = {};
  const selectedMedicines = new Map();
  let openedContext = null;

  function isCurrentQuickContext() {
    return openedContext && openedContext.client === state.supabase
      && openedContext.user === state.session?.user?.id
      && openedContext.household === state.household?.id
      && openedContext.baby === state.activeBabyId;
  }

  function readSource() {
    try { const saved = localStorage.getItem(KEY); return sourceOrder.includes(saved) ? saved : "breast"; }
    catch { return "breast"; }
  }
  function setSource(next) {
    source = sourceOrder.includes(next) ? next : "breast";
    try { localStorage.setItem(KEY, source); } catch { /* 현재 화면만 유지 */ }
  }
  function typeOf(entry) {
    if (entry?.category === "기저귀") return "diaper";
    if (entry?.category === "수면") return "sleep";
    if (entry?.category === "건강·병원") return "health";
    if (entry?.category !== "수유·이유식") return "";
    const type = String(entry.feedingType || "");
    const title = String(entry.title || "");
    if (type === "유축모유" || title.includes("유축")) return "pumped";
    if (type === "모유" || title.includes("모유")) return "breast";
    if (type === "이유식" || title.includes("이유식")) return "solid";
    return "formula";
  }
  function entries() { return typeof activeBabyEntries === "function" ? activeBabyEntries() : []; }
  function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }
  function latestWeight() {
    const measured = entries().filter((entry) => Number(entry.weight) > 0)
      .sort((a, b) => `${b.date}T${b.time || "23:59"}`.localeCompare(`${a.date}T${a.time || "23:59"}`))[0];
    if (measured) return { kg: Number(measured.weight), label: "최근 몸무게" };
    const baby = activeBaby?.();
    return Number(baby?.birthWeight) > 0 ? { kg: Number(baby.birthWeight), label: "출생 몸무게" } : null;
  }
  function resetQuickVolumes() {
    volumes = { pumped: DEFAULT_VOLUME_ML, formula: DEFAULT_VOLUME_ML, solid: DEFAULT_VOLUME_ML };
    solidFood = SOLID_FOODS[0];
  }
  function resetDirectMinutes() {
    directSide = "왼쪽";
    directMinutes = { ...DIRECT_DEFAULT_MINUTES };
  }
  function bottleContext(kind) {
    const recentCount = entries().filter((entry) => typeOf(entry) === kind && Number(entry.feedingMl) > 0).slice(0, 12).length;
    return { weight: latestWeight(), recentCount };
  }
  function bottlePreset(kind) {
    const ml = volumes[kind];
    return {
      label: `${ml} ml`, note: kind === "pumped" ? "유축모유" : "분유",
      kind, title: SOURCES[kind].title, feedingType: SOURCES[kind].type, feedingMl: ml,
    };
  }
  function selectSolidFood(name) {
    if (source !== "solid" || !SOLID_FOODS.includes(name)) return;
    solidFood = name;
    document.querySelectorAll("[data-solid-food]").forEach((button) => {
      const selected = button.dataset.solidFood === name;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    updateVolume(0);
  }
  function updateVolume(delta) {
    if (!(source in volumes)) return;
    const solid = source === "solid";
    const max = solid ? SOLID_MAX_ML : BOTTLE_MAX_ML;
    const ml = Math.min(max, Math.max(MIN_VOLUME_ML, volumes[source] + delta));
    volumes[source] = ml;
    activeQuickPresets = presets(source);
    const amount = document.querySelector("#feedingQuickAmount");
    const saveLabel = document.querySelector("#feedingQuickSaveLabel");
    if (amount) amount.textContent = ml;
    if (saveLabel) saveLabel.textContent = solid ? `${solidFood} ${ml}cc 기록하기` : `${ml} ml 기록하기`;
    document.querySelectorAll("[data-feeding-adjust]").forEach((button) => {
      const next = ml + Number(button.dataset.feedingAdjust);
      button.disabled = next < MIN_VOLUME_ML || next > max;
    });
  }
  function directPreset() {
    const minutes = directMinutes[directSide] || DIRECT_DEFAULT_MINUTES[directSide];
    return {
      label: `${directSide} ${minutes}분`, note: "직수", title: "모유 수유",
      kind: "breast", feedingType: "모유", feedingSide: directSide, feedingMinutes: minutes,
    };
  }
  function updateDirectMinutes(delta) {
    if (source !== "breast") return;
    const current = directMinutes[directSide] || DIRECT_DEFAULT_MINUTES[directSide];
    directMinutes[directSide] = Math.min(DIRECT_MAX_MINUTES, Math.max(DIRECT_MIN_MINUTES, current + delta));
    activeQuickPresets = [directPreset()];
    const minutes = directMinutes[directSide];
    const amount = document.querySelector("#feedingQuickMinutes");
    const saveLabel = document.querySelector("#feedingQuickSaveLabel");
    if (amount) amount.textContent = minutes;
    if (saveLabel) saveLabel.textContent = `${directSide} ${minutes}분 기록하기`;
    document.querySelectorAll("[data-direct-adjust]").forEach((button) => {
      const next = minutes + Number(button.dataset.directAdjust);
      button.disabled = next < DIRECT_MIN_MINUTES || next > DIRECT_MAX_MINUTES;
    });
  }
  function presets(kind) {
    if (kind === "breast") return [directPreset()];
    if (kind === "solid") {
      const ml = volumes.solid;
      return [{
        kind, label: `${solidFood} ${ml}cc`, title: solidFood,
        feedingType: "이유식", feedingMl: ml, recordNote: `${solidFood} · ${ml}cc`,
      }];
    }
    if (kind === "medicine") {
      const name = (medicineDraft.name || "").trim();
      const portion = (medicineDraft.portion || "").trim();
      const medicines = new Map(Array.from(selectedMedicines, ([label, dose]) => [medicineKey(label), { name: label, portion: dose.trim() }]));
      if (name) {
        const key = medicineKey(name);
        const selected = medicines.get(key);
        medicines.set(key, { name: selected?.name || name, portion: portion || selected?.portion || "" });
      }
      const drafts = medicines.size ? [...medicines.values()] : [{ name: "", portion: "" }];
      return drafts.map(({ name: label, portion: dose }) => {
        const medication = growthMedicationFields(label, label ? dose : portion);
        return { kind, label: label || SOURCES[kind].label, title: medication.title, feedingType: "", recordNote: medication.note };
      });
    }
    return [bottlePreset(kind)];
  }

  function medicineKey(name) {
    return name.normalize("NFKC").replace(/\s+/g, " ").toLowerCase();
  }

  function recentMedicineNames() {
    if (state.authTransitionPending || (state.supabase && (!state.session?.user?.id || !state.household?.id))) return [];
    const records = entries().filter((entry) => entry.category === "건강·병원").reverse();
    const stamp = (entry) => Date.parse(entry.createdAt || `${entry.date}T${entry.time || "00:00"}`) || 0;
    records.sort((a, b) => stamp(b) - stamp(a));
    const seen = new Set(), names = [];
    for (const entry of records) {
      const name = readGrowthMedication(entry)?.name || "";
      const key = medicineKey(name);
      if (!key || name.length > 100 || seen.has(key)) continue;
      seen.add(key);
      names.push(name);
      if (names.length === 5) break;
    }
    return names;
  }

  function selectMedicineName(name) {
    if (source !== "medicine") return;
    if (selectedMedicines.has(name)) selectedMedicines.delete(name);
    else selectedMedicines.set(name, "");
    renderMedicineDoses();
    updateEntryDraft();
  }

  function renderMedicineDoses() {
    const doses = document.querySelector("#feedingMedicineDoses");
    doses.innerHTML = Array.from(selectedMedicines, ([name, portion]) =>
      `<label>${escapeHtml(name)} 먹인 양 (선택)<input data-medicine-dose="${escapeHtml(name)}" type="text" maxlength="60" autocomplete="off" placeholder="예: 2 mL, 반 포" value="${escapeHtml(portion)}"></label>`
    ).join("");
  }

  function updateEntryDraft() {
    const name = document.querySelector("#feedingQuickName").value;
    const portion = document.querySelector("#feedingQuickPortion").value;
    medicineDraft = { name, portion };
    activeQuickPresets = presets(source);
    const count = activeQuickPresets.length;
    const hasMedicine = selectedMedicines.size > 0 || !!name.trim();
    const missingUnit = [portion, ...selectedMedicines.values()].some((dose) => growthMedicationDoseHasNoUnit(dose.trim()));
    const button = document.querySelector("#quickPresetGrid .feeding-save-button");
    button.disabled = !hasMedicine;
    document.querySelector("#medicineSaveLabel").textContent = count > 1 ? `약 ${count}개 기록하기` : "약 복용 기록하기";
    document.querySelector("#medicineSaveHint").textContent = !hasMedicine ? "약 이름을 선택하거나 입력하세요"
      : missingUnit ? "단위 미입력으로 저장" : "현재 시간으로 바로 저장";
    document.querySelector("#quickDetailButton").hidden = count > 1;
    document.querySelectorAll("[data-medicine-choice]").forEach((item) => {
      item.setAttribute("aria-pressed", String(selectedMedicines.has(item.dataset.medicineChoice)));
    });
  }

  function renderMedicineForm(grid) {
    const recentNames = recentMedicineNames().filter((name) => !MEDICINE_EXAMPLES.includes(name.normalize("NFKC")));
    const names = [...MEDICINE_EXAMPLES, ...recentNames];
    const choices = `<div class="medicine-choices" role="group" aria-label="약 이름 빠른 선택">
      <span>약 이름 빠른 선택</span><div>${names.map((name) => `<button type="button" data-medicine-choice="${escapeHtml(name)}" aria-pressed="false">${escapeHtml(name)}</button>`).join("")}</div>
    </div>`;
    grid.innerHTML = `<div class="feeding-inputs">${choices}<div id="feedingMedicineDoses" class="feeding-entry-fields"></div><div class="feeding-entry-fields">
      <label for="feedingQuickName">약 이름 직접 입력<input id="feedingQuickName" type="text" maxlength="100" autocomplete="off" placeholder="먹인 약 이름"></label>
      <label for="feedingQuickPortion">먹인 양 (선택)<input id="feedingQuickPortion" type="text" maxlength="60" autocomplete="off" placeholder="예: 2 mL, 반 포"></label>
    </div></div><button type="button" class="feeding-save-button" data-preset-index="0" disabled><span><strong id="medicineSaveLabel">약 복용 기록하기</strong><small id="medicineSaveHint"></small></span></button>`;
    document.querySelector("#feedingQuickName").value = medicineDraft.name || "";
    document.querySelector("#feedingQuickPortion").value = medicineDraft.portion || "";
    renderMedicineDoses();
    updateEntryDraft();
  }
  function installFeedingOptions() {
    const select = document.querySelector("#growthFeedingType");
    if (!select) return;
    const legacy = [...select.options].find((option) => option.value === "젖병");
    if (legacy) { legacy.textContent = "분유(기존)"; legacy.hidden = true; }
    ["유축모유", "분유"].forEach((value) => {
      if (![...select.options].some((option) => option.value === value)) select.add(new Option(value, value));
    });
  }
  function ensureTabs() {
    const grid = document.querySelector("#quickPresetGrid");
    let wrap = document.querySelector("#feedingQuickTabs");
    if (wrap || !grid) return wrap;
    wrap = document.createElement("div");
    wrap.id = "feedingQuickTabs";
    wrap.className = "feeding-quick-tabs-wrap";
    wrap.innerHTML = `<div class="feeding-quick-tabs" role="group" aria-label="기록 종류">
        ${sourceOrder.map((key) => `<button type="button" data-feeding-source="${key}"${key === "solid" || key === "medicine" ? ` data-feeding-entry="${key}"` : ""}>${SOURCES[key].label}</button>`).join("")}
      </div><div id="feedingQuickMeta" class="feeding-quick-meta"></div>`;
    grid.before(wrap);
    wrap.addEventListener("click", (event) => {
      if (quickGrowthSaveInProgress) return;
      const button = event.target.closest("[data-feeding-source]");
      const adjust = event.target.closest("[data-feeding-adjust]");
      if (button) { setSource(button.dataset.feedingSource); renderQuick(); }
      if (adjust) { event.preventDefault(); updateVolume(Number(adjust.dataset.feedingAdjust)); }
      if (event.target.closest("[data-record-weight]")) {
        document.querySelector("#quickLogDialog")?.close(); openGrowthDialog(null, "성장");
        setTimeout(() => document.querySelector("#growthWeight")?.focus(), 100);
      }
    });
    grid.addEventListener("input", (event) => {
      if (source !== "medicine" || quickGrowthSaveInProgress) return;
      const name = event.target.dataset?.medicineDose;
      if (name && selectedMedicines.has(name)) {
        selectedMedicines.set(name, event.target.value);
        updateEntryDraft();
      }
      if (event.target.matches("#feedingQuickName, #feedingQuickPortion")) updateEntryDraft();
    });
    const dialog = document.querySelector("#quickLogDialog");
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      medicineDraft = {};
      selectedMedicines.clear();
      openedContext = null;
      if (grid.classList.contains("feeding-entry-form")) {
        grid.replaceChildren();
        activeQuickPresets = [];
      }
    });
    const closeForContextChange = (event) => {
      if (!dialog.open || !dialog.matches(".feeding-quick-active, .diaper-quick-active")) return;
      if (event.type === "family:auth-user-changed" || !isCurrentQuickContext()) {
        if (event.type === "click") {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        dialog.close();
      }
    };
    dialog.addEventListener("click", closeForContextChange, true);
    window.addEventListener("family:auth-user-changed", closeForContextChange);
    window.addEventListener("familybabychange", closeForContextChange);
    window.addEventListener("familycontextchange", closeForContextChange);
    grid.addEventListener("click", (event) => {
      const medicine = event.target.closest("[data-medicine-choice]");
      if (medicine && !quickGrowthSaveInProgress) selectMedicineName(medicine.dataset.medicineChoice);
      const food = event.target.closest("[data-solid-food]");
      if (food) selectSolidFood(food.dataset.solidFood);
      const side = event.target.closest("[data-direct-side]");
      const adjust = event.target.closest("[data-direct-adjust]");
      if (side) {
        event.preventDefault();
        directSide = side.dataset.directSide;
        renderQuick();
      }
      if (adjust) {
        event.preventDefault();
        updateDirectMinutes(Number(adjust.dataset.directAdjust));
      }
    });
    return wrap;
  }
  function metaItem(kind, text) {
    return `<span class="feeding-meta-item ${kind}"><i aria-hidden="true"></i>${escapeHtml(text)}</span>`;
  }
  function renderBottleMeta(info) {
    const items = [];
    if (info.weight) items.push(metaItem("weight", `${info.weight.label} ${info.weight.kg}kg`));
    if (info.recentCount) items.push(metaItem("recent", `최근 ${info.recentCount}회`));
    items.push(metaItem("guide", "수유량 참고"));
    return items.join('<span class="feeding-meta-divider" aria-hidden="true"></span>');
  }
  function renderQuick() {
    const wrap = ensureTabs();
    const dialog = document.querySelector("#quickLogDialog");
    wrap?.removeAttribute("hidden");
    dialog?.classList.add("feeding-quick-active");
    const bottle = source === "pumped" || source === "formula";
    const entryForm = source === "solid" || source === "medicine";
    dialog?.classList.toggle("feeding-bottle-active", bottle);
    activeQuickCategory = source === "medicine" ? "건강·병원" : "수유·이유식";
    activeQuickPresets = presets(source);
    document.querySelectorAll("[data-feeding-source]").forEach((button) => {
      const selected = button.dataset.feedingSource === source;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    document.querySelector("#quickLogTitle").textContent = `${SOURCES[source].label} 기록`;
    // Overlap the hints so the selector stays put even when larger text wraps.
    document.querySelector("#quickLogCopy").innerHTML = sourceOrder.map((key) =>
      `<span aria-hidden="${key !== source}">${SOURCES[key].hint}</span>`).join("");
    const meta = document.querySelector("#feedingQuickMeta");
    meta.hidden = entryForm;
    if (entryForm) meta.textContent = "";
    else if (source === "breast") meta.innerHTML = '<span class="feeding-meta-note">실제 시간은 상세 입력에서 조정할 수 있어요.</span>';
    else {
      const info = bottleContext(source);
      meta.innerHTML = info.weight || info.recentCount
        ? renderBottleMeta(info)
        : '<span class="feeding-meta-note">몸무게를 기록하면 수유량 판단에 참고할 수 있어요.</span><button type="button" data-record-weight>몸무게 기록</button>';
    }
    const grid = document.querySelector("#quickPresetGrid");
    grid.classList.toggle("direct-feeding", source === "breast");
    grid.classList.toggle("bottle-feeding", bottle);
    grid.classList.toggle("feeding-entry-form", entryForm);
    if (source === "medicine") { renderMedicineForm(grid); return; }
    document.querySelector("#quickDetailButton").hidden = false;
    if (source === "breast") {
      const minutes = directMinutes[directSide];
      grid.innerHTML = `<div class="feeding-inputs"><div class="direct-side-options" role="group" aria-label="직수 방향 선택">${Object.entries(DIRECT_DEFAULT_MINUTES).map(([side, defaultMinutes]) => `<button type="button" data-direct-side="${side}" class="${side === directSide ? "active" : ""}" aria-pressed="${side === directSide}"><span>${side}</span><small>${directMinutes[side] || defaultMinutes}분</small></button>`).join("")}</div><div class="feeding-amount-stepper direct-time-stepper" role="group" aria-label="${directSide} 직수 시간 조절"><button type="button" data-direct-adjust="-${DIRECT_STEP_MINUTES}" aria-label="${DIRECT_STEP_MINUTES}분 줄이기">−${DIRECT_STEP_MINUTES}</button><output class="feeding-amount-value" aria-live="polite"><strong id="feedingQuickMinutes">${minutes}</strong><span>분</span></output><button type="button" data-direct-adjust="${DIRECT_STEP_MINUTES}" aria-label="${DIRECT_STEP_MINUTES}분 늘리기">+${DIRECT_STEP_MINUTES}</button></div></div><button type="button" class="feeding-save-button breast" data-preset-index="0"><span><strong id="feedingQuickSaveLabel">${escapeHtml(directSide)} ${minutes}분 기록하기</strong><small>현재 시간으로 바로 저장</small></span></button>`;
      updateDirectMinutes(0);
    } else {
      const solid = source === "solid";
      const unit = solid ? "cc" : "ml";
      const choices = solid ? `<div class="direct-side-options solid-food-options" role="group" aria-label="음식 선택">
        ${SOLID_FOODS.map((food) => `<button type="button" data-solid-food="${food}" class="${food === solidFood ? "active" : ""}" aria-pressed="${food === solidFood}">${food}</button>`).join("")}
      </div>` : "";
      grid.innerHTML = `<div class="feeding-inputs">${choices}
        <div class="feeding-amount-stepper" role="group" aria-label="${SOURCES[source].label} 먹은 양 조절">
          <button type="button" data-feeding-adjust="-${VOLUME_STEP_ML}" aria-label="${VOLUME_STEP_ML} ${unit} 줄이기">−${VOLUME_STEP_ML}</button>
          <output class="feeding-amount-value" aria-live="polite"><strong id="feedingQuickAmount">${volumes[source]}</strong><span>${unit}</span></output>
          <button type="button" data-feeding-adjust="${VOLUME_STEP_ML}" aria-label="${VOLUME_STEP_ML} ${unit} 늘리기">+${VOLUME_STEP_ML}</button>
        </div>
      </div>
      <button type="button" class="feeding-save-button ${source}" data-preset-index="0">
        <span><strong id="feedingQuickSaveLabel"></strong><small>현재 시간으로 바로 저장</small></span>
      </button>`;
      updateVolume(0);
    }
  }

  const baseQuickPresets = quickPresets;
  quickPresets = (category) => category === "수유·이유식" ? presets(source) : baseQuickPresets(category);
  const baseOpenGrowthQuick = openGrowthQuick;
  openGrowthQuick = function adaptiveOpenQuick(category) {
    if (quickGrowthSaveInProgress) return toast("기록을 저장 중이에요");
    const dialog = document.querySelector("#quickLogDialog");
    const feeding = category === "수유·이유식";
    const diaper = category === "기저귀";
    if (feeding || diaper) {
      if (!activeBaby()) { openBabyDialog(); toast("아기 프로필을 먼저 만들어주세요"); return; }
      ensureTabs();
      openedContext = { client: state.supabase, user: state.session?.user?.id, household: state.household?.id, baby: state.activeBabyId };
    }
    if (!feeding) {
      document.querySelector("#feedingQuickTabs")?.setAttribute("hidden", "");
      document.querySelector("#quickPresetGrid")?.classList.remove("direct-feeding", "bottle-feeding", "feeding-entry-form");
      dialog?.classList.remove("feeding-quick-active", "feeding-bottle-active");
      return baseOpenGrowthQuick(category);
    }
    dialog?.classList.remove("diaper-quick-active");
    medicineDraft = {};
    selectedMedicines.clear();
    resetQuickVolumes(); resetDirectMinutes(); installFeedingOptions(); renderQuick(); dialog?.showModal();
  };

  const baseTodaySummary = renderTodayCareSummary;
  renderTodayCareSummary = function adaptiveTodaySummary(items) {
    baseTodaySummary(items);
    const today = dateKey(new Date()), feedings = items.filter((entry) => entry.date === today && entry.category === "수유·이유식");
    const total = (kind, field) => feedings.filter((entry) => typeOf(entry) === kind).reduce((sum, entry) => sum + (Number(entry[field]) || 0), 0);
    const parts = [["분유", total("formula", "feedingMl"), "mL"], ["유축", total("pumped", "feedingMl"), "mL"], ["직수", total("breast", "feedingMinutes"), "분"]]
      .filter(([, value]) => value).map(([label, value, unit]) => `${label} ${value}${unit}`);
    const note = document.querySelector("#todayCareSummary article.feed small");
    if (note && parts.length) note.textContent = parts.join(" · ");
  };

  const baseGrowthSummary = renderGrowthSummary;
  renderGrowthSummary = function adaptiveGrowthSummary(items) {
    baseGrowthSummary(items);
    const periodDays = { day: 1, week: 7, month: 30 }[state.growthSummaryPeriod] || 1;
    const end = dateKey(new Date());
    const start = addDays(end, 1 - periodDays);
    const feedings = items.filter((entry) => entry.date >= start && entry.date <= end && entry.category === "수유·이유식");
    const total = (kind, field) => feedings.filter((entry) => typeOf(entry) === kind).reduce((sum, entry) => sum + (Number(entry[field]) || 0), 0);
    const parts = [
      ["분유", total("formula", "feedingMl"), "mL"],
      ["유축", total("pumped", "feedingMl"), "mL"],
      ["이유식", total("solid", "feedingMl"), "mL"],
      ["직수", total("breast", "feedingMinutes"), "분"],
    ].filter(([, value]) => value).map(([labelText, value, unit]) => `${labelText} ${value}${unit}`);
    const note = document.querySelector("#growthSummaryGrid .summary-card.feed small");
    if (note) note.textContent = parts.join(" · ") || (feedings.length ? "수유량·시간 미입력" : "기록 없음");
  };

  function label(kind) { return ({ formula: "분유", pumped: "유축", breast: "직수", solid: "이유식", sleep: "수면", diaper: "기저귀", health: "건강" })[kind]; }
  function detail(entry, kind) {
    if (["formula", "pumped", "solid"].includes(kind)) return Number(entry.feedingMl) ? `${Number(entry.feedingMl)}mL` : label(kind);
    if (kind === "breast") return [entry.feedingSide, Number(entry.feedingMinutes) ? formatDuration(Number(entry.feedingMinutes)) : ""].filter(Boolean).join(" · ") || "직수";
    if (kind === "sleep") return Number(entry.sleepMinutes) ? formatDuration(Number(entry.sleepMinutes)) : "수면";
    if (kind === "health") return [entry.title || "건강 기록", Number(entry.temperature) ? `${Number(entry.temperature)}°C` : ""].filter(Boolean).join(" · ");
    return entry.diaperKind || "교체";
  }
  function installCareControls() {
    const container = document.querySelector("#carePatternCategories");
    if (!container || container.querySelector('[data-pattern-category="pumped"]')) return;
    carePatternCategories.clear(); careKinds.forEach((kind) => carePatternCategories.add(kind));
    container.innerHTML = careKinds.map((kind) => `<button type="button" class="${kind} active" data-pattern-category="${kind}" aria-pressed="true"><i>${kind === "formula" ? "F" : kind === "pumped" ? "P" : kind === "breast" ? "M" : kind === "solid" ? "S" : kind === "sleep" ? "Zz" : kind === "health" ? "!" : "D"}</i>${label(kind)}</button>`).join("");
    const legend = document.querySelector(".care-rhythm-legend");
    if (legend) legend.innerHTML = careKinds.map((kind) => `<span class="${kind}">${label(kind)}</span>`).join("");
  }
  growthCareType = typeOf;
  const baseDailyCarePattern = renderDailyCareClock;
  const renderAdaptiveDailyTimeline = function adaptiveDailyTimeline(items) {
    installCareControls();
    const date = parseDate(carePatternDate), today = dateKey(new Date());
    const dayItems = window.FAMILY_DATA.splitSleepEntries(items).filter((entry) => entry.date === carePatternDate && typeOf(entry));
    const groups = dayItems.filter((entry) => entry.time && carePatternCategories.has(typeOf(entry))).reduce((map, entry) => {
      if (!map.has(entry.time)) map.set(entry.time, []); map.get(entry.time).push(entry); return map;
    }, new Map());
    const occasions = groupGrowthMedications(dayItems).map(([entry]) => entry);
    const byType = Object.fromEntries(careKinds.map((kind) => [kind, occasions.filter((entry) => typeOf(entry) === kind)]));
    const sum = (kind, field) => byType[kind].reduce((total, entry) => total + (Number(entry[field]) || 0), 0);
    const dayLabel = carePatternDate === today ? "오늘" : `${["일", "월", "화", "수", "목", "금", "토"][date.getDay()]}요일`;
    document.querySelector("#carePatternDateLabel").textContent = `${date.getMonth() + 1}월 ${date.getDate()}일 · ${dayLabel}`;
    document.querySelector("#carePatternDateNav [data-pattern-day='1']").disabled = carePatternDate >= today;
    const rows = [...groups.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([time, row]) => {
      const cards = (list) => groupGrowthMedications(list).map((group) => {
        const [entry] = group, kind = typeOf(entry);
        if (group.length > 1) return `<button type="button" class="care-split-entry health" data-medication-group-id="${escapeHtml(entry.id)}" aria-haspopup="dialog"><span><i></i><strong>약 ${group.length}개</strong></span><small>${escapeHtml(group.map(growthMedicationDetail).join("\n"))}</small></button>`;
        const medication = readGrowthMedication(entry);
        return `<article class="care-split-entry ${kind}" data-care-entry-id="${escapeHtml(entry.id)}"><span><i></i><strong>${medication ? "약" : label(kind)}</strong></span><small>${escapeHtml(medication ? growthMedicationDetail(entry) : detail(entry, kind))}</small></article>`;
      }).join("");
      return `<div class="care-split-row"><div class="care-split-cell feeding">${cards(row.filter((entry) => !["diaper", "health"].includes(typeOf(entry))))}</div><time class="care-split-time">${escapeHtml(time)}</time><div class="care-split-cell diaper-health">${cards(row.filter((entry) => ["diaper", "health"].includes(typeOf(entry))))}</div></div>`;
    }).join("");
    document.querySelector("#carePatternContent").innerHTML = `<section class="care-linear-card"><div class="care-linear-summary adaptive-feeding-summary"><article class="formula"><span>분유</span><strong>${sum("formula", "feedingMl")}mL</strong><small>${byType.formula.length}회</small></article><article class="pumped"><span>유축</span><strong>${sum("pumped", "feedingMl")}mL</strong><small>${byType.pumped.length}회</small></article><article class="breast"><span>직수</span><strong>${formatDuration(sum("breast", "feedingMinutes"))}</strong><small>${byType.breast.length}회</small></article><article class="solid"><span>이유식</span><strong>${sum("solid", "feedingMl")}mL</strong><small>${byType.solid.length}회</small></article><article class="sleep"><span>수면</span><strong>${formatDuration(sum("sleep", "sleepMinutes"))}</strong><small>${byType.sleep.length}회</small></article><article class="diaper"><span>기저귀</span><strong>${byType.diaper.length}회</strong><small>오늘 기록</small></article><article class="health"><span>건강</span><strong>${byType.health.length}회</strong><small>증상·체온</small></article></div><div class="care-split-heading"><span>수유 · 이유식 · 수면</span><span>시간</span><span>기저귀 · 건강</span></div><div class="care-split-timeline">${rows || '<p class="care-linear-empty">이 날짜에는 돌봄 시간 기록이 없어요.</p>'}</div></section>`;
  };
  renderDailyCareClock = function adaptiveDailyCarePattern(items) {
    const listSelected = document.querySelector('[data-care-day-mode="timeline"][aria-pressed="true"]');
    return !listSelected
      ? baseDailyCarePattern.call(this, window.FAMILY_DATA.splitSleepEntries(items))
      : renderAdaptiveDailyTimeline.apply(this, arguments);
  };

  renderWeeklyCarePattern = function adaptiveWeeklyPattern(items) {
    installCareControls();
    const end = dateKey(new Date()), kinds = careKinds, days = Array.from({ length: 7 }, (_, index) => addDays(end, index - 6));
    const dailyItems = window.FAMILY_DATA.splitSleepEntries(items);
    const data = days.map((day) => {
      const current = dailyItems.filter((entry) => entry.date === day);
      const total = (kind, field) => current.filter((entry) => typeOf(entry) === kind).reduce((sum, entry) => sum + (Number(entry[field]) || (field ? 0 : 1)), 0);
      return { day, formula: total("formula", "feedingMl"), pumped: total("pumped", "feedingMl"), breast: total("breast", "feedingMinutes"), solid: total("solid", "feedingMl"), sleep: total("sleep", "sleepMinutes"), diaper: current.filter((entry) => typeOf(entry) === "diaper").length, health: current.filter((entry) => typeOf(entry) === "health").length };
    });
    const selected = kinds.filter((kind) => carePatternCategories.has(kind));
    const maxima = Object.fromEntries(kinds.map((kind) => [kind, Math.max(1, ...data.map((item) => item[kind]))]));
    document.querySelector("#carePatternContent").innerHTML = `<div class="care-rhythm-chart adaptive-feeding-week">${data.map((item) => {
      const date = parseDate(item.day), today = item.day === end;
      const height = (value, maximum) => value ? Math.max(12, Math.round(value / maximum * 100)) : 4;
      return `<article class="care-rhythm-day ${today ? "today" : ""}"><div class="care-rhythm-bars">${selected.map((kind) => `<i class="${kind}" style="--bar:${height(item[kind], maxima[kind])}%" title="${label(kind)} ${item[kind]}"></i>`).join("")}</div><strong>${today ? "오늘" : ["일", "월", "화", "수", "목", "금", "토"][date.getDay()]}</strong><span>${date.getDate()}</span></article>`;
    }).join("")}</div>`;
  };
  renderCareIntervals = function adaptiveIntervals(items) {
    installCareControls();
    const start = addDays(dateKey(new Date()), -6), kinds = careKinds.filter((kind) => carePatternCategories.has(kind));
    const cards = kinds.map((kind) => {
      const times = items.filter((entry) => entry.date >= start && typeOf(entry) === kind && entry.time).map((entry) => new Date(`${entry.date}T${entry.time}:00`).getTime()).filter(Number.isFinite).sort((a, b) => a - b);
      const gaps = times.slice(1).map((time, index) => Math.round((time - times[index]) / 60000)).filter((minutes) => minutes > 0 && minutes <= 1440), typical = median(gaps);
      return `<article class="adaptive-interval-card ${kind}"><span>${label(kind)}</span><strong>${typical ? formatDuration(Math.round(typical)) : "—"}</strong><small>${gaps.length ? `최근 ${gaps.length + 1}개 기록의 중앙 간격` : "기록이 더 필요해요"}</small></article>`;
    }).join("");
    document.querySelector("#carePatternContent").innerHTML = `<div class="adaptive-interval-grid">${cards}</div>`;
  };

  installFeedingOptions(); installCareControls(); renderGrowth();
})();
