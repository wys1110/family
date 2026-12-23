const DEFAULT_FAMILY_MEMBERS = [
  { name: "가족", color: "#5F8069" },
  { name: "아빠", color: "#B57D4B" },
  { name: "엄마", color: "#A56D78" },
  { name: "아기", color: "#4B91A8" },
];
const MEMBER_COLORS = ["#5F8069", "#B57D4B", "#A56D78", "#4B91A8", "#76699A", "#A58A45", "#B5554E", "#4C857D"];
// 우주항공청 월력요항(2025~27) 및 한국천문연구원 달력자료(2028년은 발표 전).
// https://www.kasa.go.kr/prog/plcyBrf/brief/kor/sub01_01_04/view.do?plcyBrfNo=431
// https://astro.kasi.re.kr/kor/life/post/calendarData?year=2028
const PUBLIC_HOLIDAY_STYLE = "--member-color:#D94C5C";
const KOREAN_PUBLIC_HOLIDAYS = Object.freeze({
  "2025-01-01": "신정",
  "2025-01-27": "임시공휴일",
  "2025-01-28": "설날 연휴",
  "2025-01-29": "설날",
  "2025-01-30": "설날 연휴",
  "2025-03-01": "삼일절",
  "2025-03-03": "삼일절 대체공휴일",
  "2025-05-05": "어린이날 · 부처님오신날",
  "2025-05-06": "부처님오신날 대체공휴일",
  "2025-06-03": "대통령선거일",
  "2025-06-06": "현충일",
  "2025-08-15": "광복절",
  "2025-10-03": "개천절",
  "2025-10-05": "추석 연휴",
  "2025-10-06": "추석",
  "2025-10-07": "추석 연휴",
  "2025-10-08": "추석 대체공휴일",
  "2025-10-09": "한글날",
  "2025-12-25": "성탄절",
  "2026-01-01": "신정",
  "2026-02-16": "설날 연휴",
  "2026-02-17": "설날",
  "2026-02-18": "설날 연휴",
  "2026-03-01": "삼일절",
  "2026-03-02": "삼일절 대체공휴일",
  "2026-05-01": "노동절",
  "2026-05-05": "어린이날",
  "2026-05-24": "부처님오신날",
  "2026-05-25": "부처님오신날 대체공휴일",
  "2026-06-03": "지방선거일",
  "2026-06-06": "현충일",
  "2026-07-17": "제헌절",
  "2026-08-15": "광복절",
  "2026-08-17": "광복절 대체공휴일",
  "2026-09-24": "추석 연휴",
  "2026-09-25": "추석",
  "2026-09-26": "추석 연휴",
  "2026-10-03": "개천절",
  "2026-10-05": "개천절 대체공휴일",
  "2026-10-09": "한글날",
  "2026-12-25": "성탄절",
  "2027-01-01": "신정",
  "2027-02-06": "설날 연휴",
  "2027-02-07": "설날",
  "2027-02-08": "설날 연휴",
  "2027-02-09": "설날 대체공휴일",
  "2027-03-01": "삼일절",
  "2027-05-01": "노동절",
  "2027-05-03": "노동절 대체공휴일",
  "2027-05-05": "어린이날",
  "2027-05-13": "부처님오신날",
  "2027-06-06": "현충일",
  "2027-07-17": "제헌절",
  "2027-07-19": "제헌절 대체공휴일",
  "2027-08-15": "광복절",
  "2027-08-16": "광복절 대체공휴일",
  "2027-09-14": "추석 연휴",
  "2027-09-15": "추석",
  "2027-09-16": "추석 연휴",
  "2027-10-03": "개천절",
  "2027-10-04": "개천절 대체공휴일",
  "2027-10-09": "한글날",
  "2027-10-11": "한글날 대체공휴일",
  "2027-12-25": "성탄절",
  "2027-12-27": "성탄절 대체공휴일",
  "2028-01-01": "신정",
  "2028-01-26": "설날 연휴",
  "2028-01-27": "설날",
  "2028-01-28": "설날 연휴",
  "2028-03-01": "삼일절",
  "2028-04-12": "국회의원선거일",
  "2028-05-01": "노동절",
  "2028-05-02": "부처님오신날",
  "2028-05-05": "어린이날",
  "2028-06-06": "현충일",
  "2028-07-17": "제헌절",
  "2028-08-15": "광복절",
  "2028-10-02": "추석 연휴",
  "2028-10-03": "추석 · 개천절",
  "2028-10-04": "추석 연휴",
  "2028-10-05": "대체공휴일",
  "2028-10-09": "한글날",
  "2028-12-25": "성탄절",
});
const DEMO_MODE = Boolean(window.FAMILY_DEMO?.active);
const storageKey = (key) => window.FAMILY_DEMO?.storageKey(key) || key;
const STORAGE_KEY = storageKey("family-calendar-events-v1");
const MEMBER_STORAGE_KEY = storageKey("family-calendar-members-v1");
const GROWTH_STORAGE_KEY = storageKey("family-growth-entries-v1");
const BABY_STORAGE_KEY = storageKey("family-babies-v1");
const ACTIVE_BABY_KEY = storageKey("family-active-baby-v1");
const ACTIVE_VIEW_KEY = storageKey("family-active-view-v1");
const GROWTH_SUMMARY_PERIOD_KEY = storageKey("family-growth-summary-period-v1");
const CARE_TIMER_KEY = storageKey("family-care-timer-v1");
const WALLPAPER_STORAGE_KEY = storageKey("family-wallpapers-v1");
const GROWTH_PHOTO_BUCKET = "growth-photos";
const MAX_GROWTH_PHOTOS = 4;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED_GROWTH_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const WALLPAPER_SURFACES = new Set(["calendar", "growth"]);
const FAMILY_VERSES = [
  { text: "나와 내 집은 여호와를 섬기겠노라.", reference: "여호수아 24:15" },
  { text: "사랑은 오래 참고 사랑은 온유하며.", reference: "고린도전서 13:4" },
  { text: "모든 일을 사랑으로 행하라.", reference: "고린도전서 16:14" },
  { text: "자녀는 여호와의 기업이요 태의 열매는 그의 상급이로다.", reference: "시편 127:3" },
  { text: "마땅히 행할 길을 아이에게 가르치라.", reference: "잠언 22:6" },
  { text: "서로 친절하게 하며 불쌍히 여기며 서로 용서하기를.", reference: "에베소서 4:32" },
  { text: "사랑은 허다한 죄를 덮느니라.", reference: "베드로전서 4:8" },
  { text: "두 사람이 한 사람보다 나음은 그들이 수고함으로 좋은 상을 얻을 것임이라.", reference: "전도서 4:9" },
  { text: "형제가 연합하여 동거함이 어찌 그리 선하고 아름다운고.", reference: "시편 133:1" },
  { text: "평안의 매는 줄로 성령이 하나 되게 하신 것을 힘써 지키라.", reference: "에베소서 4:3" },
];
const state = { viewDate: startOfMonth(new Date()), selectedDate: dateKey(new Date()), activeView: storedActiveView(), quickMember: "가족", familyMembers: [...DEFAULT_FAMILY_MEMBERS], calendarLayout: "month", calendarMember: "", growthFilter: "all", growthFilterBabyId: null, growthCategory: "", growthFrom: "", growthTo: "", growthSummaryPeriod: storedGrowthSummaryPeriod(), activeBabyId: null, babies: [], archivedBabies: [], events: [], growthEntries: [], wallpapers: readLocalWallpapers(), supabase: null, session: null, household: null, householdRole: null, authReady: false, onboardingPrompted: false };
// Feature modules loaded after the core need a read-only way to identify the
// current family context without reaching into app internals.
window.FAMILY_APP_STATE = state;
const $ = (selector) => document.querySelector(selector);
const config = window.FAMILY_CONFIG || {};
let wallpaperEditorController = null;
let wallpaperPhotoSelectionGeneration = 0;
let dragState = null;
let growthPhotoDraft = { existingPaths: [], existingUrls: [], removedPaths: [], newPhotos: [] };
let activeQuickCategory = null;
let activeQuickPresets = [];
const quickMedicineWrites = new WeakMap();
let growthSaveInProgress = false;
let quickGrowthSaveInProgress = false;
let growthDialogReturnPosition = null;
let growthListLimit = 100;
let growthListContext = "";
let photoAlbumLimit = 60;
let photoAlbumBabyId = null;
let careTimer = storedCareTimer();
let careTimerSaveInProgress = false;
let carePatternView = "day";
let carePatternDate = dateKey(new Date());
const carePatternCategories = new Set(["feed", "sleep", "diaper", "health"]);
let lastCalendarTap = { date: null, at: 0 };
let recentPhotoItems = [];
let allPhotoItems = [];
let activePhotoViewerItems = [];
let activeRecentPhotoIndex = -1;
let calendarSwipeState = null;
let suppressCalendarClickUntil = 0;
let monthSwipeAnimating = false;
let lastAuthSessionKey = null;
let bootstrapRequestId = 0;
let completedBootstrapRequestId = 0;
let bootstrapRetryTimer = null;
let calendarRefreshRequest = null;
let eventSaveInProgress = false;
let bulkEventSaveInProgress = false;
const eventMovePromises = new Map();
let eventDialogReturnPosition = null;
let eventDialogContext = null;
let babySaveInProgress = false;
const DOUBLE_TAP_WINDOW_MS = 420;
const MAX_CALENDAR_EVENT_LANES = 4;
const BOOTSTRAP_RETRY_DELAYS = [1000, 3000, 10000, 30000];
const CALENDAR_REFRESH_INTERVAL_MS = 30000;
const NOTIFICATION_ROLES = ["엄마", "아빠"];

window.addEventListener('family:auth-session-refreshed', (event) => {
  const session = event.detail?.session;
  if (!session?.user?.id) return;
  if (event.detail?.supabase && state.supabase !== event.detail.supabase) return;
  if (!state.session?.user?.id || state.session.user.id !== session.user.id) return;
  state.session = session;
  lastAuthSessionKey = authSessionKey(session);
});

window.addEventListener('family:auth-expired', (event) => {
  const detail = event.detail || {};
  if (!state.session?.user?.id || !detail.userId || state.session.user.id !== detail.userId) return;
  if (detail.supabase && state.supabase !== detail.supabase) return;
  setAuthUser(null);
  lastAuthSessionKey = authSessionKey(null);
  state.onboardingPrompted = false;
  updateAuthGate();
  bootstrapData();
  if (state.authReady) toast('로그인이 만료됐어요. 다시 로그인해 주세요');
});

function focusOnDesktop(selector) {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  setTimeout(() => $(selector)?.focus(), 100);
}

function setGrowthSaving(saving) {
  growthSaveInProgress = saving;
  const button = $("#growthSubmitButton");
  button.disabled = saving;
  button.setAttribute("aria-busy", String(saving));
  button.textContent = saving ? "저장 중…" : "기록하기";
}

function showGrowthComplete(message) {
  $("#growthCompleteMessage").textContent = message;
  const dialog = $("#growthCompleteDialog");
  if (!dialog.open) dialog.showModal();
  window.FAMILY_MOTION_API?.markSaved(dialog);
}

function dispatchGrowthEntrySaved(entry) {
  window.dispatchEvent(new CustomEvent("family:growth-entry-saved", {
    detail: {
      babyId: entry.babyId,
      category: entry.category,
      savedAt: new Date().toISOString(),
    },
  }));
}

