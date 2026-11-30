import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const source = readFileSync('english-stories.js', 'utf8');
const storyId = 'tiny-star';
const settingsKey = user => `family-english-story-settings-v1:${user}`;
const historyKey = user => `family-english-story-history-v1:${user}`;

function setup({ user = 'a', store = new Map(), demo = false, today = '2026-10-23T12:00:00',
  voices = [{ name: 'English narrator', lang: 'en-US' }] } = {}) {
  const nodes = new Map(), events = {}, spoken = [], notices = [];
  const makeNode = () => {
    const children = new Map(), listeners = {}, classes = new Set();
    return {
      dataset: {}, style: {}, attributes: {}, hidden: false, textContent: '',
      classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); }, contains: name => classes.has(name) },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      querySelector(selector) { if (!children.has(selector)) children.set(selector, makeNode()); return children.get(selector); },
      addEventListener(name, handler) { listeners[name] = handler; },
      click(target = this) { listeners.click?.({ target }); },
      scrollIntoView() {}, insertBefore() {},
      appendChild(node) { nodes.set(`#${node.id}`, node); },
      set innerHTML(html) {
        this.html = html;
        for (const match of html.matchAll(/id="([^"]+)"/g)) nodes.set(`#${match[1]}`, makeNode());
      },
    };
  };
  nodes.set('.view-tabs', makeNode()); nodes.set('main', makeNode());
  const tab = makeNode(); tab.dataset.view = 'english'; nodes.set('[data-view="english"]', tab);
  const state = { session: user ? { user: { id: user } } : null, authReady: true, activeView: 'calendar' };
  const speech = Object.assign(new EventTarget(), {
    speak: utterance => spoken.push(utterance), cancel() {}, pause() {}, resume() {}, getVoices: () => voices,
  });
  const recordings = [];
  class Audio {
    paused = true;
    ended = false;
    play = vi.fn(async () => { this.paused = false; this.ended = false; });
    pause() { this.paused = true; this.onpause?.(); }
    finish() { this.ended = true; this.paused = true; this.onended?.(); }
    constructor() { recordings.push(this); }
  }
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const window = { speechSynthesis: speech, addEventListener: (name, callback) => { events[name] = callback; }, location: { href: `https://example.test/${demo ? '?demo=1' : ''}` } };
  const context = { window, state, Audio, clearTimeout,
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [today])); }
      static now() { return new Date(today).getTime(); }
    }, localStorage: storage, sessionStorage: { getItem: () => null, setItem() {} }, URL,
    document: Object.assign(new EventTarget(), {
      querySelector: selector => nodes.get(selector) ?? null, querySelectorAll: () => [], createElement: makeNode,
    }),
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    toast: notice => notices.push(notice), setTimeout() {}, switchView: view => { state.activeView = view; },
  };
  context.ACTIVE_VIEW_KEY = demo ? 'family-demo-active-view-v1' : 'family-active-view-v1';
  vm.createContext(context);
  vm.runInContext(readFileSync('demo-mode.js', 'utf8'), context);
  vm.runInContext(source, context);
  const node = id => nodes.get(`#${id}`);
  const choose = id => node('englishLibrary').click({ closest: () => ({ dataset: { storyId: id } }) });
  return { node, choose, context, state, events, spoken, speech, recordings, notices, store, play: () => node('englishPlayButton').click(),
    today: () => node('englishOpenToday').click(),
    leave: () => context.switchView('calendar'), end: () => spoken.at(-1).onend(),
    next: () => node('englishNextLine').click(),
    previous: () => node('englishPrevLine').click(),
    playLine: () => node('englishPlayLine').click(),
  };
}

test.each(Array.from({ length: 7 }, (_, i) => `2026-10-${23+i}T12:00:00`))('today action returns to the daily story on %s', today => {
  const h = setup({ today });
  const todayTitle = h.node('englishStoryTitle').textContent;
  h.choose(todayTitle === 'The Moon’s Soft Blanket' ? storyId : 'moon-soft-blanket');
  expect(h.node('englishStoryTitle').textContent).not.toBe(todayTitle);
  h.today();
  expect(h.node('englishStoryTitle').textContent).toBe(todayTitle);
});

