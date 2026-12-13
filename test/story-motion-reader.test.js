import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const reader = new URL('../assets/story-motion/milo/', import.meta.url);
const read = name => readFileSync(new URL(name, reader), 'utf8');

function openReader({ reducedMotion = true, artwork = false, query = '', prepareMiloScene } = {}) {
  const elements = new Map();
  const node = selector => {
    if (!elements.has(selector)) {
      elements.set(selector, Object.assign(new EventTarget(), {
        setAttribute() {}, toggleAttribute() {}, querySelector: node,
      }));
    }
    return elements.get(selector);
  };
  const context2d = { save() {}, setTransform() {}, restore() {} };
  node('#scene').getContext = () => artwork ? context2d : null;
  node('#scene').parentElement = { clientWidth: 360 };
  const frames = new Map();
  let frameId = 0;
  function tick(timestamp) {
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(timestamp);
  }
  let elapsed = 0;
  const voice = {
    getVoices: () => [{ lang: 'ko-KR', localService: true }],
    speak: vi.fn(sentence => { voice.current = sentence; sentence.onstart(); }),
    cancel: vi.fn(),
    finish() { voice.current.onend(); },
    advance(seconds) { elapsed += seconds * 1000; },
  };
  const document = Object.assign(new EventTarget(), { querySelector: node, querySelectorAll: () => [] });
  const mediaQuery = Object.assign(new EventTarget(), { matches: reducedMotion });
  const window = Object.assign(new EventTarget(), {
    speechSynthesis: voice, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    matchMedia: () => mediaQuery,
    miloArtworkReady: Promise.resolve(artwork),
    prepareMiloScene,
    drawStoryFrame: vi.fn(),
  });
  const context = vm.createContext({
    document, window, performance: {now: () => elapsed}, Image: class { naturalWidth = 720; }, URL, URLSearchParams,
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    location: new URL('https://example.test/family/assets/story-motion/milo/' + query),
  });
  vm.runInContext(read('timing.js'), context);
  vm.runInContext(read('player.js'), context);
  return { node, voice, window, document, mediaQuery, frames, tick, timing: window.storyTiming, click: id => node(id).dispatchEvent(new Event('click')) };
}

test('a parent can read all seven captions and turn back without starting narration', () => {
  expect(read('index.html')).not.toMatch(/narration\.m4a|<audio/i);

  const { node, click, voice, timing } = openReader();
  const edges = [...timing.starts, timing.duration];
  expect(timing.starts).toHaveLength(7);
  expect(timing.starts[0]).toBe(0);
  expect(edges.every(Number.isFinite)).toBe(true);
  expect(edges.slice(1).every((time, index) => time > edges[index])).toBe(true);

  const captions = new Set();
  for (const [page, start] of timing.starts.entries()) {
    if (page) click('#next');
    expect(voice.speak).not.toHaveBeenCalled();
    expect(node('#page-num').textContent).toBe(String(page + 1));
    expect(node('#line-ko').textContent).toMatch(/[가-힣]/);
    expect(node('#line-en').textContent).toMatch(/[a-z]/i);
    captions.add(node('#line-ko').textContent);
  }
  expect(captions.size).toBe(timing.starts.length);
  expect(node('#next').disabled).toBe(true);
  click('#prev');
  expect(node('#page-num').textContent).toBe('6');
  expect(voice.speak).not.toHaveBeenCalled();
});

test('local narration follows each completed sentence, stops at seven, and replays only on request', () => {
  const { node, click, voice } = openReader();
  click('#next');
  click('#play');
  expect(voice.current.text).toBe(node('#line-ko').textContent);
  expect(voice.current.voice.localService).toBe(true);
  expect(voice.current.lang).toBe('ko-KR');
  for (let page = 2; page <= 7; page++) {
    expect(node('#page-num').textContent).toBe(String(page));
    expect(voice.current.text).toBe(node('#line-ko').textContent);
    voice.finish();
  }
  expect(voice.speak).toHaveBeenCalledTimes(6);
  expect(node('#play-label').textContent).toBe('다시 듣기');
  click('#play');
  expect(node('#page-num').textContent).toBe('1');
  expect(voice.speak).toHaveBeenCalledTimes(7);
});