function dateKey(date) {
  const y = date.getFullYear();
  return `${y}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function parseDate(key) { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); }
function normalizeEvent(event) { return { ...event, endDate: event.endDate || event.date }; }
function eventOccursOn(event, key) { return event.date <= key && (event.endDate || event.date) >= key; }
function dayDistance(startKey, endKey) {
  const start = parseDate(startKey); const end = parseDate(endKey);
  return Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000);
}
function addDays(key, days) { const date = parseDate(key); date.setDate(date.getDate() + days); return dateKey(date); }
function formatEventRange(event) {
  if (!event.endDate || event.endDate === event.date) return "";
  const start = parseDate(event.date); const end = parseDate(event.endDate);
  const startText = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(start);
  const endText = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(end);
  return `${startText}–${endText}`;
}
function startOfMonth(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function escapeHtml(value = "") { return value.replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[c]); }
function validColor(color) { return /^#[0-9a-f]{6}$/i.test(color || "") ? color.toUpperCase() : MEMBER_COLORS[0]; }
function memberColor(name) { return validColor(state.familyMembers.find((member) => member.name === name)?.color || DEFAULT_FAMILY_MEMBERS.find((member) => member.name === name)?.color); }
function memberStyle(name) { return `--member-color:${memberColor(name)}`; }
function storedActiveView() {
  try {
    const saved = localStorage.getItem(ACTIVE_VIEW_KEY);
    return saved === "growth" ? "growth" : "calendar";
  } catch { return "calendar"; }
}
function storedGrowthSummaryPeriod() {
  try {
    const saved = localStorage.getItem(GROWTH_SUMMARY_PERIOD_KEY);
    return ["day", "week", "month"].includes(saved) ? saved : "day";
  } catch { return "day"; }
}
function storedCareTimer() {
  try {
    const saved = JSON.parse(localStorage.getItem(CARE_TIMER_KEY) || "null");
    return saved?.babyId && saved?.type && Number(saved?.startedAt) ? saved : null;
  } catch { return null; }
}
function persistCareTimer() {
  try {
    if (careTimer) localStorage.setItem(CARE_TIMER_KEY, JSON.stringify(careTimer));
    else localStorage.removeItem(CARE_TIMER_KEY);
  } catch { /* 현재 화면의 타이머는 계속 작동 */ }
}
function localMembers() {
  try {
    const saved = JSON.parse(localStorage.getItem(MEMBER_STORAGE_KEY) || "[]");
    return saved.length ? saved.map((member) => ({ ...member, color: validColor(member.color) })) : [...DEFAULT_FAMILY_MEMBERS];
  } catch { return [...DEFAULT_FAMILY_MEMBERS]; }
}
function toast(message, action = null) {
  const el = $("#toast");
  $("#toastMessage").textContent = message;
  const button = $("#toastAction");
  button.hidden = !action;
  button.textContent = action?.label || "";
  button.onclick = action ? () => { el.classList.remove("show"); action.run(); } : null;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), action ? 4500 : 2200);
}

async function getInitialSession(supabase) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (!error) return data?.session || null;
      lastError = error;
    } catch (error) {
      lastError = error;
    }
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  throw lastError || new Error("초기 로그인 상태를 확인하지 못했어요");
}

async function init() {
  const shell = $("#appShell");
  lockMobileZoom();
  bindUi();
  document.body.classList.toggle("demo-mode", DEMO_MODE);
  $("#demoModeBanner").hidden = !DEMO_MODE;
  renderDailyVerse();
  setInterval(renderDailyVerse, 60 * 1000);
  setInterval(updateCareTimerClock, 1000);
  try {
    if (DEMO_MODE) {
      seedDemoData();
      state.session = {
        user: {
          id: "demo-qa-user",
          user_metadata: { full_name: "테스트 관리자", name: "테스트 관리자" },
        },
      };
      state.household = demoHousehold();
      lastAuthSessionKey = authSessionKey(state.session);
    } else if (config.supabaseUrl && config.supabaseAnonKey && window.supabase) {
      state.supabase = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, window.FAMILY_NATIVE_AUTH?.clientOptions);
      const restored = await getInitialSession(state.supabase);
      state.session = window.FAMILY_IOS_RESTORE && restored
        ? await window.FAMILY_IOS_RESTORE(state.supabase, restored) : restored;
      if (restored && !state.session && window.FAMILY_IOS_RESTORE) {
        // A failed local sign-out must not restore an unapproved account via INITIAL_SESSION.
        if (await getInitialSession(state.supabase)) {
          window.location.reload();
          return;
        }
      }
      lastAuthSessionKey = authSessionKey(state.session);
      state.supabase.auth.onAuthStateChange((_event, session) => {
        if (_event === 'SIGNED_OUT') void window.FAMILY_NATIVE_AUTH?.cancel();
        const nextKey = authSessionKey(session);
        const userChanged = nextKey !== lastAuthSessionKey;
        lastAuthSessionKey = nextKey;
        if (userChanged) setAuthUser(session);
        else {
          state.session = session;
          if (_event === 'TOKEN_REFRESHED') window.FAMILY_CARE_WIDGET?.sessionRefreshed();
        }
        if (!session) state.onboardingPrompted = false;
        if (userChanged) {
          resetEventDraft();
          state.wallpapers = { calendar: null, growth: null };
          resetPhotoViewer();
          renderWallpapers();
          window.setTimeout(() => bootstrapData(), 0);
        }
      });
    }
  } catch (error) {
    console.error("로그인 상태 확인 실패", error);
  }
  state.authReady = true;
  window.__familyCoreReady = true;
  window.dispatchEvent(new CustomEvent("family:core-ready"));
  const startupModulesReady = waitForCoreModules();
  await bootstrapData(0, startupModulesReady);
  await startupModulesReady;
  if (!$("#simpleNavigation")) throw new Error("가족 앱 메뉴를 준비하지 못했어요");
  shell.ariaBusy = "false";
  updateAuthGate();
  $("#familyStartupStatus").hidden = true;
  window.FAMILY_MOTION_API?.activate();
}

async function waitForCoreModules() {
  // Core modules install the rendering and mutation handlers before interaction.
  await window.FAMILY_MODULES_READY;
  if (initializeWallpaperEditor()) renderWallpapers();
}

function authSessionKey(session) {
  return session?.user?.id || "signed-out";
}

function setAuthUser(session) {
  finishEventDrag();
  state.session = session;
  state.authGeneration = (state.authGeneration || 0) + 1;
  state.authTransitionPending = true;
  bootstrapRequestId++;
  clearTimeout(bootstrapRetryTimer);
  window.dispatchEvent(new CustomEvent("family:auth-user-changed"));
}

function withAuthRecovery(operation, supabase = state.supabase, userId = state.session?.user?.id, isCurrent) {
  const householdId = state.household?.id;
  return window.FAMILY_AUTH_API.withRecovery(operation, {
    supabase,
    userId,
    isCurrent: isCurrent || (() => state.supabase === supabase
      && state.session?.user?.id === userId
      && (!householdId || state.household?.id === householdId)),
  });
}

function lockMobileZoom() {
  // Keep native pinch zoom available for accessibility.
}

function renderDailyVerse() {
  const today = new Date();
  const dayNumber = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000);
  const verse = FAMILY_VERSES[dayNumber % FAMILY_VERSES.length];
  $("#dailyVerseText").textContent = `“${verse.text}”`;
  $("#dailyVerseReference").textContent = verse.reference;
}

function describeRemoteError(error) {
  if (!error) return "알 수 없는 오류";
  const status = error.status ?? error.context?.status ?? error.response?.status;
  const code = error.code;
  const message = error.message || error.details;
  return [
    status ? `status=${status}` : "",
    code ? `code=${code}` : "",
    message ? `message=${String(message).slice(0, 160)}` : "",
  ].filter(Boolean).join(", ") || error.name || "알 수 없는 오류";
}

function scheduleBootstrapRetry(attempt, sessionKey) {
  if (!state.supabase || !state.session || attempt >= BOOTSTRAP_RETRY_DELAYS.length) return;
  clearTimeout(bootstrapRetryTimer);
  bootstrapRetryTimer = setTimeout(() => {
    bootstrapRetryTimer = null;
    if (sessionKey === authSessionKey(state.session)) bootstrapData(attempt + 1);
  }, BOOTSTRAP_RETRY_DELAYS[attempt]);
}

async function bootstrapData(attempt = 0, displayReady = null) {
  clearTimeout(bootstrapRetryTimer);
  bootstrapRetryTimer = null;
  const requestId = ++bootstrapRequestId;
  state.calendarWidgetLoaded = false;
  const sessionKey = authSessionKey(state.session);
  finishEventDrag();
  resetEventDraft();
  resetPhotoViewer();
  if (state.supabase) {
    state.wallpapers = { calendar: null, growth: null };
    renderWallpapers();
  }
  let loaded = true;
  try {
    if (state.supabase && state.session) {
      // Do not leave the previous household visible while the next membership
      // and its data are being resolved.
      state.household = null;
      state.householdRole = null;
      state.membershipSince = null;
      state.babies = [];
      state.archivedBabies = [];
      state.events = [];
      state.growthEntries = [];
      state.familyMembers = [...DEFAULT_FAMILY_MEMBERS];
      state.activeBabyId = null;
      if (!displayReady && document.documentElement.dataset.familyModulesReady === "true") render();
      updateAuthGate();
      const { data: memberships, error } = await withAuthRecovery(() => state.supabase.from("household_members").select("household_id, role, created_at, households(id,name,invite_code)").eq("user_id", state.session.user.id).order("created_at", { ascending: true }).limit(1), state.supabase, sessionKey);
      if (!isCurrentBootstrap(requestId, sessionKey)) return false;
      if (error) throw error;
      state.householdRole = memberships?.[0]?.role || null;
      state.membershipSince = memberships?.[0]?.created_at || null;
      state.household = memberships?.[0]?.households || null;
      if (state.household) loaded = await loadRemoteData(requestId, sessionKey, state.household.id);
      else { state.babies = []; state.archivedBabies = []; state.events = []; state.growthEntries = []; state.familyMembers = [...DEFAULT_FAMILY_MEMBERS]; }
    } else {
      state.household = DEMO_MODE ? demoHousehold() : null;
      state.householdRole = state.household ? 'owner' : null;
      state.familyMembers = localMembers();
      const babies = readLocalJson(BABY_STORAGE_KEY, []);
      state.babies = babies.filter((baby) => !baby.archivedAt);
      state.archivedBabies = babies.filter((baby) => baby.archivedAt);
      state.events = readLocalJson(STORAGE_KEY, []).map(normalizeEvent);
      state.growthEntries = readLocalJson(GROWTH_STORAGE_KEY, []);
      if (state.babies.length === 1 && state.growthEntries.some((entry) => !entry.babyId)) {
        state.growthEntries.forEach((entry) => { if (!entry.babyId) entry.babyId = state.babies[0].id; });
        try { localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify(state.growthEntries)); } catch { /* 메모리 귀속은 유지 */ }
      }
    }
  } catch (error) {
    if (!isCurrentBootstrap(requestId, sessionKey)) return false;
    loaded = false;
    console.error(`가족 기록 불러오기 실패: ${describeRemoteError(error)}`, error);
    if (!window.FAMILY_AUTH_API.isAuthError(error)) toast("기록을 불러오지 못했어요. 네트워크를 확인해 주세요");
  }
  await (displayReady || window.FAMILY_MODULES_READY);
  if (!isCurrentBootstrap(requestId, sessionKey)) return false;
  selectInitialBaby();
  validateCareTimerContext();
  state.calendarMember = "";
  state.growthCategory = "";
  state.growthFrom = "";
  state.growthTo = "";
  render();
  updateAuthGate();
  state.authTransitionPending = false;
  completedBootstrapRequestId = requestId;
  window.dispatchEvent(new CustomEvent("familycontextchange", {
    detail: {
      userId: state.session?.user?.id || null,
      householdId: state.household?.id || null,
      householdRole: state.householdRole || null,
      activeBabyId: state.activeBabyId || null,
      remote: Boolean(state.supabase && state.session),
      loaded,
      calendarLoaded: state.calendarWidgetLoaded,
    },
  }));
  if (loaded && state.session && !state.household && !state.onboardingPrompted) {
    state.onboardingPrompted = true;
    setTimeout(openAccountDialog, 250);
  }
  if (!loaded && state.supabase && state.session) {
    if (attempt < BOOTSTRAP_RETRY_DELAYS.length) scheduleBootstrapRetry(attempt, sessionKey);
    else toast("기록을 계속 불러오지 못하고 있어요. 잠시 후 새로고침해 주세요");
  }
  return loaded;
}

function isCurrentBootstrap(requestId, sessionKey) {
  return requestId === bootstrapRequestId && sessionKey === authSessionKey(state.session);
}

function readLocalJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function demoHousehold() {
  return {
    id: "demo-qa-household",
    name: "테스트 가족",
    invite_code: "DEMO",
    owner_id: "demo-qa-user",
  };
}

function seedDemoData() {
  if (!DEMO_MODE) return;
  try {
    if (!localStorage.getItem(MEMBER_STORAGE_KEY)) {
      localStorage.setItem(MEMBER_STORAGE_KEY, JSON.stringify([
        { id: "demo-member-family", name: "가족", color: "#5F8069" },
        { id: "demo-member-dad", name: "아빠", color: "#B57D4B" },
        { id: "demo-member-mom", name: "엄마", color: "#A56D78" },
        { id: "demo-member-baby", name: "도담", color: "#4B91A8" },
      ]));
    }

    const today = dateKey(new Date());
    const tomorrow = addDays(today, 1);
    const yesterday = addDays(today, -1);
    const twoDaysAgo = addDays(today, -2);
    const birthDate = addDays(today, -72);
    const babyId = "demo-baby-dodam";

    if (!localStorage.getItem(BABY_STORAGE_KEY)) {
      localStorage.setItem(BABY_STORAGE_KEY, JSON.stringify([
        { id: babyId, name: "도담", birthDate, birthTime: "09:18", sex: "여아", birthWeight: 3.24, birthHeight: 49.8, archivedAt: null },
      ]));
    }

    if (!localStorage.getItem(ACTIVE_BABY_KEY)) {
      localStorage.setItem(ACTIVE_BABY_KEY, babyId);
    }

    if (!localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([
        { id: "demo-event-checkup", title: "예방접종 진료", date: today, endDate: today, time: "14:30", member: "가족", note: "아기수첩 챙기기" },
        { id: "demo-event-grocery", title: "기저귀·분유 주문", date: today, endDate: today, time: "", member: "아빠", note: "" },
        { id: "demo-event-walk", title: "저녁 가족 산책", date: tomorrow, endDate: tomorrow, time: "18:30", member: "엄마", note: "유모차 준비" },
        { id: "demo-event-visit", title: "할머니 댁 방문", date: addDays(today, 3), endDate: addDays(today, 4), time: "", member: "가족", note: "1박 2일" },
      ]));
    }

    if (!localStorage.getItem(GROWTH_STORAGE_KEY)) {
      const base = { babyId, height: null, weight: null, head: null, feedingMl: null, feedingType: "", feedingSide: "", feedingMinutes: null, sleepMinutes: null, temperature: null, diaperKind: "", note: "", photoPaths: [], photoUrls: [] };
      localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify([
        { ...base, id: "demo-growth-feed-1", title: "모유 수유", date: today, time: "07:20", category: "수유·이유식", feedingType: "모유", feedingSide: "양쪽", feedingMinutes: 36, note: "편안하게 잘 먹었어요" },
        { ...base, id: "demo-growth-diaper-1", title: "기저귀 교체", date: today, time: "08:05", category: "기저귀", diaperKind: "소변" },
        { ...base, id: "demo-growth-sleep-1", title: "오전 낮잠", date: today, time: "09:10", category: "수면", sleepMinutes: 82 },
        { ...base, id: "demo-growth-feed-2", title: "젖병 수유", date: today, time: "11:05", category: "수유·이유식", feedingType: "분유", feedingMl: 100 },
        { ...base, id: "demo-growth-diaper-2", title: "기저귀 교체", date: today, time: "12:15", category: "기저귀", diaperKind: "소변·대변" },
        { ...base, id: "demo-growth-moment", title: "처음 소리 내어 웃은 날", date: yesterday, time: "16:40", category: "첫 순간", note: "엄마 얼굴을 보고 활짝 웃었어요" },
        { ...base, id: "demo-growth-measure", title: "두 달 성장 측정", date: yesterday, time: "10:00", category: "성장", height: 57.6, weight: 5.28, head: 38.4 },
        { ...base, id: "demo-growth-health", title: "아침 체온", date: twoDaysAgo, time: "08:10", category: "건강·병원", temperature: 36.7 },
        { ...base, id: "demo-growth-sleep-2", title: "밤잠", date: twoDaysAgo, time: "22:10", category: "수면", sleepMinutes: 395 },
      ]));
    }
  } catch (error) {
    console.warn("테스트 데이터 준비 실패", error);
  }
}

async function loadRemoteData(requestId, sessionKey, householdId) {
  const supabase = state.supabase;
  const current = () => isCurrentBootstrap(requestId, sessionKey) && state.household?.id === householdId;
  const remoteQuery = (operation) => withAuthRecovery(operation, supabase, sessionKey, current);
  const careAllowed = window.FAMILY_IOS_CARE ? await window.FAMILY_IOS_CARE.ask() : true;
  if (!current()) return false;
  const previousWallpapers = state.wallpapers;
  const [babiesResult, eventsResult, growthResult, membersResult, wallpapersResult] = await Promise.all([
    !careAllowed ? {data: []} : remoteQuery(() => window.FAMILY_DATA.readAll(() => supabase.from("babies").select("*").eq("household_id", householdId).order("birth_date"))),
    remoteQuery(() => readHouseholdEvents(supabase, householdId, current)),
    !careAllowed ? {data: []} : remoteQuery(() => window.FAMILY_DATA.readAll(() => supabase.from("growth_entries").select("*").eq("household_id", householdId).order("entry_date", { ascending: false }), { pageSize: 1000, isCurrent: current })),
    remoteQuery(() => window.FAMILY_DATA.readAll(() => supabase.from("calendar_members").select("*").eq("household_id", householdId).order("sort_order"))),
    // Sign photos while the other pages load. Apply them only after all requests pass the session check.
    remoteQuery(() => {
      const query = supabase.from("household_wallpapers").select("*").eq("household_id", householdId);
      return careAllowed ? query : query.eq("surface", "calendar");
    })
      .then(async result => result.error || !current() ? result : { data: await hydrateWallpaperUrls(result.data, householdId) })
      .catch(error => ({ error })),
  ]);
  if (!isCurrentBootstrap(requestId, sessionKey) || state.household?.id !== householdId) return false;
  if ([babiesResult, eventsResult, growthResult, membersResult, wallpapersResult].some((result) => window.FAMILY_AUTH_API.isAuthError(result.error))) return false;
  if (babiesResult.error) toast("아기 프로필을 불러오지 못했어요. DB 업데이트를 확인해 주세요");
  else {
    const babies = babiesResult.data.map(fromBabyRemote);
    state.babies = babies.filter((baby) => !baby.archivedAt);
    state.archivedBabies = babies.filter((baby) => baby.archivedAt);
  }
  if (eventsResult.error) toast("일정을 불러오지 못했어요"); else {
    state.events = eventsResult.data.map(fromRemote);
    state.calendarWidgetLoaded = true;
  }
  if (growthResult.error) toast("성장일기를 불러오지 못했어요");
  else {
    state.growthEntries = growthResult.data.map(fromGrowthRemote);
    const entries = state.growthEntries;
    const hydratedHouseholdId = householdId;
    hydrateGrowthPhotoUrls(entries).then(() => {
      if (state.household?.id === hydratedHouseholdId && state.growthEntries === entries) renderGrowth();
    }).catch((error) => console.warn("성장 사진 주소 불러오기 실패", error));
  }
  state.familyMembers = membersResult.error || !membersResult.data?.length
    ? [...DEFAULT_FAMILY_MEMBERS]
    : membersResult.data.map((row) => ({ id: row.id, name: row.name, color: validColor(row.color) }));
  if (wallpapersResult.error) toast("월페이퍼를 불러오지 못했어요");
  if (state.wallpapers === previousWallpapers && (wallpapersResult.error || wallpapersResult.data)) {
    state.wallpapers = wallpapersResult.error ? { calendar: null, growth: null } : wallpapersResult.data;
    renderWallpapers();
  }
  if (!state.familyMembers.some((member) => member.name === state.quickMember)) state.quickMember = state.familyMembers[0]?.name || "가족";
  if (state.babies.length === 1 && state.growthEntries.some((entry) => !entry.babyId)) {
    const babyId = state.babies[0].id;
    const { error } = await remoteQuery(() => supabase.from("growth_entries").update({ baby_id: babyId }).eq("household_id", householdId).is("baby_id", null));
    if (!isCurrentBootstrap(requestId, sessionKey) || state.household?.id !== householdId) return false;
    if (error) toast("이전 성장 기록을 아기 프로필에 연결하지 못했어요");
    else state.growthEntries.forEach((entry) => { if (!entry.babyId) entry.babyId = babyId; });
  }
  return ![babiesResult, eventsResult, growthResult, membersResult, wallpapersResult].some((result) => result.error);
}

const EVENT_FIELDS = ["title", "event_date", "event_end_date", "event_time", "member", "note"];
const EVENT_COLUMNS = ["id", ...EVENT_FIELDS, "updated_at"].join(",");

function readHouseholdEvents(supabase, householdId, isCurrent) {
  // readAll adds the event ID as the pagination tie-breaker for equal dates.
  return window.FAMILY_DATA.readAll(() => supabase.from("events")
    .select(EVENT_COLUMNS)
    .eq("household_id", householdId).order("event_date"), { isCurrent });
}

function canRefreshCalendarEvents() {
  return !DEMO_MODE && !document.hidden && state.activeView === "calendar"
    && !$("#calendarView").hidden && !$("#calendarView .family-calendar-panel[hidden]")
    && $("#appShell").ariaBusy !== "true" && !state.authTransitionPending
    && completedBootstrapRequestId === bootstrapRequestId
    && !eventSaveInProgress && !bulkEventSaveInProgress && !eventMovePromises.size && !dragState
    && !$("#eventDialog").open && !$("#bulkEventDialog").open;
}

function sameCalendarEvent(a, b) {
  return a && b && a.id === b.id && a.title === b.title && a.date === b.date && a.endDate === b.endDate
    && a.time === b.time && a.member === b.member && a.note === b.note
    && a.remote?.updated_at === b.remote?.updated_at && a.remote?.event_time === b.remote?.event_time
    && a.remote?.note === b.remote?.note;
}

async function refreshCalendarEvents() {
  const client = state.supabase;
  const householdId = state.household?.id;
  const userId = state.session?.user?.id;
  const generation = bootstrapRequestId;
  if (!client || !householdId || !userId || !canRefreshCalendarEvents() || calendarRefreshRequest?.generation === generation) return;
  const request = { generation };
  const current = () => calendarRefreshRequest === request && state.supabase === client
    && state.household?.id === householdId && isCurrentBootstrap(generation, userId);
  calendarRefreshRequest = request;
  const snapshot = state.events.map(event => ({ ...event }));
  try {
    const result = await withAuthRecovery(() => readHouseholdEvents(client, householdId, current), client, userId, current);
    if (!current() || !canRefreshCalendarEvents() || result.error) return;
    // An earlier read must not overwrite a save or a drag that finished while it was in flight.
    if (snapshot.length !== state.events.length || snapshot.some((event, index) => !sameCalendarEvent(event, state.events[index]))) return;
    const previous = new Map(state.events.map(event => [event.id, event]));
    const events = result.data.map(fromRemote).map(event => {
      const existing = previous.get(event.id);
      return sameCalendarEvent(existing, event) ? existing : event;
    });
    state.calendarWidgetLoaded = true;
    globalThis.FAMILY_CALENDAR_WIDGET?.refreshedFromServer();
    if (events.length === state.events.length && events.every((event, index) => event === state.events[index])) return;
    state.events = events;
    renderHeader(); renderCalendar(); renderAgenda(); renderUpcomingEvents();
  } catch {
    // Keep the last visible calendar and try again on the next refresh.
  } finally {
    if (calendarRefreshRequest === request) calendarRefreshRequest = null;
  }
}

function fromRemote(row) { return normalizeEvent({ id: row.id, title: row.title, date: row.event_date, endDate: row.event_end_date, time: row.event_time?.slice(0, 5) || "", member: row.member, note: row.note || "", remote: row }); }
function eventChanges(event) {
  return { title: event.title, event_date: event.date, event_end_date: event.endDate || event.date,
    event_time: event.time || null, member: event.member, note: event.note || null };
}
function toRemote(event) {
  return { ...eventChanges(event), id: event.id, household_id: state.household.id, created_by: state.session.user.id };
}
function fromBabyRemote(row) { return { id: row.id, name: row.name, birthDate: row.birth_date, birthTime: row.birth_time?.slice(0, 5) || "", sex: row.sex || "", birthWeight: row.birth_weight_kg, birthHeight: row.birth_height_cm, archivedAt: row.archived_at || null }; }
function toBabyRemote(baby) { return { id: baby.id, household_id: state.household.id, name: baby.name, birth_date: baby.birthDate, birth_time: baby.birthTime || null, sex: baby.sex || null, birth_weight_kg: baby.birthWeight || null, birth_height_cm: baby.birthHeight || null, created_by: state.session.user.id }; }
function fromGrowthRemote(row) {
  return {
    id: row.id, babyId: row.baby_id || null, createdAt: row.created_at, title: row.title, date: row.entry_date, time: row.entry_time?.slice(0, 5) || "", category: row.category,
    height: row.height_cm, weight: row.weight_kg, head: row.head_cm, feedingMl: row.feeding_ml,
    feedingType: row.feeding_type || "", feedingSide: row.feeding_side || "", feedingMinutes: row.feeding_minutes,
    sleepMinutes: row.sleep_minutes, temperature: row.temperature_c, diaperKind: row.diaper_kind || "",
    note: row.note || "", photoPaths: row.photo_paths || [], photoUrls: [],
  };
}
function toGrowthRemote(entry) {
  return {
    id: entry.id, household_id: state.household.id, baby_id: entry.babyId || state.activeBabyId, title: entry.title, entry_date: entry.date,
    entry_time: entry.time || null, category: entry.category, height_cm: entry.height || null,
    weight_kg: entry.weight || null, head_cm: entry.head || null, feeding_ml: entry.feedingMl || null,
    feeding_type: entry.feedingType || null, feeding_side: entry.feedingSide || null, feeding_minutes: entry.feedingMinutes || null,
    sleep_minutes: entry.sleepMinutes || null, temperature_c: entry.temperature || null,
    diaper_kind: entry.diaperKind || null, note: entry.note || null, photo_paths: entry.photoPaths || [],
    created_by: state.session.user.id,
  };
}

function selectInitialBaby() {
  let saved = null;
  try { saved = localStorage.getItem(ACTIVE_BABY_KEY); } catch { /* 첫 아기 사용 */ }
  state.activeBabyId = state.babies.some((baby) => baby.id === saved) ? saved : state.babies[0]?.id || null;
  if (state.activeBabyId) try { localStorage.setItem(ACTIVE_BABY_KEY, state.activeBabyId); } catch { /* 현재 선택 유지 */ }
}

function careTimerContextKey() {
  if (state.supabase && state.session) return `${state.session.user.id}:${state.household?.id || "no-household"}`;
  return "device";
}

function validateCareTimerContext() {
  if (!careTimer) return;
  const currentKey = careTimerContextKey();
  const babyIsCurrent = state.babies.some((baby) => baby.id === careTimer.babyId);
  if (!careTimer.contextKey && babyIsCurrent) {
    careTimer.contextKey = currentKey;
    persistCareTimer();
    return;
  }
  if (careTimer.contextKey !== currentKey || !babyIsCurrent) {
    careTimer = null;
    persistCareTimer();
  }
}

async function hydrateGrowthPhotoUrls(entries) {
  const paths = window.FAMILY_DATA.photoStoragePaths(entries.flatMap(entry => entry.photoPaths || []));
  if (!state.supabase || !paths.length) return;
  const supabase = state.supabase, householdId = state.household?.id, userId = state.session?.user?.id;
  const isCurrent = () => state.supabase === supabase && state.household?.id === householdId && state.session?.user?.id === userId;
  const urls = new Map();
  for (let offset = 0; offset < paths.length; offset += 100) {
    if (!isCurrent()) return;
    const { data, error } = await withAuthRecovery(() => supabase.storage.from(GROWTH_PHOTO_BUCKET).createSignedUrls(paths.slice(offset, offset + 100), 3600), supabase, userId, isCurrent);
    if (error || !isCurrent()) return;
    (data || []).forEach((item) => urls.set(item.path, item.signedUrl));
  }
  entries.forEach(entry => { entry.photoUrls = (entry.photoPaths || []).map(path => urls.get(path) || ""); entry.photoThumbnailUrls = (entry.photoPaths || []).map(path => urls.get(window.FAMILY_DATA.thumbnailPath(path)) || ""); });
}

function readLocalWallpapers() {
  try {
    const saved = JSON.parse(localStorage.getItem(WALLPAPER_STORAGE_KEY) || "{}") || {};
    return Object.fromEntries([...WALLPAPER_SURFACES].map((surface) => [surface, typeof saved[surface]?.url === "string" ? saved[surface] : null]));
  } catch { return { calendar: null, growth: null }; }
}
function persistLocalWallpapers() {
  try {
    localStorage.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify(state.wallpapers));
    return true;
  } catch {
    toast("사진을 이 기기에 저장하지 못했어요");
    return false;
  }
}
function wallpaperPathIsOwned(path, householdId, surface) { return typeof path === "string" && path.startsWith(`${householdId}/wallpapers/${surface}/`); }
function normalizeWallpaperCrop(value = {}) {
  if (window.FAMILY_WALLPAPER_EDITOR?.normalizeCrop) return window.FAMILY_WALLPAPER_EDITOR.normalizeCrop(value);
  const clamp = (input, fallback, min, max) => {
    const number = Number(input ?? fallback);
    return Math.min(max, Math.max(min, Number.isFinite(number) ? number : fallback));
  };
  return {
    positionX: clamp(value.positionX ?? value.position_x, 50, 0, 100),
    positionY: clamp(value.positionY ?? value.position_y, 50, 0, 100),
    zoom: clamp(value.zoom, 1, 1, 3),
  };
}
function captureWallpaperContext(surface) {
  if (surface === "growth" && window.FAMILY_IOS_CARE && !window.FAMILY_IOS_CARE.allowed()) return null;
  const context = {
    supabase: state.supabase,
    householdId: state.household?.id,
    userId: state.session?.user?.id,
    surface,
    previous: state.wallpapers[surface],
  };
  return context.supabase && context.householdId && context.userId ? context : null;
}
function wallpaperSessionIsCurrent(context) {
  return Boolean(context
    && (context.surface !== "growth" || !window.FAMILY_IOS_CARE || window.FAMILY_IOS_CARE.allowed())
    && state.supabase === context.supabase
    && state.household?.id === context.householdId
    && state.session?.user?.id === context.userId);
}
function wallpaperMutationIsCurrent(context) {
  return wallpaperSessionIsCurrent(context) && state.wallpapers[context.surface] === context.previous;
}
function applyWallpaperCrop(image, wallpaper) {
  if (!window.FAMILY_WALLPAPER_EDITOR) return;
  const crop = window.FAMILY_WALLPAPER_EDITOR.normalizeCrop(wallpaper);
  const style = window.FAMILY_WALLPAPER_EDITOR.cropStyle(crop);
  image.style.objectPosition = style.objectPosition;
  image.style.transform = style.transform;
  image.style.transformOrigin = style.transformOrigin;
}
function renderWallpapers() {
  document.querySelectorAll("[data-wallpaper-surface]").forEach((node) => {
    const surface = node.dataset.wallpaperSurface;
    const wallpaper = state.wallpapers[surface];
    const url = wallpaper?.url || "";
    const image = node.querySelector("[data-wallpaper-image]");
    if (image.dataset.failedSrc && image.dataset.failedSrc !== url) delete image.dataset.failedSrc;
    const showImage = Boolean(url) && image.dataset.failedSrc !== url;
    node.classList.toggle("has-wallpaper", showImage);
    image.hidden = !showImage;
    image.onerror = showImage ? () => {
      if (image.getAttribute("src") !== url) return;
      image.dataset.failedSrc = url;
      image.hidden = true;
      image.removeAttribute("src");
      node.classList.remove("has-wallpaper");
    } : null;
    if (showImage) applyWallpaperCrop(image, wallpaper);
    if (showImage && image.getAttribute("src") !== url) image.src = url;
    if (!showImage) image.removeAttribute("src");
    const member = state.householdRole === "member";
    node.querySelector("[data-wallpaper-remove]").hidden = !url || member;
    if (surface === "calendar") node.querySelector("[data-wallpaper-change]").hidden = member;
  });
}
async function hydrateWallpaperUrls(rows, householdId) {
  const context = {
    supabase: state.supabase,
    householdId,
    userId: state.session?.user?.id,
    wallpapers: state.wallpapers,
  };
  if (!wallpaperSessionIsCurrent(context)) return false;
  const valid = (rows || []).filter((row) => WALLPAPER_SURFACES.has(row.surface) && row.household_id === householdId && wallpaperPathIsOwned(row.photo_path, householdId, row.surface));
  const paths = valid.map((row) => row.photo_path);
  if (!paths.length) return { calendar: null, growth: null };
  const { data, error } = await withAuthRecovery(() => context.supabase.storage.from(GROWTH_PHOTO_BUCKET).createSignedUrls(paths, 3600), context.supabase, context.userId, () => wallpaperSessionIsCurrent(context));
  if (error || !wallpaperSessionIsCurrent(context) || state.wallpapers !== context.wallpapers) return false;
  const urls = new Map((data || []).map((item) => [item.path, item.signedUrl]));
  return Object.fromEntries([...WALLPAPER_SURFACES].map((surface) => {
    const row = valid.find((item) => item.surface === surface);
    if (!row) return [surface, null];
    const crop = normalizeWallpaperCrop(row);
    return [surface, { path: row.photo_path, url: urls.get(row.photo_path) || "", ...crop }];
  }));
}
let growthWallpaperRefresh;
async function refreshGrowthWallpaper() {
  if (document.hidden || state.activeView !== "growth" || $("#wallpaperEditorDialog").open || state.authTransitionPending) return;
  if (window.FAMILY_IOS_CARE && !await window.FAMILY_IOS_CARE.recheck()) return;
  const context = captureWallpaperContext("growth");
  if (!context || (growthWallpaperRefresh && wallpaperMutationIsCurrent(growthWallpaperRefresh))) return;
  growthWallpaperRefresh = context;
  const current = () => growthWallpaperRefresh === context && wallpaperMutationIsCurrent(context) && !$("#wallpaperEditorDialog").open;
  try {
    const { data, error } = await withAuthRecovery(() => context.supabase.from("household_wallpapers")
      .select("*").eq("household_id", context.householdId).eq("surface", "growth").maybeSingle(),
      context.supabase, context.userId, current);
    if (error || !current()) return;
    const last = context.previous;
    if (!data && !last) return;
    if (data && last?.url && data.photo_path === last.path && data.position_x === last.positionX &&
        data.position_y === last.positionY && data.zoom === last.zoom && !document.querySelector('[data-wallpaper-surface="growth"] [data-failed-src]')) return;
    const next = await hydrateWallpaperUrls(data ? [data] : [], context.householdId);
    if (!current() || !next || (data && !next.growth?.url)) return;
    state.wallpapers = { ...state.wallpapers, growth: next.growth };
    renderWallpapers();
    window.FAMILY_CARE_WIDGET?.recordsChanged();
  } catch {
    // Keep the current photo when offline and retry on the next visit.
  } finally {
    if (growthWallpaperRefresh === context) growthWallpaperRefresh = null;
  }
}
async function photoDataUrl(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); }); }
function wallpaperExtension(file) { const type = file.type || "image/jpeg"; return type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("heic") ? "heic" : "jpg"; }
async function saveWallpaper(surface, file, crop) {
  if (!WALLPAPER_SURFACES.has(surface) || !file) return false;
  const context = captureWallpaperContext(surface);
  if (!context) return false;
  const path = `${context.householdId}/wallpapers/${surface}/${uid()}.${wallpaperExtension(file)}`;
  const storage = context.supabase.storage.from(GROWTH_PHOTO_BUCKET);
  const canRemove = state.householdRole !== "member";
  const discard = async (target) => {
    if (!canRemove) return;
    try { await withAuthRecovery(() => storage.remove([target]), context.supabase, context.userId, () => wallpaperSessionIsCurrent(context)); }
    catch { /* A failed cleanup must not undo an already confirmed save. */ }
  };
  const { error: uploadError } = await withAuthRecovery(() => storage.upload(path, file, { contentType: file.type || "image/jpeg", cacheControl: "3600", upsert: false }), context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
  if (uploadError) {
    if (!wallpaperMutationIsCurrent(context)) return false;
    return { error: uploadError.code === "42501" || Number(uploadError.statusCode || uploadError.status) === 403
      ? "사진을 변경할 권한이 없어요. 로그인한 가족 공간을 확인해 주세요."
      : "사진을 올리지 못했어요. 연결을 확인하고 다시 시도해 주세요." };
  }
  if (!wallpaperMutationIsCurrent(context)) { void discard(path); return false; }
  let signedUrl = "";
  try {
    const { data, error } = await withAuthRecovery(() => storage.createSignedUrl(path, 3600), context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
    if (error || !data?.signedUrl) throw error || new Error("Signed URL is missing");
    signedUrl = data.signedUrl;
  } catch {
    void discard(path);
    return wallpaperMutationIsCurrent(context) && { error: "사진을 표시할 준비를 하지 못했어요. 다시 시도해 주세요." };
  }
  if (!wallpaperMutationIsCurrent(context)) { void discard(path); return false; }
  const { error: saveError, status } = await withAuthRecovery(() => context.supabase.from("household_wallpapers").upsert({
    household_id: context.householdId,
    surface,
    photo_path: path,
    position_x: crop.positionX,
    position_y: crop.positionY,
    zoom: crop.zoom,
    created_by: context.userId,
  }).select().single(), context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
  if (!wallpaperMutationIsCurrent(context)) return false;
  if (saveError) {
    // A lost reply can follow a committed write. Never delete that photo on an ambiguous failure.
    if (status >= 400 && status < 500) {
      void discard(path);
      return { error: "사진을 저장하지 못했어요. 가족 공간과 권한을 확인해 주세요." };
    }
    const check = await withAuthRecovery(() => context.supabase.from("household_wallpapers")
      .select("photo_path").eq("household_id", context.householdId).eq("surface", surface).maybeSingle(),
      context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
    if (!wallpaperMutationIsCurrent(context)) return false;
    if (check.error || check.data?.photo_path !== path) return { error: "사진 저장을 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요." };
  }
  state.wallpapers = { ...state.wallpapers, [surface]: { path, url: signedUrl, ...crop } };
  renderWallpapers();
  if (context.previous?.path && wallpaperPathIsOwned(context.previous.path, context.householdId, surface)) void discard(context.previous.path);
  if (surface === "growth") window.FAMILY_CARE_WIDGET?.recordsChanged();
  toast("가족 월페이퍼를 바꿨어요");
  return true;
}
async function saveWallpaperCrop(surface, crop) {
  const context = captureWallpaperContext(surface);
  if (!context?.previous?.path || !wallpaperPathIsOwned(context.previous.path, context.householdId, surface)) return false;
  const { error } = await withAuthRecovery(() => context.supabase.from("household_wallpapers")
    .update({ position_x: crop.positionX, position_y: crop.positionY, zoom: crop.zoom, created_by: context.userId })
    .eq("household_id", context.householdId)
    .eq("surface", surface)
    .eq("photo_path", context.previous.path)
    .select("household_id")
    .single(), context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
  if (error) {
    return wallpaperMutationIsCurrent(context) && { error: error.code === "PGRST116"
      ? "사진이 변경됐어요. 편집창을 닫고 새로고침해 주세요."
      : "사진 위치를 저장하지 못했어요. 다시 시도해 주세요." };
  }
  if (!wallpaperMutationIsCurrent(context)) return false;
  state.wallpapers = { ...state.wallpapers, [surface]: { ...context.previous, ...crop } };
  renderWallpapers();
  if (surface === "growth") window.FAMILY_CARE_WIDGET?.recordsChanged();
  toast("월페이퍼 위치를 저장했어요");
  return true;
}
function chooseWallpaperPhoto(surface) {
  if (!WALLPAPER_SURFACES.has(surface)) return;
  const input = $("#wallpaperPhotoInput");
  wallpaperPhotoSelectionGeneration += 1;
  input.dataset.surface = surface;
  input.dataset.wallpaperSelectionGeneration = String(wallpaperPhotoSelectionGeneration);
  input.click();
}
function openWallpaperEditor(surface, file) {
  if (!WALLPAPER_SURFACES.has(surface)) return;
  if (!wallpaperEditorController) return;
  const existing = state.wallpapers[surface];
  if (!file && !existing?.url) return chooseWallpaperPhoto(surface);
  wallpaperEditorController.open({ surface, ...(file ? { file } : existing) });
}
async function saveWallpaperDraft(draft) {
  if (!WALLPAPER_SURFACES.has(draft.surface)) return false;
  if (state.supabase && (!state.session || !state.household)) return { error: "로그인한 가족 공간을 확인해 주세요." };
  const crop = normalizeWallpaperCrop(draft);
  const existing = state.wallpapers[draft.surface];
  if (!state.supabase || !state.session || !state.household) {
    const url = draft.file ? await photoDataUrl(draft.file) : existing?.url;
    if (!url) return false;
    state.wallpapers[draft.surface] = { path: existing?.path || "", url, ...crop };
    if (!persistLocalWallpapers()) {
      state.wallpapers[draft.surface] = existing;
      return false;
    }
    renderWallpapers();
    toast("이 기기에 월페이퍼를 설정했어요");
    return true;
  }
  if (draft.file) return saveWallpaper(draft.surface, draft.file, crop);
  return saveWallpaperCrop(draft.surface, crop);
}
function initializeWallpaperEditor() {
  if (wallpaperEditorController || !window.FAMILY_WALLPAPER_EDITOR) return false;
  wallpaperEditorController = window.FAMILY_WALLPAPER_EDITOR.createController({
    dialog: $("#wallpaperEditorDialog"),
    preview: $("#wallpaperEditorPreview"),
    zoomInput: $("#wallpaperEditorZoom"),
    zoomOutput: $("#wallpaperEditorZoomValue"),
    onSave: saveWallpaperDraft,
    onChoosePhoto: chooseWallpaperPhoto,
  });
  return true;
}
function invalidateWallpaperPhotoSelection() {
  wallpaperPhotoSelectionGeneration += 1;
}
async function prepareWallpaperEditorPhoto(surface, file, generation) {
  const prepared = await prepareGrowthPhoto(file);
  if (generation !== wallpaperPhotoSelectionGeneration) return false;
  openWallpaperEditor(surface, prepared);
  return true;
}
async function removeWallpaper(surface) {
  if (state.householdRole === "member" || !WALLPAPER_SURFACES.has(surface) || !state.wallpapers[surface]) return;
  const previous = state.wallpapers[surface];
  if (!state.supabase || !state.session || !state.household) {
    state.wallpapers[surface] = null;
    if (!persistLocalWallpapers()) { state.wallpapers[surface] = previous; return; }
    renderWallpapers();
    return toast("월페이퍼를 삭제했어요");
  }
  const context = captureWallpaperContext(surface);
  if (!context) return false;
  const { error } = await withAuthRecovery(() => context.supabase.from("household_wallpapers").delete().eq("household_id", context.householdId).eq("surface", surface).eq("photo_path", context.previous.path).select("household_id").single(), context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
  if (error) {
    if (wallpaperMutationIsCurrent(context)) toast("월페이퍼를 삭제하지 못했어요");
    return false;
  }
  if (context.previous.path && wallpaperPathIsOwned(context.previous.path, context.householdId, surface)) await withAuthRecovery(() => context.supabase.storage.from(GROWTH_PHOTO_BUCKET).remove([context.previous.path]), context.supabase, context.userId, () => wallpaperMutationIsCurrent(context));
  if (!wallpaperMutationIsCurrent(context)) return false;
  state.wallpapers = { ...state.wallpapers, [surface]: null }; renderWallpapers();
  if (surface === "growth") window.FAMILY_CARE_WIDGET?.recordsChanged();
  toast("월페이퍼를 삭제했어요");
  return true;
}

function releaseTouchTabFocus(event) {
  if (!["touch", "pen"].includes(event.pointerType)) return;
  const button = event.currentTarget;
  requestAnimationFrame(() => button.blur());
}

function bindUi() {
  if (!DEMO_MODE) {
    document.addEventListener("visibilitychange", refreshCalendarEvents);
    document.addEventListener("visibilitychange", refreshGrowthWallpaper);
    window.addEventListener("pageshow", refreshGrowthWallpaper);
    document.addEventListener("click", (event) => {
      if (event.target.closest('[data-simple-view="growth"], .view-tab[data-view="growth"]')) queueMicrotask(refreshGrowthWallpaper);
      if (event.target.closest('.view-tab[data-view="calendar"], [data-calendar-mode="calendar"]')) void refreshCalendarEvents();
    });
    window.addEventListener("pageshow", refreshCalendarEvents);
    window.addEventListener("focus", refreshCalendarEvents);
    window.setInterval(refreshCalendarEvents, CALENDAR_REFRESH_INTERVAL_MS);
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest(".view-tab, [data-calendar-mode]")) finishEventDrag();
  }, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) finishEventDrag(); });
  window.addEventListener("pagehide", () => finishEventDrag());
  $("#prevMonth").addEventListener("click", () => slideMonth(-1));
  $("#nextMonth").addEventListener("click", () => slideMonth(1));
  $("#calendarViewControls").addEventListener("click", (event) => {
    const button = event.target.closest("[data-calendar-layout]"); if (!button) return;
    state.calendarLayout = button.dataset.calendarLayout; renderCalendar();
  });
  $("#calendarMemberFilter").addEventListener("change", (event) => {
    state.calendarMember = event.target.value; renderCalendar(); renderAgenda(); renderUpcomingEvents();
  });
  $("#todayButton").addEventListener("click", () => { state.viewDate = startOfMonth(new Date()); state.selectedDate = dateKey(new Date()); render(); });
  $("#addEventButton").addEventListener("click", () => state.activeView === "calendar" ? openEventDialog() : openGrowthDialog());
  document.querySelectorAll(".view-tab").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
    button.addEventListener("pointerup", releaseTouchTabFocus);
  });
  $("#accountButton").addEventListener("click", openAccountDialog);
  $("#desktopLogoutButton").addEventListener("click", (event) => DEMO_MODE ? exitDemoMode() : signOutCurrentUser(event.currentTarget));
  $("#googleSignIn").addEventListener("click", signInWithGoogle);
  $("#gateLoginForm").addEventListener("submit", sendMagicLink);
  $("#demoLoginButton").addEventListener("click", enterDemoMode);
  $("#exitDemoModeButton").addEventListener("click", exitDemoMode);
  $("#bulkAddButton").addEventListener("click", openBulkEventDialog);
  $("#bulkEventForm").addEventListener("submit", saveBulkEvents);
  $("#bulkEventText").addEventListener("input", renderBulkEventPreview);
  $("#bulkDefaultDate").addEventListener("change", renderBulkEventPreview);
  $("#bulkDefaultMember").addEventListener("change", renderBulkEventPreview);
  $("#eventForm").addEventListener("submit", saveEvent);
  $("#eventDialog").addEventListener("close", refreshAfterEventConflict);
  $("#deleteEventButton").addEventListener("click", deleteEvent);
  $("#eventAllDay").addEventListener("change", syncAllDayControl);
  $("#eventDate").addEventListener("change", syncRangeDates);
  $("#eventEndDate").addEventListener("change", syncRangeDates);
  $("#eventMemberSelector").addEventListener("click", handleMemberControlClick);
  $("#memberForm").addEventListener("submit", saveFamilyMember);
  $("#memberColorPalette").addEventListener("click", selectMemberColor);
  document.querySelectorAll("[data-date-shortcut]").forEach((button) => button.addEventListener("click", () => applyDateShortcut(button.dataset.dateShortcut)));
  $("#growthForm").addEventListener("submit", saveGrowthEntry);
  $("#growthCategory").addEventListener("change", syncGrowthFields);
  $("#growthPhotos").addEventListener("change", addGrowthPhotos);
  $("#wallpaperPhotoInput").addEventListener("change", async (event) => {
    const surface = event.currentTarget.dataset.surface; const [file] = event.currentTarget.files;
    const generation = Number(event.currentTarget.dataset.wallpaperSelectionGeneration);
    event.currentTarget.value = ""; delete event.currentTarget.dataset.surface; delete event.currentTarget.dataset.wallpaperSelectionGeneration;
    if (!file || !WALLPAPER_SURFACES.has(surface)) return;
    if (!ALLOWED_GROWTH_PHOTO_TYPES.has(file.type)) return toast("JPG, PNG, WebP 또는 HEIC 사진만 올릴 수 있어요");
    if (file.size > MAX_PHOTO_BYTES) return toast("사진은 10MB 이하만 올릴 수 있어요");
    await prepareWallpaperEditorPhoto(surface, file, generation);
  });
  $("#wallpaperEditorDialog").addEventListener("close", invalidateWallpaperPhotoSelection);
  window.addEventListener("family:auth-user-changed", () => {
    invalidateWallpaperPhotoSelection();
    $("#wallpaperEditorDialog").close();
  });
  document.addEventListener("click", (event) => {
    const change = event.target.closest("[data-wallpaper-change]");
    if (change) return openWallpaperEditor(change.dataset.wallpaperChange);
    const remove = event.target.closest("[data-wallpaper-remove]");
    if (remove) void removeWallpaper(remove.dataset.wallpaperRemove);
  });
  $("#growthPhotoPreview").addEventListener("click", removeGrowthPhoto);
  document.querySelectorAll("[data-growth-quick]").forEach((button) => button.addEventListener("click", () => openGrowthQuick(button.dataset.growthQuick)));
  $("#addBabyButton").addEventListener("click", () => openBabyDialog());
  $("#openBabyArchiveButton").addEventListener("click", openBabyArchive);
  $("#babyArchiveList").addEventListener("click", restoreBabyFromEvent);
  $("#babyEmptyState").addEventListener("click", (event) => { if (event.target.closest("[data-open-baby]")) openBabyDialog(); });
  $("#editBabyButton").addEventListener("click", () => openBabyDialog(activeBaby()));
  $("#babyForm").addEventListener("submit", saveBaby);
  $("#archiveBabyButton").addEventListener("click", archiveBabyProfile);
  $("#babySelector").addEventListener("click", selectBabyFromEvent);
  $("#growthFilterBar").addEventListener("click", changeGrowthFilter);
  $("#growthRecordFilters").addEventListener("change", (event) => {
    state.growthCategory = $("#growthCategoryFilter").value;
    state.growthFrom = $("#growthFrom").value; state.growthTo = $("#growthTo").value;
    if (event.target.type === "date" && state.growthFilter === "today") state.growthFilter = "all";
    renderGrowthFilters(); renderGrowthList();
  });
  $("#growthResetFilters").addEventListener("click", () => {
    state.growthFilter = "all"; state.growthCategory = ""; state.growthFrom = ""; state.growthTo = ""; renderGrowthFilters(); renderGrowthList();
  });
  $("#growthSummaryPeriod").addEventListener("click", changeGrowthSummaryPeriod);
  $("#careTimerStarts").addEventListener("click", startCareTimerFromEvent);
  $("#careTimerStop").addEventListener("click", stopCareTimer);
  $("#careTimerSwitchSide").addEventListener("click", switchCareTimerSide);
  $("#careTimerCancel").addEventListener("click", cancelCareTimer);
  $("#carePatternTabs").addEventListener("click", changeCarePatternView);
  $("#carePatternCategories").addEventListener("click", toggleCarePatternCategory);
  $("#carePatternDateNav").addEventListener("click", changeCarePatternDate);
  $("#quickPresetGrid").addEventListener("click", saveGrowthPresetFromEvent);
  $("#quickDetailButton").addEventListener("click", () => {
    if (quickGrowthSaveInProgress || $("#quickDetailButton").hidden) return;
    const draft = activeQuickPresets[0];
    $("#quickLogDialog").close();
    openGrowthDialog(null, activeQuickCategory, draft?.kind || "", draft?.kind ? draft : null);
  });
  $("#growthView").addEventListener("click", (event) => {
    const group = event.target.closest("[data-medication-group-id]");
    if (group) openGrowthMedicationGroup(group.dataset.medicationGroupId);
  });
  $("#openPhotoAlbumButton").addEventListener("click", openPhotoAlbum);
  $("#photoAlbumBackButton").addEventListener("click", closePhotoAlbum);
  $("#photoShareButton").addEventListener("click", shareRecentPhoto);
  $("#photoViewerDialog").addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $("#calendarGrid").addEventListener("pointerdown", beginCalendarSwipe);
  $("#calendarGrid").addEventListener("pointerup", finishCalendarSwipe);
  $("#calendarGrid").addEventListener("pointercancel", cancelCalendarSwipe);
  document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => $(`#${button.dataset.close}`).close()));
}

