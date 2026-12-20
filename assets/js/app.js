/* ==========================================================================
   夜色归处 · 晚安不熬夜 — interaction layer
   No dependencies except the vendored QR encoder. Everything else is vanilla JS.
   ========================================================================== */
(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const $ = (sel, ctx = doc) => ctx.querySelector(sel);
  const $$ = (sel, ctx = doc) => Array.from(ctx.querySelectorAll(sel));
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionOK = () => !reducedQuery.matches;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const pad2 = (value) => String(value).padStart(2, '0');
  const TAU = Math.PI * 2;

  const storage = {
    get(key, fallback = null) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (error) {
        return fallback;
      }
    },
    set(key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* storage can be unavailable in private mode */ }
    }
  };

  function formatClock(seconds, { round = false } = {}) {
    let safe = Number.isFinite(Number(seconds)) ? Math.max(0, Number(seconds)) : 0;
    let total = round ? Math.round(safe) : Math.floor(safe);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(secs)}` : `${pad2(minutes)}:${pad2(secs)}`;
  }

  const toastEl = $('#toast');
  let toastTimer = 0;
  function showToast(message, duration = 2800) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), duration);
  }

  function safeInit(name, fn) {
    try { fn(); } catch (error) { console.error(`[夜色归处] ${name} 初始化失败`, error); }
  }

  /* ------------------------------ scroll / nav ----------------------------- */
  function initScrollUI() {
    const bar = $('#reading-progress-bar');
    const header = $('#site-header');
    const backToTop = $('#back-to-top');
    const sections = $$('main > section.act');
    const navLinks = $$('[data-nav]');
    let lastActive = '__unset__';
    let ticking = false;

    function update() {
      const y = window.scrollY || window.pageYOffset || 0;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      if (bar) bar.style.width = `${clamp(y / max, 0, 1) * 100}%`;
      if (header) header.classList.toggle('is-scrolled', y > 28);
      if (backToTop) backToTop.classList.toggle('is-visible', y > 680);

      const probe = window.innerHeight * 0.46;
      let current = '';
      for (const section of sections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= probe && rect.bottom > probe) { current = section.id; break; }
      }
      if (current !== lastActive) {
        lastActive = current;
        navLinks.forEach((link) => {
          const active = link.dataset.nav === current;
          link.classList.toggle('is-active', active);
          if (active) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      }
      ticking = false;
    }

    function requestTick() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', requestTick, { passive: true });
    window.addEventListener('resize', requestTick, { passive: true });
    window.addEventListener('load', requestTick);

    if (backToTop) {
      backToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: motionOK() ? 'smooth' : 'auto' });
      });
    }
    update();
  }

  /* ------------------------------ reveal on scroll ------------------------- */
  function initReveal() {
    const elements = $$('.reveal');
    if (!elements.length) return;
    if (!motionOK() || !('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    elements.forEach((el) => observer.observe(el));
  }

  /* -------------------------- hero starfield + moon ------------------------ */
  function initStarSky() {
    const canvas = $('#star-canvas');
    const hero = $('.hero');
    const art = $('#hero-art');
    if (!canvas || !hero || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hues = ['255, 243, 214', '213, 200, 255', '255, 223, 193', '185, 213, 245'];
    let width = 0;
    let height = 0;
    let stars = [];
    let shooting = [];
    let raf = 0;
    let heroVisible = true;
    let lastNow = 0;
    let time = 0;

    function makeStars() {
      const count = Math.round(clamp((width * height) / 8600, 48, 170));
      stars = Array.from({ length: count }, () => ({
        x: Math.random(), y: Math.random(),
        r: Math.random() * 1.3 + 0.35,
        color: hues[Math.floor(Math.random() * hues.length)],
        base: Math.random() * 0.55 + 0.24,
        speed: Math.random() * 1.5 + 0.35,
        phase: Math.random() * TAU,
        cross: Math.random() < 0.075
      }));
    }

    function resize() {
      const rect = hero.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeStars();
      if (!motionOK()) draw(1300);
    }

    function draw(now) {
      ctx.clearRect(0, 0, width, height);
      for (const star of stars) {
        const alpha = star.base * (0.58 + 0.42 * Math.sin(now * 0.001 * star.speed + star.phase));
        const x = star.x * width;
        const y = star.y * height;
        ctx.beginPath();
        ctx.arc(x, y, star.r, 0, TAU);
        ctx.fillStyle = `rgba(${star.color}, ${alpha.toFixed(3)})`;
        ctx.fill();
        if (star.cross) {
          const len = star.r * 4.8;
          ctx.beginPath();
          ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
          ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
          ctx.strokeStyle = `rgba(${star.color}, ${(alpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      }
      for (const shot of shooting) {
        const p = clamp(shot.life / shot.max, 0, 1);
        const x = shot.x + shot.vx * p;
        const y = shot.y + shot.vy * p;
        const tailX = x - shot.vx * 0.16;
        const tailY = y - shot.vy * 0.16;
        const gradient = ctx.createLinearGradient(tailX, tailY, x, y);
        gradient.addColorStop(0, 'rgba(255, 241, 205, 0)');
        gradient.addColorStop(0.55, 'rgba(255, 226, 186, 0.38)');
        gradient.addColorStop(1, 'rgba(255, 252, 238, 0.96)');
        const fade = Math.sin(Math.PI * p);
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade);
        ctx.strokeStyle = gradient;
        ctx.lineWidth = shot.width;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x, y); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, shot.width * 1.15, 0, TAU); ctx.fillStyle = '#fff7df'; ctx.fill();
        ctx.restore();
      }
    }

    function frame(now) {
      raf = 0;
      if (!heroVisible || !motionOK()) return;
      const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 0.016;
      lastNow = now;
      time += dt;
      shooting.forEach((shot) => { shot.life += dt; });
      shooting = shooting.filter((shot) => shot.life < shot.max);
      draw(time * 1000);
      raf = window.requestAnimationFrame(frame);
    }

    function start() {
      if (raf || !motionOK() || !heroVisible || doc.hidden) return;
      lastNow = 0;
      raf = window.requestAnimationFrame(frame);
    }

    function spawnShootingStar(power = 1) {
      if (!motionOK() || !width || !height) return;
      shooting.push({
        x: width * (0.48 + Math.random() * 0.46),
        y: height * (0.06 + Math.random() * 0.27),
        vx: -width * (0.42 + Math.random() * 0.22) * power,
        vy: height * (0.2 + Math.random() * 0.1),
        life: 0,
        max: 0.95 + Math.random() * 0.35,
        width: 1.35 + Math.random() * 0.5
      });
      start();
    }

    resize();
    window.addEventListener('resize', () => { window.clearTimeout(resize._timer); resize._timer = window.setTimeout(resize, 120); });
    window.addEventListener('load', resize);

    if ('IntersectionObserver' in window) {
      const visibility = new IntersectionObserver((entries) => {
        heroVisible = entries[0].isIntersecting;
        if (heroVisible) start();
      }, { threshold: 0.02 });
      visibility.observe(hero);
    }
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) { if (raf) { window.cancelAnimationFrame(raf); raf = 0; } }
      else start();
    });

    if (motionOK()) start(); else draw(1300);

    const wishBtn = $('#wish-btn');
    if (wishBtn) {
      wishBtn.addEventListener('click', () => {
        if (art) {
          art.classList.add('is-wishing');
          window.setTimeout(() => art.classList.remove('is-wishing'), 1500);
        }
        spawnShootingStar(1);
        window.setTimeout(() => spawnShootingStar(0.65), 180);
        window.setTimeout(() => spawnShootingStar(0.5), 420);
        showToast('愿望已收下。今晚，试着早点放下手机。', 3200);
      });
    }
  }

  /* --------------------------- interview + profiles ------------------------ */
  function initInterview() {
    const video = $('#interview-video');
    const videoBlock = $('.video-block');
    if (!video) return;

    const chapterList = $('#interview-chapters');
    const chapterButtons = chapterList ? $$('.chapter-pill', chapterList) : [];
    const chapterStarts = chapterButtons.map((btn) => Number(btn.dataset.start) || 0);
    const tabs = $$('[data-profile-tab]');
    const panels = $$('[data-profile-panel]');
    const rail = $('.profile-rail');
    const profileStarts = [68, 115, 153, 203, 270];
    let activeProfile = 0;
    let activeChapter = -1;

    function setProfile(index, { focus = false } = {}) {
      const safe = clamp(Number(index) || 0, 0, 4);
      activeProfile = safe;
      tabs.forEach((tab, i) => {
        const on = i === safe;
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        if (on && focus) tab.focus({ preventScroll: true });
      });
      panels.forEach((panel, i) => panel.classList.toggle('is-active', i === safe));
      if (rail && rail.scrollWidth > rail.clientWidth + 4) {
        const tab = tabs[safe];
        if (tab) {
          const tabRect = tab.getBoundingClientRect();
          const railRect = rail.getBoundingClientRect();
          const target = rail.scrollLeft + (tabRect.left - railRect.left) - (railRect.width - tabRect.width) / 2;
          rail.scrollTo({ left: Math.max(0, target), behavior: motionOK() ? 'smooth' : 'auto' });
        }
      }
    }

    function seekVideoTo(seconds, shouldPlay = true) {
      const apply = () => {
        try { video.currentTime = Math.max(0, seconds); } catch (error) { /* metadata may still be loading */ }
        if (shouldPlay) {
          const promise = video.play();
          if (promise && typeof promise.catch === 'function') promise.catch(() => { /* autoplay is simply blocked; the native control remains available */ });
        }
      };
      if (video.readyState >= 1) apply();
      else {
        video.addEventListener('loadedmetadata', apply, { once: true });
        try { video.load(); } catch (error) { /* noop */ }
      }
    }

    function playProfile(index) {
      setProfile(index);
      if (videoBlock) videoBlock.scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: 'start' });
      seekVideoTo(profileStarts[index] + 0.25, true);
      showToast(`已定位到 ${formatClock(profileStarts[index])} · 0${index + 1} 号同学`, 2300);
    }

    tabs.forEach((tab, i) => tab.addEventListener('click', () => setProfile(i)));
    if (rail) {
      rail.addEventListener('keydown', (event) => {
        const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        const current = tabs.indexOf(doc.activeElement);
        if (current < 0) return;
        event.preventDefault();
        let next = current;
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = current + 1;
        else next = current - 1;
        next = (next + tabs.length) % tabs.length;
        setProfile(next, { focus: true });
      });
    }

    function syncRailOrientation() {
      if (rail) rail.setAttribute('aria-orientation', window.matchMedia('(max-width: 960px)').matches ? 'horizontal' : 'vertical');
    }
    syncRailOrientation();
    const railQuery = window.matchMedia('(max-width: 960px)');
    if (typeof railQuery.addEventListener === 'function') railQuery.addEventListener('change', syncRailOrientation);

    function setActiveChapter(index, { scrollStrip = true } = {}) {
      if (index === activeChapter) return;
      activeChapter = index;
      chapterButtons.forEach((btn, i) => btn.classList.toggle('is-active', i === index));
      const dataProfile = chapterButtons[index] && chapterButtons[index].dataset.profile;
      if (dataProfile !== undefined) setProfile(Number(dataProfile));
      if (scrollStrip && chapterList && chapterButtons[index] && chapterList.scrollWidth > chapterList.clientWidth + 4) {
        const btn = chapterButtons[index];
        const listRect = chapterList.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        const target = chapterList.scrollLeft + (btnRect.left - listRect.left) - (listRect.width - btnRect.width) / 2;
        chapterList.scrollTo({ left: Math.max(0, target), behavior: motionOK() ? 'smooth' : 'auto' });
      }
    }

    chapterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const start = Number(btn.dataset.start) || 0;
        if (btn.dataset.profile !== undefined) setProfile(Number(btn.dataset.profile));
        setActiveChapter(chapterButtons.indexOf(btn), { scrollStrip: false });
        seekVideoTo(start + (start > 0 ? 0.18 : 0.02), true);
      });
    });

    $$('[data-play-profile]').forEach((btn) => btn.addEventListener('click', () => playProfile(Number(btn.dataset.playProfile))));

    video.addEventListener('timeupdate', () => {
      const current = video.currentTime + 0.15;
      let index = 0;
      for (let i = 0; i < chapterStarts.length; i += 1) if (current >= chapterStarts[i]) index = i;
      setActiveChapter(index);
    });
    video.addEventListener('play', () => {
      const audio = $('#podcast-audio');
      const podVideo = $('#podcast-video');
      if (audio && !audio.paused) audio.pause();
      if (podVideo && !podVideo.paused) podVideo.pause();
    });
    let videoErrorShown = false;
    video.addEventListener('error', () => {
      if (videoErrorShown) return;
      videoErrorShown = true;
      showToast('采访视频加载失败，请刷新页面或检查网络后重试。', 4200);
    });

    setProfile(0);
    // Make sure the first chapter is in view on narrow screens.
    window.setTimeout(() => setActiveChapter(0, { scrollStrip: true }), 500);
  }

  /* -------------------------------- quote flip ----------------------------- */
  function initQuotes() {
    const cards = $$('.quote-card');
    if (!cards.length) return;

    function flip(card, force) {
      const button = $('.quote-toggle', card);
      const front = $('.quote-card__front', card);
      const back = $('.quote-card__back', card);
      const wasFlipped = card.classList.contains('is-flipped');
      const next = typeof force === 'boolean' ? force : !wasFlipped;
      card.classList.toggle('is-flipped', next);
      if (button) {
        if (!button.dataset.frontLabel) button.dataset.frontLabel = button.getAttribute('aria-label') || '轻触翻面，查看写给此刻的你。';
        button.setAttribute('aria-pressed', String(next));
        button.setAttribute('aria-label', next ? '已翻面，正在显示写给此刻的你。轻触翻回金句正面。' : button.dataset.frontLabel);
      }
      if (front) front.setAttribute('aria-hidden', String(next));
      if (back) back.setAttribute('aria-hidden', String(!next));
    }

    cards.forEach((card) => {
      const button = $('.quote-toggle', card);
      if (!button) return;
      button.addEventListener('click', () => flip(card));
    });

    $$('[data-quote-target]').forEach((link) => {
      link.addEventListener('click', (event) => {
        const wanted = link.dataset.quoteTarget;
        const card = cards.find((item) => item.dataset.quoteCard === wanted);
        if (!card) return;
        event.preventDefault();
        const smooth = motionOK();
        card.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
        if (window.history && typeof window.history.replaceState === 'function') {
          try { window.history.replaceState(null, '', `#quote-${wanted}`); } catch (error) { /* noop */ }
        }
        window.setTimeout(() => {
          flip(card, true);
          const btn = $('.quote-toggle', card);
          if (btn) btn.focus({ preventScroll: true });
        }, smooth ? 520 : 30);
      });
    });
  }

  /* ----------------------- immersive long-image reader --------------------- */
  function initReader() {
    const viewport = $('#poster-viewport');
    const image = $('#poster-image');
    if (!viewport) return;

    const FRACTIONS = [0, 0.21, 0.46, 0.71, 0.88, 1];
    const TITLES = ['把焦虑留在门外', '你有多久没睡好了', '睡前四小时', '允许自己睡不好', '温柔应对清醒', '晚安，这次是真的'];
    const progressBar = $('#reader-progress-bar');
    const percentEl = $('#reader-percent');
    const hint = $('#poster-hint');
    const captionEl = $('#reader-caption');
    const positionEl = $('#reader-position');
    const stopButtons = $$('.reader-stop');
    const prevBtn = $('#reader-prev');
    const nextBtn = $('#reader-next');
    const expandBtn = $('#poster-expand');
    const dialog = $('#poster-dialog');
    const dialogScroll = $('#poster-dialog-scroll');
    let activeStop = 0;
    let ticking = false;

    const maxScroll = () => Math.max(1, viewport.scrollHeight - viewport.clientHeight);

    function setActiveStop(index) {
      const safe = clamp(index, 0, FRACTIONS.length - 1);
      if (safe === activeStop) return;
      activeStop = safe;
      stopButtons.forEach((btn, i) => btn.classList.toggle('is-active', i === safe));
      if (captionEl) captionEl.textContent = `${pad2(safe + 1)} · ${TITLES[safe]}`;
      if (positionEl) positionEl.textContent = pad2(safe + 1);
      if (prevBtn) prevBtn.disabled = safe === 0;
      if (nextBtn) nextBtn.disabled = safe === FRACTIONS.length - 1;
    }

    function updateReader() {
      ticking = false;
      const max = maxScroll();
      const p = clamp(viewport.scrollTop / max, 0, 1);
      if (progressBar) progressBar.style.width = `${(p * 100).toFixed(2)}%`;
      if (percentEl) percentEl.textContent = String(Math.round(p * 100));
      if (hint) hint.classList.toggle('is-hidden', viewport.scrollTop > 24);
      let closest = 0;
      let distance = Infinity;
      FRACTIONS.forEach((fraction, i) => {
        const d = Math.abs(p - fraction);
        if (d < distance) { distance = d; closest = i; }
      });
      setActiveStop(closest);
    }

    function goToStop(index, { smooth = true } = {}) {
      const safe = clamp(index, 0, FRACTIONS.length - 1);
      viewport.scrollTo({ top: FRACTIONS[safe] * maxScroll(), behavior: smooth && motionOK() ? 'smooth' : 'auto' });
    }

    viewport.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateReader);
    }, { passive: true });
    if (image) image.addEventListener('load', updateReader);

    stopButtons.forEach((btn, i) => btn.addEventListener('click', () => goToStop(Number(btn.dataset.stop), { smooth: true })));
    if (prevBtn) prevBtn.addEventListener('click', () => goToStop(activeStop - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => goToStop(activeStop + 1));

    if (prevBtn) prevBtn.disabled = true;
    updateReader();

    if (expandBtn && dialog && typeof dialog.showModal === 'function') {
      expandBtn.addEventListener('click', () => {
        openDialog(dialog, expandBtn);
        const syncDialogScroll = () => {
          if (!dialogScroll) return;
          const dmax = Math.max(1, dialogScroll.scrollHeight - dialogScroll.clientHeight);
          dialogScroll.scrollTop = FRACTIONS[activeStop] * dmax;
        };
        window.requestAnimationFrame(() => window.requestAnimationFrame(syncDialogScroll));
      });
    }
  }

  /* ------------------------------- data counters --------------------------- */
  function initCounters() {
    const panel = $('#data-panel');
    if (!panel) return;
    const numbers = $$('[data-count]', panel);
    numbers.forEach((el) => { el.textContent = (0).toFixed(Number(el.dataset.decimals) || 0); });

    function animateNumbers() {
      numbers.forEach((el) => {
        const target = Number(el.dataset.count) || 0;
        const decimals = Number(el.dataset.decimals) || 0;
        if (!motionOK()) { el.textContent = target.toFixed(decimals); return; }
        const duration = 1500;
        const startTime = performance.now();
        const tickNumber = (now) => {
          const progress = clamp((now - startTime) / duration, 0, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          el.textContent = (target * eased).toFixed(decimals);
          if (progress < 1) window.requestAnimationFrame(tickNumber);
          else el.textContent = target.toFixed(decimals);
        };
        window.requestAnimationFrame(tickNumber);
      });
    }

    function activate() {
      panel.classList.add('is-counted');
      animateNumbers();
    }

    if (!('IntersectionObserver' in window)) { activate(); return; }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      activate();
      observer.disconnect();
    }, { threshold: 0.25 });
    observer.observe(panel);
  }

  /* ---------------------------- bedtime ritual ----------------------------- */
  function initRitual() {
    const input = $('#bedtime-input');
    const display = $('#bedtime-display');
    if (!input || !display) return;
    const items = $$('#ritual-timeline li');
    const presets = $$('[data-bedtime]');
    const STORE_KEY = 'nightnotes.bedtime.v1';

    function toMinutes(value) {
      const match = /^(\d{1,2}):(\d{2})$/.exec(value || '');
      if (!match) return null;
      const h = Number(match[1]);
      const m = Number(match[2]);
      if (h > 23 || m > 59) return null;
      return h * 60 + m;
    }
    function toClock(base, offset) {
      const total = ((base + offset) % 1440 + 1440) % 1440;
      return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
    }
    function update(value, { save = true } = {}) {
      const base = toMinutes(value);
      if (base === null) return;
      const normalized = `${pad2(Math.floor(base / 60))}:${pad2(base % 60)}`;
      display.textContent = normalized;
      items.forEach((item) => {
        const offset = Number(item.dataset.offset) || 0;
        const timeEl = $('.timeline-time', item);
        if (timeEl) timeEl.textContent = toClock(base, offset);
      });
      presets.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.bedtime === normalized));
      if (save) storage.set(STORE_KEY, normalized);
    }

    input.addEventListener('input', () => update(input.value));
    input.addEventListener('change', () => update(input.value));
    presets.forEach((btn) => btn.addEventListener('click', () => {
      input.value = btn.dataset.bedtime;
      update(input.value);
    }));

    const saved = storage.get(STORE_KEY, '23:00');
    const initial = toMinutes(saved) === null ? '23:00' : saved;
    input.value = initial;
    update(initial, { save: false });
  }

  /* ------------------------------- 4-7-8 breath ---------------------------- */
  function initBreath() {
    const orb = $('#breath-orb');
    const countEl = $('#breath-count');
    const phaseEl = $('#breath-phase');
    const subEl = $('#breath-sub');
    const button = $('#breath-toggle');
    if (!orb || !button) return;
    const labelEl = $('span', button);
    const PHASES = [
      { label: '吸气', sub: '用鼻子轻轻吸气，让空气慢慢进来。', duration: 4, scale: 1.23 },
      { label: '屏息', sub: '轻轻停住，不用用力。', duration: 7, scale: 1.23 },
      { label: '呼气', sub: '慢慢呼出来，把身体也一起放松。', duration: 8, scale: 0.82 }
    ];
    const ROUNDS = 3;
    const CYCLE = 19;
    let running = false;
    let raf = 0;
    let started = 0;
    let lastPhase = -1;
    let lastSecond = -1;
    let lastRound = -1;

    function setOrb(scale, duration) {
      orb.style.setProperty('--orb-scale', String(scale));
      orb.style.setProperty('--phase-duration', `${duration}ms`);
    }
    function setButton(isRunning, text) {
      button.classList.toggle('is-running', isRunning);
      if (labelEl) labelEl.textContent = text;
      button.setAttribute('aria-label', text);
    }
    function resetOrb() {
      setOrb(0.82, 0);
      orb.style.setProperty('--phase-progress', '0');
    }
    function resetText() {
      if (countEl) countEl.textContent = '4';
      if (phaseEl) phaseEl.textContent = '准备好了吗？';
      if (subEl) subEl.textContent = '给自己一分钟，只做呼吸这一件事。';
    }
    function stop({ reset = true } = {}) {
      running = false;
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      setButton(false, '开始 3 轮呼吸');
      if (reset) { resetOrb(); resetText(); }
    }
    function complete() {
      running = false;
      raf = 0;
      setButton(false, '再来 3 轮');
      setOrb(0.9, 1200);
      orb.style.setProperty('--phase-progress', '100');
      if (countEl) countEl.textContent = '✓';
      if (phaseEl) phaseEl.textContent = '做得很好。';
      if (subEl) subEl.textContent = '把这份慢，带进今晚。';
    }
    function tick(now) {
      if (!running) return;
      const elapsed = Math.max(0, now - started);
      if (elapsed >= ROUNDS * CYCLE * 1000) { complete(); return; }
      const round = Math.floor(elapsed / (CYCLE * 1000)) + 1;
      const pos = (elapsed / 1000) % CYCLE;
      let index;
      let local;
      let duration;
      if (pos < 4) { index = 0; local = pos; duration = 4; }
      else if (pos < 11) { index = 1; local = pos - 4; duration = 7; }
      else { index = 2; local = pos - 11; duration = 8; }
      const phase = PHASES[index];
      if (index !== lastPhase) {
        lastPhase = index;
        setOrb(phase.scale, phase.duration * 1000);
        if (phaseEl) phaseEl.textContent = `${phase.label} · ${phase.duration} 秒`;
        if (subEl) subEl.textContent = `${phase.sub} 第 ${round} / ${ROUNDS} 轮`;
        lastRound = round;
      } else if (round !== lastRound) {
        lastRound = round;
        if (subEl) subEl.textContent = `${phase.sub} 第 ${round} / ${ROUNDS} 轮`;
      }
      const secondsLeft = Math.max(1, Math.ceil(duration - local - 0.001));
      if (secondsLeft !== lastSecond) {
        lastSecond = secondsLeft;
        if (countEl) countEl.textContent = String(secondsLeft);
      }
      orb.style.setProperty('--phase-progress', ((pos / CYCLE) * 100).toFixed(1));
      raf = window.requestAnimationFrame(tick);
    }
    function start() {
      if (running) return;
      running = true;
      lastPhase = -1;
      lastSecond = -1;
      lastRound = -1;
      resetOrb();
      setButton(true, '结束练习');
      if (phaseEl) phaseEl.textContent = '准备好了吗？';
      if (subEl) subEl.textContent = '轻轻跟上圆环，不必用力。';
      started = performance.now();
      raf = window.requestAnimationFrame(tick);
    }

    resetOrb();
    resetText();
    button.addEventListener('click', () => {
      if (running) { stop({ reset: true }); showToast('已结束练习。想放松时，随时再回来。'); }
      else start();
    });
  }

  /* ------------------------------ podcast player --------------------------- */
  function initPodcast() {
    const podcast = $('#podcast');
    const audio = $('#podcast-audio');
    if (!podcast || !audio) return;
    const player = $('#podcast-player');
    const seek = $('#podcast-seek');
    const currentEl = $('#podcast-current');
    const durationEl = $('#podcast-duration');
    const toggleBtn = $('#podcast-toggle');
    const backBtn = $('#podcast-back');
    const forwardBtn = $('#podcast-forward');
    const speedBtn = $('#podcast-speed');
    const statusText = $('#podcast-status-text');
    const chapters = $$('.podcast-chapter');
    const chapterData = chapters.map((li) => ({ start: Number(li.dataset.start) || 0, end: Number(li.dataset.end) || Infinity }));
    const video = $('#podcast-video');
    const openVideoBtn = $('#open-podcast-video');
    const videoDialog = $('#podcast-video-dialog');
    let duration = 880.6;
    let activeChapter = -1;
    let speedIndex = 0;
    const SPEEDS = [1, 1.25, 1.5, 2];
    const SPEED_LABELS = ['1.0×', '1.25×', '1.5×', '2.0×'];

    function setStatus(text) { if (statusText) statusText.textContent = text; }

    // Build a calm, deterministic waveform. Two identical layers: unplayed + played.
    function buildWave(container) {
      if (!container) return;
      const fragment = doc.createDocumentFragment();
      const total = 62;
      for (let i = 0; i < total; i += 1) {
        const a = 0.5 + 0.5 * Math.sin(i * 0.64 + 0.5);
        const b = 0.5 + 0.5 * Math.sin(i * 0.21 + 1.7);
        const c = 0.5 + 0.5 * Math.sin(i * 1.37 + 0.2);
        const h = clamp(0.22 + 0.48 * a + 0.17 * b + 0.09 * c, 0.2, 0.96);
        const bar = doc.createElement('span');
        bar.style.setProperty('--h', h.toFixed(3));
        bar.style.setProperty('--d', `${(-(i % 14) * 0.085).toFixed(3)}s`);
        fragment.appendChild(bar);
      }
      container.replaceChildren(fragment);
    }
    buildWave($('#podcast-wave'));
    buildWave($('#podcast-wave-played'));

    function setProgress(seconds) {
      const safe = clamp(Number(seconds) || 0, 0, duration);
      const pct = duration ? (safe / duration) * 100 : 0;
      if (player) player.style.setProperty('--progress', `${pct.toFixed(2)}%`);
      if (seek) seek.value = String(safe);
      if (currentEl) currentEl.textContent = formatClock(safe);
      if (seek) seek.setAttribute('aria-valuetext', `${formatClock(safe)}，共 ${formatClock(duration, { round: true })}`);
    }

    function setPlayingUI(isPlaying) {
      podcast.classList.toggle('is-playing', isPlaying);
      if (toggleBtn) toggleBtn.setAttribute('aria-label', isPlaying ? '暂停播客' : '播放播客');
    }

    function syncChapter(seconds) {
      let index = chapterData.findIndex((chapter) => seconds >= chapter.start && seconds < chapter.end);
      if (index < 0) index = seconds >= chapterData[chapterData.length - 1].start ? chapterData.length - 1 : 0;
      if (index === activeChapter) return;
      activeChapter = index;
      chapters.forEach((chapter, i) => chapter.classList.toggle('is-active', i === index));
    }

    function playAudio() {
      audio.playbackRate = SPEEDS[speedIndex];
      const promise = audio.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          setPlayingUI(false);
          setStatus('音频暂时无法播放，可以试试下方视频版。');
        });
      }
    }

    function jumpTo(seconds) {
      const maxTime = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
      const target = clamp(Number(seconds) || 0, 0, Math.max(0, maxTime - 0.03));
      try { audio.currentTime = target; } catch (error) { /* metadata might still be loading */ }
      setProgress(target);
      syncChapter(target);
    }

    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 1) {
        duration = audio.duration;
        if (seek) seek.max = String(duration);
        if (durationEl) durationEl.textContent = formatClock(duration, { round: true });
        setProgress(audio.currentTime || 0);
      }
    });
    audio.addEventListener('durationchange', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 1) duration = audio.duration;
    });
    audio.addEventListener('timeupdate', () => {
      setProgress(audio.currentTime || 0);
      syncChapter(audio.currentTime || 0);
    });
    audio.addEventListener('play', () => {
      setPlayingUI(true);
      setStatus('正在播放 · 让声音陪你一会儿');
      if (video && !video.paused) video.pause();
    });
    audio.addEventListener('pause', () => {
      setPlayingUI(false);
      if (!audio.ended) setStatus('已暂停 · 点击继续收听');
    });
    audio.addEventListener('ended', () => {
      setPlayingUI(false);
      setStatus('播放完毕 · 想听时可以再来一遍');
      setProgress(duration);
    });
    audio.addEventListener('error', () => {
      setPlayingUI(false);
      setStatus('音频加载失败，请试试下方视频版。');
    });

    if (toggleBtn) toggleBtn.addEventListener('click', () => {
      if (audio.paused) playAudio(); else audio.pause();
    });
    if (backBtn) backBtn.addEventListener('click', () => jumpTo((audio.currentTime || 0) - 15));
    if (forwardBtn) forwardBtn.addEventListener('click', () => jumpTo((audio.currentTime || 0) + 15));
    if (seek) {
      seek.addEventListener('input', () => { jumpTo(Number(seek.value)); });
      seek.addEventListener('change', () => { jumpTo(Number(seek.value)); });
    }
    if (speedBtn) speedBtn.addEventListener('click', () => {
      speedIndex = (speedIndex + 1) % SPEEDS.length;
      audio.playbackRate = SPEEDS[speedIndex];
      speedBtn.textContent = SPEED_LABELS[speedIndex];
      speedBtn.setAttribute('aria-label', `切换播放速度，当前 ${SPEEDS[speedIndex]} 倍速`);
      showToast(`播放速度：${SPEED_LABELS[speedIndex]}`, 1600);
    });

    chapters.forEach((chapter, i) => {
      const button = $('.podcast-chapter__play', chapter);
      if (!button) return;
      button.addEventListener('click', () => {
        jumpTo(chapterData[i].start + (chapterData[i].start > 0 ? 0.06 : 0));
        playAudio();
      });
    });

    if (openVideoBtn && videoDialog) {
      openVideoBtn.addEventListener('click', () => {
        if (!audio.paused) audio.pause();
        openDialog(videoDialog, openVideoBtn);
        if (video && video.readyState === 0) {
          // The dialog starts with preload="none" so the 141 MB film is never fetched until requested.
          video.preload = 'auto';
          try { video.load(); } catch (error) { /* noop */ }
        }
      });
    }
    if (video) {
      video.addEventListener('play', () => { if (!audio.paused) audio.pause(); });
    }

    if (seek) seek.max = String(duration);
    if (durationEl) durationEl.textContent = formatClock(duration, { round: true });
    setProgress(0);
    syncChapter(0);
    setPlayingUI(false);
  }

  /* ---------------------- community: poll + notes wall --------------------- */
  function initCommunity() {
    const pollCard = $('.poll-card');
    const pollOptionsEl = $('#poll-options');
    const pollSummary = $('#poll-summary');
    const form = $('#note-form');
    const grid = $('#notes-grid');
    const emptyEl = $('#notes-empty');
    const totalEl = $('#note-total');
    const statusEl = $('#community-status');
    const wallFoot = $('.wall__foot');
    if (!pollOptionsEl || !form || !grid) return;
    const pollOptions = $$('.poll-option', pollOptionsEl);
    const filterButtons = $$('.wall__filters button', doc);
    const textArea = $('#note-text');
    const nickInput = $('#note-nickname');
    const countEl = $('#note-count');
    const errorEl = $('#note-error');
    const submitBtn = $('#note-submit');
    const submitText = submitBtn ? $('span', submitBtn) : null;

    const VOTE_KEY = 'nightnotes.vote.v1';
    const LIKES_KEY = 'nightnotes.likes.v1';
    const FALLBACK_KEY = 'nightnotes.community.fallback.v1';
    const API_BASE = (() => {
      const meta = document.querySelector('meta[name="news-api-base"]');
      const configured = meta ? String(meta.getAttribute('content') || '').trim().replace(/\/+$/, '') : '';
      const host = location.hostname;
      const localHost = host === 'localhost' || host === '::1' || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
      return (!localHost && /^https?:\/\//.test(configured)) ? configured : '';
    })();
    function apiPath(path) {
      const tail = String(path).replace(/^\/+/, '');
      return API_BASE ? `${API_BASE}/${tail}` : tail;
    }
    const EDITOR_NOTES = [
      { id: 'editor-night-01', type: 'habit', nickname: '编辑示例', text: '把充电线留在书桌那头，上床只带一本纸质书。', createdAt: '2026-12-18T22:10:00+08:00', likes: 0, source: 'editor', tone: 0 },
      { id: 'editor-night-02', type: 'habit', nickname: '编辑示例', text: '睡前写下明天最要紧的三件事，写完就对自己说：剩下的，明天再说。', createdAt: '2026-12-18T22:20:00+08:00', likes: 0, source: 'editor', tone: 1 },
      { id: 'editor-night-03', type: 'method', nickname: '编辑示例', text: '躺下 20 分钟还睡不着，就先起身到昏暗的地方坐一会儿，有困意再回床。', createdAt: '2026-12-18T22:30:00+08:00', likes: 0, source: 'editor', tone: 3 },
      { id: 'editor-night-04', type: 'method', nickname: '编辑示例', text: '下午三点后不碰咖啡和奶茶；睡前用温水泡个脚，把顶灯换成暖黄小灯。', createdAt: '2026-12-18T22:40:00+08:00', likes: 0, source: 'editor', tone: 4 }
    ];

    const state = {
      online: false, loaded: false, votes: { A: 0, B: 0, C: 0 }, messages: [],
      voted: ['A', 'B', 'C'].includes(storage.get(VOTE_KEY, null)) ? storage.get(VOTE_KEY, null) : null,
      liked: new Set((storage.get(LIKES_KEY, []) || []).filter((id) => typeof id === 'string')),
      filter: 'all', posting: false, submittingVote: false
    };

    function toneFor(id) {
      let hash = 0;
      for (const ch of String(id)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
      return hash % 5;
    }
    function normalizeMessage(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const type = raw.type === 'method' ? 'method' : 'habit';
      const id = String(raw.id || `note-${Date.now()}`);
      const likes = Math.max(0, Number(raw.likes) || 0);
      return {
        id, type,
        nickname: String(raw.nickname || '一位夜行者').slice(0, 24),
        text: String(raw.text || '').slice(0, 160),
        createdAt: raw.createdAt || new Date().toISOString(),
        likes,
        source: raw.source === 'editor' ? 'editor' : 'reader',
        tone: Number.isInteger(raw.tone) ? clamp(raw.tone, 0, 4) : toneFor(id)
      };
    }
    function applyServerData(data) {
      const votes = (data && data.votes) || {};
      state.votes = { A: Number(votes.A) || 0, B: Number(votes.B) || 0, C: Number(votes.C) || 0 };
      state.messages = Array.isArray(data && data.messages) ? data.messages.map(normalizeMessage).filter(Boolean) : [];
    }
    function persistFallback() {
      storage.set(FALLBACK_KEY, { votes: state.votes, messages: state.messages });
    }
    function updateConnectionStatus() {
      if (statusEl) statusEl.textContent = state.online ? '留言墙已连接 · 你的便签会被大家看见' : '离线模式 · 便签只保存在当前设备';
      if (wallFoot) wallFoot.classList.toggle('is-offline', !state.online);
    }

    async function requestJSON(path, options = {}) {
      const init = { method: options.method || 'GET', cache: 'no-store', headers: { Accept: 'application/json' } };
      if (options.body !== undefined) {
        init.headers['Content-Type'] = 'application/json';
        init.body = options.body;
      }
      const response = await fetch(apiPath(path), init);
      let data = null;
      try { data = await response.json(); } catch (error) { /* non-JSON error page */ }
      if (!response.ok) {
        const error = new Error((data && data.error) || `请求没有成功（${response.status}）`);
        error.status = response.status;
        throw error;
      }
      return data;
    }

    async function loadCommunity() {
      if (pollSummary) pollSummary.textContent = '正在读入今晚的投票…';
      try {
        const data = await requestJSON('api/community');
        applyServerData(data);
        state.online = true;
        state.loaded = true;
        updateConnectionStatus();
      } catch (error) {
        state.online = false;
        state.loaded = true;
        const local = storage.get(FALLBACK_KEY, null);
        if (local && local.votes && Array.isArray(local.messages)) {
          state.votes = { A: Number(local.votes.A) || 0, B: Number(local.votes.B) || 0, C: Number(local.votes.C) || 0 };
          state.messages = local.messages.map(normalizeMessage).filter(Boolean);
        } else {
          state.votes = { A: 0, B: 0, C: 0 };
          state.messages = EDITOR_NOTES.map((note) => ({ ...note }));
          persistFallback();
        }
        updateConnectionStatus();
      }
      renderPoll();
      renderMessages();
    }

    function renderPoll() {
      const votes = state.votes;
      const total = ['A', 'B', 'C'].reduce((sum, key) => sum + (Number(votes[key]) || 0), 0);
      const hasResults = total > 0 || Boolean(state.voted);
      if (pollCard) pollCard.classList.toggle('has-results', hasResults);
      pollOptions.forEach((btn) => {
        const choice = btn.dataset.choice;
        const count = Number(votes[choice]) || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        const selected = state.voted === choice;
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-checked', String(selected));
        btn.disabled = !state.loaded || state.submittingVote || Boolean(state.voted);
        const fill = $('.poll-option__fill', btn);
        if (fill) fill.style.width = hasResults ? `${pct}%` : '0%';
        const pctEl = $('.poll-option__result strong', btn);
        const countEl = $('.poll-option__result small', btn);
        if (pctEl) pctEl.textContent = `${pct}%`;
        if (countEl) countEl.textContent = `${count} 票`;
        const label = $('.poll-option__label strong', btn);
        const labelText = label ? label.textContent : choice;
        btn.setAttribute('aria-label', hasResults ? `${labelText}，${count} 票，占 ${pct}%` : `投给：${labelText}`);
      });
      if (!pollSummary) return;
      if (!state.loaded) pollSummary.textContent = '正在读入今晚的投票…';
      else if (total === 0) pollSummary.textContent = '还没有人投票，来做第一个吧。';
      else pollSummary.textContent = `已有 ${total} 人投出今晚的一票${state.voted ? ' · 谢谢你的一票' : '，你也来投一票吧'}`;
    }

    async function castVote(choice) {
      if (!state.loaded || state.voted || state.submittingVote || !['A', 'B', 'C'].includes(choice)) return;
      state.submittingVote = true;
      renderPoll();
      try {
        if (state.online) {
          const data = await requestJSON('api/vote', { method: 'POST', body: JSON.stringify({ choice }) });
          const votes = (data && data.votes) || {};
          state.votes = { A: Number(votes.A) || 0, B: Number(votes.B) || 0, C: Number(votes.C) || 0 };
        } else {
          state.votes[choice] = (Number(state.votes[choice]) || 0) + 1;
          persistFallback();
        }
        state.voted = choice;
        storage.set(VOTE_KEY, choice);
        showToast('这一票，已经放进今晚的夜色里。');
      } catch (error) {
        // If the server is unreachable, keep the interaction honest and local.
        state.online = false;
        state.votes[choice] = (Number(state.votes[choice]) || 0) + 1;
        state.voted = choice;
        storage.set(VOTE_KEY, choice);
        persistFallback();
        updateConnectionStatus();
        showToast('网络有些远，这一票先记在你的设备上。');
      } finally {
        state.submittingVote = false;
        renderPoll();
      }
    }

    pollOptions.forEach((btn) => btn.addEventListener('click', () => castVote(btn.dataset.choice)));

    function formatWhen(iso) {
      const then = new Date(iso).getTime();
      if (!Number.isFinite(then)) return '刚刚';
      const diff = Math.max(0, Date.now() - then);
      if (diff < 60 * 1000) return '刚刚';
      if (diff < 60 * 60 * 1000) return `${Math.floor(diff / (60 * 1000))} 分钟前`;
      if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`;
      if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / (24 * 60 * 60 * 1000))} 天前`;
      const date = new Date(then);
      return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
    }

    function paintLike(button, liked, count) {
      if (!button) return;
      button.classList.toggle('is-liked', liked);
      button.setAttribute('aria-pressed', String(liked));
      button.disabled = liked;
      button.setAttribute('aria-label', liked ? `已赞，${count} 个赞` : `为这张便签点赞，目前 ${count} 个赞`);
      const use = $('use', button);
      if (use) use.setAttribute('href', liked ? '#i-heart-fill' : '#i-heart');
      const num = $('span', button);
      if (num) num.textContent = String(count);
    }

    function buildNote(message) {
      const tone = Number.isInteger(message.tone) ? message.tone : toneFor(message.id);
      const note = doc.createElement('article');
      note.className = `note note--tone${tone}${message.source === 'editor' ? ' note--editor' : ''}`;
      note.dataset.id = message.id;

      const top = doc.createElement('div');
      top.className = 'note__top';
      const tag = doc.createElement('span');
      tag.className = 'note__tag';
      tag.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${message.type === 'method' ? 'i-sparkle' : 'i-moon'}"></use></svg>${message.type === 'method' ? '自救方法' : '睡前小事'}`;
      top.appendChild(tag);
      if (message.source === 'editor') {
        const sample = doc.createElement('span');
        sample.className = 'note__sample';
        sample.textContent = '编辑示例';
        top.appendChild(sample);
      }

      const text = doc.createElement('p');
      text.className = 'note__text';
      text.textContent = message.text;

      const foot = doc.createElement('div');
      foot.className = 'note__foot';
      const author = doc.createElement('div');
      author.className = 'note__author';
      const name = doc.createElement('strong');
      name.textContent = message.nickname || '一位夜行者';
      const when = doc.createElement('small');
      when.textContent = message.source === 'editor' ? '编辑部手记' : formatWhen(message.createdAt);
      author.append(name, when);

      const like = doc.createElement('button');
      like.type = 'button';
      like.className = 'note__like';
      like.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-heart"></use></svg><span>0</span>';
      const isLiked = state.liked.has(message.id);
      paintLike(like, isLiked, Math.max(0, Number(message.likes) || 0));
      like.addEventListener('click', () => likeNote(message.id, like));

      foot.append(author, like);
      note.append(top, text, foot);
      return note;
    }

    function renderMessages() {
      if (!grid) return;
      const filtered = state.messages.filter((message) => state.filter === 'all' || message.type === state.filter);
      const fragment = doc.createDocumentFragment();
      filtered.forEach((message) => fragment.appendChild(buildNote(message)));
      grid.replaceChildren(fragment);
      if (emptyEl) emptyEl.hidden = filtered.length !== 0;
      if (totalEl) totalEl.textContent = filtered.length ? `· ${filtered.length} 张` : '';
    }

    async function likeNote(id, button) {
      if (state.liked.has(id)) return;
      const message = state.messages.find((item) => item.id === id);
      if (!message) return;
      state.liked.add(id);
      message.likes = Math.max(0, Number(message.likes) || 0) + 1;
      storage.set(LIKES_KEY, Array.from(state.liked));
      paintLike(button, true, message.likes);
      try {
        if (state.online && !id.startsWith('local-')) {
          const data = await requestJSON(`api/messages/${encodeURIComponent(id)}/like`, { method: 'POST', body: '{}' });
          if (data && Number.isFinite(Number(data.likes))) {
            message.likes = Number(data.likes);
            paintLike(button, true, message.likes);
          }
        } else {
          persistFallback();
        }
      } catch (error) {
        state.online = false;
        updateConnectionStatus();
        persistFallback();
      }
    }

    function setFilter(filter) {
      state.filter = ['all', 'habit', 'method'].includes(filter) ? filter : 'all';
      filterButtons.forEach((btn) => {
        const active = btn.dataset.filter === state.filter;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      renderMessages();
    }
    filterButtons.forEach((btn) => btn.addEventListener('click', () => setFilter(btn.dataset.filter)));

    function showFormError(message) {
      if (!errorEl) return;
      errorEl.textContent = message;
      errorEl.hidden = !message;
    }
    function updateCounter() {
      if (!textArea || !countEl) return;
      countEl.textContent = String(Array.from(textArea.value).length);
    }
    if (textArea) {
      textArea.addEventListener('input', () => { updateCounter(); showFormError(''); });
    }
    if (nickInput) nickInput.addEventListener('input', () => showFormError(''));

    if (form) {
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (state.posting) return;
        const typeInput = $('input[name="note-type"]:checked', form);
        const type = typeInput && typeInput.value === 'method' ? 'method' : 'habit';
        const nickname = (nickInput ? nickInput.value : '').replace(/\s+/g, ' ').trim().slice(0, 12) || '一位夜行者';
        const text = (textArea ? textArea.value : '').trim();
        const length = Array.from(text).length;
        if (length < 4) { showFormError('再多写几个字吧，至少写满 4 个字。'); if (textArea) textArea.focus(); return; }
        if (length > 160) { showFormError('便签最多写 160 个字，把最想说的那句留下吧。'); if (textArea) textArea.focus(); return; }
        showFormError('');
        state.posting = true;
        if (submitBtn) submitBtn.disabled = true;
        if (submitText) submitText.textContent = '正在贴到留言墙…';
        let saved = null;
        try {
          if (state.online) {
            try {
              const data = await requestJSON('api/messages', { method: 'POST', body: JSON.stringify({ type, nickname, text }) });
              saved = normalizeMessage(data && data.message);
            } catch (error) {
              if (error && error.status) { showFormError(error.message || '这张便签暂时没有贴上去，请稍后再试。'); return; }
              state.online = false;
              updateConnectionStatus();
            }
          }
          if (!saved) {
            const id = `local-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
            saved = normalizeMessage({ id, type, nickname, text, createdAt: new Date().toISOString(), likes: 0, source: 'reader', tone: toneFor(id) });
            state.messages.unshift(saved);
            persistFallback();
            showToast('网络有些远，便签已先保存在这台设备上。');
          } else {
            state.messages.unshift(saved);
            showToast('便签已贴到留言墙。谢谢你留下今晚。');
          }
          if (textArea) textArea.value = '';
          updateCounter();
          setFilter('all');
        } finally {
          state.posting = false;
          if (submitBtn) submitBtn.disabled = false;
          if (submitText) submitText.textContent = '贴到今晚的留言墙';
        }
      });
    }

    updateCounter();
    loadCommunity();
  }

  /* ---------------------------- dialogs + share ---------------------------- */
  let dialogTrigger = null;
  function openDialog(dialog, trigger) {
    if (!dialog) return;
    if (typeof dialog.showModal !== 'function') { dialog.setAttribute('open', ''); return; }
    $$('dialog[open]').forEach((item) => { if (item !== dialog) item.close(); });
    dialogTrigger = trigger || doc.activeElement;
    dialog.showModal();
    doc.body.classList.add('modal-open');
    const closeBtn = $('.modal__close', dialog);
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function initDialogs() {
    const dialogs = $$('dialog.modal');
    dialogs.forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', () => {
        if (!$$('dialog[open]').length) doc.body.classList.remove('modal-open');
        if (dialog.id === 'podcast-video-dialog') {
          const video = $('#podcast-video');
          if (video) video.pause();
        }
      });
    });
    $$('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => {
      const dialog = button.closest('dialog');
      if (dialog) dialog.close();
    }));
    reducedQuery.addEventListener('change', () => { /* CSS handles motion preference; nothing to rebuild */ });
  }

  function initShare() {
    const shareBtn = $('#share-btn');
    const shareUrlEl = $('#share-url');
    const qrFrame = $('#qr-code');
    const canonical = `${window.location.origin}${window.location.pathname}`;
    if (shareUrlEl) {
      shareUrlEl.textContent = window.location.protocol.startsWith('http') ? `分享链接 · ${window.location.host}` : '复制浏览器地址，发给那个还没睡的人';
    }

    if (qrFrame) {
      let rendered = false;
      if (typeof window.qrcode === 'function' && window.location.protocol.startsWith('http')) {
        try {
          const qr = window.qrcode(0, 'M');
          qr.addData(canonical);
          qr.make();
          qrFrame.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
          rendered = true;
        } catch (error) { rendered = false; }
      }
      if (!rendered) {
        qrFrame.innerHTML = '<div class="qr-fallback">在网页环境中打开后，这里会出现本页的二维码。<br>也可以点击左侧按钮复制链接分享。</div>';
      }
    }

    function legacyCopy(text) {
      const area = doc.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.left = '-1000px';
      area.style.opacity = '0';
      doc.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = doc.execCommand('copy'); } catch (error) { ok = false; }
      area.remove();
      return ok;
    }

    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const shareData = {
          title: '夜色归处 · 晚安不熬夜',
          text: '一份关于大学生睡眠的多模态融合报道：5 位同学的真实讲述、1 幅可以慢慢读的长图、1 场 14 分钟的双人对谈。',
          url: canonical
        };
        const prefersNativeShare = typeof navigator.share === 'function'
          && (navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches);
        if (prefersNativeShare) {
          try { await navigator.share(shareData); return; }
          catch (error) { if (error && error.name === 'AbortError') return; }
        }
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(canonical);
            showToast('链接已复制，去发给那个今晚还没睡的人吧。', 3200);
            return;
          }
        } catch (error) { /* clipboard may need a secure context; fall through */ }
        if (legacyCopy(canonical)) showToast('链接已复制，去发给那个今晚还没睡的人吧。', 3200);
        else showToast('复制没有成功，请手动复制浏览器地址栏里的链接。', 3200);
      });
    }
  }

  /* --------------------------------- boot ---------------------------------- */
  safeInit('scrollUI', initScrollUI);
  safeInit('reveal', initReveal);
  safeInit('starSky', initStarSky);
  safeInit('interview', initInterview);
  safeInit('quotes', initQuotes);
  safeInit('reader', initReader);
  safeInit('counters', initCounters);
  safeInit('ritual', initRitual);
  safeInit('breath', initBreath);
  safeInit('podcast', initPodcast);
  safeInit('dialogs', initDialogs);
  safeInit('share', initShare);
  safeInit('community', initCommunity);
})();
