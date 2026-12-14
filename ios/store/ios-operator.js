(() => {
  if (window.Capacitor?.getPlatform?.() !== 'ios' || window.FAMILY_DEMO_MODE) return;

  const stamp = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const state = () => window.FAMILY_APP_STATE;
  const policy = 'https://wys1110.github.io/family/privacy.html';
  const text = (tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  };

  function letter(row, complete = false) {
    const consent = row.kind === 'consent';
    const subject = consent ? '법정대리인 동의 요청' : complete ? '계정 삭제 완료 안내' : '계정 삭제 신청 확인';
    const message = consent ? [
      '아이의 법정대리인 본인만 신청한 가입 이메일에서 이 메일의 발신 주소로 회신해 주세요. 아래 세 문장과 요청번호를 포함해 주세요.',
      '1. 저는 해당 아이의 법정대리인입니다.',
      '2. 아이 이름·생년월일·출생 시각·성별·사진을 성장 기록과 돌봄을 위해 저장하고 같은 가족 구성원과 공유하는 데 동의합니다.',
      '3. 건강정보인 출생·성장 측정값, 수유·이유식·수면·배변·체온·투약 기록을 같은 목적으로 저장하고 가족과 공유하는 데 별도로 동의합니다.',
      '가족 구성원이 웹 알림을 켜 두면 해당 기기 잠금 화면에 수유량과 체온 등이 표시될 수 있습니다.',
      '자료는 일본 도쿄의 Supabase 서버에 동기화하고 해당 기록 또는 계정 삭제 시까지 보관합니다. 동의를 거부하면 아이 기록 기능이 제한되며 달력은 이용할 수 있습니다. 이 메일로 철회나 삭제를 요청할 수 있습니다.',
      '회신에 아이의 실제 정보나 신분증을 첨부하지 마세요.',
    ] : complete ? [
      '우리 가족 계정과 본인이 만든 자료의 삭제 처리가 완료되었습니다. 다른 구성원이 만든 자료와 다른 서비스의 계정은 유지됩니다.',
    ] : [
      '본인이 우리 가족 계정 삭제를 신청했다면 가입 이메일에서 이 메일의 발신 주소로 요청번호와 함께 “본인이 계정 삭제를 신청했습니다”라고 회신해 주세요.',
      '본인이 신청하지 않았다면 즉시 알려 주세요. 비밀번호나 신분증은 보내지 마세요.',
    ];
    const body = ['우리 가족 · ' + subject, '요청번호 ' + row.request_id, '', ...message, '', '개인정보 처리방침 ' + policy].join('\r\n');
    return 'mailto:' + encodeURIComponent(row.email).replace('%40', '@') + '?subject=' +
      encodeURIComponent('우리 가족 · ' + subject) + '&body=' + encodeURIComponent(body);
  }

  function request(row, current, refresh) {
    const consent = row.kind === 'consent';
    const created = Date.parse(row.created_at);
    const item = document.createElement('article');
    item.append(text('h3', consent ? '법정대리인 동의' : '계정 삭제 신청'));
    item.append(text('p', '접수 ' + stamp.format(created) + ' (한국 시간)'));
    if (!consent) item.append(text('strong', '처리 기한 ' + stamp.format(created + 7 * 86400000) + ' (한국 시간)'));

    if (typeof row.email !== 'string' || !/^[^\s@,;<>?&#%\u0000-\u001f]+@[^\s@,;<>?&#%\u0000-\u001f]+$/.test(row.email)) {
      item.append(text('p', '가입 이메일을 확인할 수 없어요. 요청 정보를 확인해 주세요.'));
      return item;
    }
    item.append(text('p', row.email), text('small', '요청번호 ' + row.request_id));
    const sent = row.status === 'sent';
    const next = consent ? (sent ? 'approved' : 'sent') : 'processed';
    const message = consent
      ? sent ? '가입 이메일과 회신 주소, 요청번호가 일치하고 법정대리인 본인의 확인과 일반·건강정보 각각의 동의가 모두 담긴 답장을 직접 확인했나요?'
        : '가입 이메일로 법정대리인 안내문을 실제 발송했나요?'
      : '본인 요청을 확인하고 외부 절차에서 계정과 대상 자료를 삭제한 뒤 완료 안내까지 발송했나요? 이 버튼은 처리 상태만 기록합니다.';
    item.append(text('p', consent
      ? sent ? '안내 발송 완료 · 같은 이메일의 법정대리인 회신을 기다리고 있어요.'
        : '가입 이메일로 안내문을 보낸 뒤 발송을 확인해 주세요.'
      : '본인 요청을 확인한 뒤 외부에서 삭제하고 완료 메일을 보내세요. 여기서는 계정이 삭제되지 않습니다.'));
    const mail = (label, complete) => {
      const link = text('a', label);
      link.href = letter(row, complete);
      link.addEventListener('click', event => {
        if (!current() || (complete && !window.confirm('본인 확인과 외부 삭제 작업을 마쳤나요?'))) event.preventDefault();
      });
      item.append(link);
    };
    mail(consent ? (sent ? '안내 메일 다시 작성' : '안내 메일 작성') : '본인 확인 메일 작성', false);
    if (!consent) mail('삭제 완료 메일 작성', true);

    const button = text('button', consent ? (sent ? '회신 확인 후 승인' : '안내 발송 확인') : '외부 처리 완료 기록');
    button.type = 'button';
    button.className = 'secondary-button';
    button.onclick = async () => {
      if (button.disabled || !current() || !window.confirm(message) || !current()) return;
      button.disabled = true;
      try {
        const { error } = await state().supabase.rpc('family_ios_admin_review', {
          p_kind: row.kind, p_request_id: row.request_id, p_status: next,
        });
        if (current()) refresh(error ? '처리 결과를 확인하지 못했어요. 최신 상태를 확인하세요.' : '');
      } catch {
        if (current()) refresh('연결이 끊겼어요. 최신 상태를 확인하세요.');
      }
    };
    item.append(button);
    return item;
  }

  let view, card, generation = 0;
  function clear() {
    generation++;
    card?.remove();
    card = null;
  }
  async function load(note = '') {
    const expanded = card?.dataset.adminCollapsed === 'false';
    clear();
    const id = generation;
    const user = state()?.session?.user?.id;
    const client = state()?.supabase;
    const current = () => id === generation && view?.isConnected && !view.hidden &&
      user === state()?.session?.user?.id && client === state()?.supabase;
    if (!user || !client || !current()) return;

    try {
      const permission = await client.rpc('is_platform_admin');
      if (!current() || permission.error || permission.data !== true) return;
      card = document.createElement('section');
      card.className = 'settings-card ios-operator';
      card.dataset.adminCollapsed = String(!expanded);
      card.setAttribute('aria-labelledby', 'iosOperatorTitle');
      card.innerHTML = '<div class="settings-heading global-admin-heading">' +
        '<span class="settings-mark" aria-hidden="true">✓</span><div><h2 id="iosOperatorTitle">동의와 계정 삭제</h2>' +
        '<span role="status">신청을 확인하고 있어요.</span></div>' +
        '<div class="admin-card-actions"><button class="admin-refresh-button" type="button">새로고침</button>' +
        '<button class="admin-card-toggle" type="button" data-admin-collapse aria-expanded="' + expanded +
        '" aria-controls="iosOperatorDetails">' + (expanded ? '접기' : '펼치기') + '</button></div></div>' +
        '<div class="admin-card-body" id="iosOperatorDetails" data-admin-card-body></div>';
      const details = card.querySelector('#iosOperatorDetails');
      details.hidden = !expanded;
      card.querySelector('.admin-refresh-button').onclick = () => { if (current()) load(); };
      view.querySelector('.admin-page-header')?.after(card);
      if (!card.isConnected) view.prepend(card);
      const { data, error } = await client.rpc('family_ios_admin_queue');
      if (!current()) return;
      if (error || !Array.isArray(data)) throw new Error();
      const valid = data.filter(row => row &&
        (row.kind === 'consent' ? ['pending','sent','approved'] : row.kind === 'deletion' ? ['pending','processed'] : []).includes(row.status) &&
        /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(row.request_id) && Number.isFinite(Date.parse(row.created_at)));
      const pending = valid.filter(row => ['pending','sent'].includes(row.status));
      const count = pending.filter(row => row.kind === 'consent').length;
      const warning = valid.length !== data.length ? '일부 신청 정보를 확인할 수 없어요. ' : '';
      card.querySelector('[role=status]').textContent = warning + note + ' 처리 대기 · 동의 ' + count + '건 · 삭제 ' + (pending.length - count) + '건';
      const completed = valid.filter(row => row.status === 'processed').length;
      const render = () => {
        if (!current()) return;
        details.replaceChildren();
        if (details.hidden) return;
        if (pending.length) details.append(text('p', '메일 앱에서 직접 전송하세요. 작성만으로는 처리 상태가 바뀌지 않아요.'));
        else details.append(text('p', '처리할 신청이 없어요.'));
        if (completed) details.append(text('p', '외부 삭제 처리 완료 ' + completed + '건'));
        for (const row of pending) details.append(request(row, current, load));
      };
      new MutationObserver(render).observe(details, { attributes: true, attributeFilter: ['hidden'] });
      render();
    } catch {
      if (current() && card) card.querySelector('[role=status]').textContent = '신청 목록을 불러오지 못했어요. 새로고침해 주세요.';
    }
  }

  const mount = () => {
    view = document.getElementById('adminView');
    if (!view) return;
    observer.disconnect();
    new MutationObserver(() => load()).observe(view, { attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('family:auth-user-changed', clear);
    window.addEventListener('familycontextchange', () => load());
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', () => load());
    load();
  };
  const observer = new MutationObserver(mount);
  observer.observe(document.documentElement, {childList:true, subtree:true});
  mount();
})();