function changeMonth(delta) {
  const selectedDay = parseDate(state.selectedDate).getDate();
  state.viewDate = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() + delta, 1);
  const lastDay = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() + 1, 0).getDate();
  state.selectedDate = dateKey(new Date(state.viewDate.getFullYear(), state.viewDate.getMonth(), Math.min(selectedDay, lastDay)));
  renderCalendar();
  renderAgenda();
}
async function slideMonth(delta) {
  if (monthSwipeAnimating) return;
  monthSwipeAnimating = true;
  lastCalendarTap = { date: null, at: 0 };
  const grid = $("#calendarGrid");
  const distance = Math.min(Math.max(grid.clientWidth * .24, 56), 130);
  let monthChanged = false;
  try {
    if (typeof grid.animate === "function") {
      const outgoing = grid.animate(
        [{ transform: "translateX(0)", opacity: 1 }, { transform: `translateX(${-delta * distance}px)`, opacity: .12 }],
        { duration: 140, easing: "ease-in", fill: "forwards" },
      );
      await outgoing.finished;
      outgoing.cancel();
    }
    changeMonth(delta);
    monthChanged = true;
    if (typeof grid.animate === "function") {
      const incoming = grid.animate(
        [{ transform: `translateX(${delta * distance}px)`, opacity: .12 }, { transform: "translateX(0)", opacity: 1 }],
        { duration: 190, easing: "cubic-bezier(.22,.75,.25,1)", fill: "forwards" },
      );
      await incoming.finished;
      incoming.cancel();
    }
  } catch { if (!monthChanged) changeMonth(delta); }
  finally { monthSwipeAnimating = false; }
}
function beginCalendarSwipe(event) {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  calendarSwipeState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, at: Date.now() };
  event.currentTarget.setPointerCapture?.(event.pointerId);
}
function finishCalendarSwipe(event) {
  if (!calendarSwipeState || event.pointerId !== calendarSwipeState.pointerId) return;
  const dx = event.clientX - calendarSwipeState.x;
  const dy = event.clientY - calendarSwipeState.y;
  const elapsed = Date.now() - calendarSwipeState.at;
  calendarSwipeState = null;
  if (elapsed > 1200 || Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
  suppressCalendarClickUntil = Date.now() + 450;
  slideMonth(dx < 0 ? 1 : -1);
}
function cancelCalendarSwipe() { calendarSwipeState = null; }
function render() { renderHeader(); renderMemberControls(); renderCalendar(); renderAgenda(); renderUpcomingEvents(); renderWallpapers(); switchView(state.activeView); updateSyncBadge(); }
function renderMemberControls() {
  const selector = $("#eventMemberSelector");
  const selected = $("#eventMember").value || state.familyMembers[0]?.name || "가족";
  selector.innerHTML = state.familyMembers.map((member) => `<button class="${member.name === selected ? "selected" : ""}" style="${memberStyle(member.name)}" type="button" data-member="${escapeHtml(member.name)}"><i></i>${escapeHtml(member.name)}</button>`).join("") + `<button class="member-selector-add" type="button" data-add-member><i>＋</i>구성원 추가</button>`;
}
function handleMemberControlClick(event) {
  const addButton = event.target.closest("[data-add-member]");
  if (addButton) return openMemberDialog();
  const button = event.target.closest("[data-member]");
  if (!button) return;
  selectEventMember(button.dataset.member);
}
function renderHeader() {
  const today = new Date();
  $("#todayLabel").textContent = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long" }).format(today);
  const todayEvents = state.events.filter((event) => eventOccursOn(event, dateKey(today)));
  $("#todaySummary").textContent = todayEvents.length ? `오늘은 ${todayEvents.length}개의 약속이 있어요` : "오늘도 우리답게";
}
function updateSyncBadge() { $("#syncDot").classList.toggle("online", Boolean(state.supabase && state.session && state.household)); }
function updateDesktopLogoutVisibility() {
  const button = $("#desktopLogoutButton");
  if (!button) return;
  button.hidden = !(DEMO_MODE || (state.supabase && state.session));
  button.textContent = DEMO_MODE ? "테스트 종료" : "로그아웃";
}
function updateAuthGate() {
  const loginRequired = Boolean(state.authReady && state.supabase && !state.session);
  $("#authGate").hidden = !loginRequired;
  const shell = $("#appShell");
  shell.toggleAttribute("inert", loginRequired || shell.ariaBusy === "true");
  document.body.classList.toggle("auth-required", loginRequired);
  updateDesktopLogoutVisibility();
}

function enterDemoMode() {
  window.FAMILY_DEMO?.enter();
}

function exitDemoMode() {
  window.FAMILY_DEMO?.exit();
}

function resetDemoMode() {
  window.FAMILY_DEMO?.reset();
}
function switchView(view) {
  const nextView = view === "growth" ? "growth" : "calendar";
  if (nextView !== state.activeView) finishEventDrag();
  if (nextView !== "growth" && $("#growthView").classList.contains("album-open")) closePhotoAlbum(false);
  state.activeView = nextView;
  try { localStorage.setItem(ACTIVE_VIEW_KEY, nextView); } catch { /* 저장이 막힌 브라우저에서는 현재 화면만 유지 */ }
  $("#calendarView").hidden = nextView !== "calendar";
  $("#growthView").hidden = nextView !== "growth";
  document.querySelectorAll(".view-tab").forEach((button) => {
    const active = button.dataset.view === nextView;
    button.classList.toggle("active", active);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(active));
  });
  const addButton = $("#addEventButton");
  addButton.hidden = false;
  addButton.innerHTML = nextView === "calendar" ? "<span>＋</span> 일정 추가" : "<span>＋</span> 성장 기록";
  addButton.setAttribute("aria-label", nextView === "calendar" ? "새 일정 추가" : "새 성장 기록");
  if (nextView === "growth") renderGrowth();
}

function publicHolidayEvent(key) {
  const title = KOREAN_PUBLIC_HOLIDAYS[key];
  if (!title) return null;
  const member = key.startsWith("2028-") ? "공휴일(예정)" : "공휴일";
  return { id: `public-holiday-${key}`, title, date: key, endDate: key, time: "", member, isPublicHoliday: true };
}

function calendarEventsInRange(first, last) {
  const holidays = Object.keys(KOREAN_PUBLIC_HOLIDAYS).filter(key => key >= first && key <= last).map(publicHolidayEvent);
  const events = state.events.filter(event => (!state.calendarMember || event.member === state.calendarMember)
    && event.date <= last && (event.endDate || event.date) >= first);
  return holidays.concat(events);
}

function calendarWeekSegments(gridStart) {
  const gridEnd = new Date(gridStart);
  gridEnd.setDate(gridStart.getDate() + 41);
  const first = dateKey(gridStart), last = dateKey(gridEnd);
  const events = calendarEventsInRange(first, last);
  return Array.from({ length: 6 }, (_, weekIndex) => {
    const weekStart = new Date(gridStart); weekStart.setDate(gridStart.getDate() + weekIndex * 7);
    const weekEnd = new Date(weekStart); weekEnd.setDate(weekStart.getDate() + 6);
    const weekStartKey = dateKey(weekStart); const weekEndKey = dateKey(weekEnd);
    const segments = events
      .filter((event) => event.date <= weekEndKey && (event.endDate || event.date) >= weekStartKey)
      .map((event) => {
        const startKey = event.date < weekStartKey ? weekStartKey : event.date;
        const endKey = (event.endDate || event.date) > weekEndKey ? weekEndKey : (event.endDate || event.date);
        return {
          event, startColumn: parseDate(startKey).getDay() + 1, endColumn: parseDate(endKey).getDay() + 2,
          continuesBefore: event.date < weekStartKey, continuesAfter: (event.endDate || event.date) > weekEndKey, lane: 0,
        };
      })
      .sort((a, b) => a.startColumn - b.startColumn || b.endColumn - a.endColumn || a.event.date.localeCompare(b.event.date) || (a.event.time || "").localeCompare(b.event.time || "") || a.event.title.localeCompare(b.event.title));
    const occupiedUntil = [];
    segments.forEach((segment) => {
      let lane = occupiedUntil.findIndex((column) => column < segment.startColumn);
      if (lane < 0) lane = occupiedUntil.length;
      segment.lane = lane; occupiedUntil[lane] = segment.endColumn - 1;
    });
    return segments;
  });
}

function calendarMonthEvents() {
  const first = dateKey(new Date(state.viewDate.getFullYear(), state.viewDate.getMonth(), 1));
  const last = dateKey(new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() + 1, 0));
  const order = event => event.isPublicHoliday ? "" : event.time || "99:99";
  return calendarEventsInRange(first, last).sort((a, b) => a.date.localeCompare(b.date) || order(a).localeCompare(order(b)));
}

function calendarCount(events, holidays) {
  return holidays ? `일정 ${events}개 · 공휴일 ${holidays}일` : `${events}개 일정`;
}

function renderCalendarMonthList() {
  const events = calendarMonthEvents();
  const holidays = events.filter(event => event.isPublicHoliday).length;
  $("#calendarMonthCount").textContent = calendarCount(events.length - holidays, holidays);
  const list = $("#calendarMonthList");
  list.innerHTML = events.length ? events.map((event) => {
    const day = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", weekday: "short" }).format(parseDate(event.date));
    const date = `<i class="bar" aria-hidden="true"></i><time datetime="${escapeHtml(event.date)}">${escapeHtml(day)}<small>${escapeHtml(event.time || "종일")}</small></time>`;
    if (event.isPublicHoliday) return `<article class="upcoming-event-item" style="${PUBLIC_HOLIDAY_STYLE}">${date}<span><strong>${escapeHtml(event.title)}</strong><small>대한민국 ${escapeHtml(event.member)}</small></span></article>`;
    return `<button class="upcoming-event-item" type="button" data-id="${escapeHtml(event.id)}" style="${memberStyle(event.member)}">${date}<span><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(event.member)}${formatEventRange(event) ? ` · ${escapeHtml(formatEventRange(event))}` : ""}</small></span><b aria-hidden="true">수정</b></button>`;
  }).join("") : '<div class="empty-state"><strong>이 달에 표시할 일정이 없어요</strong><span>구성원을 바꾸거나 새 일정을 추가해 보세요.</span></div>';
  list.querySelectorAll("[data-id]").forEach((button) => button.addEventListener("click", () => openEventDialog(state.events.find((event) => event.id === button.dataset.id))));
}