test('a cancelled utterance cannot advance a new page and no remote voice is used', () => {
  const { node, click, voice } = openReader();
  click('#play');
  click('#next');
  voice.finish();
  expect(node('#page-num').textContent).toBe('2');
  expect(voice.cancel).toHaveBeenCalledOnce();
  voice.getVoices = () => [{lang:'ko-KR',localService:false}];
  click('#play');
  expect(voice.speak).toHaveBeenCalledOnce();
  expect(node('#notice').textContent).toContain('한국어');
});

test('the illustration loops silently, can freeze independently and suspends when hidden', async () => {
  const r = openReader({ reducedMotion: false, artwork: true });
  await new Promise(resolve => setImmediate(resolve));
  const draw = r.window.drawStoryFrame;
  expect(r.frames.size).toBe(1);
  for (let ms = 0; ms <= 7500; ms += 100) r.tick(ms);
  const phases = draw.mock.calls.map(call => call[2]);
  expect(phases.some(phase => phase > .9)).toBe(true);
  expect(phases.some(phase => phase < .1)).toBe(true);
  expect(phases.every(phase => phase >= 0 && phase <= 1)).toBe(true);
  expect(draw.mock.calls.every(call => call[1] === 0)).toBe(true);
  expect(r.voice.speak).not.toHaveBeenCalled();
  r.click('#motion-toggle');
  expect(r.frames.size).toBe(0);
  expect(r.node('#motion-toggle').textContent).toBe('그림 움직이기');
  r.click('#play');
  expect(r.voice.speak).toHaveBeenCalledOnce();
  expect(r.frames.size).toBe(0);
  const count = draw.mock.calls.length;
  r.voice.advance(.7);
  r.tick(7600);
  expect(draw).toHaveBeenCalledTimes(count);
  r.voice.finish();
  expect(draw.mock.lastCall[1]).toBe(1);
  r.click('#motion-toggle');
  expect(r.frames.size).toBe(1);
  r.document.hidden = true;
  r.document.dispatchEvent(new Event('visibilitychange'));
  expect(r.frames.size).toBe(0);
  expect(r.voice.cancel).toHaveBeenCalledOnce();
  r.document.hidden = false;
  r.document.dispatchEvent(new Event('visibilitychange'));
  expect(r.frames.size).toBe(1);
  expect(r.voice.speak).toHaveBeenCalledTimes(2);
});

test('reduced motion opens with a still, and explicit playback can animate without sound', async () => {
  const r = openReader({ reducedMotion: true, artwork: true });
  await new Promise(resolve => setImmediate(resolve));
  expect(r.frames.size).toBe(0);
  expect(r.node('#motion-toggle').textContent).toBe('그림 움직이기');
  expect(r.window.drawStoryFrame.mock.lastCall[2]).toBe(.65);
  r.click('#motion-toggle');
  r.tick(0);
  r.tick(100);
  expect(r.window.drawStoryFrame.mock.lastCall[2]).toBeGreaterThan(.65);
  r.click('#next');
  expect(r.window.drawStoryFrame.mock.lastCall[1]).toBe(1);
  r.window.dispatchEvent(new Event('pagehide'));
  expect(r.frames.size).toBe(0);
  r.window.dispatchEvent(new Event('pageshow'));
  expect(r.frames.size).toBe(1);
  r.mediaQuery.dispatchEvent(new Event('change'));
  expect(r.frames.size).toBe(0);
  expect(r.voice.speak).not.toHaveBeenCalled();
});

test('a link to the current page opens quietly and starts narration there on request', () => {
  const r = openReader({ query: '?demo=1&page=4' });
  expect(r.node('#page-num').textContent).toBe('4');
  expect(r.node('#line-ko').textContent).toContain('바구니');
  expect(r.voice.speak).not.toHaveBeenCalled();
  r.click('#play');
  expect(r.voice.current.text).toBe(r.node('#line-ko').textContent);
  for (const value of ['0', '8', '2.5', '02', '-1', 'oops']) {
    expect(openReader({ query: '?page=' + value }).node('#page-num').textContent).toBe('1');
  }
});

