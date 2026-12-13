/* Approved C design. Presentation delegates every action to the existing app. */
(() => {
  const install = () => {
    const root = document.documentElement;
    const $ = selector => document.querySelector(selector);
    const shell = $('#appShell'), originalNav = $('.view-tabs');
    if (!shell || !originalNav || $('#simpleNavigation')) return;
    root.dataset.simpleFamily = 'true';
    const labels = {calendar: '오늘', growth: '성장', assistant: '육아', english: '동화', travel: '여행', settings: '설정', admin: '관리'};
    const mainViews = ['calendar', 'growth', 'english', 'settings', 'admin'];
    const icons = {calendar: 'calendar', growth: 'growth', assistant: 'chat', english: 'book', travel: 'map', settings: 'settings', admin: 'crown'};
    const text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
    const icon = name => { const span = document.createElement('span'); span.className = 'simple-icon'; span.dataset.icon = name; span.setAttribute('aria-hidden', 'true'); return span; };
    const button = (label, name) => { const node = document.createElement('button'); node.type = 'button'; if (name) node.append(icon(name)); const caption = document.createElement('span'); caption.textContent = label; node.append(caption); return node; };
    const originalTab = view => originalNav.querySelector(`[data-view="${view}"]`);
    const navigate = view => {
      const target = originalTab(view);
      if (!target || target.hidden || target.disabled) return;
      target.click();
      if (view === 'calendar') $('#calendarView [data-calendar-mode="calendar"][aria-selected="false"]')?.click();
    };

    const headerIcon = path => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="${path}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
    const notifications = $('#notificationCenterButton');
    if (notifications) {
      const tools = document.createElement('div');
      tools.className = 'simple-header-tools';
      tools.setAttribute('role', 'group');
      tools.setAttribute('aria-label', '앱 다운로드 및 알림');
      notifications.before(tools);
      tools.innerHTML = `<a id="appDownloadButton" aria-label="앱 다운로드" title="앱 다운로드" href="https://wys1110.github.io/family/install/" target="_blank" rel="noopener noreferrer">
        ${headerIcon('M12 3v12m-5-5 5 5 5-5M3.5 15v3a2.5 2.5 0 002.5 2.5h12a2.5 2.5 0 002.5-2.5v-3')}
      </a>`;
      notifications.querySelector('span').innerHTML = headerIcon('M18.5 10a6.5 6.5 0 00-13 0c0 3.5-1.2 4.5-2 6a1 1 0 001 1.5h15a1 1 0 001-1.5c-.8-1.5-2-2.5-2-6M10 20.5q2 2 4 0M12 2v1.5');
      tools.append(notifications);
    }
    const refresh = $('#refreshButton');
    if (refresh) {
      refresh.querySelector('span').innerHTML = headerIcon('M20 4v6h-6m5.8-.5a8 8 0 10-.6 6.1');
      $('#accountButton')?.before(refresh);
    }

    const dock = document.createElement('div'); dock.className = 'simple-bottom';
    const quick = document.createElement('div'); quick.className = 'simple-quick'; quick.setAttribute('aria-label', '빠른 돌봄');
    const sources = {sleep: '#careTimerCard [data-compact-sleep]', feed: '#careTimerCard [data-growth-quick="수유·이유식"]', diaper: '#careTimerCard [data-growth-quick="기저귀"]'};
    const quickButtons = {};
    for (const [kind, label] of [['sleep','수면 시작'], ['feed','수유'], ['diaper','기저귀']]) {
      const control = button(label, kind); control.dataset.quick = kind;
      control.addEventListener('click', () => { const source = $(sources[kind]); if (source && !source.disabled) source.click(); });
      quickButtons[kind] = control; quick.append(control);
    }
    const lullaby = button('자장가', 'music');
    lullaby.dataset.quick = 'lullaby';
    lullaby.setAttribute('aria-haspopup', 'dialog');
    lullaby.setAttribute('aria-controls', 'quickLullabyDialog');
    lullaby.setAttribute('aria-expanded', 'false');
    const player = window.FAMILY_LULLABY;
    const chooser = document.createElement('dialog');
    chooser.id = 'quickLullabyDialog';
    const chooserHeader = document.createElement('header');
    const chooserTitle = document.createElement('h2');
    chooserTitle.id = 'quickLullabyTitle';
    chooserTitle.textContent = '자장가 선택';
    chooser.setAttribute('aria-labelledby', chooserTitle.id);
    const dismiss = button('닫기');
    dismiss.addEventListener('click', () => chooser.close());
    chooserHeader.append(chooserTitle, dismiss);

    const trackList = document.createElement('div');
    trackList.className = 'quick-lullaby-tracks';
    for (const track of player?.tracks || []) {
      const item = button(track.label);
      item.dataset.lullabyTrack = track.id;
      item.addEventListener('click', () => {
        player.select(track.id, { playNow: true });
        chooser.close();
      });
      trackList.append(item);
    }
    const stopLullaby = button('정지');
    stopLullaby.dataset.lullabyStop = '';
    stopLullaby.addEventListener('click', () => { player.stop(); chooser.close(); });
    chooser.append(chooserHeader, trackList, stopLullaby);
    shell.append(chooser);

    const syncLullaby = (playing, id, label, requested = playing) => {
      lullaby.dataset.playing = String(playing);
      lullaby.setAttribute('aria-label', playing ? `자장가 선택, ${label} 재생 중` : '자장가 선택');
      stopLullaby.hidden = !requested;
      for (const item of trackList.children) {
        const current = item.dataset.lullabyTrack === id;
        item.setAttribute('aria-current', String(current));
        item.dataset.playing = String(current && playing);
      }
    };
    syncLullaby(false, player?.selected, '');
    window.addEventListener('family:lullaby-playback', ({ detail }) => syncLullaby(detail.playing, detail.id, detail.label, detail.requested));
    lullaby.addEventListener('click', () => {
      chooser.showModal();
      lullaby.setAttribute('aria-expanded', 'true');
      trackList.querySelector('[aria-current="true"]')?.focus();
    });
    chooser.addEventListener('close', () => {
      lullaby.setAttribute('aria-expanded', 'false');
      lullaby.focus();
    });
    quick.append(lullaby);
    const navigation = document.createElement('nav'); navigation.id = 'simpleNavigation'; navigation.setAttribute('aria-label', '가족 앱 메뉴');
    for (const view of mainViews) {
      const tab = button(labels[view], icons[view]);
      tab.dataset.simpleView = view;
      tab.hidden = view === 'admin';
      tab.addEventListener('click', () => navigate(view));
      navigation.append(tab);
    }
    dock.append(quick, navigation); shell.append(dock);

    // Original tabs own lazy loading, restoration and permission checks.
    const travelLink = button('여행 기록', icons.travel);
    travelLink.dataset.settingsView = 'travel';
    travelLink.addEventListener('click', () => navigate('travel'));
    $('#simpleSettingsLinks')?.append(travelLink);

    const heading = $('.topbar h1'); heading.replaceChildren();
    const subtitle = document.createElement('span'); subtitle.textContent = '우리 가족';
    const title = document.createElement('strong'); heading.append(subtitle, title);
    // Verse stays live but no longer pushes every page's content below the fold.
    $('#calendarView').append($('.daily-verse-card'));
    const viewToggle = (label, controls, target, key) => {
      const toggle = button(label);
      toggle.className = 'simple-options';
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('aria-controls', controls);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        target.dataset[key] = String(open);
      });
      target.dataset[key] = 'false';
      return toggle;
    };
    const tabs = $('.calendar-subtabs'), options = $('#calendarViewControls');
    if (tabs && options) {
      const row = document.createElement('div');
      row.className = 'simple-calendar-header';
      tabs.before(row);
      row.append(tabs, viewToggle('보기 설정', options.id, $('#calendarView'), 'calendarOptions'));
      const font = $('.calendar-font-toolbar');
      if (font) options.append(font);
    }
    const careHeading = $('.care-pattern-heading');
    if (careHeading) {
      careHeading.append(viewToggle('보기 설정', 'carePatternTabs carePatternCategories', $('#growthView'), 'careOptions'));
    }
    const quickDialog = $('#quickLogDialog');
    if (quickDialog) {
      const clock = document.createElement('time');
      clock.className = 'simple-log-time';
      const refreshTime = () => {
        const now = new Date();
        text(clock, now.toTimeString().slice(0, 5));
        tick = setTimeout(refreshTime, 60000 - now.getTime() % 60000);
      };
      quickDialog.querySelector('.close-button').before(clock);
      let tick;
      new MutationObserver(() => {
        clearTimeout(tick);
        if (quickDialog.open) refreshTime();
      }).observe(quickDialog, { attributes: true, attributeFilter: ['open'] });
    }
    const history = $('#growthView .growth-section'), summary = $('.compact-today');
    const pattern = $('.care-pattern-section');
    if (summary && pattern) summary.before(pattern);
    if (history && (summary || pattern)) (summary || pattern).after(history);
    const growthChart = $('#growthInsightRow');
    if (growthChart && history) history.before(growthChart);
    const profileTools = document.createElement('details'); profileTools.className = 'simple-profile-tools';
    const profileCaption = document.createElement('summary'); profileCaption.textContent = '아이 관리'; profileTools.append(profileCaption);
    for (const selector of ['#growthView .baby-header-actions']) { const node = $(selector); if (node) profileTools.append(node); }
    $('#growthView').append(profileTools);
    const filters = $('#growthRecordFilters');
    if (filters) { const details = document.createElement('details'); details.className = 'simple-record-filters'; const caption = document.createElement('summary'); caption.textContent = '종류·기간으로 찾기'; details.append(caption); filters.before(details); details.append(filters); }
    // The dock still delegates to these original quick-record controls.
    const timer = $('#careTimerCard');
    for (const selector of ['.care-quick-block', '.compact-primary-actions']) {
      const extra = timer?.querySelector(selector);
      if (extra) extra.hidden = true;
    }

    const status = button('돌봄 기록 보기', 'sleep'); status.className = 'simple-care-status'; status.addEventListener('click', () => navigate('growth'));
    const statusText = status.lastElementChild; $('#calendarView').prepend(status);
    const syncCare = () => {
      const running = $('#careTimerRunning');
      const hasBaby = Boolean(window.FAMILY_APP_STATE?.babies?.some(baby => baby.id === window.FAMILY_APP_STATE.activeBabyId));
      for (const [kind, control] of Object.entries(quickButtons)) {
        const source = $(sources[kind]); control.disabled = !hasBaby || !source || source.disabled;
      }
      const sleepSource = $(sources.sleep);
      text(quickButtons.sleep.lastElementChild, sleepSource?.textContent.includes('수면 끝') ? '수면 끝' : '수면 시작');
      status.hidden = !hasBaby;
      status.dataset.running = String(Boolean(running && !running.hidden));
      const runningText = running && !running.hidden ? [$('#careTimerBaby')?.textContent, $('#careTimerLabel')?.textContent, $('#careTimerClock')?.textContent].filter(Boolean).join(' · ') : '수면·수유·기저귀를 아래에서 바로 기록하세요';
      text(statusText, runningText);
      quick.hidden = !hasBaby || !['calendar','growth'].includes(window.FAMILY_APP_STATE?.activeView);
      root.dataset.simpleQuick = String(!quick.hidden);
    };
    const syncNavigation = () => {
      const active = originalNav.querySelector('.view-tab.active')?.dataset.view || window.FAMILY_APP_STATE?.activeView || 'calendar';
      text(title, labels[active] || '우리 가족');
      text(subtitle, active === 'calendar' ? new Date().toLocaleDateString('ko-KR', {month:'long',day:'numeric',weekday:'long'}) : '우리 가족');
      navigation.querySelectorAll('[data-simple-view]').forEach(tab => {
        const original = originalTab(tab.dataset.simpleView);
        tab.disabled = !original || original.hidden || original.disabled;
        tab.hidden = tab.dataset.simpleView === 'admin' && tab.disabled;
        const selected = !tab.hidden && tab.dataset.simpleView === (active === 'travel' ? 'settings' : active);
        if (selected) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
      });
      const travelTab = originalTab('travel');
      travelLink.hidden = !travelTab || travelTab.hidden || travelTab.disabled;
      syncCare();
    };
    new MutationObserver(syncNavigation).observe(originalNav, {subtree:true, childList:true, attributes:true, attributeFilter:['class','hidden','disabled']});
    if (timer) new MutationObserver(syncCare).observe(timer, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['hidden','disabled']});
    for (const event of ['familycontextchange','familybabychange']) window.addEventListener(event, syncNavigation);
    const descriptions = {white:'라벤더 바탕과 따뜻한 피치 포인트', black:'차분한 어둠과 부드러운 라벤더·피치'};
    document.querySelectorAll('[data-theme-option]').forEach(option => text(option.querySelector('.theme-option-copy small'), descriptions[option.dataset.themeOption]));
    syncNavigation();
    originalNav.hidden = true;
  };
  if (window.FAMILY_MODULES_READY) window.FAMILY_MODULES_READY.then(install);
  else install();
})();