function interrupted(h) { h.choose(storyId); h.play(); h.end(); h.end(); h.leave(); }

test('the renamed story restores legacy selection, progress and history by its story suffix', () => {
  const legacyStoryId = 'fixture-child-tiny-star';
  const store = new Map([
    [settingsKey('a'), JSON.stringify({ selectedId: legacyStoryId, progress: {
      [legacyStoryId]: 2, 'moon-soft-blanket': 1,
    } })],
    [historyKey('a'), JSON.stringify({ '2026-10-23': { storyId: legacyStoryId } })],
  ]);
  const h = setup({ store });
  expect(h.node('englishStoryTitle').textContent).toBe('Nuri and the Tiny Star');
  expect(h.node('englishCoverImage').src).toBe('assets/stories/tiny-star.webp');
  expect(h.node('englishMarkRead').textContent).toContain('완료');
  h.play();
  expect(h.spoken.at(-1).text).toBe('Are you alone up there? Nuri asked.');
  expect(JSON.parse(store.get(settingsKey('a')))).toMatchObject({
    selectedId: storyId, progress: { [storyId]: 2, 'moon-soft-blanket': 1 },
  });
  expect(JSON.parse(store.get(settingsKey('a'))).progress).not.toHaveProperty(legacyStoryId);
  h.node('englishMarkRead').click();
  expect(JSON.parse(store.get(historyKey('a')))['2026-10-23'].storyId).toBe(storyId);
});

test('the story name editor personalizes the public template only from the signed-in profile', () => {
  const nodes = new Map();
  const node = key => {
    if (!nodes.has(key)) nodes.set(key, {
      dataset: {}, appendChild() {}, addEventListener() {}, setAttribute() {},
      querySelector: selector => node(`${key}/${selector}`),
    });
    return nodes.get(key);
  };
  node('dialog/form').elements = { koreanName: node('koreanName'), englishName: node('englishName') };
  const events = {};
  const state = { session: { user: { id: 'a' } }, activeBabyId: 'b', babies: [{ id: 'b', name: '하늘' }] };
  const window = {
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    addEventListener: (event, callback) => { events[event] = callback; },
    setTimeout() {},
  };
  vm.runInNewContext(readFileSync('english-story-name.js', 'utf8'), {
    window, state, localStorage: { getItem: () => null },
    Text: class {}, Element: class {}, MutationObserver: class { observe() {} },
    document: {
      documentElement: node('html'), body: node('body'), head: node('head'),
      querySelector: node, createElement: node,
    },
  });
  const preview = node('dialog/.english-name-preview strong');
  expect(preview.textContent).toBe('Haneul and the Tiny Star · 하늘이와 작은 별');
  expect(new window.SpeechSynthesisUtterance('Hello, Nuri.').text).toBe('Hello, Haneul.');
  state.session = null;
  events.familycontextchange();
  expect(preview.textContent).toBe('Nuri and the Tiny Star · 누리와 작은 별');
});