function renderCalendar() {
  if (state.calendarWidgetLoaded) globalThis.FAMILY_CALENDAR_WIDGET?.refresh();
  const year = state.viewDate.getFullYear(); const month = state.viewDate.getMonth();
  $("#monthLabel").textContent = `${year}년 ${month + 1}월`;
  const members = [...new Set([...state.familyMembers.map((member) => member.name), ...state.events.map((event) => event.member)].filter(Boolean))];
  if (!members.includes(state.calendarMember)) state.calendarMember = "";
  $("#calendarMemberFilter").innerHTML = '<option value="">전체 구성원</option>' + members.map((member) => `<option value="${escapeHtml(member)}">${escapeHtml(member)}</option>`).join("");
  $("#calendarMemberFilter").value = state.calendarMember;
  const listOpen = state.calendarLayout === "list";
  $("#calendarMonthView").hidden = listOpen; $("#calendarMonthListView").hidden = !listOpen;
  $("#calendarViewControls").querySelectorAll("[data-calendar-layout]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.calendarLayout === state.calendarLayout)));
  const grid = $("#calendarGrid"); grid.innerHTML = "";
  if (listOpen) {
    renderCalendarMonthList();
    return;
  }
  $("#calendarMonthList").replaceChildren();
  $("#calendarMonthCount").textContent = "";
  const first = new Date(year, month, 1); const start = new Date(year, month, 1 - first.getDay());
  const weekSegments = calendarWeekSegments(start);
  // Size each week to its actual lanes. Keep the complete six-week grid for date navigation.
  const monthWeeks = Math.ceil((first.getDay() + new Date(year, month + 1, 0).getDate()) / 7);
  const weekHeights = weekSegments.map(segments => {
    const lanes = segments.reduce((count, segment) => Math.max(count, segment.lane + 1), 1);
    return 32 + 18 * Math.min(lanes, MAX_CALENDAR_EVENT_LANES + 1);
  });
  const eventCounts = Array(42).fill(0);
  const overflowCounts = Array(42).fill(0);
  weekSegments.forEach((segments, weekIndex) => segments.forEach((segment) => {
    for (let column = segment.startColumn; column < segment.endColumn; column++) {
      const offset = weekIndex * 7 + column - 1;
      if (!segment.event.isPublicHoliday) eventCounts[offset]++;
      if (segment.lane >= MAX_CALENDAR_EVENT_LANES) overflowCounts[offset]++;
    }
  }));
  const today = dateKey(new Date());
  for (let i = 0; i < 42; i++) {
    const day = new Date(start); day.setDate(start.getDate() + i); const key = dateKey(day);
    const holiday = publicHolidayEvent(key);
    const button = document.createElement("button"); button.className = "calendar-day";
    button.style.gridColumn = String((i % 7) + 1); button.style.gridRow = String(Math.floor(i / 7) + 1);
    if (day.getMonth() !== month) button.classList.add("outside");
    if (key === state.selectedDate) button.classList.add("selected");
    if (key === today) button.classList.add("today");
    if (holiday) button.classList.add("public-holiday-day");
    button.dataset.date = key;
    const week = Math.floor(i / 7);
    if (week >= monthWeeks) button.dataset.unusedWeek = "";
    button.style.height = weekHeights[week] + "px";
    button.setAttribute("aria-label", `${day.getMonth() + 1}월 ${day.getDate()}일${holiday ? `, ${holiday.title}` : ""}, 일정 ${eventCounts[i]}개. 한 번 누르면 일정 확인, 두 번 누르면 새 일정`);
    button.innerHTML = `<span class="day-number">${day.getDate()}</span>`;
    button.addEventListener("click", () => {
      if (Date.now() < suppressCalendarClickUntil) return;
      const now = Date.now();
      const isDoubleTap = lastCalendarTap.date === key && now - lastCalendarTap.at <= DOUBLE_TAP_WINDOW_MS;
      lastCalendarTap = isDoubleTap ? { date: null, at: 0 } : { date: key, at: now };
      state.selectedDate = key;
      if (day.getMonth() !== month) state.viewDate = startOfMonth(day);
      renderCalendar(); renderAgenda();
      if (isDoubleTap) openEventDialog();
    });
    grid.appendChild(button);
  }
  overflowCounts.forEach((count, offset) => {
    if (!count) return;
    const badge = document.createElement("span"); badge.className = "calendar-overflow-badge";
    badge.style.cssText = `grid-column:${(offset % 7) + 1};grid-row:${Math.floor(offset / 7) + 1};--event-top:${34 + MAX_CALENDAR_EVENT_LANES * 18}px`;
    if (offset >= monthWeeks * 7) badge.dataset.unusedWeek = "";
    badge.textContent = `+${count}`; grid.appendChild(badge);
  });
  weekSegments.forEach((segments, weekIndex) => segments.filter((segment) => segment.lane < MAX_CALENDAR_EVENT_LANES).forEach((segment) => {
    const bar = document.createElement(segment.event.isPublicHoliday ? "span" : "button");
    const isRange = (segment.event.endDate || segment.event.date) > segment.event.date;
    if (!segment.event.isPublicHoliday) bar.type = "button";
    bar.className = `calendar-event-bar${segment.event.isPublicHoliday ? " public-holiday-event" : ""}${isRange ? " range-event" : ""}${segment.continuesBefore ? " continues-before" : ""}${segment.continuesAfter ? " continues-after" : ""}`;
    bar.style.cssText = `grid-column:${segment.startColumn}/${segment.endColumn};grid-row:${weekIndex + 1};--event-top:${34 + segment.lane * 18}px;${segment.event.isPublicHoliday ? PUBLIC_HOLIDAY_STYLE : memberStyle(segment.event.member)}`;
    bar.dataset.eventId = segment.event.id;
    if (weekIndex >= monthWeeks) bar.dataset.unusedWeek = "";
    bar.setAttribute("aria-label", `${segment.event.title}, ${formatEventRange(segment.event) || segment.event.date}`);
    const timePrefix = !isRange && segment.event.time ? `${segment.event.time} ` : "";
    const label = segment.event.isPublicHoliday
      ? segment.event.title.replace(/^.*대체공휴일$/, "대체휴일").replace("설날 연휴", "설 연휴")
      : timePrefix + segment.event.title;
    bar.innerHTML = `<span>${escapeHtml(label)}</span>`;
    if (!segment.event.isPublicHoliday) bar.addEventListener("click", (event) => {
      event.stopPropagation();
      if (Date.now() < suppressCalendarClickUntil) return;
      lastCalendarTap = { date: null, at: 0 };
      openEventDialog(segment.event);
    });
    grid.appendChild(bar);
  }));
}

function renderAgenda() {
  const date = parseDate(state.selectedDate); const events = state.events.filter((event) => (!state.calendarMember || event.member === state.calendarMember) && eventOccursOn(event, state.selectedDate)).sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  const holiday = publicHolidayEvent(state.selectedDate);
  $("#agendaTitle").textContent = state.selectedDate === dateKey(new Date()) ? "오늘 일정" : new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" }).format(date);
  $("#agendaCount").textContent = calendarCount(events.length, holiday ? 1 : 0);
  const list = $("#agendaList");
  if (!events.length && !holiday) { list.innerHTML = `<div class="empty-state"><strong>아직 일정이 없어요</strong><span>같은 날짜를 두 번 탭하면 새 일정을 추가할 수 있어요.</span></div>`; return; }
  const holidayHtml = holiday ? `<article class="agenda-item holiday-agenda-item"><i class="bar"></i><div class="agenda-main"><span><strong>${escapeHtml(holiday.title)}</strong><small><i class="member-dot"></i>대한민국 ${escapeHtml(holiday.member)}</small></span><span class="event-when"><small>종일</small></span></div></article>` : "";
  list.innerHTML = holidayHtml + events.map((event) => `<article class="agenda-item" style="${memberStyle(event.member)}" data-id="${event.id}"><i class="bar"></i><button class="agenda-main" type="button"><span><strong>${escapeHtml(event.title)}</strong><small><i class="member-dot"></i>${escapeHtml(event.member)}${event.note ? ` · ${escapeHtml(event.note)}` : ""}</small></span><span class="event-when">${formatEventRange(event) ? `<b>${escapeHtml(formatEventRange(event))}</b>` : ""}<small>${event.time || "종일"}</small></span></button><button class="edit-event-button" type="button" aria-label="${escapeHtml(event.title)} 수정">편집</button><button class="drag-handle" type="button" aria-label="${escapeHtml(event.title)} 날짜 이동" title="날짜로 끌어 이동"><span aria-hidden="true">⠿</span></button></article>`).join("");
  list.querySelectorAll(".agenda-item[data-id]").forEach((item) => {
    const event = state.events.find((entry) => entry.id === item.dataset.id);
    item.querySelector(".agenda-main").addEventListener("click", () => openEventDialog(event));
    item.querySelector(".edit-event-button").addEventListener("click", () => openEventDialog(event));
    bindDragHandle(item.querySelector(".drag-handle"), event);
  });
}

function upcomingEvents(events, todayKey, limit = 20) {
  const validDateKey = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };
  const normalized = events.filter((event) => {
    const endDate = event.endDate || event.date;
    const syntheticHoliday = event.isPublicHoliday || String(event.id || "").startsWith("public-holiday-");
    return !syntheticHoliday
      && validDateKey(event.date)
      && validDateKey(endDate)
      && endDate >= event.date
      && endDate >= todayKey;
  });
  return normalized.sort((left, right) => {
    const leftEnd = left.endDate || left.date;
    const rightEnd = right.endDate || right.date;
    const leftSortDate = left.date < todayKey && leftEnd >= todayKey ? todayKey : left.date;
    const rightSortDate = right.date < todayKey && rightEnd >= todayKey ? todayKey : right.date;
    const leftOngoing = left.date < todayKey && leftEnd >= todayKey;
    const rightOngoing = right.date < todayKey && rightEnd >= todayKey;
    return leftSortDate.localeCompare(rightSortDate)
      || Number(rightOngoing) - Number(leftOngoing)
      || left.date.localeCompare(right.date)
      || (left.time || "99:99").localeCompare(right.time || "99:99")
      || String(left.title || "").localeCompare(String(right.title || ""), "ko")
      || String(left.id || "").localeCompare(String(right.id || ""));
  }).slice(0, Math.max(0, limit));
}

function renderUpcomingEvents() {
  const todayKey = dateKey(new Date());
  const events = upcomingEvents(state.events.filter((event) => !state.calendarMember || event.member === state.calendarMember), todayKey, 20);
  const list = $("#upcomingEventsList");
  $("#upcomingEventsCount").textContent = `${events.length}개 일정`;
  if (!events.length) {
    list.innerHTML = '<div class="empty-state"><strong>다가오는 일정이 없어요</strong><span>새 일정을 추가하면 가까운 순서로 표시돼요.</span></div>';
    return;
  }
  list.innerHTML = events.map((event) => {
    const day = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", weekday: "short" }).format(parseDate(event.date));
    const range = formatEventRange(event);
    const when = event.time || "종일";
    const title = String(event.title || "일정");
    const member = String(event.member || "가족");
    return `<button class="upcoming-event-item" type="button" data-id="${escapeHtml(String(event.id || ""))}" style="${memberStyle(event.member)}" aria-label="${escapeHtml(`${day} ${title} ${when} 일정 수정`)}"><i class="bar" aria-hidden="true"></i><time datetime="${escapeHtml(event.date)}">${escapeHtml(day)}<small>${escapeHtml(when)}</small></time><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(member)}${range ? ` · ${escapeHtml(range)}` : ""}</small></span><b aria-hidden="true">수정</b></button>`;
  }).join("");
  list.querySelectorAll(".upcoming-event-item").forEach((button) => {
    const event = state.events.find((entry) => String(entry.id || "") === button.dataset.id);
    button.addEventListener("click", () => openEventDialog(event));
  });
}

function openBulkEventDialog() {
  $("#bulkDefaultDate").value = state.selectedDate;
  $("#bulkDefaultMember").innerHTML = state.familyMembers.map((member) => `<option value="${escapeHtml(member.name)}"${member.name === state.quickMember ? " selected" : ""}>${escapeHtml(member.name)}</option>`).join("");
  $("#bulkEventText").value = "";
  renderBulkEventPreview();
  $("#bulkEventDialog").showModal();
  setTimeout(() => $("#bulkEventText").focus(), 100);
}

function checkedDateKey(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return dateKey(date);
}

function parseBulkEvents() {
  const defaultDate = $("#bulkDefaultDate").value || state.selectedDate;
  const defaultMember = $("#bulkDefaultMember").value || state.quickMember;
  const baseYear = parseDate(defaultDate).getFullYear();
  const lines = $("#bulkEventText").value.split(/\r?\n/).map((text, index) => ({ text: text.trim(), line: index + 1 })).filter((line) => line.text);
  const items = []; const errors = [];
  if (lines.length > 50) errors.push({ line: 0, message: "한 번에 최대 50개까지 추가할 수 있어요" });
  lines.slice(0, 50).forEach(({ text, line }) => {
    let rest = text; let startDate = defaultDate; let endDate = defaultDate;
    const full = rest.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s*~\s*(?:(\d{4})-)?(\d{1,2})-(\d{1,2}))?(?:\s+|$)/);
    const short = full ? null : rest.match(/^(\d{1,2})[/.](\d{1,2})(?:\s*~\s*(?:(\d{1,2})[/.])?(\d{1,2}))?(?:\s+|$)/);
    if (full) {
      startDate = checkedDateKey(Number(full[1]), Number(full[2]), Number(full[3]));
      const endYear = Number(full[4] || full[1]);
      endDate = full[5] ? checkedDateKey(endYear, Number(full[5]), Number(full[6])) : startDate;
      rest = rest.slice(full[0].length).trim();
    } else if (short) {
      const startMonth = Number(short[1]); const startDay = Number(short[2]);
      startDate = checkedDateKey(baseYear, startMonth, startDay);
      if (short[4]) {
        const endMonth = Number(short[3] || startMonth); const endDay = Number(short[4]);
        const endYear = endMonth < startMonth ? baseYear + 1 : baseYear;
        endDate = checkedDateKey(endYear, endMonth, endDay);
      } else endDate = startDate;
      rest = rest.slice(short[0].length).trim();
    }
    if (!startDate || !endDate || endDate < startDate) return errors.push({ line, message: "날짜를 확인해 주세요" });
    let time = "";
    const timeMatch = rest.match(/^([01]?\d|2[0-3]):([0-5]\d)(?:\s+|$)/);
    if (timeMatch) { time = `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}`; rest = rest.slice(timeMatch[0].length).trim(); }
    const parts = rest.split("|");
    let member = defaultMember;
    if (parts.length > 1) member = parts.pop().trim();
    const title = parts.join("|").trim();
    if (!title) return errors.push({ line, message: "일정 이름이 비어 있어요" });
    if (title.length > 60) return errors.push({ line, message: "일정 이름은 60자까지 가능해요" });
    if (!state.familyMembers.some((item) => item.name === member)) return errors.push({ line, message: `등록되지 않은 구성원: ${member}` });
    items.push({ id: uid(), title, date: startDate, endDate, time, member, note: "" });
  });
  return { items, errors, lineCount: lines.length };
}

function renderBulkEventPreview() {
  const root = $("#bulkEventPreview");
  const { items, errors, lineCount } = parseBulkEvents();
  const submit = $("#bulkEventSubmit");
  submit.textContent = items.length ? `${items.length}개 일정 추가` : "일정 추가";
  submit.disabled = !items.length || Boolean(errors.length);
  if (!lineCount) { root.innerHTML = `<p class="bulk-preview-empty">입력하면 저장될 일정이 여기에 표시돼요.</p>`; return; }
  const errorHtml = errors.length ? `<div class="bulk-errors">${errors.slice(0, 5).map((error) => `<p>${error.line ? `${error.line}번째 줄 · ` : ""}${escapeHtml(error.message)}</p>`).join("")}</div>` : "";
  const itemHtml = items.length ? `<div class="bulk-preview-list">${items.slice(0, 5).map((item) => `<article style="${memberStyle(item.member)}"><i></i><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(formatEventRange(item) || new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(parseDate(item.date)))} · ${escapeHtml(item.member)}${item.time ? ` · ${item.time}` : ""}</small></span></article>`).join("")}${items.length > 5 ? `<p>외 ${items.length - 5}개</p>` : ""}</div>` : "";
  root.innerHTML = errorHtml + itemHtml;
}

async function saveBulkEvents(event) {
  event.preventDefault();
  if (bulkEventSaveInProgress) return;
  if (state.supabase && !state.household) return toast("먼저 가족 공간을 만들어주세요");
  const { items, errors } = parseBulkEvents();
  if (errors.length || !items.length) return renderBulkEventPreview();
  const submit = $("#bulkEventSubmit"); submit.disabled = true; submit.textContent = "저장 중…";
  bulkEventSaveInProgress = true;
  let savedItems = items;
  try {
    if (state.supabase && state.session) {
      const { data, error } = await withAuthRecovery(() => state.supabase.from("events").insert(items.map(toRemote)).select(EVENT_COLUMNS));
      if (error) { submit.disabled = false; renderBulkEventPreview(); return toast("일정을 한꺼번에 저장하지 못했어요"); }
      const rowsById = new Map(data.map(row => [row.id, row]));
      savedItems = items.map(item => fromRemote(rowsById.get(item.id)));
    }
    state.events.push(...savedItems); persistLocal();
    state.selectedDate = items[0].date; state.viewDate = startOfMonth(parseDate(items[0].date));
    $("#bulkEventDialog").close(); render();
    toast(`${items.length}개 일정을 추가했어요`);
  } finally {
    bulkEventSaveInProgress = false;
  }
}

