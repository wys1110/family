(() => {
  const capacitor = window.Capacitor;
  const platform = capacitor?.getPlatform?.();
  if (!['ios', 'android'].includes(platform)) return;
  const plugin = capacitor.Plugins?.CareWidget || capacitor.registerPlugin?.('CareWidget');
  if (!plugin?.publish) return;

  const state = window.FAMILY_APP_STATE;
  const form = document.querySelector('#growthForm');
  const dialog = document.querySelector('#growthDialog');
  let ready = false, version = 0, published = null, pendingLink = null, widgetForm = null;
  let mutations = Promise.resolve();
  const running = new Set(), rerun = new Set(), needsRead = new Set();

  function selection() {
    if (!ready || window.FAMILY_DEMO_MODE || state.authTransitionPending || !state.supabase
      || !state.session?.user?.id || !state.household?.id || !state.session.access_token) return null;
    const baby = state.babies.find(item => item.id === state.activeBabyId);
    if (!baby) return null;
    return { userId: state.session.user.id, householdId: state.household.id, babyId: baby.id, babyName: baby.name || '아기' };
  }
  function sameSelection(a, b) {
    return !!a && !!b && a.userId === b.userId && a.householdId === b.householdId && a.babyId === b.babyId;
  }
  function summary(babyId) {
    let latestBottle = -Infinity, feedingMl = 120, lastFeedAt = 0, lastStoolAt = 0;
    const now = Date.now();
    for (const entry of state.growthEntries) {
      if (entry.babyId !== babyId) continue;
      const time = Date.parse(entry.date + 'T' + (entry.time || '00:00'));
      if (!Number.isFinite(time) || time > now) continue;
      if (entry.category === '기저귀' && entry.diaperKind?.includes('대변')) {
        if (entry.time) lastStoolAt = Math.max(lastStoolAt, time);
      } else if (entry.category === '수유·이유식') {
        const kind = growthCareType(entry);
        if (kind === 'solid') continue;
        if (entry.time) lastFeedAt = Math.max(lastFeedAt, time);
        const ml = Number(entry.feedingMl);
        if (kind !== 'breast' && time >= latestBottle && Number.isInteger(ml) && ml >= 1 && ml <= 3000) {
          latestBottle = time;
          feedingMl = ml;
        }
      }
    }
    return { feedingMl, lastFeedAt: lastFeedAt || null, lastStoolAt: lastStoolAt || null };
  }
  // Store only the dial, never the underlying notes, photos, names of medicines or record IDs.
  function clockFor(babyId, now) {
    const day = dateKey(now);
    const records = [];
    const rows = state.growthEntries.filter(e => e.babyId === babyId && e.date === day
      && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) && growthCareType(e));
    for (const [e] of groupGrowthMedications(rows)) {
      const [h, m] = e.time.split(':').map(Number);
      const type = growthCareType(e);
      const minutes = type === 'sleep' ? e.sleepMinutes : type === 'breast' ? e.feedingMinutes : 0;
      const duration = Math.max(0, Math.min(Number(minutes) || 0, 1440));
      records.push({ start: h * 60 + m, duration, type, emoji: type === 'sleep' && duration ? '' : careRecordEmoji(e, type) });
    }
    const sleeping = typeof careTimer !== 'undefined' && careTimer?.type === 'sleep'
      && careTimer.babyId === babyId && !careTimer.endedAt;
    if (sleeping) {
      const start = Math.max(0, Math.floor((careTimer.startedAt - new Date(day + 'T00:00:00').getTime()) / 60000));
      records.push({ start, duration: Math.max(1, now.getHours() * 60 + now.getMinutes() - start), type: 'sleep' });
    }
    return { day, records, sleeping };
  }

  function drawClock({ day, records }) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 360;
    const c = canvas.getContext('2d');
    const styles = getComputedStyle(document.documentElement);
    const ink = name => styles.getPropertyValue('--widget-clock-' + name).trim();
    const arc = (start, minutes, color) => {
      c.strokeStyle = color;
      c.lineWidth = 78;
      c.beginPath();
      c.arc(180, 180, 108, (start - 360) * Math.PI / 720, (start + minutes - 360) * Math.PI / 720);
      c.stroke();
    };
    const track = c.createLinearGradient(0, 35, 0, 325);
    track.addColorStop(0, ink('night'));
    track.addColorStop(1, ink('day'));
    arc(0, 1440, track);
    for (const r of records) {
      if (r.duration) arc(r.start, r.duration, r.type === 'sleep' ? ink('sleep') : ink('breast'));
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = ink('hour');
    c.font = '600 22px system-ui';
    for (const [label, x, y] of [['00',180,16],['06',344,180],['12',180,345],['18',16,180]]) c.fillText(label, x, y);
    c.font = 'bold 32px system-ui';
    c.fillStyle = ink('date');
    c.fillText(day.slice(5).replace('-', '.'), 180, 180);
    c.font = '26px system-ui';
    c.fillText('🌙', 180, 97);
    c.fillText('☀️', 180, 263);
    for (const { point, records: group } of careClockEmojiLayout(records.filter(r => r.emoji))) {
      c.fillStyle = ink('marker');
      c.beginPath();
      c.arc(point.x, point.y, 13, 0, 2 * Math.PI);
      c.fill();
      c.fillText(group[0].emoji, point.x, point.y);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }

  function enqueue(action) {
    mutations = mutations.then(action).catch(() => { published = null; });
    return mutations;
  }
  function invalidate(userOnly) {
    version++;
    published = null;
    needsRead.clear();
    if (widgetForm && dialog.open) dialog.close();
    widgetForm = null;
    const userId = window.FAMILY_DEMO_MODE ? null : state.session?.user?.id || null;
    return enqueue(() => userOnly ? plugin.restrictUser({ userId }) : plugin.clear());
  }
  function publish() {
    const selected = selection();
    if (!selected) return;
    const token = state.session.access_token;
    const data = { ...selected, ...summary(selected.babyId) };
    const clock = typeof careClockEmojiLayout === 'function' ? clockFor(selected.babyId, new Date()) : null;
    const sleepTicket = ticketForSleep();
    const timer = typeof careTimer !== 'undefined' && careTimer?.type === 'sleep'
      && careTimer.babyId === selected.babyId && !careTimer.endedAt && careTimer.sharedId ? careTimer : null;
    const sleepSessionId = timer?.sharedId || '';
    const sleepStartedAt = timer?.startedAt || 0;
    const key = JSON.stringify([data, clock, sleepTicket, sleepSessionId, sleepStartedAt]);
    const generation = ++version;
    return enqueue(async () => {
      if (generation !== version || !sameSelection(selected, selection())) return;
      if (published?.key !== key || published.token !== token) {
        // Widgets use the existing short-lived session. Never share a refresh token.
        const { userId, householdId, babyId } = selected;
        const snapshot = platform === 'android' ? { userId, householdId, babyId, feedingMl: data.feedingMl } : data;
        const result = await plugin.publish({ ...snapshot, clock: clock ? drawClock(clock) : '',
          sleepTicket, sleeping: !!timer, sleepSessionId, sleepStartedAt, accessToken: token,
          apiURL: window.FAMILY_CONFIG.supabaseUrl, apiKey: window.FAMILY_CONFIG.supabaseAnonKey });
        if (generation !== version || !sameSelection(selected, selection()) || !result?.scope) return;
        published = { key, token, scope: result.scope, selected, feedingMl: data.feedingMl };
      }
      openPendingLink();
    });
  }

  // Include sleep and health so the clock reflects family changes on resume. Preserve edits and
  // deletes the family app completed while the scoped read was in flight.
  async function readCareRecords(selected) {
    const client = state.supabase;
    const current = () => client === state.supabase && sameSelection(selected, selection());
    const categories = ['수유·이유식', '기저귀', '수면', '건강·병원'];
    const isCare = entry => entry.babyId === selected.babyId && categories.includes(entry.category);
    const before = new Map(state.growthEntries.filter(isCare).map(entry => [entry.id, entry]));
    const { data, error } = await withAuthRecovery(() => window.FAMILY_DATA.readAll(() =>
      client.from('growth_entries').select('*').eq('household_id', selected.householdId).eq('baby_id', selected.babyId)
        .in('category', categories).order('entry_date', { ascending: false })
        .setHeader('Authorization', 'Bearer ' + state.session.access_token), { isCurrent: current }), client, selected.userId, current);
    if (error || !current()) return false;
    const incoming = new Map(data.map(row => [row.id, fromGrowthRemote(row)]));
    const photos = [];
    const merged = [];
    for (const entry of state.growthEntries) {
      const fresh = incoming.get(entry.id);
      incoming.delete(entry.id);
      if (!isCare(entry) || before.get(entry.id) !== entry) { merged.push(entry); continue; }
      if (!fresh) continue;
      if (JSON.stringify(fresh.photoPaths) === JSON.stringify(entry.photoPaths)) {
        fresh.photoUrls = entry.photoUrls;
        fresh.photoThumbnailUrls = entry.photoThumbnailUrls;
      } else if (fresh.photoPaths.length) photos.push(fresh);
      merged.push(fresh);
    }
    for (const [id, entry] of incoming) {
      if (before.has(id)) continue;
      if (entry.photoPaths.length) photos.push(entry);
      merged.push(entry);
    }
    state.growthEntries = merged;
    renderGrowth();
    if (photos.length) hydrateGrowthPhotoUrls(photos).then(() => { if (current()) renderGrowth(); }).catch(() => {});
    return true;
  }
  async function reconcile(refreshRecords = false) {
    await publish();
    const target = published;
    if (!target || !sameSelection(target.selected, selection())) return;
    if (refreshRecords) needsRead.add(target.scope);
    if (running.has(target.scope)) { rerun.add(target.scope); return; }
    running.add(target.scope);
    try {
      const result = await plugin.sync({ scope: target.scope });
      if (!sameSelection(target.selected, selection()) || target.scope !== published?.scope) return;
      if (result?.changed) {
        needsRead.add(target.scope);
        // A native write or a conflict can rotate the widget independently of the app.
        published.key = null;
        await window.FAMILY_SLEEP?.refresh?.();
        if (!sameSelection(target.selected, selection()) || target.scope !== published?.scope) return;
      }
      if (needsRead.has(target.scope) && await readCareRecords(target.selected)) {
        needsRead.delete(target.scope);
        await publish();
      }
    } catch { /* Keep a failed read pending for the next foreground or online event. */ }
    finally {
      running.delete(target.scope);
      if (rerun.delete(target.scope) && published?.scope === target.scope) void reconcile();
    }
  }

  // Never put child, household or sleep-session IDs in a link. A sleep shortcut
  // is valid only for the particular state shown when the widget was drawn.
  const ticketKey = 'family-widget-sleep-v1';
  const sleepState = () => typeof careTimer !== 'undefined' && careTimer ? careTimer.sharedId || 'busy' : 'awake';
  function ticketForSleep() {
    const sleep = window.FAMILY_SLEEP;
    if (!sleep?.isReady() || sleep.hasPending() || sleepState() === 'busy') return '';
    let saved;
    try { saved = JSON.parse(localStorage.getItem(ticketKey)); } catch { /* rotate */ }
    if (saved?.state === sleepState() && saved.ticket) return saved.ticket;
    const ticket = crypto.randomUUID();
    try { localStorage.setItem(ticketKey, JSON.stringify({ state: sleepState(), ticket })); }
    catch { return ''; }
    return ticket;
  }

  function widgetLink(raw) {
    try {
      const u = new URL(raw);
      const action = u.pathname.slice(1);
      const scope = u.searchParams.get('scope');
      const ticket = u.searchParams.get('ticket');
      const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
      if (u.protocol !== 'com.wys1110.family:' || u.host !== 'care-widget'
        || !['clock', 'sleep', 'quick-feed', 'diaper', 'lullaby', 'feed'].includes(action)
        || u.username || u.password || u.hash || !uuid.test(scope)
        || [...u.searchParams].length !== (action === 'sleep' ? 2 : 1)
        || (action === 'sleep' && !uuid.test(ticket))) return null;
      return { action, scope: scope.toLowerCase(), ticket };
    } catch { return null; }
  }
  let checkingSleep = false;
  async function runSleep(link) {
    const sleep = window.FAMILY_SLEEP;
    if (checkingSleep || !sleep?.enabled() || sleep.hasPending()) return;
    checkingSleep = true;
    try {
      const selected = published.selected;
      // A foreground refresh may supersede our first request during launch.
      const fresh = await sleep.refresh() || await sleep.refresh();
      if (!fresh || !sameSelection(selected, selection()) || published?.scope.toLowerCase() !== link.scope
        || document.querySelector('dialog[open]') || link.ticket !== ticketForSleep()) {
        toast('수면 상태가 바뀌었거나 연결을 확인할 수 없어요. 현재 상태를 확인해 주세요.');
        return;
      }
      localStorage.removeItem(ticketKey);
      await (sleepState() === 'awake' ? sleep.start() : sleep.stop());
    } finally {
      checkingSleep = false;
      void publish();
    }
  }
  function openPendingLink() {
    if (!pendingLink || !published || !sameSelection(published.selected, selection())) return;
    const link = pendingLink;
    const { action, scope } = link;
    pendingLink = null;
    if (published.scope.toLowerCase() !== scope) return toast('가족이나 아이가 바뀌었어요. 현재 위젯에서 다시 열어 주세요.');
    if (dialog.open && widgetForm === scope) return;
    if (document.querySelector('dialog[open]')) return toast('열린 입력을 마친 뒤 위젯에서 다시 눌러 주세요.');
    switchView('growth');
    if (action === 'sleep') {
      void runSleep(link).catch(() => toast('앱에서 수면 상태를 확인해 주세요.'));
      return;
    }
    if (action === 'clock') {
      carePatternDate = dateKey(new Date());
      carePatternView = 'day';
      renderCarePattern(activeBabyEntries());
      document.querySelector('[data-care-day-mode="clock"][aria-pressed="false"]')?.click();
      document.querySelector('#carePatternContent')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (action !== 'feed') {
      const kind = action === 'quick-feed' ? 'feed' : action;
      const button = document.querySelector('.simple-quick [data-quick="' + kind + '"]');
      if (button && !button.disabled) button.click();
      else toast('아이와 돌봄 상태를 확인해 주세요.');
      return;
    }
    // Retain the editable amount route from earlier versions.
    openGrowthDialog(null, '수유·이유식');
    if (!dialog.open) return;
    widgetForm = scope;
    document.querySelector('#growthEntryTitle').value = '젖병 수유';
    const type = document.querySelector('#growthFeedingType');
    type.value = [...type.options].some(option => option.value === '분유') ? '분유' : '젖병';
    document.querySelector('#growthFeedingMinutes').value = '';
    const amount = document.querySelector('#growthFeedingMl');
    amount.value = published.feedingMl;
    amount.focus();
    amount.select();
  }
  function accept(raw) {
    const link = widgetLink(raw);
    if (!link || window.FAMILY_DEMO_MODE) return;
    pendingLink = link;
    openPendingLink();
  }
  dialog.addEventListener('close', () => { widgetForm = null; });
  form.addEventListener('submit', event => {
    if (!widgetForm) return;
    if (published?.scope.toLowerCase() !== widgetForm || !sameSelection(published.selected, selection())) {
      event.preventDefault();
      event.stopImmediatePropagation();
      dialog.close();
      return;
    }
    const amount = document.querySelector('#growthFeedingMl');
    if (document.querySelector('#growthCategory').value === '수유·이유식'
      && ['젖병', '분유', '유축모유'].includes(document.querySelector('#growthFeedingType').value)
      && (!Number.isInteger(Number(amount.value)) || Number(amount.value) < 1 || Number(amount.value) > 3000)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      amount.focus();
      toast('먹은 양을 1~3000mL 사이로 입력해 주세요.');
    }
  }, true);

  const app = capacitor.Plugins?.App;
  let warmLinkSeen = false;
  app?.addListener?.('appUrlOpen', ({ url }) => { if (widgetLink(url)) { warmLinkSeen = true; accept(url); } });
  Promise.resolve(app?.getLaunchUrl?.()).then(value => { if (!warmLinkSeen && value?.url) accept(value.url); }).catch(() => {});
  window.FAMILY_CARE_WIDGET = {
    recordsChanged: publish, sessionRefreshed: reconcile,
    requestPin: async () => platform === 'android' && Boolean((await plugin.requestPin?.())?.requested),
  };
  window.addEventListener('family:lullaby-start', () => {
    if (plugin.stopWidgetLullaby) void plugin.stopWidgetLullaby().catch(() => {});
  });
  window.addEventListener('family:auth-user-changed', () => {
    ready = false;
    pendingLink = null;
    invalidate(true);
  });
  window.addEventListener('familycontextchange', ({ detail }) => {
    ready = detail?.loaded === true;
    if (!ready) {
      if (published && state.household?.id && state.household.id !== published.selected.householdId) invalidate(false);
      return;
    }
    if (!selection()) {
      pendingLink = null;
      invalidate(false);
      return;
    }
    if (published && !sameSelection(published.selected, selection())) invalidate(false);
    void reconcile();
  });
  window.addEventListener('familybabychange', () => {
    const selected = selection();
    if (selected) {
      if (published && !sameSelection(published.selected, selected)) invalidate(false);
      void reconcile();
    }
    else if (ready) invalidate(false);
  });
  for (const event of ['family:growth-entry-saved', 'family:growth-entry-deleted', 'family:baby-saved']) {
    window.addEventListener(event, publish);
  }
  window.addEventListener('family:auth-session-refreshed', () => { void reconcile(); });
  window.addEventListener('online', () => { void reconcile(true); });
  app?.addListener?.('appStateChange', ({ isActive }) => { if (isActive) void reconcile(true); });
  // A cold launch may receive the widget URL before Supabase restores the
  // session. Only a resolved identity can invalidate the persisted scope.
  const initialIdentity = () => {
    if (window.FAMILY_DEMO_MODE || !state.session?.user?.id) pendingLink = null;
    invalidate(true);
  };
  if (state.authReady) initialIdentity();
  else window.addEventListener('family:core-ready', initialIdentity, { once: true });
})();
