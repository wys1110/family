(() => {
  const cap = window.Capacitor;
  if (cap?.getPlatform?.() !== 'ios') return;
  const plugin = cap.Plugins?.CareWidget || cap.registerPlugin?.('CareWidget');
  if (!plugin?.publishCalendar || !plugin?.clearCalendar) return;
  const state = window.FAMILY_APP_STATE;
  let scope = null, pending = Promise.resolve(), queued = false, previous = null, version = 0;
  let wantsCalendar = false, booted = false;

  const active = () => !window.FAMILY_DEMO_MODE && !state.authTransitionPending && state.supabase
    && state.session?.user?.id && state.household?.id
    ? JSON.stringify([state.session.user.id, state.household.id]) : null;
  const call = (fn) => { pending = pending.then(fn).catch(() => { previous = null; }); };
  function clear() {
    version++;
    scope = null;
    previous = null;
    call(() => plugin.clearCalendar());
  }

  function refresh() {
    if (queued || !scope || active() !== scope) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (!scope || active() !== scope) return;
      const generation = version;
      const now = new Date();
      const days = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index);
        const key = dateKey(date);
        const matches = state.events.filter(event => !event.isPublicHoliday && eventOccursOn(event, key))
          .sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title));
        return { key, count: matches.length, items: matches.slice(0, 3)
          .map(({ title, time }) => ({ title: Array.from(title).slice(0, 60).join(''), time: time || '' })) };
      });
      const payload = JSON.stringify(days);
      call(async () => {
        if (version !== generation || !scope || active() !== scope) return;
        if (previous?.payload === payload && Date.now() - previous.at < 6 * 3600_000) return;
        await plugin.publishCalendar({ snapshot: payload });
        if (generation === version && active() === scope) previous = { payload, at: Date.now() };
      });
    });
  }

  function openCalendar() {
    if (!wantsCalendar || !booted) return;
    wantsCalendar = false;
    const today = new Date();
    state.selectedDate = dateKey(today);
    state.viewDate = new Date(today.getFullYear(), today.getMonth(), 1);
    state.activeView = 'calendar';
    render();
  }

  function accept(url) {
    if (url !== 'com.wys1110.family://calendar-widget/today') return;
    wantsCalendar = true;
    openCalendar();
  }

  function replaceScope(next) {
    if (!next || (scope && next !== scope)) clear();
    scope = next;
    refresh();
  }

  window.addEventListener('family:auth-user-changed', clear);
  window.addEventListener('familycontextchange', ({ detail }) => {
    const next = detail?.loaded === true && detail?.calendarLoaded === true ? active() : null;
    replaceScope(next);
    booted = true;
    openCalendar();
  });
  if (state.authReady) clear();
  else window.addEventListener('family:core-ready', clear, { once: true });
  const app = cap.Plugins?.App;
  let warm = false;
  app?.addListener?.('appUrlOpen', ({ url }) => {
    if (url !== 'com.wys1110.family://calendar-widget/today') return;
    warm = true;
    accept(url);
  });
  Promise.resolve(app?.getLaunchUrl?.()).then(({ url } = {}) => { if (!warm) accept(url); }).catch(() => {});
  window.FAMILY_CALENDAR_WIDGET = { refresh, refreshedFromServer: () => replaceScope(active()) };
})();