function openMemberDialog() {
  $("#memberForm").reset();
  $("#memberColor").value = MEMBER_COLORS[state.familyMembers.length % MEMBER_COLORS.length];
  renderMemberPalette();
  $("#memberDialog").showModal();
  setTimeout(() => $("#memberName").focus(), 100);
}
function renderMemberPalette() {
  const selected = validColor($("#memberColor").value);
  $("#memberColorPalette").innerHTML = MEMBER_COLORS.map((color) => `<button type="button" class="color-choice${color === selected ? " selected" : ""}" style="--choice-color:${color}" data-color="${color}" aria-label="${color} 색상"><i></i></button>`).join("");
}
function selectMemberColor(event) {
  const button = event.target.closest("[data-color]");
  if (!button) return;
  $("#memberColor").value = validColor(button.dataset.color);
  renderMemberPalette();
}
async function saveFamilyMember(event) {
  event.preventDefault();
  const name = $("#memberName").value.trim();
  const color = validColor($("#memberColor").value);
  if (!name) return;
  if (state.familyMembers.some((member) => member.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return toast("이미 등록된 이름이에요");
  const member = { id: uid(), name, color };
  if (state.supabase && state.session) {
    if (!state.household) return toast("먼저 가족 공간을 만들어주세요");
    const { data, error } = await withAuthRecovery(() => state.supabase.from("calendar_members").insert({ id: member.id, household_id: state.household.id, name, color, sort_order: state.familyMembers.length, created_by: state.session.user.id }).select().single());
    if (error) return toast(error.message?.includes("calendar_members") ? "Supabase 가족 구성원 업데이트가 필요해요" : "가족 구성원을 추가하지 못했어요");
    member.id = data.id;
  }
  state.familyMembers.push(member);
  if (!state.supabase) localStorage.setItem(MEMBER_STORAGE_KEY, JSON.stringify(state.familyMembers));
  state.quickMember = member.name;
  $("#eventMember").value = member.name;
  renderMemberControls(); renderCalendar(); renderAgenda();
  $("#memberDialog").close();
  toast(`${name} 구성원을 추가했어요`);
}

function bindDragHandle(handle, event) {
  handle.addEventListener("pointerdown", (pointerEvent) => {
    if (pointerEvent.button !== undefined && pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    beginEventDrag(pointerEvent, event, handle);
  });
}

function beginEventDrag(pointerEvent, event, source) {
  if (dragState) return;
  const ghost = $("#dragGhost");
  dragState = { pointerId: pointerEvent.pointerId, move: captureEventMove(event), source, targetDate: null };
  source.setPointerCapture?.(pointerEvent.pointerId);
  ghost.style.setProperty("--member-color", memberColor(event.member));
  ghost.innerHTML = `<i class="bar"></i><span><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(event.member)} · 날짜 이동</small></span>`;
  ghost.classList.add("show");
  document.body.classList.add("dragging-event");
  moveDragGhost(pointerEvent.clientX, pointerEvent.clientY);
  source.addEventListener("pointermove", updateEventDrag);
  source.addEventListener("pointerup", finishEventDrag);
  source.addEventListener("pointercancel", finishEventDrag);
  source.addEventListener("lostpointercapture", finishEventDrag);
  if (navigator.vibrate) navigator.vibrate(10);
}

function moveDragGhost(x, y) {
  const ghost = $("#dragGhost");
  ghost.style.transform = `translate3d(${Math.min(x + 14, window.innerWidth - 230)}px, ${Math.max(12, y - 34)}px, 0)`;
}

function updateEventDrag(pointerEvent) {
  if (!dragState || pointerEvent.pointerId !== dragState.pointerId) return;
  pointerEvent.preventDefault();
  moveDragGhost(pointerEvent.clientX, pointerEvent.clientY);
  if (pointerEvent.clientY < 72) window.scrollBy(0, -12);
  if (pointerEvent.clientY > window.innerHeight - 72) window.scrollBy(0, 12);
  document.querySelectorAll(".calendar-day.drop-target").forEach((day) => day.classList.remove("drop-target"));
  const target = document.elementFromPoint(pointerEvent.clientX, pointerEvent.clientY)?.closest(".calendar-day");
  dragState.targetDate = target?.dataset.date || null;
  if (target) target.classList.add("drop-target");
}

function finishEventDrag(pointerEvent) {
  if (!dragState || (pointerEvent && pointerEvent.pointerId !== dragState.pointerId)) return;
  const { source, move, pointerId, targetDate } = dragState;
  dragState = null;
  source.removeEventListener("pointermove", updateEventDrag);
  source.removeEventListener("pointerup", finishEventDrag);
  source.removeEventListener("pointercancel", finishEventDrag);
  source.removeEventListener("lostpointercapture", finishEventDrag);
  if (!pointerEvent && source.hasPointerCapture?.(pointerId)) source.releasePointerCapture(pointerId);
  document.querySelectorAll(".calendar-day.drop-target").forEach((day) => day.classList.remove("drop-target"));
  $("#dragGhost").classList.remove("show");
  document.body.classList.remove("dragging-event");
  if (pointerEvent?.type !== "pointerup") return;
  if (!targetDate) return toast("이동할 날짜 위에 놓아주세요");
  return moveEventToDate(move.event.id, targetDate, true, move);
}

function captureEventMove(event) {
  if (!event) return null;
  return { event, date: event.date, endDate: event.endDate || event.date, preceding: eventMovePromises.get(event.id),
    client: state.supabase, userId: state.session?.user?.id, householdId: state.household?.id, generation: bootstrapRequestId };
}

async function moveEventToDate(id, targetDate, offerUndo = true, move = captureEventMove(state.events.find(item => item.id === id))) {
  if (!move) return;
  const { client, userId, householdId, generation } = move;
  const sameScope = () => state.supabase === client && state.session?.user?.id === userId
    && state.household?.id === householdId && bootstrapRequestId === generation && !state.authTransitionPending;
  if (!sameScope()) return;
  const event = state.events.find(item => item.id === id);
  const previousMove = eventMovePromises.get(id);
  const current = () => sameScope() && state.events.includes(event);
  let refresh = false;
  const reportConflict = () => {
    refresh = true;
    toast("다른 곳에서 일정이 변경됐어요. 최신 일정을 확인해 주세요");
  };

  const pending = (async () => {
    if (previousMove) await previousMove.catch(() => {});
    if (!sameScope()) return;
    if (!event) return reportConflict();
    if (!current()) return;
    const previousDate = event.date;
    const previousEndDate = event.endDate || previousDate;
    // A queued drag in this calendar follows our own confirmed move or rollback.
    const followsLocalMove = offerUndo && move.preceding && move.event === event;
    if (!followsLocalMove && (previousDate !== move.date || previousEndDate !== move.endDate)) return reportConflict();
    if (previousDate === targetDate) return toast("같은 날짜의 일정이에요");
    const duration = dayDistance(previousDate, previousEndDate);
    const endDate = addDays(targetDate, duration);
    const selectedDate = state.selectedDate, viewDate = state.viewDate, view = state.activeView;
    const optimisticView = startOfMonth(parseDate(targetDate));
    event.date = targetDate;
    event.endDate = endDate;
    state.selectedDate = targetDate;
    state.viewDate = optimisticView;
    render();
    const rollback = () => {
      finishEventDrag();
      event.date = previousDate;
      event.endDate = previousEndDate;
      if (state.activeView === view && state.selectedDate === targetDate && state.viewDate === optimisticView) {
        state.selectedDate = selectedDate;
        state.viewDate = viewDate;
      }
      render();
    };
    try {
      if (client) {
        refresh = true;
        const dates = { event_date: targetDate, event_end_date: endDate, updated_at: new Date().toISOString() };
        const { data, error, status } = await withAuthRecovery(() => client.from("events").update(dates)
          .eq("household_id", householdId).eq("id", id)
          .eq("event_date", previousDate).eq("event_end_date", previousEndDate)
          .select(EVENT_COLUMNS).maybeSingle(), client, userId, current);
        if (!current()) return;
        if (eventMutationConflict({ data, error, status }, id)) {
          rollback();
          return reportConflict();
        }
        if (error) throw error;
        const confirmed = fromRemote(data);
        const displayChanged = ["title", "date", "endDate", "time", "member", "note"]
          .some(field => event[field] !== confirmed[field]);
        Object.assign(event, confirmed);
        if (displayChanged) {
          finishEventDrag();
          render();
        }
      } else {
        persistLocal();
      }
    } catch {
      if (!current()) return;
      rollback();
      return toast("일정을 이동하지 못했어요");
    }
    if (!current()) return;
    const confirmedMove = captureEventMove(event);
    const formatted = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(parseDate(event.date));
    toast(`${formatted}로${duration ? ` ${duration + 1}일 기간을` : ""} 이동했어요`,
      offerUndo ? { label: "되돌리기", run: () => moveEventToDate(id, previousDate, false, confirmedMove) } : null);
  })();
  eventMovePromises.set(id, pending);
  try { await pending; }
  finally {
    if (eventMovePromises.get(id) === pending) {
      eventMovePromises.delete(id);
      // Focus and polling skip pending moves. Read again after the last queued move settles.
      if (client && (refresh || previousMove) && sameScope()) {
        calendarRefreshRequest = null;
        void refreshCalendarEvents();
      }
    }
  }
}

function resetEventDraft() {
  eventDialogContext = null;
  eventDialogReturnPosition = null;
  $("#eventDialog")?.close();
  $("#eventForm")?.reset();
  // Hidden inputs retain assigned values across form.reset().
  $("#eventId").value = "";
  $("#eventMember").value = "";
  $("#eventMemberSelector").textContent = "";
  eventSaveInProgress = false;
  const submit = $("#eventSubmitButton");
  submit.disabled = false;
  submit.setAttribute("aria-busy", "false");
  submit.textContent = "일정 추가";
  $("#eventConflict").hidden = true;
  $("#deleteEventButton").disabled = false;
}

function isCurrentEventDraft(context) {
  return Boolean(context && eventDialogContext === context
    && context.client === state.supabase && context.userId === state.session?.user?.id
    && context.householdId === state.household?.id && context.generation === bootstrapRequestId);
}

function refreshAfterEventConflict() {
  const context = eventDialogContext;
  if ($("#eventDialog").open || !context?.conflicted || !isCurrentEventDraft(context)) return;
  eventDialogContext = null;
  void refreshCalendarEvents();
}

function matchEventSnapshot(query, previous) {
  // Older app versions can change fields without advancing updated_at.
  for (const field of [...EVENT_FIELDS, "updated_at"]) {
    query = previous[field] === null ? query.is(field, null) : query.eq(field, previous[field]);
  }
  return query;
}

function eventMutationConflict({ data, error, status }, id) {
  return (!error && data?.id !== id) || status === 401 || status === 403 || error?.code === "42501";
}

function markEventConflict(context) {
  context.conflicted = true;
  $("#eventConflict").hidden = false;
  $("#eventSubmitButton").disabled = true;
  $("#deleteEventButton").disabled = true;
  return null;
}

async function storeEvent(item, context) {
  if (!isCurrentEventDraft(context)) return null;
  if (!context.client) return item;
  if (!context.userId || !context.householdId) return null;
  const { client, original, householdId, userId } = context;
  const current = () => isCurrentEventDraft(context);
  const { id } = item;
  const changes = eventChanges(item);
  let result;
  if (original) {
    const previous = original.remote;
    if (!previous) return markEventConflict(context);
    if (item.title === original.title) changes.title = previous.title;
    if (item.time === original.time) changes.event_time = previous.event_time;
    if (item.note === original.note) changes.note = previous.note;
    result = await withAuthRecovery(() => {
      const query = client.from("events").update({ ...changes, updated_at: new Date().toISOString() })
        .eq("household_id", householdId).eq("id", id);
      return matchEventSnapshot(query, previous).select(EVENT_COLUMNS).maybeSingle();
    }, client, userId, current);
  } else {
    const payload = { ...changes, id, household_id: householdId, created_by: userId };
    result = await withAuthRecovery(() => client.from("events").insert(payload)
      .select(EVENT_COLUMNS).single(), client, userId, current);
    if (current() && result.error?.code === "23505") {
      // A previous attempt can commit before the connection is lost.
      result = await withAuthRecovery(() => client.from("events").select(EVENT_COLUMNS)
        .eq("id", id).eq("household_id", householdId).eq("created_by", userId).maybeSingle(),
      client, userId, current);
      const saved = result.data;
      const time = changes.event_time?.length === 5 ? changes.event_time + ":00" : changes.event_time;
      if (saved && EVENT_FIELDS.some((field) => saved[field] !== (field === "event_time" ? time : changes[field]))) {
        return current() ? markEventConflict(context) : null;
      }
    }
  }
  if (!current()) return null;
  const { data, error } = result;
  if (eventMutationConflict(result, id)) {
    return markEventConflict(context);
  }
  if (error) {
    toast(error.message?.includes("event_end_date") ? "Supabase 날짜 범위 업데이트가 필요해요" : "저장하지 못했어요");
    return null;
  }
  return fromRemote(data);
}

function openEventDialog(event = null) {
  if (eventSaveInProgress) return toast("일정을 저장 중이에요");
  calendarRefreshRequest = null;
  eventDialogContext = { client: state.supabase, userId: state.session?.user?.id,
    householdId: state.household?.id, generation: bootstrapRequestId,
    id: event?.id || uid(), original: event ? { ...event } : null };
  $("#eventConflict").hidden = true;
  $("#deleteEventButton").disabled = false;
  const submit = $("#eventSubmitButton");
  submit.disabled = false;
  $("#eventForm").classList.toggle("editing-event", Boolean(event));
  $(event ? "#eventEditorHeader" : "#eventFooterActions").append(submit);
  eventDialogReturnPosition = { x: window.scrollX, y: window.scrollY, view: state.activeView };
  $("#eventDialogTitle").textContent = event ? "일정 수정" : "새 일정";
  submit.textContent = event ? "업데이트" : "일정 추가";
  $("#eventId").value = event?.id || "";
  $("#eventTitle").value = event?.title || "";
  $("#eventDate").value = event?.date || state.selectedDate;
  $("#eventEndDate").value = event?.endDate || event?.date || state.selectedDate;
  $("#eventTime").value = event?.time || "";
  $("#eventAllDay").checked = !event?.time;
  selectEventMember(event?.member || state.familyMembers[0]?.name || "가족");
  $("#eventNote").value = event?.note || "";
  syncAllDayControl();
  syncRangeDates();
  syncDateShortcutSelection();
  $("#deleteEventButton").classList.toggle("visible", Boolean(event)); $("#eventDialog").showModal(); focusOnDesktop("#eventTitle");
  return true;
}

function selectEventMember(member) {
  $("#eventMember").value = member;
  document.querySelectorAll("#eventMemberSelector [data-member]").forEach((button) => button.classList.toggle("selected", button.dataset.member === member));
}

function syncAllDayControl() {
  const allDay = $("#eventAllDay").checked;
  $("#eventTimeField").hidden = allDay;
  if (allDay) $("#eventTime").value = "";
}

function syncRangeDates() {
  const start = $("#eventDate").value;
  const end = $("#eventEndDate").value;
  $("#eventEndDate").min = start;
  if (start && (!end || end < start)) $("#eventEndDate").value = start;
  syncDateShortcutSelection();
}

function applyDateShortcut(shortcut) {
  const date = shortcut === "selected" ? parseDate(state.selectedDate) : new Date();
  if (shortcut === "tomorrow") date.setDate(date.getDate() + 1);
  const currentStart = $("#eventDate").value;
  const currentEnd = $("#eventEndDate").value || currentStart;
  const duration = currentStart ? Math.max(0, dayDistance(currentStart, currentEnd)) : 0;
  $("#eventDate").value = dateKey(date);
  $("#eventEndDate").value = addDays(dateKey(date), duration);
  syncRangeDates();
}

function syncDateShortcutSelection() {
  const value = $("#eventDate").value;
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const values = { selected: state.selectedDate, today: dateKey(new Date()), tomorrow: dateKey(tomorrow) };
  const active = value === values.today ? "today" : value === values.tomorrow ? "tomorrow" : value === values.selected ? "selected" : "";
  document.querySelectorAll("[data-date-shortcut]").forEach((button) => button.classList.toggle("active", button.dataset.dateShortcut === active));
}

async function saveEvent(event) {
  event.preventDefault();
  const context = eventDialogContext;
  if (eventSaveInProgress || context?.conflicted) return;
  if (!isCurrentEventDraft(context)) { resetEventDraft(); return toast("가족 공간이 변경됐어요. 일정을 다시 열어 주세요"); }
  if (state.supabase && !state.household) { $("#eventDialog").close(); return toast("먼저 가족 공간을 만들어주세요"); }
  const startDate = $("#eventDate").value;
  const endDate = $("#eventEndDate").value || startDate;
  if (endDate < startDate) return toast("종료일은 시작일 이후로 선택해 주세요");
  const title = $("#eventTitle").value;
  const note = $("#eventNote").value;
  const item = { id: context.id, title: title === context.original?.title ? title : title.trim(), date: startDate, endDate, time: $("#eventTime").value, member: $("#eventMember").value, note: note === context.original?.note ? note : note.trim() };
  const submit = $("#eventSubmitButton");
  eventSaveInProgress = true;
  submit.disabled = true;
  submit.setAttribute("aria-busy", "true");
  submit.textContent = "저장 중…";
  try {
    const saved = await storeEvent(item, context);
    if (!saved || !isCurrentEventDraft(context)) return;
    const index = state.events.findIndex((event) => event.id === saved.id);
    if (index >= 0) state.events[index] = saved; else state.events.push(saved);
    persistLocal(); state.selectedDate = item.date; state.viewDate = startOfMonth(parseDate(item.date)); $("#eventDialog").close(); render(); toast(index >= 0 ? "일정을 수정했어요" : "일정을 추가했어요");
  } catch {
    if (isCurrentEventDraft(context)) toast("저장하지 못했어요");
  } finally {
    if (eventDialogContext === context) {
      eventSaveInProgress = false;
      submit.disabled = Boolean(context.conflicted);
      submit.setAttribute("aria-busy", "false");
      submit.textContent = context.original ? "업데이트" : "일정 추가";
    }
  }
}

async function deleteEvent() {
  const context = eventDialogContext;
  if (eventSaveInProgress || context?.conflicted) return;
  if (!isCurrentEventDraft(context)) { resetEventDraft(); return; }
  const id = context.original?.id;
  if (!id || !confirm("이 일정을 삭제할까요?")) return;
  eventSaveInProgress = true;
  try {
    if (context.client) {
      if (!context.userId || !context.householdId) return;
      const previous = context.original.remote;
      if (!previous) return markEventConflict(context);
      const result = await withAuthRecovery(() => {
        const query = context.client.from("events").delete().eq("household_id", context.householdId).eq("id", id);
        return matchEventSnapshot(query, previous).select("id").maybeSingle();
      }, context.client, context.userId, () => isCurrentEventDraft(context));
      if (!isCurrentEventDraft(context)) return;
      if (eventMutationConflict(result, id)) return markEventConflict(context);
      if (result.error) return toast("삭제하지 못했어요");
    }
    if (!isCurrentEventDraft(context)) return;
    const returnPosition = eventDialogReturnPosition;
    state.events = state.events.filter((event) => event.id !== id);
    persistLocal();
    $("#eventDialog").close();
    // Keep the selected month/day and mounted views; only event content changed.
    renderHeader(); renderCalendar(); renderAgenda(); renderUpcomingEvents();
    if (returnPosition && state.activeView === returnPosition.view) {
      window.scrollTo({ left: returnPosition.x, top: returnPosition.y, behavior: "instant" });
      requestAnimationFrame(() => {
        if (!isCurrentEventDraft(context) || state.activeView !== returnPosition.view || $("#eventDialog").open) return;
        const selectedDay = $("#calendarGrid .calendar-day.selected");
        selectedDay?.focus({ preventScroll: true });
        window.scrollTo({ left: returnPosition.x, top: returnPosition.y, behavior: "instant" });
      });
    }
    toast("일정을 삭제했어요");
  } catch {
    if (isCurrentEventDraft(context)) toast("삭제하지 못했어요");
  } finally {
    if (eventDialogContext === context) eventSaveInProgress = false;
  }
}
function persistLocal() { if (!state.supabase) localStorage.setItem(STORAGE_KEY, JSON.stringify(state.events)); }

function renderGrowth() {
  if (state.growthFilterBabyId !== state.activeBabyId) {
    state.growthFilterBabyId = state.activeBabyId;
    state.growthCategory = ""; state.growthFrom = ""; state.growthTo = "";
  }
  const baby = activeBaby();
  renderBabyArchiveCount();
  const albumOpen = $("#growthView").classList.contains("album-open");
  $("#babyEmptyState").hidden = Boolean(baby);
  $("#babyJournalContent").hidden = !baby || albumOpen;
  $("#photoAlbumView").hidden = !baby || !albumOpen;
  if (!baby) return;

  renderBabyProfile(baby);
  const allEntries = activeBabyEntries();
  renderTodayCareSummary(allEntries);
  renderCareTimer();
  renderGrowthSummary(allEntries);
  renderCarePattern(allEntries);
  renderGrowthInsights(allEntries);
  renderRecentPhotos(allEntries);
  renderGrowthFilters();
  renderGrowthList(allEntries);
}

function renderGrowthList(allEntries = activeBabyEntries()) {
  const baby = activeBaby();
  if (!baby) return;
  const listContext = `${state.activeBabyId}|${state.growthFilter}|${state.growthCategory}|${state.growthFrom}|${state.growthTo}`;
  if (growthListContext !== listContext) { growthListContext = listContext; growthListLimit = 100; }
  const entries = filterGrowthEntries(allEntries).sort((a, b) => `${b.date}T${b.time || "23:59"}`.localeCompare(`${a.date}T${a.time || "23:59"}`));
  const groups = groupGrowthMedications(entries);
  $("#growthCount").textContent = `${groups.length}개 기록`;
  const list = $("#growthList");
  if (!entries.length) { list.innerHTML = `<div class="empty-state premium-empty"><strong>아직 표시할 기록이 없어요</strong><span>빠른 기록으로 ${escapeHtml(baby.name)}의 오늘을 남겨보세요.</span></div>`; return; }
  list.innerHTML = groups.slice(0, growthListLimit).map((group) => {
    const [entry] = group;
    const previewIndex = entry.photoUrls?.findIndex(Boolean) ?? -1;
    const original = entry.photoUrls?.[previewIndex];
    const preview = entry.photoThumbnailUrls?.[previewIndex] || original;
    const meta = growthEntryMeta(entry);
    const medication = readGrowthMedication(entry);
    const grouped = group.length > 1;
    const title = grouped ? `약 복용 ${group.length}개` : medication?.name ? `약 복용 · ${medication.name}` : entry.title;
    const detail = grouped ? group.map(growthMedicationDetail).join("\n")
      : medication ? [medication.portion && `먹인 양: ${medication.portion}`, medication.memo].filter(Boolean).join("\n") : entry.note;
    const editTarget = grouped ? "data-medication-group-id" : "data-id";
    return `<button type="button" class="growth-entry ${preview ? "has-photo" : ""}" ${editTarget}="${escapeHtml(entry.id)}">${preview ? `<img class="growth-thumbnail" src="${escapeHtml(preview)}" data-original-src="${escapeHtml(original)}" alt="" loading="lazy" />` : `<span class="growth-date"><strong>${parseDate(entry.date).getDate()}</strong>${parseDate(entry.date).getMonth() + 1}월</span>`}<span class="growth-body"><i>${escapeHtml(entry.category)}${entry.time ? ` · ${escapeHtml(entry.time)}` : ""}</i><strong>${escapeHtml(title)}</strong><small>${escapeHtml(detail || meta || "기록 보기")}</small></span>${entry.photoPaths?.length ? `<span class="photo-count">사진<b>${entry.photoPaths.length}장</b></span>` : `<span class="growth-arrow">›</span>`}</button>`;
  }).join("");
  if (groups.length > growthListLimit) {
    const more = document.createElement("button"); more.type = "button"; more.className = "growth-load-more";
    more.textContent = `기록 더 보기 (${growthListLimit} / ${groups.length})`;
    more.addEventListener("click", () => { const top = window.scrollY; growthListLimit += 100; renderGrowthList(); window.scrollTo({top, behavior: "instant"}); });
    list.appendChild(more);
  }
  list.querySelectorAll(".growth-entry[data-id]").forEach((item) => item.addEventListener("click", () => openGrowthDialog(state.growthEntries.find((entry) => entry.id === item.dataset.id))));
}

function activeBaby() { return state.babies.find((baby) => baby.id === state.activeBabyId) || null; }
function activeBabyEntries() {
  if (!state.activeBabyId) return [];
  return state.growthEntries.filter((entry) => entry.babyId === state.activeBabyId);
}

function renderBabyProfile(baby) {
  $("#babySelector").hidden = state.babies.length < 2;
  $("#babySelector").innerHTML = state.babies.map((item) => `<button type="button" class="${item.id === baby.id ? "active" : ""}" data-baby-id="${item.id}"><span>${escapeHtml(item.name.charAt(0))}</span>${escapeHtml(item.name)}</button>`).join("");
  $("#activeBabyName").textContent = baby.name;
  const days = daysFromBirth(baby.birthDate);
  const birth = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" }).format(parseDate(baby.birthDate));
  $("#babyBirthLabel").textContent = `${birth} 태어남`;
  if (days >= 0) {
    $("#babyDday").innerHTML = `<small>D-DAY</small><strong>D+${days}</strong>`;
    $("#babyAgeLabel").textContent = `태어난 지 ${days + 1}일째`;
  } else {
    $("#babyDday").innerHTML = `<small>만날 날까지</small><strong>D${days}</strong>`;
    $("#babyAgeLabel").textContent = `${Math.abs(days)}일 남았어요`;
  }
}

function daysFromBirth(birthDate) {
  const [y, m, d] = birthDate.split("-").map(Number); const today = new Date();
  return Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
}

function renderTodayCareSummary(entries) {
  const today = dateKey(new Date()); const items = window.FAMILY_DATA.splitSleepEntries(entries).filter((entry) => entry.date === today);
  const feeding = items.filter((entry) => entry.category === "수유·이유식");
  const sleep = items.filter((entry) => entry.category === "수면");
  const diapers = items.filter((entry) => entry.category === "기저귀");
  const feedingMl = feeding.filter((entry) => growthCareType(entry) === "formula").reduce((sum, entry) => sum + (Number(entry.feedingMl) || 0), 0);
  const sleepMinutes = sleep.reduce((sum, entry) => sum + (entry.sleepMinutes || 0), 0);
  const latest = (list) => [...list].sort((a, b) => `${b.date}T${b.time || "00:00"}`.localeCompare(`${a.date}T${a.time || "00:00"}`))[0];
  const feedLast = latest(feeding); const sleepLast = latest(sleep); const diaperLast = latest(diapers);
  const timerForBaby = careTimer?.babyId === state.activeBabyId ? careTimer : null;
  const cards = [
    ["수유", timerForBaby?.type === "feeding" ? "수유 중" : elapsedFromEntry(feedLast), feedingMl ? `${feeding.length}회 · ${feedingMl}ml` : `${feeding.length}회 기록`, "feed"],
    ["수면", timerForBaby?.type === "sleep" ? "자는 중" : elapsedFromEntry(sleepLast), sleepMinutes ? `${sleep.length}회 · ${formatDuration(sleepMinutes)}` : `${sleep.length}회 기록`, "sleep"],
    ["기저귀", elapsedFromEntry(diaperLast), diapers.length ? `오늘 ${diapers.length}회` : "기록 없음", "diaper"],
    ["오늘", `${items.length}개`, "전체 기록", "all"],
  ];
  $("#todayCareSummary").innerHTML = cards.map(([label, value, note, type]) => `<article class="${type}"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`).join("");
}

function entryDateTime(entry) {
  if (!entry) return null;
  const [year, month, day] = entry.date.split("-").map(Number);
  const [hour, minute] = (entry.time || "00:00").split(":").map(Number);
  return new Date(year, month - 1, day, hour || 0, minute || 0);
}

function elapsedFromEntry(entry) {
  const time = entryDateTime(entry);
  if (!time) return "—";
  const minutes = Math.max(0, Math.floor((Date.now() - time.getTime()) / 60000));
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}시간 전`;
  return `${Math.floor(minutes / 1440)}일 전`;
}

function careTimerDefinition(value) {
  return ({
    "feeding-left": { type: "feeding", side: "왼쪽", label: "왼쪽 모유 수유", icon: "L" },
    "feeding-right": { type: "feeding", side: "오른쪽", label: "오른쪽 모유 수유", icon: "R" },
    sleep: { type: "sleep", side: "", label: "수면", icon: "Zz" },
  })[value] || null;
}

function startCareTimerFromEvent(event) {
  const button = event.target.closest("[data-care-timer]");
  if (!button) return;
  if (!activeBaby()) { openBabyDialog(); toast("아기 프로필을 먼저 만들어주세요"); return; }
  if (button.dataset.careTimer === "sleep" && window.FAMILY_SLEEP?.enabled()) return window.FAMILY_SLEEP.start();
  if (careTimer) { toast("진행 중인 기록을 먼저 멈춰주세요"); return; }
  const definition = careTimerDefinition(button.dataset.careTimer);
  if (!definition) return;
  careTimer = { ...definition, babyId: state.activeBabyId, contextKey: careTimerContextKey(), startedAt: Date.now() };
  persistCareTimer();
  renderCareTimer();
  renderTodayCareSummary(activeBabyEntries());
  toast(definition.type === "sleep" ? "수면을 시작했어요. 깨면 수면 끝을 눌러주세요" : `${definition.label} 타이머를 시작했어요`);
}

function renderCareTimer() {
  const running = $("#careTimerRunning");
  const starts = $("#careTimerStarts");
  if (!careTimer) {
    running.hidden = true;
    if (starts) starts.hidden = false;
    $("#careTimerCard").classList.remove("is-running");
    return;
  }
  const timerBaby = state.babies.find((baby) => baby.id === careTimer.babyId);
  if (starts) starts.hidden = true;
  running.hidden = false;
  $("#careTimerCard").classList.add("is-running");
  $("#careTimerIcon").textContent = careTimer.icon || "◷";
  $("#careTimerBaby").textContent = `${timerBaby?.name || "아기"} · ${careTimer.type === "sleep" ? "수면 중" : "진행 중"}`;
  $("#careTimerLabel").textContent = careTimer.endedAt ? `${careTimer.label} 저장 대기` : careTimer.type === "sleep" ? "자는 중" : careTimer.label;
  $("#careTimerStarted").textContent = `${new Date(careTimer.startedAt).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" })} 시작`;
  $("#careTimerSwitchSide").hidden = careTimer.type !== "feeding";
  $("#careTimerStop").disabled = careTimerSaveInProgress;
  $("#careTimerSwitchSide").disabled = careTimerSaveInProgress || Boolean(careTimer.endedAt);
  $("#careTimerCancel").disabled = careTimerSaveInProgress;
  $("#careTimerStop").innerHTML = careTimerSaveInProgress ? "저장 중…" : `<span aria-hidden="true">■</span> ${careTimer.type === "sleep" ? "수면 끝" : "멈추고 저장"}`;
  updateCareTimerClock();
}

function updateCareTimerClock() {
  if (!careTimer || !$("#careTimerClock")) return;
  const seconds = Math.max(0, Math.floor(((careTimer.endedAt ?? Date.now()) - careTimer.startedAt) / 1000));
  const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const rest = String(seconds % 60).padStart(2, "0");
  $("#careTimerClock").textContent = `${hours}:${minutes}:${rest}`;
}

function switchCareTimerSide() {
  if (!careTimer || careTimer.type !== "feeding" || careTimerSaveInProgress || careTimer.endedAt) return;
  const nextSide = careTimer.side === "왼쪽" ? "오른쪽" : "왼쪽";
  careTimer.side = nextSide;
  careTimer.label = `${nextSide} 모유 수유`;
  careTimer.icon = nextSide === "왼쪽" ? "L" : "R";
  careTimer.switched = true;
  persistCareTimer();
  renderCareTimer();
  toast(`${nextSide}으로 이어서 측정해요`);
}

function cancelCareTimer() {
  if (careTimer?.sharedId && window.FAMILY_SLEEP?.enabled()) return window.FAMILY_SLEEP.cancel();
  if (!careTimer || careTimerSaveInProgress) return;
  if (!window.confirm("진행 중인 타이머를 저장하지 않고 취소할까요?")) return;
  careTimer = null;
  persistCareTimer();
  renderCareTimer();
  renderTodayCareSummary(activeBabyEntries());
  toast("진행 중 기록을 취소했어요");
}

async function stopCareTimer() {
  if (window.FAMILY_SLEEP?.enabled() && (careTimer?.sharedId || window.FAMILY_SLEEP.hasPending())) return window.FAMILY_SLEEP.stop();
  if (!careTimer || careTimerSaveInProgress) return;
  careTimer.endedAt ??= Date.now();
  careTimer.entryId ||= uid();
  persistCareTimer();
  careTimerSaveInProgress = true;
  renderCareTimer();
  const finishedTimer = { ...careTimer };
  const started = new Date(finishedTimer.startedAt);
  const minutes = Math.max(1, Math.round((finishedTimer.endedAt - finishedTimer.startedAt) / 60000));
  const isFeeding = finishedTimer.type === "feeding";
  const entry = {
    id: finishedTimer.entryId, babyId: finishedTimer.babyId, title: isFeeding ? "모유 수유" : "수면 기록", date: dateKey(started), time: started.toTimeString().slice(0, 5), category: isFeeding ? "수유·이유식" : "수면",
    height: null, weight: null, head: null, feedingMl: null, feedingType: isFeeding ? "모유" : "", feedingSide: isFeeding ? (finishedTimer.switched ? "양쪽" : finishedTimer.side) : "", feedingMinutes: isFeeding ? minutes : null,
    sleepMinutes: isFeeding ? null : minutes, temperature: null, diaperKind: "", note: finishedTimer.switched ? `타이머로 자동 기록 · ${finishedTimer.side}에서 마침` : "타이머로 자동 기록", photoPaths: [], photoUrls: [],
  };
  try {
    if (finishedTimer.contextKey !== careTimerContextKey() || !state.babies.some((baby) => baby.id === finishedTimer.babyId)) throw new Error("timer context changed");
    if (state.supabase && state.session) {
      const { error } = await withAuthRecovery(() => state.supabase.from("growth_entries").upsert(toGrowthRemote(entry)));
      if (error) throw error;
    }
    const existingIndex = state.growthEntries.findIndex(item => item.id === entry.id);
    if (existingIndex < 0) state.growthEntries.push(entry);
    else state.growthEntries[existingIndex] = entry;
    if (!state.supabase) localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify(state.growthEntries));
    dispatchGrowthEntrySaved(entry);
    careTimer = null;
    persistCareTimer();
    renderGrowth();
    showGrowthComplete(`${finishedTimer.label} ${formatDuration(minutes)} 기록을 저장했어요.`);
  } catch (error) {
    console.error("돌봄 타이머 저장 실패", error);
    toast("저장을 확인하지 못했어요. 종료 시각은 유지되니 다시 저장해 주세요");
  } finally {
    careTimerSaveInProgress = false;
    renderCareTimer();
  }
}

function growthCareType(entry) {
  if (entry.category === "수유·이유식") return "feed";
  if (entry.category === "수면") return "sleep";
  if (entry.category === "기저귀") return "diaper";
  if (entry.category === "건강·병원") return "health";
  return "";
}

function changeCarePatternView(event) {
  const button = event.target.closest("[data-care-pattern]");
  if (!button) return;
  carePatternView = button.dataset.carePattern;
  renderCarePattern(activeBabyEntries());
}

function toggleCarePatternCategory(event) {
  const button = event.target.closest("[data-pattern-category]");
  if (!button) return;
  const category = button.dataset.patternCategory;
  if (carePatternCategories.has(category)) {
    if (carePatternCategories.size === 1) { toast("한 가지 이상 선택해 주세요"); return; }
    carePatternCategories.delete(category);
  } else carePatternCategories.add(category);
  renderCarePattern(activeBabyEntries());
}

function changeCarePatternDate(event) {
  const button = event.target.closest("[data-pattern-day], [data-pattern-today]");
  if (!button || carePatternView !== "day") return;
  const today = dateKey(new Date());
  const returnToToday = button.hasAttribute("data-pattern-today");
  const next = returnToToday ? today : addDays(carePatternDate, Number(button.dataset.patternDay));
  if (next > today || next === carePatternDate) return;
  carePatternDate = next;
  renderCarePattern(activeBabyEntries());
  if (returnToToday) $("#carePatternDateLabel").focus({ preventScroll: true });
}

function renderCarePattern(entries) {
  $("#carePatternTabs").querySelectorAll("[data-care-pattern]").forEach((button) => {
    const active = button.dataset.carePattern === carePatternView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  $("#carePatternCategories").querySelectorAll("[data-pattern-category]").forEach((button) => {
    const active = carePatternCategories.has(button.dataset.patternCategory);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const dateNav = $("#carePatternDateNav");
  dateNav.hidden = carePatternView !== "day";
  const showTodayButton = !dateNav.hidden && carePatternDate < dateKey(new Date());
  dateNav.querySelector("[data-pattern-today]").hidden = !showTodayButton;
  dateNav.classList.toggle("can-return-today", showTodayButton);
  if (carePatternView === "day") renderDailyCareClock(entries);
  else if (carePatternView === "week") renderWeeklyCarePattern(entries);
  else renderCareIntervals(entries);
}

function clockPoint(angle, radius) {
  const radians = (angle - 90) * Math.PI / 180;
  return { x: 180 + radius * Math.cos(radians), y: 180 + radius * Math.sin(radians) };
}

function renderDailyCareClock(entries) {
  const date = parseDate(carePatternDate);
  const today = dateKey(new Date());
  const items = entries.filter((entry) => entry.date === carePatternDate && carePatternCategories.has(growthCareType(entry)));
  const clockItems = items.filter((entry) => entry.time);
  const clockRadius = 112;
  const circumference = 2 * Math.PI * clockRadius;
  const hours = Array.from({ length: 12 }, (_, index) => index * 2).map((hour) => {
    const point = clockPoint(hour * 15, 151);
    return `<text class="care-clock-hour" x="${point.x.toFixed(1)}" y="${(point.y + 3.5).toFixed(1)}" text-anchor="middle">${hour}</text>`;
  }).join("");
  const ticks = Array.from({ length: 24 }, (_, hour) => {
    const major = hour % 2 === 0; const inner = clockPoint(hour * 15, major ? 132 : 136); const outer = clockPoint(hour * 15, 141);
    return `<line class="care-clock-tick ${major ? "major" : ""}" x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}"></line>`;
  }).join("");
  const marks = clockItems.map((entry) => {
    const [hour, minute] = entry.time.split(":").map(Number);
    const minutes = hour * 60 + minute; const angle = minutes / 1440 * 360;
    const type = growthCareType(entry);
    if (type === "sleep" && entry.sleepMinutes) {
      const length = Math.max(3, Math.min(circumference, entry.sleepMinutes / 1440 * circumference));
      return `<circle class="care-clock-sleep" cx="180" cy="180" r="${clockRadius}" pathLength="${circumference}" stroke-dasharray="${length} ${circumference - length}" transform="rotate(${angle - 90} 180 180)"><title>${entry.time} 수면 ${formatDuration(entry.sleepMinutes)}</title></circle>`;
    }
    const inner = clockPoint(angle, 99); const outer = clockPoint(angle, 126);
    return `<line class="care-clock-mark ${type}" x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}"><title>${entry.time} ${entry.title}</title></line><circle class="care-clock-dot ${type}" cx="${outer.x.toFixed(1)}" cy="${outer.y.toFixed(1)}" r="3.5"></circle>`;
  }).join("");
  const dayNumber = activeBaby()?.birthDate ? daysFromBirthAt(activeBaby().birthDate, carePatternDate) : null;
  const dayLabel = carePatternDate === today ? "오늘" : ["일", "월", "화", "수", "목", "금", "토"][date.getDay()] + "요일";
  $("#carePatternDateLabel").textContent = `${date.getMonth() + 1}월 ${date.getDate()}일 · ${dayLabel}`;
  $("#carePatternDateNav [data-pattern-day='1']").disabled = carePatternDate >= today;
  const counts = { feed: 0, sleep: 0, diaper: 0, health: 0 };
  items.forEach((entry) => { const type = growthCareType(entry); if (type) counts[type] += 1; });
  const sleepTotal = items.filter((entry) => growthCareType(entry) === "sleep").reduce((sum, entry) => sum + (entry.sleepMinutes || 0), 0);
  const now = new Date(); const nowAngle = (now.getHours() * 60 + now.getMinutes()) / 1440 * 360;
  const nowStart = clockPoint(nowAngle, 72); const nowEnd = clockPoint(nowAngle, 133);
  const nowMark = carePatternDate === today ? `<line class="care-clock-now" x1="${nowStart.x.toFixed(1)}" y1="${nowStart.y.toFixed(1)}" x2="${nowEnd.x.toFixed(1)}" y2="${nowEnd.y.toFixed(1)}"></line><circle class="care-clock-now-dot" cx="${nowEnd.x.toFixed(1)}" cy="${nowEnd.y.toFixed(1)}" r="3"></circle>` : "";
  const ageText = dayNumber === null ? "" : dayNumber >= 0 ? `D+${dayNumber}` : `D${dayNumber}`;
  $("#carePatternContent").innerHTML = `<div class="care-clock-wrap"><svg class="care-clock" viewBox="0 0 360 360" role="img" aria-label="${date.getMonth() + 1}월 ${date.getDate()}일 24시간 돌봄 패턴"><defs><filter id="clockCenterShadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="7" stdDeviation="9" flood-color="#5f655f" flood-opacity=".10" /></filter></defs><circle class="care-clock-outer" cx="180" cy="180" r="129"></circle><circle class="care-clock-face" cx="180" cy="180" r="${clockRadius}"></circle><circle class="care-clock-night" cx="180" cy="180" r="${clockRadius}" pathLength="100" stroke-dasharray="50 50" transform="rotate(180 180 180)"></circle>${ticks}${hours}${marks}${nowMark}<circle class="care-clock-center" cx="180" cy="180" r="69"></circle><text class="care-clock-center-kicker" x="180" y="163" text-anchor="middle">${dayLabel}</text><text class="care-clock-center-day" x="180" y="195" text-anchor="middle">${ageText}</text><text class="care-clock-center-caption" x="180" y="214" text-anchor="middle">24시간 돌봄</text></svg><div class="care-clock-periods" aria-hidden="true"><span>밤</span><span>낮</span></div></div><div class="care-clock-summary"><article class="feed"><i></i><span>수유</span><strong>${counts.feed}회</strong></article><article class="sleep"><i></i><span>수면</span><strong>${sleepTotal ? formatDuration(sleepTotal) : "0분"}</strong></article><article class="diaper"><i></i><span>기저귀</span><strong>${counts.diaper}회</strong></article><article class="health"><i></i><span>건강</span><strong>${counts.health}회</strong></article></div>${clockItems.length ? "" : '<p class="care-pattern-note">이 날짜에는 시간 기록이 없어요.</p>'}`;
}

function daysFromBirthAt(birthDate, targetDate) {
  const [by, bm, bd] = birthDate.split("-").map(Number); const [ty, tm, td] = targetDate.split("-").map(Number);
  return Math.floor((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86400000);
}

function renderWeeklyCarePattern(entries) {
  const end = dateKey(new Date());
  const days = Array.from({ length: 7 }, (_, index) => addDays(end, index - 6));
  const data = days.map((day) => {
    const items = entries.filter((entry) => entry.date === day);
    return {
      day,
      feed: items.filter((entry) => entry.category === "수유·이유식").length,
      sleep: items.filter((entry) => entry.category === "수면").reduce((sum, entry) => sum + (entry.sleepMinutes || 0), 0),
      diaper: items.filter((entry) => entry.category === "기저귀").length,
      health: items.filter((entry) => entry.category === "건강·병원").length,
    };
  });
  const maxFeed = Math.max(1, ...data.map((item) => item.feed));
  const maxSleep = Math.max(1, ...data.map((item) => item.sleep));
  const maxDiaper = Math.max(1, ...data.map((item) => item.diaper));
  const maxHealth = Math.max(1, ...data.map((item) => item.health));
  const hasData = data.some((item) => ["feed", "sleep", "diaper", "health"].some((type) => carePatternCategories.has(type) && item[type]));
  if (!hasData) {
    $("#carePatternContent").innerHTML = '<div class="care-rhythm-empty"><strong>기록이 쌓이면 리듬이 보여요</strong><span>위의 빠른 기록이나 타이머로 오늘부터 시작해 보세요.</span></div>';
    return;
  }
  $("#carePatternContent").innerHTML = `<div class="care-rhythm-chart">${data.map((item) => {
    const date = parseDate(item.day); const isToday = item.day === end;
    const height = (value, max) => value ? Math.max(12, Math.round((value / max) * 100)) : 4;
    const bar = (type, value, max, title) => carePatternCategories.has(type) ? `<i class="${type}" style="--bar:${height(value, max)}%" title="${title}"></i>` : "";
    return `<article class="care-rhythm-day ${isToday ? "today" : ""}" aria-label="${date.getMonth() + 1}월 ${date.getDate()}일, 수유 ${item.feed}회, 수면 ${formatDuration(item.sleep)}, 기저귀 ${item.diaper}회, 건강 ${item.health}회"><div class="care-rhythm-bars">${bar("feed", item.feed, maxFeed, `수유 ${item.feed}회`)}${bar("sleep", item.sleep, maxSleep, `수면 ${formatDuration(item.sleep)}`)}${bar("diaper", item.diaper, maxDiaper, `기저귀 ${item.diaper}회`)}${bar("health", item.health, maxHealth, `건강 ${item.health}회`)}</div><strong>${isToday ? "오늘" : ["일", "월", "화", "수", "목", "금", "토"][date.getDay()]}</strong><span>${date.getDate()}</span></article>`;
  }).join("")}</div>`;
}

function renderCareIntervals(entries) {
  const start = addDays(dateKey(new Date()), -6);
  const categoryInfo = {
    feed: { label: "수유", className: "feed" }, sleep: { label: "수면", className: "sleep" }, diaper: { label: "기저귀", className: "diaper" }, health: { label: "건강", className: "health" },
  };
  const cards = [...carePatternCategories].map((type) => {
    const times = entries.filter((entry) => entry.date >= start && growthCareType(entry) === type && entry.time).map(entryDateTime).filter(Boolean).sort((a, b) => a - b);
    const gaps = times.slice(1).map((time, index) => Math.round((time - times[index]) / 60000)).filter((gap) => gap > 0 && gap < 1440);
    const average = gaps.length ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : 0;
    const recent = gaps.at(-1) || 0; const info = categoryInfo[type];
    return `<article class="care-interval-card ${info.className}"><span>${info.label} 평균 간격</span><strong>${average ? formatDuration(average) : "—"}</strong><small>${recent ? `최근 간격 ${formatDuration(recent)}` : "간격 계산을 위한 기록이 더 필요해요"}</small><div><i style="--progress:${average ? Math.min(100, average / 360 * 100) : 0}%"></i></div></article>`;
  });
  $("#carePatternContent").innerHTML = `<div class="care-interval-grid">${cards.join("")}</div><p class="care-pattern-note">최근 7일의 기록 시작 시간을 기준으로 계산했어요.</p>`;
}

function renderGrowthSummary(entries) {
  const periodDays = { day: 1, week: 7, month: 30 }[state.growthSummaryPeriod] || 1;
  const end = dateKey(new Date());
  const start = addDays(end, 1 - periodDays);
  const items = window.FAMILY_DATA.splitSleepEntries(entries).filter((entry) => entry.date >= start && entry.date <= end);
  const feeding = items.filter((entry) => entry.category === "수유·이유식");
  const sleep = items.filter((entry) => entry.category === "수면");
  const diapers = items.filter((entry) => entry.category === "기저귀");
  const feedingMl = feeding.filter((entry) => growthCareType(entry) === "formula").reduce((sum, entry) => sum + (Number(entry.feedingMl) || 0), 0);
  const feedingMinutes = feeding.reduce((sum, entry) => sum + (entry.feedingMinutes || 0), 0);
  const sleepMinutes = sleep.reduce((sum, entry) => sum + (entry.sleepMinutes || 0), 0);
  const wetDiapers = diapers.filter((entry) => entry.diaperKind?.includes("소변")).length;
  const dirtyDiapers = diapers.filter((entry) => entry.diaperKind?.includes("대변")).length;
  const photoCount = items.reduce((sum, entry) => sum + (entry.photoPaths?.length || 0), 0);
  const growthCount = items.filter((entry) => entry.category === "성장").length;
  const healthCount = items.filter((entry) => entry.category === "건강·병원").length;
  const momentCount = items.filter((entry) => entry.category === "첫 순간").length;
  const feedingNotes = [];
  if (feedingMl) feedingNotes.push(`분유 ${feedingMl}ml`);
  if (feedingMinutes) feedingNotes.push(`모유 ${formatDuration(feedingMinutes)}`);
  const averageNote = periodDays > 1 ? `하루 평균 ${formatDuration(Math.round(sleepMinutes / periodDays))}` : `${sleep.length}회 기록`;
  const cards = [
    ["수유", `${feeding.length}회`, feedingNotes.join(" · ") || (feeding.length ? "수유량·시간 미입력" : "기록 없음"), "feed"],
    ["수면", formatDuration(sleepMinutes), sleepMinutes ? averageNote : "기록 없음", "sleep"],
    ["기저귀", `${diapers.length}회`, diapers.length ? `소변 ${wetDiapers} · 대변 ${dirtyDiapers}` : "기록 없음", "diaper"],
    ["전체 기록", `${items.length}개`, photoCount ? `사진 ${photoCount}장` : "사진 기록 없음", "all"],
  ];
  const formatRangeDay = (key) => { const date = parseDate(key); return `${date.getMonth() + 1}.${date.getDate()}`; };
  $("#growthSummaryRange").textContent = periodDays === 1 ? `오늘 · ${formatRangeDay(end)}` : `최근 ${periodDays}일 · ${formatRangeDay(start)}–${formatRangeDay(end)}`;
  $("#growthSummaryGrid").innerHTML = cards.map(([label, value, note, type]) => `<article class="summary-card ${type}"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`).join("");
  $("#growthSummaryFooter").textContent = items.length ? `성장 ${growthCount}회 · 건강 ${healthCount}회 · 첫 순간 ${momentCount}회` : "이 기간에는 아직 기록이 없어요.";
  $("#growthSummaryPeriod").querySelectorAll("[data-summary-period]").forEach((button) => {
    const active = button.dataset.summaryPeriod === state.growthSummaryPeriod;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  syncGrowthSummaryDisclosure();
}

function changeGrowthSummaryPeriod(event) {
  const button = event.target.closest("[data-summary-period]");
  if (!button) return;
  state.growthSummaryPeriod = button.dataset.summaryPeriod;
  try { localStorage.setItem(GROWTH_SUMMARY_PERIOD_KEY, state.growthSummaryPeriod); } catch { /* 현재 화면에는 그대로 적용 */ }
  renderGrowthSummary(activeBabyEntries());
}

function syncGrowthSummaryDisclosure() {
  $("#growthSummaryBody").hidden = false;
}

function renderGrowthInsights(entries) {
  let latest;
  let latestTime = "";
  for (const entry of entries) {
    if (!(entry.height || entry.weight || entry.head)) continue;
    const time = `${entry.date}T${entry.time || "00:00"}`;
    if (!latest || time.localeCompare(latestTime) > 0) { latest = entry; latestTime = time; }
  }
  const baby = activeBaby();
  if (!latest) {
    $("#growthInsightRow").innerHTML = `<article class="growth-insight-empty"><div><p class="eyebrow">GROWTH</p><strong>첫 성장 측정을 남겨보세요</strong><span>키·몸무게·머리둘레의 변화를 이어서 볼 수 있어요.</span></div><button type="button" data-growth-quick="성장">측정 기록</button></article>`;
    $("#growthInsightRow [data-growth-quick]").addEventListener("click", () => openGrowthDialog(null, "성장"));
    return;
  }
  const values = [["키", latest.height, "cm"], ["몸무게", latest.weight, "kg"], ["머리둘레", latest.head, "cm"]];
  $("#growthInsightRow").innerHTML = `<div class="insight-title"><p class="eyebrow">LATEST GROWTH</p><strong>${escapeHtml(baby.name)}의 최근 성장</strong><span>${latest.date.replaceAll("-", ".")}</span></div>${values.map(([label, value, unit]) => `<article><span>${label}</span><strong>${value || "—"}<small>${value ? unit : ""}</small></strong></article>`).join("")}`;
}

function renderRecentPhotos(entries) {
  allPhotoItems = entries.filter((entry) => entry.photoUrls?.some(Boolean)).sort((a, b) => `${b.date}T${b.time || "23:59"}`.localeCompare(`${a.date}T${a.time || "23:59"}`)).flatMap((entry) => (entry.photoUrls || []).map((url, index) => ({ url, thumbnailUrl: entry.photoThumbnailUrls?.[index] || url, entry, filePromise: null }))).filter((item) => item.url);
  recentPhotoItems = allPhotoItems.slice(0, 4);
  $("#recentPhotoSection").hidden = !recentPhotoItems.length;
  if (!recentPhotoItems.length) {
    $("#recentPhotoGrid").replaceChildren();
    $("#photoAlbumContent").replaceChildren();
    if ($("#growthView").classList.contains("album-open")) renderPhotoAlbum();
    return;
  }
  $("#recentPhotoCount").textContent = `최신 ${recentPhotoItems.length}장`;
  $("#recentPhotoGrid").innerHTML = recentPhotoItems.map(({ url, thumbnailUrl, entry }, index) => `<button type="button" data-photo-index="${index}" aria-label="${escapeHtml(entry.title)} 사진 크게 보기"><img src="${escapeHtml(thumbnailUrl)}" data-original-src="${escapeHtml(url)}" alt="${escapeHtml(entry.title)}" loading="lazy" decoding="async" /><span>${entry.date.slice(5).replace("-", ".")}</span></button>`).join("");
  $("#recentPhotoGrid").querySelectorAll("[data-photo-index]").forEach((button) => button.addEventListener("click", () => openRecentPhoto(Number(button.dataset.photoIndex), recentPhotoItems)));
  if ($("#growthView").classList.contains("album-open")) renderPhotoAlbum();
  else $("#photoAlbumContent").replaceChildren();
}

function renderPhotoAlbum() {
  const baby = activeBaby();
  $("#photoAlbumTitle").textContent = `${baby?.name || "아기"} 사진첩`;
  $("#photoAlbumCount").textContent = `${allPhotoItems.length}장`;
  if (!allPhotoItems.length) { $("#photoAlbumContent").innerHTML = '<div class="photo-album-empty">아직 사진이 없어요.</div>'; return; }
  const groups = new Map();
  if (photoAlbumBabyId !== state.activeBabyId) { photoAlbumBabyId = state.activeBabyId; photoAlbumLimit = 60; }
  allPhotoItems.slice(0, photoAlbumLimit).forEach((photo, index) => {
    const month = photo.entry.date.slice(0, 7);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push({ photo, index });
  });
  $("#photoAlbumContent").innerHTML = [...groups.entries()].map(([month, items]) => {
    const [year, monthNumber] = month.split("-").map(Number);
    return `<section class="photo-album-group"><div class="photo-album-month"><h3>${year}년 ${monthNumber}월</h3><span>${items.length}장</span></div><div class="photo-album-grid">${items.map(({ photo, index }) => `<button type="button" data-album-photo-index="${index}" aria-label="${escapeHtml(photo.entry.title)} 사진 크게 보기"><img src="${escapeHtml(photo.thumbnailUrl || photo.url)}" data-original-src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.entry.title)}" loading="lazy" decoding="async" /><span><strong>${photo.entry.date.slice(8)}일</strong>${escapeHtml(photo.entry.title)}</span></button>`).join("")}</div></section>`;
  }).join("");
  if (allPhotoItems.length > photoAlbumLimit) {
    const more = document.createElement('button'); more.type = 'button'; more.className = 'growth-load-more';
    more.textContent = `사진 더 보기 (${photoAlbumLimit} / ${allPhotoItems.length})`;
    more.addEventListener('click', () => { const top = window.scrollY; photoAlbumLimit += 60; renderPhotoAlbum(); window.scrollTo({top, behavior:'instant'}); });
    $("#photoAlbumContent").appendChild(more);
  }
  $("#photoAlbumContent").querySelectorAll("[data-album-photo-index]").forEach((button) => button.addEventListener("click", () => openRecentPhoto(Number(button.dataset.albumPhotoIndex), allPhotoItems)));
}

function openPhotoAlbum() {
  renderPhotoAlbum();
  $("#growthView").classList.add("album-open");
  $("#babyJournalContent").hidden = true;
  $("#photoAlbumView").hidden = false;
  $("#addEventButton").hidden = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function closePhotoAlbum(restoreScroll = true) {
  $("#growthView").classList.remove("album-open");
  $("#photoAlbumView").hidden = true;
  $("#photoAlbumContent").replaceChildren();
  $("#babyJournalContent").hidden = !activeBaby();
  $("#addEventButton").hidden = false;
  if (restoreScroll) $("#recentPhotoSection").scrollIntoView({ block: "start", behavior: "smooth" });
}

function openRecentPhoto(index, items = recentPhotoItems) {
  const photo = items[index];
  if (!photo) return;
  activePhotoViewerItems = items;
  activeRecentPhotoIndex = index;
  $("#photoViewerImage").src = photo.url;
  $("#photoViewerImage").alt = `${photo.entry.title} 사진`;
  $("#photoViewerTitle").textContent = photo.entry.title;
  $("#photoViewerMeta").textContent = `${photo.entry.date.replaceAll("-", ".")} · ${activeBaby()?.name || "아기"} 성장일기`;
  photo.filePromise ||= fetch(photo.url).then((response) => { if (!response.ok) throw new Error("photo fetch failed"); return response.blob(); }).catch(() => null);
  $("#photoViewerDialog").showModal();
}

function resetPhotoViewer() {
  activePhotoViewerItems = [];
  activeRecentPhotoIndex = 0;
  $("#photoViewerDialog")?.close();
  const image = $("#photoViewerImage");
  image?.removeAttribute("src");
  if (image) image.alt = "";
  for (const selector of ["#photoViewerTitle", "#photoViewerMeta"]) {
    const node = $(selector);
    if (node) node.textContent = "";
  }
}

async function shareRecentPhoto() {
  const items = activePhotoViewerItems;
  const photo = items[activeRecentPhotoIndex];
  if (!photo) return;
  const button = $("#photoShareButton");
  button.disabled = true;
  button.innerHTML = '<span aria-hidden="true">↗</span> 준비 중…';
  const babyName = activeBaby()?.name || "아기";
  const title = `${babyName} 성장일기`;
  const userId = state.session?.user?.id, householdId = state.household?.id;
  const babyId = state.activeBabyId, client = state.supabase;
  const isCurrent = () => activePhotoViewerItems === items && state.supabase === client
    && state.session?.user?.id === userId && state.household?.id === householdId
    && state.activeBabyId === babyId;
  try {
    if (navigator.share && navigator.canShare) {
      const blob = await photo.filePromise;
      if (!isCurrent()) return;
      if (blob) {
        const extension = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
        const file = new File([blob], `${babyName}-${photo.entry.date}.${extension}`, { type: blob.type || "image/jpeg" });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ title, text: photo.entry.title, files: [file] }); return; }
      }
    }
    if (!isCurrent()) return;
    if (navigator.share) { await navigator.share({ title, text: photo.entry.title, url: photo.url }); return; }
    await navigator.clipboard.writeText(photo.url);
    toast("사진 링크를 복사했어요");
  } catch (error) {
    if (isCurrent() && error?.name !== "AbortError") toast("사진을 공유하지 못했어요. 다시 시도해 주세요");
  } finally {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">↗</span> 공유하기';
  }
}

function filterGrowthEntries(entries) {
  if (state.growthFrom && state.growthTo && state.growthFrom > state.growthTo) return [];
  return entries.filter((entry) => (!state.growthFrom || entry.date >= state.growthFrom)
    && (!state.growthTo || entry.date <= state.growthTo)
    && (!state.growthCategory || entry.category === state.growthCategory)
    && (state.growthFilter === "all" || state.growthFilter === "today" && entry.date === dateKey(new Date())
      || state.growthFilter === "photo" && entry.photoPaths?.length));
}

function renderGrowthFilters() {
  $("#growthFilterBar").querySelectorAll("[data-growth-filter]").forEach((button) => {
    const active = button.dataset.growthFilter === state.growthFilter;
    button.classList.toggle("active", active); button.setAttribute("aria-pressed", String(active));
  });
  $("#growthCategoryFilter").value = state.growthCategory;
  $("#growthFrom").value = state.growthFrom; $("#growthTo").value = state.growthTo;
  const invalid = Boolean(state.growthFrom && state.growthTo && state.growthFrom > state.growthTo);
  $("#growthFrom").setAttribute("aria-invalid", String(invalid)); $("#growthTo").setAttribute("aria-invalid", String(invalid));
  $("#growthFilterStatus").textContent = invalid ? "시작일이 마지막 날보다 늦어요. 기간을 확인해 주세요." : "";
}

function changeGrowthFilter(event) {
  const button = event.target.closest("[data-growth-filter]"); if (!button) return;
  state.growthFilter = button.dataset.growthFilter; renderGrowthFilters(); renderGrowthList();
}

function selectBabyFromEvent(event) {
  const button = event.target.closest("[data-baby-id]"); if (!button) return;
  state.activeBabyId = button.dataset.babyId; state.growthFilter = "all"; state.growthCategory = ""; state.growthFrom = ""; state.growthTo = "";
  try { localStorage.setItem(ACTIVE_BABY_KEY, state.activeBabyId); } catch { /* 현재 선택 유지 */ }
  renderGrowth();
  window.dispatchEvent(new CustomEvent("familybabychange", { detail: { activeBabyId: state.activeBabyId } }));
}

function growthEntryMeta(entry) {
  const parts = [];
  if (entry.height) parts.push(`키 ${entry.height}cm`);
  if (entry.weight) parts.push(`몸무게 ${entry.weight}kg`);
  if (entry.head) parts.push(`머리둘레 ${entry.head}cm`);
  if (entry.feedingType) parts.push([entry.feedingType, entry.feedingSide].filter(Boolean).join(" "));
  if (entry.feedingMinutes) parts.push(`${entry.feedingMinutes}분`);
  if (entry.feedingMl) parts.push(`${entry.feedingMl}ml`);
  if (entry.sleepMinutes) parts.push(formatDuration(entry.sleepMinutes));
  if (entry.temperature) parts.push(`${entry.temperature}°C`);
  if (entry.diaperKind) parts.push(entry.diaperKind);
  return parts.join(" · ");
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60); const rest = minutes % 60;
  return [hours && `${hours}시간`, rest && `${rest}분`].filter(Boolean).join(" ") || "0분";
}

function quickPresets(category) {
  if (category === "수유·이유식") return [
    { label: "왼쪽 10분", note: "모유", title: "모유 수유", feedingType: "모유", feedingSide: "왼쪽", feedingMinutes: 10 },
    { label: "오른쪽 10분", note: "모유", title: "모유 수유", feedingType: "모유", feedingSide: "오른쪽", feedingMinutes: 10 },
    { label: "양쪽 10분", note: "모유", title: "모유 수유", feedingType: "모유", feedingSide: "양쪽", feedingMinutes: 10 },
    { label: "80 ml", note: "젖병", title: "젖병 수유", feedingType: "젖병", feedingMl: 80 },
    { label: "100 ml", note: "젖병", title: "젖병 수유", feedingType: "젖병", feedingMl: 100 },
    { label: "120 ml", note: "젖병", title: "젖병 수유", feedingType: "젖병", feedingMl: 120 },
  ];
  if (category === "수면") return [30, 60, 90, 120, 180, 480].map((minutes) => ({ label: formatDuration(minutes), note: minutes >= 180 ? "긴 잠" : "수면", title: "수면 기록", sleepMinutes: minutes }));
  if (category === "기저귀") return ["소변", "대변", "소변·대변"].map((kind) => ({ kind: "diaper", label: kind, note: "기저귀", title: "기저귀 교체", diaperKind: kind }));
  if (category === "건강·병원") return [
    ["구토", "구토 기록"], ["아픔·보챔", "아픔·보챔 기록"], ["설사", "설사 기록"], ["기침·콧물", "기침·콧물 기록"], ["발진", "발진 기록"], ["약 복용", "약 복용 기록"],
    ...[36.5, 37, 37.5, 38, 38.5, 39].map((temperature) => [`${temperature.toFixed(1)}℃`, "체온 기록", temperature]),
  ].map(([label, title, temperature = null]) => ({ label, note: temperature ? (temperature >= 38 ? "발열" : "체온") : "증상", title, temperature }));
  return [];
}

function renderDiaperQuick(grid, presets) {
  const choices = presets.map(({ diaperKind }) => {
    const wet = diaperKind.includes("소변") ? '<i class="icon-wet"></i>' : "";
    const dirty = diaperKind.includes("대변") ? '<i class="icon-dirty"></i>' : "";
    return `<button type="button" data-diaper-kind="${escapeHtml(diaperKind)}">
      <span class="diaper-icons" aria-hidden="true">${wet}${dirty}</span><span>${escapeHtml(diaperKind)}</span>
    </button>`;
  });
  grid.innerHTML = `<div class="feeding-quick-tabs diaper-kind-options" role="group" aria-label="기저귀 상태">${choices.join("")}</div>
    <button type="button" class="feeding-save-button" data-preset-index="0"><span><strong></strong><small>현재 시간으로 바로 저장</small></span></button>`;
  const group = grid.querySelector(".diaper-kind-options");
  function select(preset) {
    activeQuickPresets = [preset];
    for (const button of group.querySelectorAll("[data-diaper-kind]")) {
      const selected = button.dataset.diaperKind === preset.diaperKind;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
    grid.querySelector(".feeding-save-button strong").textContent = `${preset.label} 기록하기`;
  }
  select(presets[0]);
  group.addEventListener("click", (event) => {
    const button = event.target.closest("[data-diaper-kind]");
    if (!button || quickGrowthSaveInProgress) return;
    const preset = presets.find((item) => item.diaperKind === button.dataset.diaperKind);
    if (preset) select(preset);
  });
}

function openGrowthQuick(category) {
  if (quickGrowthSaveInProgress) return toast("기록을 저장 중이에요");
  if (!activeBaby()) { openBabyDialog(); toast("아기 프로필을 먼저 만들어주세요"); return; }
  const presets = quickPresets(category);
  if (!presets.length) { openGrowthDialog(null, category); return; }
  activeQuickCategory = category;
  const dialog = $("#quickLogDialog"), grid = $("#quickPresetGrid");
  $("#quickDetailButton").hidden = false;
  const diaper = category === "기저귀";
  dialog.classList.toggle("diaper-quick-active", diaper);
  if (diaper) {
    $("#quickLogTitle").textContent = "기저귀 기록";
    $("#quickLogCopy").textContent = "교체한 기저귀 상태를 골라주세요.";
    renderDiaperQuick(grid, presets);
  } else {
    activeQuickPresets = presets;
    $("#quickLogTitle").textContent = category === "수유·이유식" ? "수유를 바로 기록해요" : category === "수면" ? "얼마나 잤나요?" : "아픈 기록을 바로 남겨요";
    $("#quickLogCopy").textContent = "가장 가까운 값을 누르면 현재 시간으로 즉시 저장됩니다.";
    grid.innerHTML = presets.map((preset, index) => `<button type="button" data-preset-index="${index}"><span>${escapeHtml(preset.label)}</span><small>${escapeHtml(preset.note)}</small></button>`).join("");
  }
  dialog.showModal();
}

async function saveGrowthPresetFromEvent(event) {
  if (quickGrowthSaveInProgress || !$("#quickLogDialog").open) return;
  const button = event.target.closest("[data-preset-index]"); if (!button || button.disabled) return;
  const preset = activeQuickPresets[Number(button.dataset.presetIndex)]; if (!preset) return;
  const medicine = preset.kind === "medicine";
  const presets = medicine ? activeQuickPresets : [preset];
  const client = state.supabase, userId = state.session?.user?.id, householdId = state.household?.id;
  if (medicine && client && (!userId || !householdId || state.authTransitionPending)) return toast("가족 정보를 불러온 후 다시 시도해 주세요");
  const babyId = state.activeBabyId, contextGeneration = bootstrapRequestId;
  const current = () => state.supabase === client && state.session?.user?.id === userId
    && state.household?.id === householdId && state.activeBabyId === babyId && bootstrapRequestId === contextGeneration
    && (!medicine || !state.authTransitionPending);
  const controls = [...$("#quickLogDialog").querySelectorAll("button, input, select")].map((control) => ({ control, disabled: control.disabled }));
  quickGrowthSaveInProgress = true;
  controls.forEach(({ control }) => { control.disabled = true; });
  const now = new Date();
  try {
    // Keep the same IDs and timestamp when the same draft is retried after a lost response.
    const entries = (medicine && quickMedicineWrites.get(presets)) || presets.map((item) => ({
      id: uid(), babyId, createdAt: now.toISOString(), title: item.title, date: dateKey(now), time: now.toTimeString().slice(0, 5), category: activeQuickCategory,
      height: null, weight: null, head: null, feedingMl: item.feedingMl || null, feedingType: item.feedingType || "", feedingSide: item.feedingSide || "", feedingMinutes: item.feedingMinutes || null,
      sleepMinutes: item.sleepMinutes || null, temperature: item.temperature || null, diaperKind: item.diaperKind || "", note: item.recordNote || "", photoPaths: [], photoUrls: [],
    }));
    if (medicine) quickMedicineWrites.set(presets, entries);
    if (client && state.session) {
      const payload = entries.map(toGrowthRemote);
      const { error } = await withAuthRecovery(() => medicine
        ? client.from("growth_entries").upsert(payload, { onConflict: "id", ignoreDuplicates: true })
        : client.from("growth_entries").upsert(payload[0]), client, userId, current);
      if (!current()) return;
      if (error) return toast("기록하지 못했어요. DB 업데이트를 확인해 주세요");
    }
    if (!current()) return;
    const added = entries.filter((entry) => !state.growthEntries.some((item) => item.id === entry.id));
    if (!client) localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify([...state.growthEntries, ...added]));
    state.growthEntries.push(...added);
    if (medicine) quickMedicineWrites.delete(presets);
    const [entry] = entries;
    dispatchGrowthEntrySaved(entry);
    $("#quickLogDialog").close();
    renderGrowth();
    showGrowthComplete(entries.length > 1 ? `약 ${entries.length}개 기록을 저장했어요.` : `${preset.label} 기록을 저장했어요.`);
  } catch (error) {
    if (current()) toast("기록하지 못했어요. 다시 시도해 주세요");
  } finally {
    quickGrowthSaveInProgress = false;
    controls.forEach(({ control, disabled }) => { control.disabled = disabled; });
  }
}

function defaultGrowthTitle(category) {
  const name = activeBaby()?.name || "아기";
  return ({ "수유·이유식": "수유 기록", "수면": "수면 기록", "기저귀": "기저귀 기록", "건강·병원": "건강 기록", "성장": "성장 측정", "첫 순간": "새로운 첫 순간", "놀이": "오늘의 놀이", "기타": `${name} 기록` })[category] || `${name} 기록`;
}

function readGrowthMedication(entry) {
  if (entry?.category !== "건강·병원") return null;
  const title = String(entry.title || "").trim();
  const memo = String(entry.note || "").trim();
  const lines = memo.split(/\r?\n/);
  const nameLine = /^약 이름:[ \t]*(.*)$/.exec(lines[0]);
  const titleName = title.startsWith("약 복용 · ") ? title.slice("약 복용 · ".length).trim() : "";
  if (!nameLine && !titleName && !["약 복용", "약 복용 기록"].includes(title)) return null;
  if (nameLine) {
    const doseLine = /^먹인 양:[ \t]*(.*)$/.exec(lines[1] || "");
    const memoStart = doseLine ? 2 : 1;
    return { name: nameLine[1].trim() || titleName, portion: doseLine?.[1].trim() || "", memo: lines.slice(lines[memoStart] === "" ? memoStart + 1 : memoStart).join("\n") };
  }
  if (titleName) return { name: titleName, portion: "", memo };
  // Earlier quick records used “name · portion”. Other unstructured text is kept as a memo.
  const legacy = /^([^\r\n·]+) · ([^\r\n·]+)$/.exec(memo);
  return legacy ? { name: legacy[1].trim(), portion: legacy[2].trim(), memo: "" } : { name: "", portion: "", memo };
}

function groupGrowthMedications(entries) {
  const groups = [], medications = new Map();
  for (const entry of entries) {
    const key = /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time) && readGrowthMedication(entry)
      ? JSON.stringify([entry.babyId, entry.date, entry.time]) : "";
    const group = medications.get(key);
    if (group) group.push(entry);
    else {
      const next = [entry];
      groups.push(next);
      if (key) medications.set(key, next);
    }
  }
  return groups;
}

function growthMedicationDetail(entry) {
  const medication = readGrowthMedication(entry);
  return [medication?.name || "약 복용", medication?.portion].filter(Boolean).join(" · ");
}

function growthMedicationDoseHasNoUnit(dose) {
  return /^[0-9.,\s/⁄+−–~-]+$/.test(dose.normalize("NFKC"));
}

function growthMedicationFields(name, portion, memo = "") {
  const title = `약 복용 · ${name}`;
  const dose = portion.replace(/\s*\(단위 미입력\)$/, "").trim();
  const shownDose = growthMedicationDoseHasNoUnit(dose) ? `${dose} (단위 미입력)` : dose;
  const fields = [name && `약 이름: ${name}`, shownDose && `먹인 양: ${shownDose}`].filter(Boolean).join("\n");
  return {
    title: name && Array.from(title).length <= 60 ? title : "약 복용 기록",
    note: [fields, memo].filter(Boolean).join("\n\n"),
  };
}

function sameGrowthMedicationRecord(entry, original) {
  return entry?.id === original.id && entry.babyId === original.babyId
    && entry.category === original.category && entry.date === original.date && entry.time === original.time
    && entry.title === original.title && (entry.note || "") === (original.note || "");
}

async function updateGrowthMedication(edit, client, userId, householdId, current) {
  const { entry, fields } = edit;
  const { time, ...patch } = fields;
  if (time) patch.entry_time = time;
  const match = (query, snapshot) => {
    const scoped = query.eq("id", entry.id).eq("household_id", householdId).eq("baby_id", entry.babyId)
      .eq("category", entry.category).eq("entry_date", entry.date).eq("title", snapshot.title)
      .gte("entry_time", `${snapshot.time}:00`).lte("entry_time", `${snapshot.time}:59.999999`);
    return snapshot.note ? scoped.eq("note", snapshot.note) : scoped.or('note.is.null,note.eq.""');
  };
  try {
    const { data, error } = await withAuthRecovery(() => match(client.from("growth_entries").update(patch), entry)
      .select("id").maybeSingle(), client, userId, current);
    if (!error && data?.id === entry.id) return true;
  } catch { /* An interrupted response can arrive after the write. */ }
  if (!current()) return false;
  try {
    const { data, error } = await withAuthRecovery(() => match(client.from("growth_entries").select("id"), { ...entry, ...fields })
      .maybeSingle(), client, userId, current);
    return !error && data?.id === entry.id;
  } catch {
    return false;
  }
}

function openGrowthMedicationGroup(id) {
  const group = groupGrowthMedications(activeBabyEntries()).find((items) => items.some((entry) => entry.id === id));
  if (!group) return toast("수정할 기록을 찾지 못했어요");
  if (group.length === 1) return openGrowthDialog(group[0]);
  const dialog = $("#growthMedicationGroupDialog"), form = $("#growthMedicationGroupForm");
  if (dialog.open) return;
  const client = state.supabase, userId = state.session?.user?.id, householdId = state.household?.id;
  const babyId = state.activeBabyId, generation = bootstrapRequestId;
  const position = { x: window.scrollX, y: window.scrollY, view: state.activeView, babyId, householdId, userId };
  const current = () => dialog.open && state.supabase === client && state.session?.user?.id === userId
    && state.household?.id === householdId && state.activeBabyId === babyId && bootstrapRequestId === generation
    && !state.authTransitionPending;
  if (state.authTransitionPending || (client && (!householdId || !userId))) return toast("가족 정보를 불러온 후 다시 시도해 주세요");

  const fields = $("#growthMedicationGroupFields");
  const timeInput = $("#growthMedicationGroupTime");
  $("#growthMedicationGroupDate").textContent = group[0].date.replace(/-/g, ".");
  timeInput.value = group[0].time;
  fields.innerHTML = group.map((entry) => {
    const medication = readGrowthMedication(entry);
    return `<details class="medication-edit-item">
      <summary>${escapeHtml(growthMedicationDetail(entry))}</summary>
      <div class="form-row">
        <label>약 이름<input data-medication-name type="text" maxlength="100" autocomplete="off" value="${escapeHtml(medication.name)}"></label>
        <label>먹인 양 (선택)<input data-medication-portion type="text" maxlength="60" autocomplete="off" value="${escapeHtml(medication.portion.replace(/\s*\(단위 미입력\)$/, ""))}"></label>
      </div>
      <button type="button" class="text-button" data-medication-detail>상세 수정</button>
    </details>`;
  }).join("");
  const rows = [...fields.children].map((item, index) => ({
    item, entry: group[index], name: item.querySelector("[data-medication-name]"), portion: item.querySelector("[data-medication-portion]"),
  }));
  const changed = ({ name, portion }) =>
    name.value.trim() !== name.defaultValue.trim() || portion.value.trim() !== portion.defaultValue.trim();
  const pending = (row) => row.entry.time !== timeInput.value || changed(row);
  let saving = false;
  for (const row of rows) {
    row.item.querySelector("[data-medication-detail]").onclick = () => {
      if (!current() || saving) return;
      if (rows.some(pending)) return toast("바꾼 약 기록을 먼저 저장해 주세요");
      const latest = activeBabyEntries().find((entry) => entry.id === row.entry.id);
      if (!latest) return toast("수정할 기록을 찾지 못했어요");
      dialog.close();
      openGrowthDialog(latest);
    };
  }

  const contextEvents = ["family:auth-user-changed", "familybabychange", "familycontextchange"];
  const closeStale = (event) => { if (dialog.open && (event.type === "family:auth-user-changed" || !current())) dialog.close(); };
  contextEvents.forEach((type) => window.addEventListener(type, closeStale));
  dialog.oncancel = (event) => { if (saving) event.preventDefault(); };
  dialog.onclose = () => {
    if (dialog.open) return;
    contextEvents.forEach((type) => window.removeEventListener(type, closeStale));
    fields.replaceChildren();
    form.onsubmit = null;
    dialog.onclose = null;
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!current() || saving) return;
    const time = timeInput.value;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      timeInput.focus();
      return toast("복용 시간을 입력해 주세요");
    }
    const edits = rows.filter(pending).map((row) => {
      const fields = changed(row)
        ? growthMedicationFields(row.name.value.trim(), row.portion.value.trim(), readGrowthMedication(row.entry).memo) : {};
      if (row.entry.time !== time) fields.time = time;
      return { row, entry: row.entry, fields };
    });
    if (!edits.length) { dialog.close(); return; }
    const invalid = edits.find(({ row, fields }) => fields.note !== undefined
      && (!row.name.value.trim() || Array.from(fields.note).length > 1000));
    if (invalid) {
      invalid.row.item.open = true;
      invalid.row.name.focus();
      return toast("약 이름을 입력하고 길이를 확인해 주세요");
    }
    const controls = [...form.querySelectorAll("input, button")];
    saving = true;
    controls.forEach((control) => { control.disabled = true; });
    try {
      const outcomes = await Promise.all(edits.map((edit) => {
        const latest = state.growthEntries.find((entry) => entry.id === edit.entry.id);
        if (sameGrowthMedicationRecord(latest, { ...edit.entry, ...edit.fields })) return true;
        if (!sameGrowthMedicationRecord(latest, edit.entry)) return false;
        return client ? updateGrowthMedication(edit, client, userId, householdId, current) : true;
      }));
      if (!current()) return;
      const saved = edits.filter((_, index) => outcomes[index]);
      const byId = new Map(saved.map((edit) => [edit.entry.id, edit]));
      const next = state.growthEntries.map((entry) => {
        const edit = byId.get(entry.id);
        return edit && sameGrowthMedicationRecord(entry, edit.entry) ? { ...entry, ...edit.fields } : entry;
      });
      if (!client) localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify(next));
      state.growthEntries = next;
      for (const { row, fields } of saved) {
        row.entry = { ...row.entry, ...fields };
        row.name.defaultValue = row.name.value;
        row.portion.defaultValue = row.portion.value;
        row.item.querySelector("summary").textContent = growthMedicationDetail(row.entry);
      }
      if (saved.length) { renderGrowth(); window.FAMILY_CARE_WIDGET?.recordsChanged(); }
      if (saved.length === edits.length) {
        dialog.close();
        restoreGrowthPosition(position);
        toast(`약 기록 ${saved.length}개를 수정했어요`);
      } else if (saved.length) {
        toast(`${saved.length}개 수정했어요. 저장되지 않은 기록은 다시 확인해 주세요`);
      } else {
        toast("약 기록을 수정하지 못했어요. 기록을 다시 확인해 주세요");
      }
    } catch {
      if (current()) toast("약 기록을 저장하지 못했어요. 다시 시도해 주세요");
    } finally {
      saving = false;
      controls.forEach((control) => { control.disabled = false; });
    }
  };
  dialog.showModal();
}

