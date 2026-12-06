(() => {
  const dialog = document.querySelector("#growthDialog");
  const form = document.querySelector("#growthForm");
  const categorySelect = document.querySelector("#growthCategory");
  const submitButton = document.querySelector("#growthSubmitButton");
  if (!dialog || !form || !categorySelect || dialog.dataset.simpleLayoutBound === "true") return;

  dialog.dataset.simpleLayoutBound = "true";

  const routineCategories = new Set(["수유·이유식", "수면", "기저귀"]);
  const categoryLabels = {
    "수유·이유식": "수유",
    "수면": "수면",
    "기저귀": "기저귀",
    "건강·병원": "건강",
    "성장": "성장 측정",
    "첫 순간": "첫 순간",
    "놀이": "놀이",
    "기타": "성장",
  };

  const titleLabel = document.querySelector("#growthEntryTitle")?.closest("label");
  const categoryLabel = categorySelect.closest("label");
  const note = document.querySelector("#growthNote");
  const noteLabel = note.closest("label");
  const noteCaption = document.querySelector("#growthNoteLabel");
  const defaultNotePlaceholder = note.placeholder;
  const feedingType = document.querySelector("#growthFeedingType");
  const symptom = document.querySelector("#growthSymptom");
  const medicationFields = document.createElement("div");
  medicationFields.className = "form-row";
  medicationFields.hidden = true;
  medicationFields.innerHTML = `<label>약 이름 또는 종류<input id="growthMedicationName" type="text" maxlength="100" placeholder="예: 설사약, 열약" disabled></label>
    <label>먹인 양 <small>선택</small><input id="growthMedicationPortion" type="text" maxlength="60" placeholder="단위와 함께 입력" disabled></label>`;
  symptom.closest("label").after(medicationFields);
  const medicationName = medicationFields.querySelector("#growthMedicationName");
  const medicationPortion = medicationFields.querySelector("#growthMedicationPortion");
  const photoFieldset = form.querySelector(".photo-fieldset");
  const whenRow = form.querySelector(".growth-when-row");

  titleLabel?.classList.add("growth-title-field");
  categoryLabel?.classList.add("growth-category-field");
  noteLabel?.classList.add("growth-optional-field", "growth-note-field");
  photoFieldset?.classList.add("growth-optional-field");
  whenRow?.classList.add("growth-primary-row");

  const optionalToggle = document.createElement("button");
  optionalToggle.type = "button";
  optionalToggle.className = "growth-optional-toggle";
  optionalToggle.setAttribute("aria-expanded", "false");
  optionalToggle.innerHTML = '<span>메모·사진 추가</span><i aria-hidden="true">＋</i>';
  noteLabel?.before(optionalToggle);

  const isEditing = () => Boolean(document.querySelector("#growthId")?.value);

  const syncSubmitLabel = () => {
    if (!submitButton || submitButton.getAttribute("aria-busy") === "true") return;
    submitButton.textContent = isEditing() ? "수정하기" : "기록하기";
  };

  const optionalHasContent = () => Boolean(
    document.querySelector("#growthNote")?.value.trim()
    || document.querySelector("#growthPhotoPreview")?.childElementCount
  );

  const setOptionalOpen = (open) => {
    dialog.classList.toggle("show-growth-optional", open);
    optionalToggle.setAttribute("aria-expanded", String(open));
    const optionalFields = noteLabel.classList.contains("growth-optional-field") ? "메모·사진" : "사진";
    optionalToggle.querySelector("span").textContent = `${optionalFields} ${open ? "닫기" : "추가"}`;
    optionalToggle.querySelector("i").textContent = open ? "−" : "＋";
  };

  const applySimpleLayout = () => {
    const category = categorySelect.value;
    const solid = category === "수유·이유식" && feedingType.value === "이유식";
    const medicine = category === "건강·병원" && symptom.value === "약 복용";
    const routine = routineCategories.has(category);
    const editing = isEditing();

    dialog.classList.toggle("routine-growth-record", routine);
    dialog.classList.toggle("general-growth-record", !routine);
    dialog.dataset.simpleCategory = category;
    medicationFields.hidden = !medicine;
    medicationName.disabled = !medicine;
    medicationName.required = medicine;
    medicationPortion.disabled = !medicine;
    if (titleLabel) titleLabel.hidden = medicine;
    document.querySelector("#growthFeedingSide").closest("label").hidden = solid;
    document.querySelector("#growthFeedingMinutes").closest("label").hidden = solid;
    const temperature = document.querySelector("#growthTemperature");
    temperature.closest("label").hidden = medicine && !temperature.value;
    noteLabel.classList.toggle("growth-optional-field", !solid && !medicine);
    noteCaption.textContent = solid ? "음식 이름·먹은 양" : medicine ? "메모" : "오늘의 이야기";
    note.placeholder = solid ? "예: 쌀미음 30g" : medicine ? "필요한 내용이 있으면 적어주세요" : defaultNotePlaceholder;

    optionalToggle.hidden = !routine;
    const heading = document.querySelector("#growthDialogTitle");
    if (routine || medicine) {
      const label = solid ? "이유식" : medicine ? "약 복용" : categoryLabels[category];
      heading.textContent = `${label} 기록 ${editing ? "수정" : "추가"}`;
      setOptionalOpen(medicine || optionalHasContent());
    } else {
      heading.textContent = editing ? "성장 기록 수정" : "새 성장 기록";
      setOptionalOpen(true);
    }

    syncSubmitLabel();
  };

  optionalToggle.addEventListener("click", () => {
    setOptionalOpen(!dialog.classList.contains("show-growth-optional"));
  });

  categorySelect.addEventListener("change", () => requestAnimationFrame(applySimpleLayout));
  feedingType.addEventListener("change", applySimpleLayout);
  symptom.addEventListener("change", applySimpleLayout);
  dialog.addEventListener("close", () => setOptionalOpen(false));

  if (submitButton) {
    new MutationObserver(syncSubmitLabel).observe(submitButton, {
      attributes: true,
      attributeFilter: ["aria-busy"],
    });
  }

  if (typeof openGrowthDialog === "function" && !openGrowthDialog.__simpleLayoutWrapped) {
    const originalOpenGrowthDialog = openGrowthDialog;
    const simpleOpenGrowthDialog = function simpleOpenGrowthDialog() {
      const result = originalOpenGrowthDialog.apply(this, arguments);
      requestAnimationFrame(applySimpleLayout);
      return result;
    };
    simpleOpenGrowthDialog.__simpleLayoutWrapped = true;
    openGrowthDialog = simpleOpenGrowthDialog;
  }

  if (typeof syncGrowthFields === "function" && !syncGrowthFields.__simpleLayoutWrapped) {
    const originalSyncGrowthFields = syncGrowthFields;
    const simpleSyncGrowthFields = function simpleSyncGrowthFields() {
      const result = originalSyncGrowthFields.apply(this, arguments);
      requestAnimationFrame(applySimpleLayout);
      return result;
    };
    simpleSyncGrowthFields.__simpleLayoutWrapped = true;
    syncGrowthFields = simpleSyncGrowthFields;
  }
})();