test('interrupt and reload keep the current sentence until explicit continuation or restart', () => {
  const h = setup(); interrupted(h);
  const sentence = h.spoken.at(-1).text;
  const reloaded = setup({ store: h.store });
  expect(reloaded.spoken).toHaveLength(0);
  expect(reloaded.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  reloaded.play(); expect(reloaded.spoken.at(-1).text).toBe(sentence);
  expect(reloaded.node('englishRestartButton')).toBeDefined();
  reloaded.node('englishRestartButton').click();
  expect(reloaded.spoken.at(-1).text).toBe('Nuri looked up at the quiet night sky.');
  const progress = reloaded.node('englishProgress');
  expect(progress.attributes['aria-valuemax']).toBe('7');
  expect(reloaded.node('englishProgressStatus').textContent).toContain('1 / 7');
});

test('speed restarts the active sentence and cancelled callbacks cannot advance or stop it', () => {
  const h = setup(); h.choose(storyId); h.play(); h.end(); h.end();
  const cancelled = h.spoken.at(-1), sentence = cancelled.text;
  h.node('englishSpeedButton').click();
  const current = h.spoken.at(-1);
  expect(current.text).toBe(sentence); expect(current.rate).toBe(0.95);
  cancelled.onend(); cancelled.onerror({ error: 'canceled' });
  expect(h.spoken.at(-1)).toBe(current);
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('잠시 멈춤');
  h.end(); expect(h.spoken.at(-1).text).toBe('No, said the star. Love is always near me.');
});

test('completed stories show full progress, restart explicitly, and do not mark another story complete', () => {
  const h = setup(); h.choose(storyId); h.play();
  for (let index = 0; index < 7; index++) h.end();
  expect(h.node('englishProgressBar').style.width).toBe('100%');
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('다시 듣기');
  expect(h.node('englishMarkRead').textContent).toContain('완료');
  h.choose('moon-soft-blanket');
  expect(h.node('englishMarkRead').textContent).not.toContain('완료');
  h.choose(storyId); expect(h.node('englishMarkRead').textContent).toContain('완료');
  h.play(); expect(h.spoken.at(-1).text).toBe('Nuri looked up at the quiet night sky.');
});

test('account changes and demo/device stores isolate progress and history without stale callback writes', () => {
  const h = setup(); interrupted(h);
  const savedA = h.store.get(settingsKey('a')), cancelled = h.spoken.at(-1);
  h.state.session = { user: { id: 'b' } }; h.events.familycontextchange();
  cancelled.onend(); cancelled.onerror({ error: 'canceled' });
  expect(h.store.get(settingsKey('a'))).toBe(savedA); expect(h.store.has(settingsKey('b'))).toBe(false);
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('동화 듣기');
  h.choose(storyId); h.play(); expect(h.spoken.at(-1).text).toBe('Nuri looked up at the quiet night sky.');
  h.state.session = { user: { id: 'a' } }; h.events.familycontextchange(); h.play();
  expect(h.spoken.at(-1).text).toBe('Are you alone up there? Nuri asked.');
  const demo = setup({ store: h.store, user: 'a', demo: true }); interrupted(demo); demo.node('englishMarkRead').click();
  expect(h.store.get(settingsKey('a'))).toBe(savedA);
  expect([...h.store.keys()].some(key => key.startsWith('family-demo-english-story-history-v1:'))).toBe(true);
  const device = setup({ store: h.store, user: null }); interrupted(device);
  expect(h.store.has(settingsKey('device'))).toBe(true);
});

test('single-sentence listening retains its mode on speed change and pause does not autoplay on speed change', () => {
  const h = setup(); h.choose(storyId);
  h.next(); h.next(); h.next(); h.playLine();
  h.node('englishSpeedButton').click();
  expect(h.spoken.at(-1).text).toBe('No, said the star. Love is always near me.');
  const count = h.spoken.length; h.end(); expect(h.spoken).toHaveLength(count);
  h.play(); h.play(); h.node('englishSpeedButton').click();
  expect(h.spoken).toHaveLength(count + 1);
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  h.play(); expect(h.spoken.at(-1).text).toBe('Your family’s love is near you, too.');
});

test('interrupting the first sentence still offers continuation and tab entry never starts speech', () => {
  const h = setup(); h.choose(storyId); h.play(); h.leave();
  const reloaded = setup({ store: h.store }); reloaded.context.switchView('english');
  expect(reloaded.spoken).toHaveLength(0);
  expect(reloaded.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  reloaded.play(); expect(reloaded.spoken.at(-1).text).toBe('Nuri looked up at the quiet night sky.');
});

test('manual completion stops speech and late callbacks cannot undo completed progress', () => {
  const h = setup(); h.choose(storyId); h.play(); h.end();
  const cancelled = h.spoken.at(-1); h.node('englishMarkRead').click();
  cancelled.onend(); cancelled.onerror({ error: 'canceled' });
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('다시 듣기');
  expect(h.node('englishProgressBar').style.width).toBe('100%');
  expect(h.spoken).toHaveLength(2);
});

test('a speech error preserves the interrupted sentence and reports a retry action', () => {
  const h = setup(); h.choose(storyId); h.play(); h.end();
  const failed = h.spoken.at(-1); failed.onerror({ error: 'network' });
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  expect(h.notices.at(-1)).toContain('다시 시도');
  h.play(); expect(h.spoken.at(-1).text).toBe(failed.text);
});

test('speech cannot write the newly selected account before its context event arrives', () => {
  const h = setup(); h.choose(storyId); h.play(); h.end();
  h.state.session = { user: { id: 'b' } };
  h.end();
  expect(h.store.has(settingsKey('b'))).toBe(false);
  expect(JSON.parse(h.store.get(settingsKey('a'))).progress[storyId]).toBe(2);
  h.events.familycontextchange();
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('동화 듣기');
});

test('a finished sentence callback cannot stop or duplicate the following sentence', () => {
  const h = setup(); h.choose(storyId); h.play();
  const finished = h.spoken.at(-1); h.end(); const current = h.spoken.at(-1);
  finished.onend(); finished.onerror({ error: 'interrupted' });
  expect(h.spoken).toHaveLength(2);
  expect(h.spoken.at(-1)).toBe(current);
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('잠시 멈춤');
});

test('paging shows the same English and Korean sentence without starting speech or advancing listening history', () => {
  const h = setup();
  h.choose(storyId);
  const saved = h.store.get(settingsKey('a'));
  expect(h.node('englishPrevLine').disabled).toBe(true);
  h.next();
  expect(h.node('englishLinePosition').textContent).toBe('2 / 7');
  expect(h.node('englishLineEnglish').textContent).toBe('A tiny star blinked and said, Hello, Nuri.');
  expect(h.node('englishLineKorean').textContent).toBe('작은 별이 반짝이며 말했어요. 안녕, 누리야.');
  h.previous();
  expect(h.node('englishLinePosition').textContent).toBe('1 / 7');
  for (let line = 1; line < 7; line++) h.next();
  expect(h.node('englishNextLine').disabled).toBe(true);
  expect(h.spoken).toHaveLength(0);
  expect(h.store.get(settingsKey('a'))).toBe(saved);
  const reloaded = setup({ store: h.store });
  expect(reloaded.node('englishLinePosition').textContent).toBe('1 / 7');
});

test('continuous reading starts on the chosen page, advances the visible sentence and restores it per book', () => {
  const h = setup();
  h.choose(storyId);
  h.next();
  h.next();
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('여기서 듣기');
  h.play();
  expect(h.spoken.at(-1).text).toBe('Are you alone up there? Nuri asked.');
  h.end();
  const interrupted = h.spoken.at(-1);
  expect(h.node('englishLineEnglish').textContent).toBe(interrupted.text);
  expect(h.node('englishLinePosition').textContent).toBe('4 / 7');
  h.choose('moon-soft-blanket');
  interrupted.onend();
  expect(h.node('englishLinePosition').textContent).toBe('1 / 7');
  expect(h.node('englishLineEnglish').textContent).toBe('The moon opened a soft silver blanket.');
  h.choose(storyId);
  expect(h.node('englishLineEnglish').textContent).toBe(interrupted.text);
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  expect(h.spoken).toHaveLength(2);
});

test('Milo plays the seven local English recordings on one media element, with no speech engine', () => {
  const h = setup();
  delete h.context.window.speechSynthesis;
  delete h.context.SpeechSynthesisUtterance;
  h.choose('milo-other-sock');
  expect(h.recordings).toHaveLength(0);
  h.play();
  const [audio] = h.recordings;
  for (let number = 1; number <= 7; number++) {
    expect(audio.src).toBe(`assets/story-motion/milo/en/0${number}.m4a`);
    expect(h.node('englishLinePosition').textContent).toBe(`${number} / 7`);
    audio.finish();
  }
  expect(h.recordings).toHaveLength(1);
  expect(audio.play).toHaveBeenCalledTimes(7);
  expect(h.spoken).toHaveLength(0);
  expect(h.node('englishProgressBar').style.width).toBe('100%');
  h.play();
  expect(audio.src).toMatch(/01\.m4a$/);
});

test('recorded single-line listening preserves position and tempo through pause and replay', () => {
  const h = setup();
  h.choose('milo-other-sock'); h.next(); h.playLine();
  const [audio] = h.recordings;
  expect(audio.src).toMatch(/02\.m4a$/);
  expect(audio.playbackRate).toBe(0.85);
  audio.currentTime = 0.7;
  h.play(); expect(audio.paused).toBe(true);
  h.node('englishSpeedButton').click();
  expect(audio.playbackRate).toBe(1);
  expect(audio.play).toHaveBeenCalledTimes(1);
  h.play(); expect(audio.currentTime).toBe(.7);
  audio.finish(); expect(audio.src).toMatch(/02\.m4a$/);
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  h.playLine(); expect(audio.src).toMatch(/02\.m4a$/);
  h.play(); audio.play.mockRejectedValueOnce(new Error('blocked'));
  h.play();
  return new Promise(resolve => setImmediate(resolve)).then(() => {
    expect(h.notices.at(-1)).toContain('다시 시도');
    expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');
  });
});

test('switches, hidden pages and lullabies stop the recording and ignore old callbacks', () => {
  const h = setup();
  h.choose('milo-other-sock'); h.play();
  const [audio] = h.recordings;
  const stale = audio.onended;
  h.next(); expect(audio.paused).toBe(true);
  stale(); expect(h.node('englishLinePosition').textContent).toBe('2 / 7');
  h.play(); expect(audio.src).toMatch(/02\.m4a$/);
  h.events['family:lullaby-start'](); expect(audio.paused).toBe(true);
  h.play(); h.context.document.hidden = true;
  h.context.document.dispatchEvent(new Event('visibilitychange'));
  expect(audio.paused).toBe(true);
  h.context.document.hidden = false;
  h.play(); const ended = audio.onended;
  h.choose('tiny-star'); audio.ended = true; ended();
  expect(audio.paused).toBe(true);
  expect(h.node('englishLinePosition').textContent).toBe('1 / 7');
  expect(h.spoken).toHaveLength(0);
});

test('speech waits for an English narrator, ranks natural voices, and keeps the chosen locale', () => {
  const voices = [{ name: 'English Natural', lang: 'ko_KR' }, { name: 'Eddy (English)', lang: 'en-US' }];
  const h = setup({ voices });
  h.choose(storyId); h.play();
  expect(h.spoken).toHaveLength(0);
  voices.push({ name: 'Ordinary', lang: 'en' }, { name: 'Serena (Premium)', lang: 'en_GB' });
  h.speech.dispatchEvent(new Event('voiceschanged'));
  expect(h.spoken).toHaveLength(1);
  expect(h.spoken[0].voice).toBe(voices.at(-1));
  expect(h.spoken[0].lang).toBe('en-GB');
  h.speech.dispatchEvent(new Event('voiceschanged'));
  expect(h.spoken).toHaveLength(1);
});

test('unavailable English voices report the device setting and a late voice cannot revive a closed story', () => {
  const voices = [{ name: 'English', lang: 'ko-KR' }];
  const h = setup({ voices });
  let finishWait;
  h.context.setTimeout = callback => { finishWait = callback; };
  h.choose(storyId); h.play(); finishWait();
  expect(h.spoken).toHaveLength(0);
  expect(h.notices.at(-1)).toContain('영어 음성');
  h.play(); h.leave();
  voices.push({ name: 'Local English', lang: 'en' });
  h.speech.dispatchEvent(new Event('voiceschanged'));
  expect(h.spoken).toHaveLength(0);
});

test('an unlisted platform voice receives en-US after the initial wait and reports language-unavailable', () => {
  const h = setup({ voices: [] });
  let finishWait;
  h.context.setTimeout = callback => { finishWait = callback; };
  h.choose(storyId); h.play();
  expect(h.spoken).toHaveLength(0);
  finishWait();
  expect(h.spoken[0].lang).toBe('en-US');
  expect(h.spoken[0].voice).toBeUndefined();
  h.end();
  expect(h.spoken).toHaveLength(2);
  h.spoken[1].onerror({ error: 'language-unavailable' });
  expect(h.notices.at(-1)).toContain('영어 음성');
  expect(h.node('englishPlayButton').querySelector('strong').textContent).toBe('이어 듣기');

  const unsupported = setup();
  delete unsupported.speech.getVoices;
  unsupported.choose(storyId); unsupported.play();
  expect(unsupported.spoken[0].lang).toBe('en-US');
});