function restoreGrowthPosition(position) {
  const current = () => position && state.activeView === position.view && state.activeBabyId === position.babyId
    && state.household?.id === position.householdId && state.session?.user?.id === position.userId;
  if (!current()) return;
  const restore = () => { if (current() && !$("#growthDialog").open) window.scrollTo({left: position.x, top: position.y, behavior: "instant"}); };
  restore(); requestAnimationFrame(() => { restore(); requestAnimationFrame(restore); });
}
function openGrowthDialog(entry = null, category = "첫 순간", quickKind = "", quickDraft = null) {
  growthDialogReturnPosition = { x: window.scrollX, y: window.scrollY, view: state.activeView,
    babyId: state.activeBabyId, householdId: state.household?.id, userId: state.session?.user?.id };
  if (!entry && !activeBaby()) { openBabyDialog(); toast("아기 프로필을 먼저 만들어주세요"); return; }
  $("#growthDialogTitle").textContent = entry ? "성장 기록 수정" : "새 성장 기록";
  $("#growthDialogEyebrow").textContent = `${activeBaby()?.name || "아기"} 성장일기`;
  resetGrowthPhotoDraft();
  growthPhotoDraft.existingPaths = [...(entry?.photoPaths || [])];
  growthPhotoDraft.existingUrls = [...(entry?.photoUrls || [])];
  $("#growthId").value = entry?.id || "";
  $("#growthEntryTitle").value = entry?.title || quickDraft?.title || "";
  $("#growthDate").value = entry?.date || dateKey(new Date());
  $("#growthTime").value = entry?.time || new Date().toTimeString().slice(0, 5);
  $("#growthCategory").value = entry?.category || category;
  $("#growthHeight").value = entry?.height || ""; $("#growthWeight").value = entry?.weight || ""; $("#growthHead").value = entry?.head || "";
  const feeding = entry || quickDraft;
  $("#growthFeedingMl").value = feeding?.feedingMl || "";
  $("#growthFeedingType").value = feeding?.feedingType || "";
  $("#growthFeedingSide").value = feeding?.feedingSide || "";
  $("#growthFeedingMinutes").value = feeding?.feedingMinutes || "";
  $("#growthSleepMinutes").value = entry?.sleepMinutes || "";
  $("#growthTemperature").value = entry?.temperature || ""; $("#growthDiaperKind").value = (entry || quickDraft)?.diaperKind || "";
  $("#growthSymptom").value = entry?.category === "건강·병원" ? ["아픔·보챔", "구토", "설사", "기침·콧물", "발진", "발열", "약 복용", "병원 방문", "기타"].find((symptom) => String(entry?.title || "").startsWith(symptom)) || "" : "";
  const medicationName = $("#growthMedicationName");
  const medicationPortion = $("#growthMedicationPortion");
  const medication = readGrowthMedication(entry || (quickKind === "medicine" ? {
    category: "건강·병원", title: quickDraft?.title, note: quickDraft?.recordNote,
  } : null));
  if (medicationName) medicationName.value = medication?.name || "";
  if (medicationPortion) medicationPortion.value = medication?.portion.replace(/\s*\(단위 미입력\)$/, "") || "";
  $("#growthNote").value = medication && medicationName ? medication.memo : entry?.note || quickDraft?.recordNote || "";
  if (medication) {
    $("#growthSymptom").value = "약 복용";
    if (medicationName) $("#growthEntryTitle").value = "";
  }
  if (quickKind === "solid") $("#growthFeedingType").value = "이유식";
  if (quickKind === "medicine") $("#growthSymptom").value = "약 복용";
  if (quickKind === "pumped") $("#growthFeedingType").value = "유축모유";
  if (quickKind === "formula") $("#growthFeedingType").value = "분유";
  syncGrowthFields(); renderGrowthPhotoPreview();
  $("#deleteGrowthButton").classList.toggle("visible", Boolean(entry));
  const dialog = $("#growthDialog");
  dialog.showModal();
  dialog.scrollTop = 0;
  const quickFocus = { breast: "#growthFeedingMinutes", pumped: "#growthFeedingMl", formula: "#growthFeedingMl", solid: "#growthNote", medicine: "#growthNote", diaper: "#growthDiaperKind" };
  focusOnDesktop($("#growthSymptom").value === "약 복용" && medicationName ? "#growthMedicationName" : quickFocus[quickKind] || "#growthEntryTitle");
}

