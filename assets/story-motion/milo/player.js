(() => {
  "use strict";

  const lines = [
    ["마일로가 양말 한 짝을 찾았어요.", "Milo finds one sock.", "마일로가 파란 줄무늬 양말을 들어 올려요."],
    ["왼발에 양말을 신었어요.", "He puts it on his left foot.", "마일로가 왼발에 파란 줄무늬 양말을 신어요."],
    ["오른발은 아직 차가웠어요.", "His right foot feels cold.", "양말을 신지 않은 오른발이 추워서 떨려요."],
    ["마일로가 바구니 안을 들여다봤어요.", "He looks in the basket.", "마일로가 바구니 안을 살펴봐요."],
    ["짝꿍 양말이 거기 있었어요!", "There is his other sock!", "바구니에서 짝꿍 양말을 찾아 올려요."],
    ["이제 두 발이 모두 따뜻해요.", "Now both feet are warm.", "두 발에 같은 파란 줄무늬 양말을 신었어요."],
    ["마일로가 발가락을 꼼지락거려요.", "Milo wiggles his toes.", "마일로가 양말을 신은 두 발끝을 꼼지락거려요."],
  ];
  const timing = window.storyTiming;
  const canvas = document.querySelector("#scene");
  const ctx = canvas.getContext("2d");
  const cover = document.querySelector("#book-cover");
  const artNotice = document.querySelector("#art-notice");
  const motionToggle = document.querySelector("#motion-toggle");
  let artworkLoaded = false;
  let artworkFailed = false;
  let pendingScene = null;

  function showCover() {
    artworkLoaded = false;
    artworkFailed = true;
    canvas.hidden = true;
    cover.hidden = false;
    motionToggle.hidden = true;
    stopFrames();
    artNotice.hidden = false;
  }

  const speech = window.speechSynthesis;
  speech?.getVoices?.();
  let utterance = null;
  let startedAt = 0;
  const previous = document.querySelector("#prev");
  const next = document.querySelector("#next");
  const play = document.querySelector("#play");
  const playLabel = document.querySelector("#play-label");
  const playShape = play.querySelector(".play-shape");
  const pauseShape = play.querySelector(".pause-shape");
  const notice = document.querySelector("#notice");
  const caption = document.querySelector(".sentences");
  const pageNum = document.querySelector("#page-num");
  const korean = document.querySelector("#line-ko");
  const english = document.querySelector("#line-en");
  const segments = [...document.querySelectorAll(".position span")];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const still = .65;
  let page = 0;
  let motionEnabled = !reduced.matches;
  let pageActive = true;
  let phase = motionEnabled ? .22 : still;
  let direction = 1;
  let lastFrame = null;
  let frame = 0;
  let playing = false;
  let starting = false;
  let finished = false;
  let manual = true;
  let played = false;


  function draw(position) {
    phase = position;
    updateMotionLabel();
    if (pendingScene || !artworkLoaded || !window.storyRoomImage?.naturalWidth) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.parentElement.clientWidth * density));
    const height = Math.round(width * 450 / 720);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.save();
    try {
      ctx.setTransform(width / 720, 0, 0, height / 450, 0, 0);
      window.drawStoryFrame(ctx, page, position);
      motionToggle.hidden = false;
      canvas.hidden = false;
      cover.hidden = true;
    } catch {
      showCover();
    } finally {
      ctx.restore();
    }
  }

  function setPage(index) {
    page = index;
    pendingScene = window.prepareMiloScene?.(index);
    if (pendingScene) {
      stopFrames();
      canvas.hidden = true;
      cover.hidden = false;
      motionToggle.hidden = true;
      const loading = pendingScene;
      loading.then(() => {
        if (pendingScene !== loading) return;
        pendingScene = null;
        if (playing && motionEnabled) updateNarratedPage();
        else draw(phase);
        scheduleFrame();
      });
    }
    const [ko, en, description] = lines[page];
    pageNum.textContent = String(page + 1);
    korean.textContent = ko;
    english.textContent = en;
    canvas.setAttribute("aria-label", description);
    previous.disabled = page === 0;
    next.disabled = page === lines.length - 1;
    segments.forEach((segment, n) => {
      segment.classList.toggle("passed", n < page);
      segment.classList.toggle("active", n === page);
    });
  }

  function updateButton() {
    caption.setAttribute("aria-live", playing ? "off" : "polite");
    const label = playing || starting ? "잠시 멈춤" : finished ? "다시 듣기" :
      manual && page > 0 ? "이 장부터 듣기" : played && !manual ? "이어서 듣기" : "한국어로 듣기";
    playLabel.textContent = label;
    play.setAttribute("aria-label", label);
    pauseShape.toggleAttribute("hidden", !(playing || starting));
    playShape.toggleAttribute("hidden", playing || starting);
  }

  function updateNarratedPage() {
    if (!playing || !motionEnabled) return;
    const duration = timing ? (timing.starts[page + 1] ?? timing.duration) - timing.starts[page] : 3;
    draw(Math.min(1, (performance.now() - startedAt) / (duration * 1000)));
  }

  function stillPosition() {
    return page === 1 ? 1 : still;
  }

  function openingPosition() {
    if (!motionEnabled) return stillPosition();
    return page === 1 ? 0 : .22;
  }

  function sockAtRest() {
    return page === 1 && phase >= 1 && !playing;
  }

  function updateMotionLabel() {
    const label = sockAtRest() ? "그림 다시 보기" : motionEnabled ? "그림 멈추기" : "그림 움직이기";
    if (motionToggle.textContent !== label) motionToggle.textContent = label;
  }

  function canAnimate() {
    return motionEnabled && !sockAtRest() && !pendingScene && artworkLoaded &&
      window.storyRoomImage?.naturalWidth && pageActive && !document.hidden;
  }

  function scheduleFrame() {
    if (!frame && canAnimate()) frame = requestAnimationFrame(animate);
  }

  function animate(timestamp) {
    frame = 0;
    if (!canAnimate()) return;
    if (lastFrame === null) lastFrame = timestamp;
    const elapsed = timestamp - lastFrame;
    if (elapsed >= 1000 / 24) {
      lastFrame = timestamp;
      if (playing) updateNarratedPage();
      else if (page === 1) draw(Math.min(1, phase + Math.min(elapsed, 100) / 2600));
      else {
        // The other scenes rock back and forth at the loop boundary.
        const step = Math.min(elapsed, 100) / 2600;
        let nextPhase = phase + direction * step;
        if (nextPhase >= 1 || nextPhase <= 0) {
          nextPhase = nextPhase >= 1 ? 2 - nextPhase : -nextPhase;
          direction *= -1;
        }
        draw(nextPhase);
      }
    }
    scheduleFrame();
  }

  function stopFrames() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastFrame = null;
  }

  function updateMotion() {
    stopFrames();
    updateMotionLabel();
    scheduleFrame();
  }

  function prepareArtwork() {
    draw(phase);
    scheduleFrame();
  }

  // Speak only the built-in caption on demand. Never distribute a recorded system voice.
  function stopVoice() {
    const cancel = Boolean(utterance);
    utterance = null;
    playing = starting = false;
    if (cancel) speech.cancel();
    updateButton();
  }

  function turnTo(index) {
    if (index < 0 || index >= lines.length) return;
    manual = true;
    finished = false;
    stopFrames();
    stopVoice();
    notice.textContent = "";
    setPage(index);
    direction = 1;
    draw(openingPosition());
    scheduleFrame();
    updateButton();
  }

  function speakPage() {
    const voice = speech?.getVoices?.().find(v => /^ko(-|_|$)/i.test(v.lang) && v.localService);
    if (!voice || !window.SpeechSynthesisUtterance) {
      stopVoice();
      notice.textContent = "기기에 한국어 음성이 없어요. 화살표로 넘겨 읽을 수 있어요.";
      return;
    }
    const sentence = new window.SpeechSynthesisUtterance(lines[page][0]);
    sentence.lang = voice.lang;
    sentence.voice = voice;
    sentence.rate = .9;
    utterance = sentence;
    notice.textContent = "";
    manual = false;
    starting = true;
    playing = false;
    updateButton();
    sentence.onstart = () => {
      if (utterance !== sentence) return;
      startedAt = performance.now();
      starting = false;
      playing = played = true;
      draw(motionEnabled ? 0 : stillPosition());
      updateMotion();
      updateButton();
    };
    sentence.onend = () => {
      if (utterance !== sentence) return;
      utterance = null;
      playing = starting = false;
      if (!pageActive || document.hidden) return updateButton();
      if (page < lines.length - 1) {
        setPage(page + 1);
        draw(openingPosition());
        speakPage();
        return;
      }
      finished = true;
      if (motionEnabled) draw(1);
      direction = -1;
      scheduleFrame();
      updateButton();
    };
    sentence.onerror = () => {
      if (utterance !== sentence) return;
      utterance = null;
      stopVoice();
      notice.textContent = "한국어 낭독을 재생할 수 없어요. 화살표로 넘겨 읽을 수 있어요.";
    };
    try { speech.speak(sentence); } catch { sentence.onerror(); }
  }

  function toggleVoice() {
    if (playing || starting) {
      stopVoice();
      scheduleFrame();
      return;
    }
    if (finished) turnTo(0);
    speakPage();
  }

  const back = document.querySelector("#back");
  const appRoot = new URL("../../../", location.href);
  const embeddedInApp = /\/assets\/story-motion\/milo\/(?:index\.html)?$/.test(location.pathname);
  let referringApp = null;
  if (document.referrer) {
    const ref = new URL(document.referrer);
    if (ref.origin === location.origin && [appRoot.pathname, appRoot.pathname + "index.html"].includes(ref.pathname)) {
      referringApp = ref;
    }
  }
  if (embeddedInApp) {
    const destination = new URL("index.html", appRoot);
    if (referringApp?.searchParams.get("demo") === "1" || new URLSearchParams(location.search).get("demo") === "1") {
      destination.searchParams.set("demo", "1");
    }
    const canReturnToStory = referringApp && history.length > 1;
    back.href = referringApp?.href ?? destination.href;
    if (canReturnToStory) {
      back.setAttribute("aria-label", "가족 앱 동화로 돌아가기");
      back.querySelector("span").textContent = "동화";
    }
    back.hidden = false;
    back.addEventListener("click", event => {
      if (canReturnToStory && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        history.back();
      }
    });
  }

  function pauseBackground() {
    stopFrames();
    stopVoice();
  }
  window.addEventListener("pagehide", () => {
    pageActive = false;
    pauseBackground();
  });
  window.addEventListener("pageshow", () => {
    pageActive = true;
    scheduleFrame();
  });
  motionToggle.addEventListener("click", () => {
    if (sockAtRest()) {
      motionEnabled = true;
      draw(0);
    } else {
      motionEnabled = !motionEnabled;
      if (page === 1 && playing && motionEnabled) updateNarratedPage();
    }
    updateMotion();
  });

  previous.addEventListener("click", () => turnTo(page - 1));
  next.addEventListener("click", () => turnTo(page + 1));
  play.addEventListener("click", toggleVoice);
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    turnTo(page + (event.key === "ArrowRight" ? 1 : -1));
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseBackground();
    else scheduleFrame();
  });
  reduced.addEventListener("change", () => {
    motionEnabled = !reduced.matches;
    if (page === 1 && !motionEnabled) draw(stillPosition());
    updateMotion();
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => draw(phase)).observe(canvas.parentElement);
  else window.addEventListener("resize", () => draw(phase));
  window.storyRoomImage = new Image();
  window.storyRoomImage.onload = prepareArtwork;
  window.storyRoomImage.onerror = showCover;
  window.storyRoomImage.src = "room.webp";
  Promise.resolve(window.miloArtworkReady).then(ready => {
    if (!ready || !ctx || typeof window.drawStoryFrame !== "function" || artworkFailed) {
      showCover();
      return;
    }
    artworkLoaded = true;
    prepareArtwork();
  }, showCover);
  const requestedPage = new URLSearchParams(location.search).get("page");
  const entryIndex = lines.findIndex((_, index) => String(index + 1) === requestedPage);
  setPage(entryIndex < 0 ? 0 : entryIndex);
  updateMotion();
  draw(openingPosition());
  updateButton();
})();