test('the sock goes on once, stays on, and replays from the first pose on request or re-entry', async () => {
  const r = openReader({ query: '?page=2', reducedMotion: false, artwork: true });
  await new Promise(resolve => setImmediate(resolve));
  const draw = r.window.drawStoryFrame;
  const silentPass = () => {
    for (let ms = 0; ms <= 8000; ms += 50) r.tick(ms);
    const phases = draw.mock.calls.map(([, page, phase]) => {
      expect(page).toBe(1);
      return phase;
    });
    expect(phases[0]).toBe(0);
    expect(phases.some(phase => phase > .3 && phase < .7)).toBe(true);
    expect(phases.at(-1)).toBe(1);
    expect(phases).toEqual([...phases].sort((a, b) => a - b));
    expect(r.frames.size).toBe(0);
    expect(r.node('#motion-toggle').textContent).toBe('그림 다시 보기');
    expect(r.voice.speak).not.toHaveBeenCalled();
  };
  silentPass();
  draw.mockClear();
  r.click('#motion-toggle');
  silentPass();
  r.click('#next');
  expect(draw.mock.lastCall[1]).toBe(2);
  draw.mockClear();
  r.click('#prev');
  silentPass();
});

test('reduced motion shows the sock already on until the reader chooses to replay', async () => {
  const r = openReader({ reducedMotion: true, artwork: true });
  await new Promise(resolve => setImmediate(resolve));
  r.click('#next');
  const draw = r.window.drawStoryFrame;
  expect(draw.mock.lastCall.slice(1)).toEqual([1, 1]);
  expect(r.frames.size).toBe(0);
  r.click('#motion-toggle');
  expect(draw.mock.lastCall.slice(1)).toEqual([1, 0]);
  for (let ms = 0; ms <= 500; ms += 50) r.tick(ms);
  expect(draw.mock.lastCall[2]).toBeGreaterThan(0);
  expect(draw.mock.lastCall[2]).toBeLessThan(1);
  expect(r.voice.speak).not.toHaveBeenCalled();
});

test('listening from the settled sock page replays the action with live narration', async () => {
  const r = openReader({ query: '?page=2', reducedMotion: false, artwork: true });
  await new Promise(resolve => setImmediate(resolve));
  const draw = r.window.drawStoryFrame;
  for (let ms = 0; ms <= 5000; ms += 50) r.tick(ms);
  expect(draw.mock.lastCall.slice(1)).toEqual([1, 1]);

  r.click('#play');
  expect(draw.mock.lastCall.slice(1)).toEqual([1, 0]);
  const [start, end] = r.timing.starts.slice(1, 3);
  r.voice.advance((end - start) / 2);
  r.tick(6000);
  r.tick(6050);
  expect(draw.mock.lastCall[1]).toBe(1);
  expect(draw.mock.lastCall[2]).toBeCloseTo(.5);
  r.voice.finish();
  r.tick(6100);
  expect(r.node('#page-num').textContent).toBe('3');
});

test('a narrated turn with reduced motion shows the completed pose once its artwork arrives', async () => {
  let finishLoading;
  const loading = new Promise(resolve => { finishLoading = resolve; });
  const r = openReader({ artwork: true, prepareMiloScene: page => page === 1 ? loading : null });
  await new Promise(resolve => setImmediate(resolve));
  r.click('#play');
  r.voice.finish();
  expect(r.node('#page-num').textContent).toBe('2');
  expect(r.node('#scene').hidden).toBe(true);
  finishLoading();
  await new Promise(resolve => setImmediate(resolve));
  expect(r.node('#scene').hidden).toBe(false);
  expect(r.window.drawStoryFrame.mock.lastCall.slice(1)).toEqual([1, 1]);
  expect(r.frames.size).toBe(0);
});