function syncGrowthFields() {
  const category = $("#growthCategory").value;
  if (!$("#growthId").value && category === "수유·이유식" && ["", "모유"].includes($("#growthFeedingType").value) && $("#growthFeedingMinutes").value === "") $("#growthFeedingMinutes").value = 10;
  document.querySelectorAll("[data-growth-fields]").forEach((group) => { group.hidden = group.dataset.growthFields !== category; });
  const placeholders = { "수유·이유식": "예: 분유를 맛있게 먹었어요", "수면": "예: 낮잠을 푹 잤어요", "기저귀": "예: 기저귀 갈았어요", "건강·병원": "예: 예방접종 다녀왔어요", "성장": "예: 한 달 성장 측정", "첫 순간": "예: 처음으로 뒤집었어요" };
  $("#growthEntryTitle").placeholder = placeholders[category] || `오늘의 ${activeBaby()?.name || "아기"}를 적어주세요`;
}

function openBabyDialog(baby = null) {
  if (window.FAMILY_IOS_CARE && state.household && !window.FAMILY_IOS_CARE.allowed()) return window.FAMILY_IOS_CARE.change();
  $("#babyDialogTitle").textContent = baby ? "프로필 수정" : "아기 추가";
  $("#babySubmitButton").textContent = baby ? "변경사항 저장" : "프로필 만들기";
  $("#babyId").value = baby?.id || ""; $("#babyName").value = baby?.name || "";
  $("#babyBirthDate").value = baby?.birthDate || ""; $("#babyBirthTime").value = baby?.birthTime || "";
  $("#babySex").value = baby?.sex || ""; $("#babyBirthWeight").value = baby?.birthWeight || ""; $("#babyBirthHeight").value = baby?.birthHeight || "";
  $("#archiveBabyButton").classList.toggle("visible", Boolean(baby));
  $("#babyDialog").showModal(); focusOnDesktop("#babyName");
}

