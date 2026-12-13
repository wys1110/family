window.FAMILY_CONFIG = {
  kakaoMapsJavaScriptKey: "41fe2b837588bbcc2e61c0a1eb45edb4",
  supabaseUrl: "https://ljutcgmgtqfkwkxdbiyb.supabase.co",
  supabaseAnonKey: ["sb", "publishable", "PlEeuwC", "", "Ft2Gtv3iT4OcA", "hV461WbY"].join("_"),
};

(() => {
  // 제품 결정: 앱처럼 고정된 화면 비율을 유지하도록 사용자가 확대 차단을 요청했다.
  // 접근성 개선 작업에서도 명시적인 변경 요청 없이는 이 동작을 제거하지 않는다.
  const viewportMeta = document.querySelector('meta[name="viewport"]');
  if (viewportMeta) {
    viewportMeta.content = "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
  }

  const preventViewportZoom = (event) => event.preventDefault();
  document.addEventListener("gesturestart", preventViewportZoom, { passive: false });
  document.addEventListener("gesturechange", preventViewportZoom, { passive: false });
  document.addEventListener("gestureend", preventViewportZoom, { passive: false });

  const demoMode = window.FAMILY_DEMO_MODE === true;
  // Old activation bookmarks now open the same player as the regular app link.
  if (/^#lullaby=[a-f0-9]{64}$/.test(window.location.hash)) {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
  const themeStorageKey = demoMode ? "family-demo-theme-v1" : "family-theme-v1";
  const themeChoiceStorageKey = demoMode ? "family-demo-theme-choice-v1" : "family-theme-choice-v1";
  const themeV2Choice = new URLSearchParams(window.location.search).get("theme-v2");
  if (themeV2Choice === "1") document.documentElement.dataset.familyThemeV2 = "true";
  if (themeV2Choice === "0") delete document.documentElement.dataset.familyThemeV2;
  const themeColors = {
    white: "#f7f7f5",
    black: "#050505",
  };
  const themeCssAliases = { black: "night" };
  let initialTheme = "white";
  const validInitialThemes = ["white", "black"];
  try {
    const storedChoice = localStorage.getItem(themeChoiceStorageKey);
    const storedTheme = localStorage.getItem(themeStorageKey);
    const candidate = storedChoice || storedTheme;
    if (validInitialThemes.includes(candidate)) initialTheme = candidate;
  } catch { /* 기본 테마 사용 */ }
  document.documentElement.dataset.familyTheme = themeCssAliases[initialTheme] || initialTheme;
  document.documentElement.dataset.familyThemeChoice = initialTheme;
  document.documentElement.style.colorScheme = ["night", "black"].includes(initialTheme) ? "dark" : "light";
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.content = themeColors[initialTheme];

  // Render the refresh action synchronously from config.js so it cannot disappear
  // when a versioned module is delayed, stale, or temporarily fails to load on iOS.
  const installRefreshFallback = () => {
    const pageBody = document.body;
    if (!pageBody) return;

    let button = document.querySelector('[data-refresh-module]');
    if (!button) {
      button = document.createElement("button");
      button.id = "refreshButton";
      button.className = "refresh-button";
      button.type = "button";
      button.dataset.refreshModule = "";
      button.setAttribute("aria-label", "페이지 완전 새로고침");
      button.setAttribute("title", "완전 새로고침");
      button.innerHTML = '<span aria-hidden="true">↻</span>';
    }

    if (button.parentElement !== pageBody) pageBody.appendChild(button);
    button.hidden = false;
    button.removeAttribute("aria-hidden");
    if (button.dataset.refreshFallbackBound === "true") return;
    button.dataset.refreshFallbackBound = "true";

    button.addEventListener("click", async () => {
      // refresh-button.js owns the click after it hydrates the fallback shell.
      if (button.dataset.refreshHydrated === "true" || button.disabled) return;
      button.disabled = true;
      button.classList.add("refreshing");
      button.setAttribute("aria-busy", "true");

      try {
        if ("serviceWorker" in navigator) {
          await Promise.race([
            navigator.serviceWorker.getRegistration().then(async (registration) => {
              if (!registration) return;
              await registration.update();
              registration.waiting?.postMessage({ type: "SKIP_WAITING" });
            }),
            new Promise((resolve) => window.setTimeout(resolve, 900)),
          ]);
        }

        try { sessionStorage.setItem("family-refresh-complete-v1", "1"); }
        catch { /* 세션 저장이 막혀도 페이지는 다시 읽기 */ }

        const target = new URL(window.location.href);
        target.searchParams.delete("__appv");
        target.searchParams.set("__refresh", `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
        window.location.replace(target.href);
      } catch (error) {
        console.error("페이지 완전 새로고침 fallback 실패", error);
        window.location.reload();
      }
    });
  };
  installRefreshFallback();

  const modules = [
    { name: "family-auth", version: "20261013-code-reliability-v1", style: false },
    { name: "growth-delete-sync", version: "20261031-swipe-delete-v1" },
    { name: "calendar-swipe", version: "20260801-month-picker-v1" },
    { name: "lullaby", version: "20261126-lullaby-playback-v2", style: false },
    { name: "english-stories", version: "20261130-painted-sock-v1" },
    { name: "photo-viewer-navigation", version: "20260716-swipe-buttons" },
    { name: "feeding-pattern-split", version: "20261212-medication-group-v1" },
    { name: "care-time-emphasis", version: "20261212-medication-group-v1" },
    { name: "care-ring-timeline", version: "20261206-care-day-mode-switch-v1" },
    { name: "care-date-nav-position", version: "20260718-above-timeline-v1", style: false },
    { name: "care-pattern-view-mode", version: "20260717-day-mode-v2", script: false },
    { name: "growth-dedup", version: "20260919-compact-v1" },
    { name: "growth-filter-default", version: "20260720-today-v1", style: false },
    { name: "quick-record-icons", version: "20260719-v1", style: false },
    { name: "feature-request", version: "20261013-view-storage-v1" },
    { name: "refresh-button", version: "20260722-bottom-refresh-v6" },
    { name: "sticky-tabs", version: "20260722-utility-clearance-v1" },
    { name: "family-permissions", version: "20260805-family-permissions-v1", style: false },
    { name: "settings", version: "20261213-download-settings-v1" },
    { name: "family-backup-media", version: "20261018-startup-review-v1", style: false },
    { name: "family-journal", version: "20261206-feeding-volume-v1" },
    { name: "settings-backup", version: "20260913-records-v1", style: false },
    { name: "settings-family-management", version: "20261213-family-space-v2" },
    { name: "settings-data-export", version: "20260913-records-v1", style: false },
    { name: "family-profile", version: "20260722-photo-upload-v3" },
    { name: "settings-refresh", version: "20260722-persistent-v2" },
    { name: "settings-layout-polish", version: "20260824-event-change-push-v1", script: false },
    { name: "calendar-font-settings", version: "20260805-toolbar-v1", style: false },
    { name: "feeding-reminder", version: "20261023-family-review-fixes-v1" },
    { name: "daily-briefing", version: "20261014-mobile-copy-v1" },
    { name: "event-change-push", version: "20260830-auth-recovery-v2", style: false },
    { name: "app-update", version: "20261124-manifest-cache-key-v1", style: false },
    { name: "tab-emojis", version: "20261018-parenting-chat-v1" },
    { name: "family-utility", version: "20260805-family-utility-v1", style: false },
    { name: "family-todo", version: "20261129-family-labels-v1" },
    { name: "notification-center", version: "20261112-event-save-context-v3" },
    { name: "family-onboarding", version: "20260830-auth-recovery-v2" },
    { name: "family-search", version: "20260805-family-search-v1" },
    { name: "adaptive-feeding", version: "20261212-medication-group-v1" },
    { name: "feeding-quick-unified", version: "20261206-diaper-choice-v1" },
    { name: "care-entry-edit-fix", version: "20261212-medication-group-v1" },
    { name: "feeding-stepper-fix", version: "20260717-button-handler-v1", style: false },
    { name: "feeding-db-compat", version: "20260717-db-check-fix-v1", style: false },
    { name: "responsive-layout", version: "20261005-core-quality-v5", script: false },
    { name: "responsive-modules", version: "20260716-desktop-v1", script: false },
    { name: "growth-layout", version: "20261212-medication-group-time-v1", script: false },
    { name: "growth-dialog-simple", version: "20261206-medication-editor-v1", style: false },
    { name: "growth-photo-recovery", version: "20261013-speed-v1", style: false },
    { name: "sheet-form-system", version: "20260718-form-redesign-v1", script: false },
    { name: "daily-intake-summary", version: "20261206-feeding-volume-v1" },
    { name: "weekly-care-summary", version: "20261206-feeding-volume-v1" },
    { name: "weekly-care-extra-feeding", version: "20260806-health-pattern-v1", script: false },
    { name: "premium-ui", version: "20261013-code-reliability-v1", script: false },
    { name: "growth-edit-sheet-polish", version: "20260722-measurement-focus-v2", script: false },
    { name: "date-time-system", version: "20260718-all-fields-v1", script: false },
    { name: "care-timeline-dedup", version: "20260718-remove-duplicate-summary-v1", style: false },
    { name: "growth-summary-remove", version: "20260718-remove-care-summary-v1", script: false },
    { name: "typography-system", version: "20261204-split-font-v1", script: false },
    { name: "calendar-event-range", version: "20260720-mobile-font-step-up-v5", script: false },
    { name: "daily-verse-typography", version: "20260718-font-v2", script: false },
    { name: "growth-width-fix", version: "20260718-mobile-overflow-v1", script: false },
    { name: "growth-inline-chart", version: "20261208-growth-chart-selection-v1" },
    { name: "growth-inline-visual-polish", version: "20260722-header-meta-v2", script: false },
    { name: "growth-inline-approved-polish", version: "20260722-legend-stack-v1", script: false },
    { name: "invite-link", version: "20261213-family-space-v2" },
    { name: "page-header-spacing", version: "20260722-verse-unified-v1", script: false },
    { name: "event-dialog-polish", version: "20260720-v1", script: false },
    { name: "care-timeline-contrast", version: "20260720-night-legibility-v1", script: false },
    { name: "night-theme-polish", version: "20260722-growth-restraint-v1" },
    { name: "growth-care-color-polish", version: "20260720-feeding-diaper-v2", script: false },
    { name: "night-care-pattern-polish", version: "20260806-health-pattern-v1", script: false },
    { name: "night-feature-request-polish", version: "20260722-layout-harmony-v1", script: false },
    { name: "night-english-story-polish", version: "20260720-v1", script: false },
    { name: "event-dialog-layout-polish", version: "20260720-v2", script: false },
    { name: "event-dialog-frame-polish", version: "20261127-event-update-header", script: false },
    { name: "tab-interaction-fix", version: "20261005-core-quality-v5" },
    { name: "care-color-separation", version: "20261012-hourly-record-emojis-v1", script: false },
    { name: "night-page-palette", version: "20260824-event-change-push-v1", script: false },
    { name: "monochrome-theme", version: "20260830-black-empty-card-v1", script: false },
    { name: "black-theme-final", version: "20261005-core-quality-v5", script: false },
    { name: "theme-v2", version: "20260824-event-change-push-v1", script: false },
    { name: "mobile-demo-calendar-polish", version: "20260803-v1", script: false },
    { name: "calendar-mobile-polish", version: "20260914-calendar-position-v1", script: false },
    { name: "family-wallpapers", version: "20260914-original-photo-v2", script: false },
    { name: "wallpaper-editor", version: "20260815-v1" },
    { name: "motion-system", version: "20260915-tab-position-v1" },
    { name: "family-admin", version: "20261018-startup-review-v1", style: false },
    { name: "deferred-tabs", version: "20261213-family-exit-v1", style: false },
    { name: "compact-family", version: "20261206-feeding-volume-v1" },
    { name: "care-widget", version: "20261213-care-clock-v1", style: false, script: ["ios", "android"].includes(window.Capacitor?.getPlatform?.()) },
    { name: "sleep-live-activity", version: "20261106-sleep-progress-v2", style: false },
    { name: "family-sleep", version: "20261213-widget-v1", style: false },
    { name: "live-sleep-pattern", version: "20261106-live-sleep-v1", style: false },
    { name: "growth-swipe-delete", version: "20261212-medication-group-v1" },
    { name: "nova-family", version: "20261206-compact-growth-details-v1" },
    { name: "travel-sharing", version: "20261129-travel-comments-v1", style: false },
    { name: "travel-data", version: "20261129-upcoming-plans-v1", style: false },
    { name: "travel-comments", version: "20261129-travel-comments-v1", style: false },
    { name: "travel-management", version: "20261129-upcoming-plans-v1", style: false },
    { name: "parenting-context", version: "20261206-feeding-volume-v1", style: false },
    { name: "parenting-history", version: "20261117-account-isolation-v1", style: false },
    { name: "parenting-assistant", version: "20261117-account-isolation-v1" },
    { name: "travel", version: "20261129-upcoming-plans-v1" },
    { name: "simple-family", version: "20261213-download-settings-v1" },
  ];

  const deferredGroups = {
    assistant: ['parenting-context', 'parenting-history', 'parenting-assistant'],
    english: ['english-stories', 'english-story-name'],
    settings: ['family-backup-media', 'settings-backup', 'settings-family-management', 'settings-data-export', 'feature-request'],
    admin: ['admin-resource-usage', 'platform-request-admin', 'admin-recent-activity', 'admin-ops'],
    travel: ['travel-data', 'travel-comments', 'travel-management', 'travel'],
  };
  const deferredNames = new Set(Object.values(deferredGroups).flat());
  const extraModules = [
    {name:'english-story-name', version:'20261129-family-labels-v1'},
    {name:'admin-resource-usage', version:'20260830-auth-recovery-v2'},
    {name:'platform-request-admin', version:'20260830-auth-recovery-v2'},
    {name:'admin-recent-activity', version:'20260830-auth-recovery-v2'},
    {name:'admin-ops', version:'20260830-auth-recovery-v2', style:false},
  ];

  window.FAMILY_MODULE_SIGNATURE = [...modules, ...extraModules].map(({ name, version }) => `${name}@${version}`).join("|");

  const coreDesignModule = modules.find(module => module.name === "simple-family");
  const styleLoads = new Map();
  const moduleStylesheet = name => document.querySelector(`link[data-module="${name}"]`);
  const loadStylesheet = ({ name, version }, stylesheet = moduleStylesheet(name)) => {
    if (!stylesheet) return Promise.reject(new Error(`Missing stylesheet for ${name}`));
    if (styleLoads.has(name)) return styleLoads.get(name);
    const promise = new Promise((resolve, reject) => {
      const clearHandlers = () => { stylesheet.onload = null; stylesheet.onerror = null; };
      stylesheet.onload = () => { clearHandlers(); resolve(); };
      stylesheet.onerror = () => {
        clearHandlers();
        stylesheet.removeAttribute("href");
        styleLoads.delete(name);
        reject(new Error(`Failed to load ${name}.css`));
      };
      stylesheet.href = `${name}.css?v=${version}`;
    });
    styleLoads.set(name, promise);
    return promise;
  };

  modules.filter((module) => module.style !== false).forEach(({ name, version }) => {
    if (moduleStylesheet(name)) return;
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.dataset.module = name;
    // Reserve cascade order without requesting styles for unopened tabs.
    if (name === coreDesignModule.name) {
      // Start before auth/data loading. The core loader owns error reporting and retry.
      loadStylesheet(coreDesignModule, stylesheet).catch(() => {});
    } else if (!deferredNames.has(name)) stylesheet.href = `${name}.css?v=${version}`;
    document.head.appendChild(stylesheet);
  });

  if (!document.querySelector('style[data-module="navigation-layout"]')) {
    const navigationStyle = document.createElement("style");
    navigationStyle.dataset.module = "navigation-layout";
    navigationStyle.textContent = `
      .view-tabs { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-columns: none; }
      .view-tab { padding-inline: .18rem; font-size: 10px; white-space: nowrap; }
      @media (min-width: 768px) {
        .view-tab { min-height: 46px; padding-inline: 10px; font-size: 14px; }
      }
    `;
    document.head.appendChild(navigationStyle);
  }

  if (!document.querySelector('style[data-module="calendar-date-selection"]')) {
    const calendarDateSelectionStyle = document.createElement("style");
    calendarDateSelectionStyle.dataset.module = "calendar-date-selection";
    calendarDateSelectionStyle.textContent = `
      .calendar-event-bar {
        pointer-events: none;
        cursor: default;
      }
    `;
    document.head.appendChild(calendarDateSelectionStyle);
  }

  if (!document.querySelector('style[data-module="growth-history-add-hide"]')) {
    const growthHistoryAddHideStyle = document.createElement("style");
    growthHistoryAddHideStyle.dataset.module = "growth-history-add-hide";
    growthHistoryAddHideStyle.textContent = `
      .growth-inline-history-footer > [data-growth-inline-action="add"] {
        display: none !important;
      }
      .growth-inline-history-footer:not(:has([data-growth-inline-history-toggle])) {
        display: none;
      }
    `;
    document.head.appendChild(growthHistoryAddHideStyle);
  }

  const loadScript = ({ name, version }) => new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-module="${name}"]`)) return resolve();
    const script = document.createElement("script");
    script.src = `${name}.js?v=${version}`;
    script.dataset.module = name;
    // Dynamic scripts are async by default. Disabling async lets the browser
    // download them together while still applying compatibility patches in
    // the declared order.
    script.async = false;
    script.onload = resolve;
    script.onerror = () => {
      console.error(`가족 앱 모듈을 불러오지 못했어요: ${name}`);
      script.remove();
      reject(new Error(`Failed to load ${name}`));
    };
    document.body.appendChild(script);
  });

  let initialView = null;
  try { initialView = localStorage.getItem(demoMode ? "family-demo-active-view-v1" : "family-active-view-v1"); } catch { /* Default view. */ }
  const deferredLoads = new Map();
  window.FAMILY_DEFERRED_MODULES = {
    groups: deferredGroups,
    initialView,
    prepare: view => {
      const styles = [];
      for (const name of deferredGroups[view]) {
        const module = [...modules, ...extraModules].find(item => item.name === name);
        const stylesheet = moduleStylesheet(name);
        if (stylesheet) styles.push(loadStylesheet(module, stylesheet));
        if (document.querySelector(`link[data-module-preload="${name}"]`)) continue;
        const preload = document.createElement("link");
        preload.rel = "preload";
        preload.as = "script";
        preload.href = `${name}.js?v=${module.version}`;
        preload.dataset.modulePreload = name;
        document.head.appendChild(preload);
      }
      return Promise.all(styles);
    },
    load: name => {
      if (deferredLoads.has(name)) return deferredLoads.get(name);
      const module = [...modules, ...extraModules].find(item => item.name === name);
      if (!module) return Promise.reject(new Error('Unknown module'));
      const promise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = `${name}.js?v=${module.version}`; script.dataset.module = name; script.async = false;
        script.onload = resolve;
        script.onerror = () => { script.remove(); deferredLoads.delete(name); reject(new Error(`Failed to load ${name}`)); };
        document.body.appendChild(script);
      });
      deferredLoads.set(name, promise); return promise;
    },
  };

  document.addEventListener('click', event => {
    if (event.target.closest?.('.view-tab[data-view]')) window.FAMILY_DEFERRED_MODULES.initialView = null;
  }, true);

  let startModules;
  window.FAMILY_MODULES_READY = new Promise((resolve) => {
    startModules = async () => {
      if (document.documentElement.dataset.familyModulesLoading) return;
      document.documentElement.dataset.familyModulesLoading = "true";
      const scripts = modules.filter((module) => module.script !== false && !deferredNames.has(module.name));
      const results = await Promise.allSettled([loadStylesheet(coreDesignModule), ...scripts.map(loadScript)]);
      if (results.some((result) => result.status === "rejected")) {
        delete document.documentElement.dataset.familyModulesLoading;
        if (typeof toast === "function") {
          toast("일부 기능을 불러오지 못했어요. 다시 시도해 주세요", {
            label: "다시 시도",
            run: startModules,
          });
          clearTimeout(toast.timer);
        }
        return;
      }
      document.documentElement.dataset.familyModulesReady = "true";
      resolve();
    };
  });

  if (window.__familyCoreReady) startModules();
  else window.addEventListener("family:core-ready", startModules, { once: true });
})();
