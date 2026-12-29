/* Joins the page and the scene: scroll position -> moment of the day. The page is complete without this file:
   pictures of the same scene stand in every window until the live one is ready, and stay where it can't run or is switched off. */
{
  const root = document.documentElement, here = document.currentScript.src, all = (q) => [...document.querySelectorAll(q)];
  const buttons = all('.motion'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const shelf = (kind) => ({ get: (k) => { try { return window[kind].getItem(k); } catch { return null; } }, set: (k, v) => { try { window[kind].setItem(k, v); } catch { /* private mode */ } } });
  const kept = shelf('localStorage'), today = shelf('sessionStorage'), saved = kept.get('holem-motion');
  const lerp = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
  const load = (name) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(name, here); s.onload = ok; s.onerror = no; document.head.append(s); });
  // a computer or phone that would struggle keeps the pictures
  const weak = () => today.get('holem-slow') || (navigator.connection && navigator.connection.saveData) || (navigator.deviceMemory || 8) <= 3;
  let world = null, coming = false, on = false, raf = 0;

  const label = () => buttons.forEach((b) => { const s = b.dataset[on ? 'on' : 'off']; b.setAttribute('aria-label', s); b.title = s; });
  const show = (yes) => buttons.forEach((b) => { b.hidden = !yes; });
  const stop = () => { cancelAnimationFrame(raf); root.classList.remove('live'); on = false; label(); finishChat(); };
  const giveUp = () => { stop(); show(false); if (world) world.free(); world = null; };
  const run = async () => {
    on = true; label();
    if (coming) return;
    if (!world) { coming = true; world = await start().catch(() => null); coming = false; if (!world) return giveUp(); }
    if (!on) return show(true);                                                        // stopped while it was loading
    show(true); world.go();
  };

  async function start() {
    const cv = document.createElement('canvas'), touch = matchMedia('(pointer: coarse)').matches, low = touch || Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency || 8) <= 4;
    if (!cv.getContext) return null;
    if (!window.THREE) await load('three.min.js'); if (!window.HolemScene) await load('scene.js');
    cv.id = 'world'; cv.setAttribute('aria-hidden', 'true');
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: low ? 'default' : 'high-performance' });
    const free = () => { r.dispose(); r.forceContextLoss(); cv.remove(); };
    const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) { free(); return null; } // no graphics chip: the pictures are better
    const scene = await HolemScene(THREE, r, { low });
    if (r.compileAsync) await r.compileAsync(scene.scene, scene.cam);
    document.body.prepend(cv); r.shadowMap.autoUpdate = false;

    let dpr = Math.min(devicePixelRatio || 1, 2), W = 0, H = 0, stops = [], tail = 0, bad = 0;
    let now = null, walk = 0, clock = 0, first = true, drawn = 0, tick = 0, pace = .016, count = 0, shDay = -1, shWalk = -1, n = 0;
    const measure = () => {
      const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (w !== W || h !== H || r.getPixelRatio() !== dpr) { W = w; H = h; r.setPixelRatio(dpr); r.setSize(W, H, false); scene.resize(W, H); drawn = 0; }
      tail = root.scrollHeight - H / 2;
      stops = all('[data-day]').map((el) => {
        const b = el.getBoundingClientRect(), d = el.dataset, v = (W < H ? d.vp : d.v).split(',').map(Number);
        return { top: b.top + scrollY, h: b.height, end: +(d.end || d.day), at: [+d.day, ...v] };
      });
    };
    // the moment and the camera for this scroll position: [day, skyline, side, zoom, metres up]
    const aim = () => {
      const S = stops, mid = scrollY + H / 2, last = S.length - 1, leave = S[0].top + S[0].h;
      if (scrollY < leave) return [lerp(S[0].at[0], S[0].end, scrollY / leave), ...S[0].at.slice(1)];
      for (let i = 0; i < last; i++) {
        const a = S[i], b = S[i + 1], from = i ? a.top + a.h / 2 : leave + H / 2, to = i + 1 === last ? tail : b.top + b.h / 2;
        if (mid <= to) { const k = (mid - from) / Math.max(1, to - from); return a.at.map((p, j) => (j ? lerp(p, b.at[j], k * 3 - 1) : lerp(a.end, b.at[0], k))); } // the camera moves while the page covers it
      }
      return S[last].at;
    };
    const inView = () => stops.some((s) => s.top < scrollY + H && s.top + s.h > scrollY);

    const frame = (t) => {
      raf = requestAnimationFrame(frame);
      const gap = (t - tick) / 1000; tick = t;
      if (document.hidden || !inView()) { count = 0; drawn = 0; return; }              // nothing of the scene is on screen: rest
      const a = aim(); if (first || !drawn) now = now && !first ? [now[0], ...a.slice(1)] : a.slice(); // after a rest the camera is already in place, the light catches up
      const still = !first && Math.abs(a[0] - now[0]) < .0008 && Math.abs(a[1] - now[1]) < .001, dt = Math.min(.1, drawn ? (t - drawn) / 1000 : .016);
      if (drawn && dt < (still ? .030 : .011)) return;                                 // standing still: 30 frames are enough
      drawn = t; clock += dt;
      const k = 1 - Math.exp(-dt * 5); now = now.map((p, i) => p + (a[i] - p) * k); const day = now[0];
      // the two walk as the page moves, and take a few steps by themselves at the start
      const goal = 2 + 34 * day + 5 * (1 - Math.exp(-clock / 6)), d = goal - walk;
      walk += first ? d : Math.sign(d) * Math.min(Math.abs(d), Math.max(1.4, Math.abs(d) * 1.6) * dt);
      if (first || ((!low || ++n % 2) && (Math.abs(day - shDay) > .0015 || Math.abs(walk - shWalk) > .02))) { r.shadowMap.needsUpdate = true; shDay = day; shWalk = walk; }
      scene.render(day, clock, walk, { y: now[1], x: now[2], z: now[3], up: now[4] });
      root.style.setProperty('--orb', (-108 + 216 * day).toFixed(1) + 'deg');
      if (first) { first = false; requestAnimationFrame(() => on && root.classList.add('live')); }
      // too slow here? fewer pixels first, then the pictures
      if (gap < .5) pace += (gap - pace) * .08;
      if (++count > 45 && pace > .037) {
        count = 0; bad++;
        if (dpr > 1 || (dpr > .8 && pace < .05)) { dpr = Math.max(.75, dpr * .7); measure(); } else if (pace > .045 && bad > 1) { today.set('holem-slow', '1'); return giveUp(); }
        pace = .016;
      }
    };
    measure(); addEventListener('resize', measure);
    const ro = window.ResizeObserver && new ResizeObserver(measure); if (ro) ro.observe(document.body);
    cv.addEventListener('webglcontextlost', () => { if (world) giveUp(); });
    return { free() { world = null; removeEventListener('resize', measure); if (ro) ro.disconnect(); free(); }, go() { cancelAnimationFrame(raf); first = true; count = 0; pace = .016; drawn = 0; raf = requestAnimationFrame(frame); } };
  }

  // The conversation in the phone plays once when it comes into view; Stop shows it whole.
  const phone = document.querySelector('.phone'), lines = phone ? [...phone.querySelectorAll('.chat li')] : [], ping = document.querySelector('.ping');
  const timers = []; const later = (f, ms) => timers.push(setTimeout(f, ms));
  function finishChat() { timers.forEach(clearTimeout); if (phone) phone.classList.remove('play1'); if (ping) ping.classList.remove('wait'); }
  const moving = saved === 'on' || (saved !== 'off' && !calm.matches);
  if (moving && window.IntersectionObserver) {
    if (ping) { ping.classList.add('wait'); later(() => ping.classList.remove('wait'), 1700); }
    if (lines.length) {
      phone.classList.add('play1');
      const io = new IntersectionObserver((es) => { if (!es.some((x) => x.isIntersecting)) return; io.disconnect(); lines.forEach((li, i) => later(() => li.classList.add('in1'), 200 + i * 950)); }, { threshold: .05, rootMargin: '0px 0px -25% 0px' });
      io.observe(phone);
    }
  }

  buttons.forEach((b) => b.addEventListener('click', () => { if (on) { stop(); kept.set('holem-motion', 'off'); } else { run(); kept.set('holem-motion', 'on'); } }));
  calm.addEventListener('change', () => { if (calm.matches && on) stop(); });
  addEventListener('pagehide', (e) => { if (!e.persisted && world) { on = false; cancelAnimationFrame(raf); world.free(); } });
  label();
  if (moving && !weak()) (window.requestIdleCallback || setTimeout)(run, window.requestIdleCallback ? { timeout: 1500 } : 300); else show(true);
}