async function saveBaby(event) {
  event.preventDefault();
  if (babySaveInProgress) return;
  if (window.FAMILY_IOS_CARE && !window.FAMILY_IOS_CARE.allowed()) return toast("프로필에서 아이 정보 이용 설정을 확인해 주세요.");
  if (state.supabase && !state.household) { $("#babyDialog").close(); return toast("먼저 가족 공간을 만들어주세요"); }
  const isNew = !$("#babyId").value;
  const previous = state.babies.find((item) => item.id === $("#babyId").value);
  const baby = { id: $("#babyId").value || uid(), name: $("#babyName").value.trim(), birthDate: $("#babyBirthDate").value, birthTime: $("#babyBirthTime").value, sex: $("#babySex").value, birthWeight: numberOrNull($("#babyBirthWeight").value), birthHeight: numberOrNull($("#babyBirthHeight").value), archivedAt: previous?.archivedAt || null };
  const submit = $("#babySubmitButton");
  babySaveInProgress = true;
  submit.disabled = true;
  submit.setAttribute("aria-busy", "true");
  submit.textContent = "저장 중…";
  let legacyLinked = true;
  try {
    if (state.supabase && state.session) {
      const { error } = await withAuthRecovery(() => state.supabase.from("babies").upsert(toBabyRemote(baby)));
      if (error) return toast("아기 프로필을 저장하지 못했어요. DB 업데이트를 확인해 주세요");
      if (isNew && state.babies.length === 0) {
        const { error: linkError } = await withAuthRecovery(() => state.supabase.from("growth_entries").update({ baby_id: baby.id }).eq("household_id", state.household.id).is("baby_id", null));
        legacyLinked = !linkError;
      }
    }
    const index = state.babies.findIndex((item) => item.id === baby.id); if (index >= 0) state.babies[index] = baby; else state.babies.push(baby);
    if (isNew && state.babies.length === 1 && legacyLinked) state.growthEntries.forEach((entry) => { if (!entry.babyId) entry.babyId = baby.id; });
    state.activeBabyId = baby.id; try { localStorage.setItem(ACTIVE_BABY_KEY, baby.id); } catch { /* 현재 선택 유지 */ }
    if (!state.supabase) { persistLocalBabies(); localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify(state.growthEntries)); }
    $("#babyDialog").close(); renderGrowth();
    window.dispatchEvent(new CustomEvent('family:baby-saved', { detail: { babyId: baby.id, savedAt: new Date().toISOString() } }));
    toast(!legacyLinked ? "프로필은 저장했지만 이전 기록 연결에 실패했어요" : isNew ? `${baby.name}의 성장일기를 시작했어요` : "아기 프로필을 수정했어요");
  } finally {
    babySaveInProgress = false;
    submit.disabled = false;
    submit.setAttribute("aria-busy", "false");
    submit.textContent = $("#babyId").value ? "변경사항 저장" : "프로필 만들기";
  }
}

function persistLocalBabies() {
  localStorage.setItem(BABY_STORAGE_KEY, JSON.stringify([...state.babies, ...state.archivedBabies]));
}

function renderBabyArchiveCount() {
  const button = $("#openBabyArchiveButton");
  if (!button) return;
  button.querySelector("span").textContent = String(state.archivedBabies.length);
  button.classList.toggle("has-items", state.archivedBabies.length > 0);
}

function openBabyArchive() {
  const list = $("#babyArchiveList");
  list.innerHTML = state.archivedBabies.length
    ? state.archivedBabies
      .sort((a, b) => (b.archivedAt || "").localeCompare(a.archivedAt || ""))
      .map((baby) => `<article class="baby-archive-item"><span>${escapeHtml(baby.name.charAt(0))}</span><div><strong>${escapeHtml(baby.name)}</strong><small>${baby.birthDate.replaceAll("-", ".")} · 성장 기록 보존 중</small></div><button type="button" data-restore-baby="${escapeHtml(String(baby.id))}">복원</button></article>`).join("")
    : '<div class="baby-archive-empty"><strong>보관된 프로필이 없어요</strong><span>아카이브한 아기는 기록과 사진을 유지한 채 여기에 표시돼요.</span></div>';
  $("#babyArchiveDialog").showModal();
}

async function archiveBabyProfile() {
  const id = $("#babyId").value;
  const baby = state.babies.find((item) => item.id === id);
  if (!baby) return;
  if (careTimer?.babyId === id) return toast("진행 중인 돌봄 타이머를 먼저 멈춰주세요");
  if (!confirm(`${baby.name} 프로필을 아카이브할까요?\n성장 기록과 사진은 삭제되지 않으며 언제든 복원할 수 있어요.`)) return;
  const archivedAt = new Date().toISOString();
  if (state.supabase && state.session) {
    const { error } = await withAuthRecovery(() => state.supabase.from("babies").update({ archived_at: archivedAt, updated_at: archivedAt }).eq("id", id).eq("household_id", state.household.id));
    if (error) return toast("아카이브하지 못했어요. DB 업데이트를 확인해 주세요");
  }
  state.babies = state.babies.filter((item) => item.id !== id);
  state.archivedBabies.push({ ...baby, archivedAt });
  if (!state.supabase) persistLocalBabies();
  $("#babyDialog").close();
  selectInitialBaby();
  renderGrowth();
  window.dispatchEvent(new CustomEvent("familybabychange", { detail: { activeBabyId: state.activeBabyId } }));
  toast(`${baby.name} 프로필을 아카이브했어요`);
}

async function restoreBabyFromEvent(event) {
  const button = event.target.closest("[data-restore-baby]");
  if (!button) return;
  const id = button.dataset.restoreBaby;
  const baby = state.archivedBabies.find((item) => String(item.id) === id);
  if (!baby) return;
  button.disabled = true;
  if (state.supabase && state.session) {
    const { error } = await withAuthRecovery(() => state.supabase.from("babies").update({ archived_at: null, updated_at: new Date().toISOString() }).eq("id", baby.id).eq("household_id", state.household.id));
    if (error) { button.disabled = false; return toast("프로필을 복원하지 못했어요"); }
  }
  state.archivedBabies = state.archivedBabies.filter((item) => item.id !== baby.id);
  state.babies.push({ ...baby, archivedAt: null });
  if (!state.supabase) persistLocalBabies();
  state.activeBabyId = baby.id;
  localStorage.setItem(ACTIVE_BABY_KEY, baby.id);
  $("#babyArchiveDialog").close();
  renderGrowth();
  window.dispatchEvent(new CustomEvent("familybabychange", { detail: { activeBabyId: state.activeBabyId } }));
  toast(`${baby.name} 프로필을 복원했어요`);
}

function resetGrowthPhotoDraft() {
  growthPhotoDraft.newPhotos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
  growthPhotoDraft = { existingPaths: [], existingUrls: [], removedPaths: [], newPhotos: [] };
  $("#growthPhotos").value = "";
}

async function addGrowthPhotos(event) {
  const files = [...event.target.files]; event.target.value = "";
  if (!state.supabase || !state.household) return toast("사진은 로그인한 가족 공간에서 저장할 수 있어요");
  const available = MAX_GROWTH_PHOTOS - growthPhotoDraft.existingPaths.length - growthPhotoDraft.newPhotos.length;
  if (available <= 0) return toast("사진은 기록당 4장까지 올릴 수 있어요");
  for (const file of files.slice(0, available)) {
    if (!ALLOWED_GROWTH_PHOTO_TYPES.has(file.type)) { toast("JPG, PNG, WebP 또는 HEIC 사진만 올릴 수 있어요"); continue; }
    if (file.size > MAX_PHOTO_BYTES) { toast(`${file.name}은 10MB보다 커요`); continue; }
    const prepared = await prepareGrowthPhoto(file);
    growthPhotoDraft.newPhotos.push({ id: uid(), file: prepared, previewUrl: URL.createObjectURL(prepared) });
  }
  if (files.length > available) toast(`사진은 최대 ${MAX_GROWTH_PHOTOS}장까지 선택돼요`);
  renderGrowthPhotoPreview();
}

async function prepareGrowthPhoto(file) {
  if (!file.type.match(/^image\/(jpeg|png|webp)$/) || file.size < 600 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1) { bitmap.close(); return file; }
    const canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", .84));
    return blob || file;
  } catch { return file; }
}

function renderGrowthPhotoPreview() {
  const root = $("#growthPhotoPreview"); const items = [];
  growthPhotoDraft.existingPaths.forEach((path, index) => items.push({ type: "existing", key: path, url: growthPhotoDraft.existingUrls[index] }));
  growthPhotoDraft.newPhotos.forEach((photo) => items.push({ type: "new", key: photo.id, url: photo.previewUrl }));
  root.innerHTML = items.map((item) => `<figure class="growth-photo-item"><img src="${escapeHtml(item.url || "")}" alt="선택한 ${escapeHtml(activeBaby()?.name || "아기")} 사진" /><button type="button" data-photo-type="${item.type}" data-photo-key="${escapeHtml(item.key)}" aria-label="사진 제거">×</button></figure>`).join("");
  $("#growthPhotoAddButton").hidden = items.length >= MAX_GROWTH_PHOTOS;
}

function removeGrowthPhoto(event) {
  const button = event.target.closest("[data-photo-key]"); if (!button) return;
  if (button.dataset.photoType === "existing") {
    const index = growthPhotoDraft.existingPaths.indexOf(button.dataset.photoKey);
    if (index >= 0) { growthPhotoDraft.removedPaths.push(growthPhotoDraft.existingPaths[index]); growthPhotoDraft.existingPaths.splice(index, 1); growthPhotoDraft.existingUrls.splice(index, 1); }
  } else {
    const index = growthPhotoDraft.newPhotos.findIndex((photo) => photo.id === button.dataset.photoKey);
    if (index >= 0) { URL.revokeObjectURL(growthPhotoDraft.newPhotos[index].previewUrl); growthPhotoDraft.newPhotos.splice(index, 1); }
  }
  renderGrowthPhotoPreview();
}

async function createGrowthThumbnail(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .72));
  } catch { return null; }
  finally { bitmap?.close(); }
}

async function uploadGrowthPhotos(entryId, { client, householdId, userId, current, photos }) {
  const uploaded = [], attempted = [];
  const storage = client.storage.from(GROWTH_PHOTO_BUCKET);
  try {
    for (const photo of photos) {
      if (!current()) throw new Error('Family context changed');
      const type = photo.file.type || "image/jpeg";
      const extension = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("heic") ? "heic" : "jpg";
      const base = `${householdId}/${entryId}/${uid()}`;
      const thumbnail = await createGrowthThumbnail(photo.file);
      if (!current()) throw new Error('Family context changed');
      let path = `${base}.${extension}`;
      if (thumbnail && /^(jpg|png|webp)$/.test(extension)) {
        const candidate = `${base}--preview.${extension}`;
        const previewPath = window.FAMILY_DATA.thumbnailPath(candidate);
        attempted.push(previewPath);
        try {
          const { error } = await withAuthRecovery(() => {
            if (!current()) throw new Error('Family context changed');
            return storage.upload(previewPath, thumbnail, {contentType:'image/jpeg', cacheControl:'3600', upsert:false});
          }, client, userId, current);
          if (!current()) throw new Error('Family context changed');
          if (!error) path = candidate;
        } catch { /* A preview failure must not prevent saving the photo. */ }
      }
      if (!current()) throw new Error('Family context changed');
      attempted.push(path);
      const { error } = await withAuthRecovery(() => {
        if (!current()) throw new Error('Family context changed');
        return storage.upload(path, photo.file, {contentType:type, cacheControl:'3600', upsert:false});
      }, client, userId, current);
      if (error) throw error;
      if (!current()) throw new Error('Family context changed');
      uploaded.push(path);
    }
    return uploaded;
  } catch (error) {
    try { if (current() && attempted.length) await withAuthRecovery(() => storage.remove(attempted), client, userId, current); } catch { /* Preserve the upload error. */ }
    throw error;
  }
}

async function saveGrowthEntry(event) {
  event.preventDefault();
  if (growthSaveInProgress) return;
  const isNewEntry = !$("#growthId").value;
  const returnPosition = growthDialogReturnPosition;
  const client = state.supabase, userId = state.session?.user?.id, householdId = state.household?.id;
  const babyId = state.activeBabyId, contextGeneration = bootstrapRequestId, draft = growthPhotoDraft;
  const photos = [...draft.newPhotos], removedPaths = [...draft.removedPaths], existingPaths = [...draft.existingPaths];
  const form = $("#growthForm");
  const fields = [...form.querySelectorAll("input, select, textarea")].map((control) => ({ control, value: control.value }));
  const current = () => state.supabase === client && state.session?.user?.id === userId
    && state.household?.id === householdId && state.activeBabyId === babyId && bootstrapRequestId === contextGeneration
    && growthPhotoDraft === draft && fields.every(({ control, value }) => control.value === value)
    && photos.length === draft.newPhotos.length && photos.every((photo, index) => photo === draft.newPhotos[index])
    && removedPaths.length === draft.removedPaths.length && removedPaths.every((path, index) => path === draft.removedPaths[index])
    && existingPaths.length === draft.existingPaths.length && existingPaths.every((path, index) => path === draft.existingPaths[index]);
  setGrowthSaving(true);
  try {
    if (state.supabase && !state.household) { $("#growthDialog").close(); return toast("먼저 가족 공간을 만들어주세요"); }
    const category = $("#growthCategory").value;
    const symptom = category === "건강·병원" ? $("#growthSymptom").value : "";
    const medicationName = symptom === "약 복용" ? $("#growthMedicationName") : null;
    if (medicationName && !medicationName.value.trim()) {
      medicationName.focus();
      return toast("약 이름이나 종류를 입력해 주세요");
    }
    const note = $("#growthNote").value.trim();
    const medication = medicationName ? growthMedicationFields(
      medicationName.value.trim(), $("#growthMedicationPortion").value.trim(), note,
    ) : null;
    const solid = category === "수유·이유식" && $("#growthFeedingType").value === "이유식";
    const existing = state.growthEntries.find((item) => item.id === $("#growthId").value);
    const title = medication?.title || $("#growthEntryTitle").value.trim()
      || (symptom ? `${symptom} 기록` : solid ? "이유식 기록" : defaultGrowthTitle(category));
    const entry = {
    id: $("#growthId").value || uid(), babyId: existing?.babyId || state.activeBabyId, createdAt: existing ? existing.createdAt : new Date().toISOString(), title,
    date: $("#growthDate").value, time: $("#growthTime").value, category,
    height: category === "성장" ? numberOrNull($("#growthHeight").value) : null,
    weight: category === "성장" ? numberOrNull($("#growthWeight").value) : null,
    head: category === "성장" ? numberOrNull($("#growthHead").value) : null,
    feedingMl: category === "수유·이유식" ? numberOrNull($("#growthFeedingMl").value) : null,
    feedingType: category === "수유·이유식" ? $("#growthFeedingType").value : "",
    feedingSide: category === "수유·이유식" && !solid ? $("#growthFeedingSide").value : "",
    feedingMinutes: category === "수유·이유식" && !solid ? numberOrNull($("#growthFeedingMinutes").value) : null,
    sleepMinutes: category === "수면" ? numberOrNull($("#growthSleepMinutes").value) : null,
    temperature: category === "건강·병원" ? numberOrNull($("#growthTemperature").value) : null,
    diaperKind: category === "기저귀" ? $("#growthDiaperKind").value : "",
    note: medication?.note ?? note, photoPaths: [...growthPhotoDraft.existingPaths], photoUrls: [...growthPhotoDraft.existingUrls],
    };
    let uploadedPaths = [];
    if (client && userId) {
      try { uploadedPaths = await uploadGrowthPhotos(entry.id, { client, householdId, userId, current, photos }); }
      catch { if (current()) toast("사진을 올리지 못했어요. 다시 시도해 주세요"); return; }
      if (!current()) return;
      entry.photoPaths.push(...uploadedPaths);
      const payload = toGrowthRemote(entry);
      const { error } = await withAuthRecovery(() => client.from("growth_entries").upsert(payload), client, userId, current);
      if (!current()) return;
      if (error) {
        if (uploadedPaths.length) await withAuthRecovery(() => client.storage.from(GROWTH_PHOTO_BUCKET).remove(window.FAMILY_DATA.photoStoragePaths(uploadedPaths)), client, userId, current);
        if (!current()) return;
        return toast("성장 기록을 저장하지 못했어요. DB 업데이트를 확인해 주세요");
      }
      if (removedPaths.length) {
        try {
          await window.FAMILY_DATA.removeUnreferencedGrowthPhotos({
            supabase: client, householdId, paths: removedPaths,
            run: (operation) => withAuthRecovery(operation, client, userId, current), isCurrent: current,
          });
        }
        catch (error) { console.warn("성장 사진 정리 실패", error); }
        if (!current()) return;
      }
      try {
        await hydrateGrowthPhotoUrls([entry]);
      } catch (error) {
        // The row and its files are already committed. A temporary signed URL
        // failure must not turn a successful save into a duplicate retry.
        entry.photoUrls = [];
        console.warn("성장 사진 미리보기 주소를 불러오지 못했어요", error);
      }
    }
    if (!current()) return;
    const index = state.growthEntries.findIndex((item) => item.id === entry.id); if (index >= 0) state.growthEntries[index] = entry; else state.growthEntries.push(entry);
    if (!state.supabase) localStorage.setItem(GROWTH_STORAGE_KEY, JSON.stringify(state.growthEntries));
    if (isNewEntry) dispatchGrowthEntrySaved(entry);
    else window.FAMILY_CARE_WIDGET?.recordsChanged();
    resetGrowthPhotoDraft();
    $("#growthDialog").close();
    renderGrowth();
    if (isNewEntry) showGrowthComplete(`${activeBaby()?.name || "아기"}의 성장 기록을 안전하게 저장했어요.`);
    else { restoreGrowthPosition(returnPosition); toast("성장 기록을 수정했어요"); }
  } catch (error) {
    console.error(error);
    if (current()) toast("성장 기록을 저장하지 못했어요. 다시 시도해 주세요");
  } finally {
    setGrowthSaving(false);
  }
}
function numberOrNull(value) { return value === "" ? null : Number(value); }
function openAccountDialog() { renderAccount(); $("#accountDialog").showModal(); }
function currentNotificationRole() {
  const role = state.session?.user?.user_metadata?.family_role;
  return NOTIFICATION_ROLES.includes(role) ? role : "";
}
async function saveNotificationRole(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const role = form.querySelector("select")?.value || "";
  if (!NOTIFICATION_ROLES.includes(role)) return toast("엄마 또는 아빠를 선택해 주세요");
  const button = form.querySelector("button");
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "저장 중…";
  }
  try {
    const metadata = { ...(state.session.user.user_metadata || {}), family_role: role };
    const { data, error } = await state.supabase.auth.updateUser({ data: metadata });
    if (error) throw error;
    if (data?.user) state.session.user = data.user;
    toast(`알림 호칭을 ${role}로 저장했어요`);
  } catch (error) {
    console.error("알림 호칭 저장 실패", error);
    toast("알림 호칭을 저장하지 못했어요. 다시 시도해 주세요");
  } finally {
    if (button) {
      button.disabled = false;
      button.setAttribute("aria-busy", "false");
      button.textContent = "저장";
    }
  }
}
async function signOutCurrentUser(button = null) {
  await window.FAMILY_NATIVE_AUTH?.cancel();
  if (!state.supabase || !state.session) return false;
  const originalLabel = button?.textContent || "로그아웃";
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "로그아웃 중…";
  }
  try {
    const { error } = await state.supabase.auth.signOut();
    if (error) throw error;
    $("#accountDialog")?.close();
    return true;
  } catch (error) {
    console.error("로그아웃 실패", error);
    toast("로그아웃하지 못했어요. 다시 시도해 주세요");
    return false;
  } finally {
    if (button) {
      button.disabled = false;
      button.setAttribute("aria-busy", "false");
      button.textContent = originalLabel;
    }
  }
}
function renderAccount() {
  const root = $("#accountContent");
  if (DEMO_MODE) {
    root.innerHTML = `<div class="account-card"><strong>테스트 관리자 · 가상 로그인</strong><p>이 화면의 일정과 성장 기록은 테스트 전용 로컬 공간에만 저장됩니다. Supabase와 실제 가족 DB에는 연결하지 않습니다.</p></div><div class="account-demo-actions"><button class="demo-reset-button" id="resetDemoModeButton" type="button">가상 데이터 초기화</button><button class="demo-exit-button" id="accountExitDemoModeButton" type="button">테스트 종료</button></div>`;
    $("#resetDemoModeButton").addEventListener("click", resetDemoMode);
    $("#accountExitDemoModeButton").addEventListener("click", exitDemoMode);
    return;
  }
  if (!state.supabase) { root.innerHTML = `<div class="account-card"><strong>이 기기에 안전하게 저장 중</strong><p>현재 일정은 이 브라우저에만 저장됩니다. 가족과 함께 쓰려면 README의 Supabase 연결을 완료해 주세요.</p></div>`; return; }
  if (!state.session) {
    root.innerHTML = `<button class="oauth-button" id="accountGoogleSignIn" type="button"><span class="google-mark">G</span>Google로 계속하기</button><div class="auth-divider"><span>또는 이메일로</span></div><div class="account-card"><strong>이메일로 시작하기</strong><p>로그인 링크를 보내드려요. 비밀번호는 필요 없습니다.</p><form class="account-form" id="loginForm"><input type="email" name="email" autocomplete="email" placeholder="name@example.com" required /><button>로그인 링크 받기</button></form></div>`;
    $("#accountGoogleSignIn").addEventListener("click", signInWithGoogle); $("#loginForm").addEventListener("submit", sendMagicLink); return;
  }
  if (!state.household) {
    root.innerHTML = `<div class="account-card"><strong>새 가족 공간 만들기</strong><form class="account-form" id="createHouseholdForm"><input id="householdName" placeholder="예: 하늘이네" required /><button>만들기</button></form></div><div class="account-card"><strong>초대 코드로 참여하기</strong><form class="account-form" id="joinHouseholdForm"><input id="inviteCode" placeholder="초대 코드" maxlength="32" required /><button>참여하기</button></form></div><button class="secondary-button" id="logoutButton">로그아웃</button>`;
    $("#createHouseholdForm").addEventListener("submit", createHousehold); $("#joinHouseholdForm").addEventListener("submit", joinHousehold); $("#logoutButton").addEventListener("click", (event) => signOutCurrentUser(event.currentTarget)); return;
  }
  const role = currentNotificationRole();
  root.innerHTML = `<div class="account-card"><strong>${escapeHtml(state.household.name)}</strong><p>가족에게 아래 초대 코드를 알려주세요.</p><div class="invite-code">${state.household.invite_code}</div></div><div class="account-card"><strong>알림에 표시할 호칭</strong><p>기록 알림에 누가 기록했는지 표시해요.</p><form class="account-form" id="notificationRoleForm"><label>내 호칭<select aria-label="알림에 표시할 호칭"><option value="">선택해 주세요</option><option value="엄마"${role === "엄마" ? " selected" : ""}>엄마</option><option value="아빠"${role === "아빠" ? " selected" : ""}>아빠</option></select></label><button type="submit">저장</button></form></div><button class="secondary-button" id="logoutButton">로그아웃</button>`;
  $("#notificationRoleForm").addEventListener("submit", saveNotificationRole);
  $("#logoutButton").addEventListener("click", (event) => signOutCurrentUser(event.currentTarget));
}
function authRedirectUrl() { return window.FAMILY_NATIVE_AUTH?.redirectUrl || `${location.origin}${location.pathname}`; }
async function signInWithGoogle() {
  if (window.FAMILY_NATIVE_AUTH) {
    const { error } = await window.FAMILY_NATIVE_AUTH.signInWithGoogle(state.supabase);
    if (error) toast("Google 로그인을 시작하지 못했어요");
    return;
  }
  const { error } = await state.supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: authRedirectUrl() } });
  if (error) toast("Google 로그인을 시작하지 못했어요");
}
async function sendMagicLink(event) {
  event.preventDefault();
  const email = event.currentTarget.querySelector('input[type="email"]').value;
  const { error } = window.FAMILY_NATIVE_AUTH
    ? await window.FAMILY_NATIVE_AUTH.sendMagicLink(state.supabase, email)
    : await state.supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: authRedirectUrl() } });
  if (error) return toast("로그인 링크를 보내지 못했어요");
  toast("이메일을 확인해 주세요"); event.currentTarget.reset();
}
async function createHousehold(event) { event.preventDefault(); const { error } = await withAuthRecovery(() => state.supabase.rpc("create_household", { household_name: $("#householdName").value.trim() })); if (error) return toast("가족 공간을 만들지 못했어요"); await bootstrapData(); renderAccount(); toast("가족 공간을 만들었어요"); }
async function joinHousehold(event) { event.preventDefault(); const { data, error } = await withAuthRecovery(() => state.supabase.rpc("join_household", { code: $("#inviteCode").value.trim().toUpperCase() })); if (error || !data) return toast("초대 코드가 만료됐거나 시도 횟수를 초과했어요"); await bootstrapData(); renderAccount(); toast("가족 공간에 참여했어요"); }

init().catch((error) => {
  console.error("가족 앱 시작 실패", error);
  state.authReady = true;
  updateAuthGate();
  $("#familyStartupStatus").textContent = "화면을 불러오지 못했어요. 새로고침해 주세요.";
});
