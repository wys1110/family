(() => {
  if (window.FAMILY_DEMO_MODE) return;
  const state = () => window.FAMILY_APP_STATE;
  const profile = document.getElementById('accountDialog');
  const section = document.createElement('section');
  const links = '<a target="_blank" rel="noopener" href="https://wys1110.github.io/family/privacy.html">개인정보 처리방침</a> · <a target="_blank" rel="noopener" href="https://wys1110.github.io/family/support.html">고객지원</a>';
  section.className = 'ios-account';
  section.innerHTML = '<p>' + links + '</p><button type="button" class="secondary-button" data-consent>아이 정보 이용 설정</button><button type="button" class="secondary-button" data-erase>계정 삭제 신청</button><p role="status"></p>';
  document.getElementById('accountContent').after(section);
  const status = section.querySelector('[role=status]');
  const remove = section.querySelector('[data-erase]');
  const settings = section.querySelector('[data-consent]');
  const table = 'family_account_deletion_requests';
  let generation = 0;

  // Scope every receipt to this account, including when the same dialog is reused.
  function context() {
    const { session, supabase } = state();
    const user = session?.user?.id;
    const id = ++generation;
    return { user, supabase, current: () => generation === id && state().session?.user?.id === user && state().supabase === supabase && profile.open };
  }
  async function receipt(ctx, submitted) {
    const { data, error } = await ctx.supabase.from(table).select('created_at').eq('user_id',ctx.user).maybeSingle();
    if (error || (submitted && !data)) throw new Error('No receipt');
    if (!ctx.current()) return;
    if (!data) { remove.disabled = false; return; }
    remove.disabled = true;
    remove.textContent = '계정 삭제 신청 접수됨';
    status.textContent = new Date(data.created_at).toLocaleDateString('ko-KR') + ' 접수 · 7일 이내에 처리하고 로그인 이메일로 알려드려요.';
  }
  function refresh() {
    const ctx = context();
    settings.hidden = !state().household;
    remove.hidden = !ctx.user;
    remove.disabled = true;
    remove.textContent = '계정 삭제 신청';
    status.textContent = '';
    if (!ctx.user || !ctx.supabase || !profile.open) return;
    receipt(ctx, false).catch(() => {
      if (!ctx.current()) return;
      status.textContent = '접수 상태를 확인하지 못했어요. 다시 신청해도 중복되지 않아요.';
      remove.disabled = false;
    });
  }
  new MutationObserver(() => { if (profile.open) refresh(); else generation++; }).observe(profile, {attributes:true, attributeFilter:['open']});
  window.addEventListener('familycontextchange', () => { if (profile.open) refresh(); });
  remove.onclick = async () => {
    const ctx = context();
    if (!ctx.user || !ctx.current() || !confirm('우리 가족 계정 삭제를 신청할까요?\n접수 후 7일 이내에 가족 앱 계정과 본인이 작성한 기록을 삭제하고 이메일로 알려드려요. 삭제 후에는 복구할 수 없어요. 다른 구성원이 작성한 자료는 보호됩니다.')) return;
    if (!ctx.current()) return;
    remove.disabled = true;
    status.textContent = '신청 내역을 확인하고 있어요.';
    try {
      // Only the server receipt proves that the request arrived. A retry cannot reset its date.
      await ctx.supabase.from(table).insert({user_id:ctx.user});
    } catch { /* The response may have been lost. Read the original receipt below. */ }
    if (!ctx.current()) return;
    try { await receipt(ctx, true); }
    catch {
      if (!ctx.current()) return;
      status.textContent = '접수를 확인하지 못했어요. 연결을 확인한 후 다시 시도해 주세요.';
      remove.disabled = false;
    }
  };

  // A receipt on the server, scoped to the signed-in family, is the only grant.
  // The local preference only suppresses a prompt, never authorizes data access.
  const key = () => {
    const s = state();
    if (!s?.session?.user?.id || !s.household?.id) return '';
    return 'family-ios-care-consent-v2:' + s.session.user.id + ':' + s.household.id;
  };
  let verified = '', checkId = 0, pending;
  const allowed = () => !!verified && verified === key();
  function closeCareDialogs() {
    resetPhotoViewer();
    for (const dialog of document.querySelectorAll('#growthDialog[open], #babyDialog[open], #babyArchiveDialog[open], #growthMedicationGroupDialog[open], #quickLogDialog[open], #growthCompleteDialog[open], #wallpaperEditorDialog[open], #growthView dialog[open]')) dialog.close();
  }
  const forget = () => {
    const wasOpen = allowed();
    verified = '';
    if (wasOpen) {
      const s = state();
      s.babies = [];
      s.archivedBabies = [];
      s.activeBabyId = null;
      s.growthEntries = [];
      s.wallpapers = { ...s.wallpapers, growth: null };
      closeCareDialogs();
      renderWallpapers();
      renderGrowth();
    }
    window.FAMILY_CARE_WIDGET?.clearCare?.();
    window.dispatchEvent(new CustomEvent('family:care-revoked'));
  };
  window.addEventListener('family:auth-user-changed', () => {
    ++generation;
    ++checkId;
    verified = '';
    closeCareDialogs();
    if (profile.open) profile.close();
    pending?.dialog.close();
    status.textContent = '';
  });
  async function rpc(action, scope) {
    if (!scope || scope !== key()) throw new Error('No active family');
    const {data, error} = await state().supabase.rpc('family_ios_consent_' + action, {p_household_id:state().household.id});
    if (scope !== key() || error || !['none','pending','approved'].includes(data)) throw new Error('No confirmation');
    return data;
  }
  // A different device can revoke a previously approved account. Coalesce
  // simultaneous foreground checks, never reuse a result across contexts.
  let checking;
  function recheck() {
    if (!allowed()) return Promise.resolve(false);
    const scope = key(), id = checkId;
    if (checking?.scope === scope && checking.id === id) return checking.promise;
    const promise = rpc('status', scope).catch(() => 'error').then(value => {
      if (scope !== key() || id !== checkId || !allowed()) return false;
      if (value === 'approved') return true;
      forget();
      if (value === 'error') toast('아이 정보 이용 상태를 확인하지 못했어요. 연결 후 새로고침해 주세요.');
      return false;
    }).finally(() => { if (checking?.promise === promise) checking = null; });
    checking = {scope, id, promise};
    return promise;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void recheck(); });
  window.addEventListener('online', () => { void recheck(); });
  function show(scope, initial) {
    if (pending?.key === scope) return pending.promise;
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet-dialog compact';
    dialog.setAttribute('aria-labelledby','carePermissionTitle');
    document.body.append(dialog);
    let busy = false;
    function draw(stage) {
      const body = stage === 'approved'
        ? '<p>보호자 동의가 확인됐어요. 이 가족에서 동의를 철회하면 이 계정의 iOS 성장 기록과 돌봄 위젯 이용이 중단돼요. 기존 자료 삭제는 별도로 요청하세요.</p>' +
          '<button class="secondary-button" type="button" data-action="revoke">동의 철회</button>'
        : stage === 'pending'
          ? '<p>보호자 동의 확인을 기다리고 있어요. 운영자가 로그인 이메일로 보내는 안내를 읽고 같은 주소에서 답장해 주세요. 아이 사진이나 의료 기록은 보내지 마세요.</p>' +
            '<p>회신 확인 후 프로필의 아이 정보 이용 설정에서 다시 확인할 수 있어요.</p>' +
            '<button class="primary-button" type="button" data-action="status">확인 결과 조회</button>' +
            '<button class="secondary-button" type="button" data-action="revoke">신청 취소</button>'
          : stage === 'error'
            ? '<p>동의 상태를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.</p><button class="primary-button" type="button" data-action="status">다시 확인</button>'
            : '<p>부모 등 법정대리인만 신청할 수 있어요. 로그인 이메일로 안내를 받고 동의한다고 답장하면 운영자가 확인해요. 답장 확인 전에도 달력은 쓸 수 있어요.</p>' +
              '<label><input type="checkbox" required>저는 이 가족에 등록할 아이의 법정대리인입니다.</label>' +
              '<label><input type="checkbox" required>이름·생년월일·사진을 저장하고 가족과 공유하는 데 동의합니다.</label>' +
              '<label><input type="checkbox" required>성장 측정값·수유·수면·배변·투약 등 건강정보를 돌봄 기록에 저장하고 가족과 공유하는 데 동의합니다.</label>' +
              '<p>가족이 웹 알림을 켜면 잠금 화면에 수유량·체온이 보일 수 있어요. 기록과 사진은 일본 도쿄에서 동기화하며 자료나 계정을 삭제할 때까지 보관해요. 동의하지 않으면 실제 성장 기록은 사용할 수 없어요.</p>' +
              '<button class="primary-button" type="submit">이메일로 동의 확인 신청</button>';
      dialog.innerHTML = '<form class="sheet-panel ios-permission"><h2 id="carePermissionTitle">아이 정보 이용 설정</h2>' +
        '<p>' + links + '</p>' + body + '<p role="status"></p><button type="button" class="secondary-button" data-close>' +
        (stage === 'approved' ? '닫기' : '달력만 이용') + '</button></form>';
      dialog.querySelector('form').onsubmit = event => { event.preventDefault(); send('request'); };
      dialog.querySelectorAll('[data-action]').forEach(b => b.onclick = () => send(b.dataset.action));
      dialog.querySelector('[data-close]').onclick = () => dialog.close();
    }
    async function send(action) {
      if (busy || key() !== scope || !dialog.open) return;
      if (action === 'revoke' && !confirm('이 가족의 동의 또는 신청을 취소할까요? 기존 기록은 삭제되지 않아요.')) return;
      busy = true;
      const id = ++checkId;
      const controls = dialog.querySelectorAll('button');
      controls.forEach(b => b.disabled = true);
      const message = dialog.querySelector('[role=status]');
      message.textContent = '확인하고 있어요…';
      try {
        const value = await rpc(action, scope);
        if (id !== checkId || !dialog.open) return;
        if (value === 'approved') {
          verified = scope;
          dialog.close();
        } else {
          forget();
          if (action === 'revoke' && value === 'none') dialog.close();
          else draw(value);
        }
      } catch {
        message.textContent = '확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.';
      } finally {
        controls.forEach(b => b.disabled = false);
        busy = false;
      }
    }
    draw(initial);
    dialog.oncancel = e => { if (busy) e.preventDefault(); };
    const promise = new Promise(resolve => {
      dialog.onclose = () => {
        if (pending?.dialog === dialog) pending = null;
        dialog.remove();
        if (scope === key()) {
          try { localStorage.setItem(scope,'seen'); } catch { /* optional */ }
        }
        resolve(scope === key() && allowed());
      };
    });
    pending = {key:scope, dialog, promise};
    dialog.showModal();
    return promise;
  }
  async function ask(change = false) {
    const scope = key();
    if (pending?.key === scope) return pending.promise;
    pending?.dialog.close();
    if (!scope) return false;
    const id = ++checkId;
    let result;
    try { result = await rpc('status', scope); } catch { result = 'error'; }
    if (id !== checkId || scope !== key()) return false;
    if (result === 'approved') verified = scope;
    else forget();
    let seen;
    try { seen = localStorage.getItem(scope); } catch { /* optional */ }
    if (!change && (result === 'approved' || seen === 'seen' || result !== 'none')) return allowed();
    return show(scope,result);
  }
  async function change() {
    const before = allowed(), scope = key();
    if (!scope) return;
    await ask(true);
    if (scope === key() && before !== allowed()) {
      if (profile.open) profile.close();
      await bootstrapData();
    }
  }
  settings.onclick = change;
  window.FAMILY_IOS_CARE = {ask, allowed, change, recheck};
})();
