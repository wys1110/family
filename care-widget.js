(() => {
  const capacitor = window.Capacitor;
  if (capacitor?.getPlatform?.() !== 'ios') return;
  const plugin = capacitor.registerPlugin?.('CareWidget') || capacitor.Plugins?.CareWidget;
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
    const key = JSON.stringify(data);
    const generation = ++version;
    return enqueue(async () => {
      if (generation !== version || !sameSelection(selected, selection())) return;
      if (published?.key !== key || published.token !== token) {
        const result = await plugin.publish({ ...data, accessToken: token,
          apiURL: window.FAMILY_CONFIG.supabaseUrl, apiKey: window.FAMILY_CONFIG.supabaseAnonKey });
        if (generation !== version || !sameSelection(selected, selection()) || !result?.scope) return;
        published = { key, token, scope: result.scope, selected, feedingMl: data.feedingMl };
      }
      openPendingLink();
    });
  }

  // Refresh the two record categories the widget can change. Preserve edits and
  // deletes the family app completed while the scoped read was in flight.
  async function readCareRecords(selected) {
    const client = state.supabase;
    const current = () => client === state.supabase && sameSelection(selected, selection());
    const isCare = entry => entry.babyId === selected.babyId && ['수유·이유식', '기저귀'].includes(entry.category);
    const before = new Map(state.growthEntries.filter(isCare).map(entry => [entry.id, entry]));
    const { data, error } = await withAuthRecovery(() => window.FAMILY_DATA.readAll(() =>
      client.from('growth_entries').select('*').eq('household_id', selected.householdId).eq('baby_id', selected.babyId)
        .in('category', ['수유·이유식', '기저귀']).order('entry_date', { ascending: false })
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
      if (result?.changed) needsRead.add(target.scope);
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

  // The scope is a per-selection random token, never an account or child ID.
  function scopeFromURL(raw) {
    try {
      const u = new URL(raw);
      const scopes = u.searchParams.getAll('scope');
      if (u.protocol !== 'com.wys1110.family:' || u.host !== 'care-widget' || u.pathname !== '/feed'
        || u.username || u.password || u.hash || [...u.searchParams].length !== 1 || scopes.length !== 1
        || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(scopes[0])) return null;
      return scopes[0].toLowerCase();
    } catch { return null; }
  }
  function openPendingLink() {
    if (!pendingLink || !published || !sameSelection(published.selected, selection())) return;
    const scope = pendingLink;
    pendingLink = null;
    if (published.scope.toLowerCase() !== scope) return toast('가족이나 아이가 바뀌었어요. 현재 위젯에서 다시 열어 주세요.');
    if (dialog.open && widgetForm === scope) return;
    if (document.querySelector('dialog[open]')) return toast('열린 입력을 마친 뒤 위젯에서 다시 눌러 주세요.');
    switchView('growth');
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
    const scope = scopeFromURL(raw);
    if (!scope || window.FAMILY_DEMO_MODE) return;
    pendingLink = scope;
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
  app?.addListener?.('appUrlOpen', ({ url }) => { if (scopeFromURL(url)) { warmLinkSeen = true; accept(url); } });
  Promise.resolve(app?.getLaunchUrl?.()).then(value => { if (!warmLinkSeen && value?.url) accept(value.url); }).catch(() => {});
  window.FAMILY_CARE_WIDGET = { recordsChanged: publish, sessionRefreshed: reconcile };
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
