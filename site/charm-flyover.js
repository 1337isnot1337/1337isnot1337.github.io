// A rare unseen aircraft passes overhead now and then: the oscilloscope catches
// its falling Doppler S-curve, the model plane's propeller stirs a few degrees
// near closest approach, and (only if Desk sound is on) a faint engine drone
// slides down along the exact same curve. Three fast propeller flicks call one in.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, v) => {
  const t = clamp((v - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const randRange = ([lo, hi]) => lo + Math.random() * (hi - lo);

export const SPEED_OF_SOUND = 343; // m/s in 20 °C air

// Believable single-engine light-aircraft passes (109–130 kt, 102–122 m slant range,
// harmonics in the 100–400 Hz band of the Livermore spectrogram), ~9 s each.
export const FLYOVER_PROFILES = [
  { f0: 196, v: 62, d: 112, duration: 9.0, panDir: 1 },
  { f0: 178, v: 56, d: 102, duration: 9.2, panDir: -1 },
  { f0: 218, v: 67, d: 122, duration: 8.8, panDir: 1 },
];

const FIRST_WAIT = [110000, 160000];
const PASS_GAP = [210000, 360000];

// Straight-and-level flyover Doppler shift at time t (seconds from closest approach):
// f(t) = f0 / (1 + (v/c) * (v*t) / sqrt(d^2 + (v*t)^2))
export function dopplerFrequency(t, { f0, v, d, c = SPEED_OF_SOUND }) {
  const x = v * t;
  const radial = x / Math.hypot(d, x);
  return f0 / (1 + (v / c) * radial);
}

// Inverse-distance acoustic envelope peaking at t = 0 and tapering smoothly to 0 at the pass edges.
export function dopplerAmplitude(t, { v, d, duration }) {
  const half = duration / 2;
  const u = (t + half) / duration;
  if (u <= 0 || u >= 1) return 0;
  const edge = smoothstep(0, .14, u) * smoothstep(0, .14, 1 - u);
  return edge * (d / Math.hypot(d, v * t));
}

export function dopplerCurve(pass, samples = 80) {
  const out = [];
  const half = pass.duration / 2;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const t = (u - .5) * pass.duration;
    out.push({
      u, t,
      freq: dopplerFrequency(t, pass),
      amp: dopplerAmplitude(t, pass),
      pan: (u * 2 - 1) * .56 * (pass.panDir || 1),
    });
  }
  return out;
}

// Weighted propeller response near closest approach: a quiet hesitant shiver as the
// acoustic wave arrives, a smooth turn of a few degrees across CPA, a slight damped
// overshoot, and a clean settle into the new resting angle.
export function propellerStirAngle(u, direction = 1, strength = 1) {
  const turn = .24 * strength * direction; // ~14° closed window, ~20° open window
  if (u <= .34) return { angle: 0, roll: 0, settled: 0 };
  if (u >= .84) return { angle: turn, roll: 0, settled: turn };
  const pre = smoothstep(.34, .45, u) * (1 - smoothstep(.46, .54, u));
  const shiver = pre * Math.sin((u - .34) * 78) * .026 * strength * direction;
  const move = smoothstep(.42, .63, u);
  const tail = clamp((u - .58) / .26, 0, 1);
  const overshoot = tail > 0 && tail < 1
    ? Math.sin(tail * Math.PI * 1.65) * Math.exp(-tail * 3.4) * (1 - tail) * .048 * strength * direction
    : 0;
  const roll = smoothstep(.42, .50, u) * (1 - smoothstep(.52, .72, u))
    * Math.sin((u - .42) * 34) * .009 * strength * direction;
  return { angle: turn * move + shiver + overshoot, roll, settled: turn };
}

// Counts three distinct brisk propeller flicks within a short window, ignoring slow turns and tiny slips.
export function createFlickDetector({ minPeak = 9, minRate = .40, minTravel = .03, maxGap = 2000, windowMs = 4500, required = 3 } = {}) {
  let times = [];
  return {
    record({ peak = 0, travel = 0, rate = 0 } = {}, now = performance.now()) {
      if (travel < minTravel || (peak < minPeak && rate < minRate)) return false;
      if (times.length && now - times[times.length - 1] > maxGap) times = [];
      times = times.filter(t => now - t <= windowMs);
      times.push(now);
      if (times.length >= required) {
        times = [];
        return true;
      }
      return false;
    },
    reset() { times = []; },
    count: () => times.length,
  };
}

// Paint the CRT graticule with a faint frequency-dropping acoustic carrier and the
// bright swept S-shaped Doppler curve, fading smoothly out of and back into the resting trace.
export function paintFlyoverScope(canvas, u, pass, phase = 0, { staticEnd = false, restCanvas = null } = {}) {
  const c = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const sweep = staticEnd ? 1 : clamp((u - .05) / .80, 0, 1);
  const fadeIn = staticEnd ? 1 : smoothstep(0, .07, u);
  const fadeOut = staticEnd ? 1 : Math.pow(1 - smoothstep(.86, 1, u), 1.35);
  const curveAlpha = fadeIn * fadeOut;
  const restAlpha = staticEnd ? 0 : Math.max(1 - smoothstep(0, .08, u), smoothstep(.88, 1, u));

  c.save();
  c.resetTransform();

  // Exact same CRT glass and graticule as drawGraticule so transitions never jump.
  const glass = c.createRadialGradient(w * .42, h * .47, 0, w * .48, h * .47, w * .62);
  glass.addColorStop(0, '#20453b');
  glass.addColorStop(.72, '#102e2d');
  glass.addColorStop(1, '#061c20');
  c.fillStyle = glass;
  c.fillRect(0, 0, w, h);

  c.strokeStyle = '#345248';
  c.lineWidth = Math.max(1, w * .0038);
  for (let i = 1; i < 10; i++) { c.beginPath(); c.moveTo(w * i / 10, 0); c.lineTo(w * i / 10, h); c.stroke(); }
  for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, h * i / 6); c.lineTo(w, h * i / 6); c.stroke(); }
  c.strokeStyle = '#73907a80';
  for (let i = 1; i < 40; i++) {
    const x = w * i / 40, tick = i % 4 === 0 ? h * .032 : h * .013;
    c.beginPath(); c.moveTo(x, h * .5 - tick); c.lineTo(x, h * .5 + tick); c.stroke();
  }
  for (let i = 1; i < 25; i++) {
    const y = h * i / 25, tick = w * .008;
    c.beginPath(); c.moveTo(w * .5 - tick, y); c.lineTo(w * .5 + tick, y); c.stroke();
  }

  // Resting trace crossfades smoothly out at start and back in at the end, honoring custom knob settings.
  if (restAlpha > .01) {
    c.save();
    c.globalAlpha = restAlpha;
    if (restCanvas) {
      c.drawImage(restCanvas, 0, 0, w, h);
    } else {
      c.shadowColor = '#b8f796';
      c.shadowBlur = 5;
      c.strokeStyle = '#d4f3a9';
      c.lineWidth = Math.max(1.8, w * .0088);
      c.beginPath();
      for (let i = 0; i <= 140; i++) {
        const p = i / 140;
        const x = p * w, y = h * (.50 - .26 * Math.sin((p - .5) * Math.PI * 4.5));
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
    c.restore();
  }

  const tNow = (sweep - .5) * pass.duration;
  const fNow = dopplerFrequency(tNow, pass);
  const ampNow = dopplerAmplitude(tNow, pass);

  // Subtle live acoustic carrier along the centerline whose spatial frequency tracks f(t).
  if (!staticEnd && curveAlpha > .01 && ampNow > .01) {
    const cycles = 4.6 * (fNow / pass.f0);
    const amp = .06 + .16 * ampNow;
    c.save();
    c.globalAlpha = (.10 + .18 * ampNow) * curveAlpha;
    c.strokeStyle = '#7ee89b';
    c.lineWidth = Math.max(1.2, w * .0055);
    c.beginPath();
    for (let i = 0; i <= 140; i++) {
      const p = i / 140;
      const x = p * w, y = h * (.50 - amp * Math.sin((p - .5) * Math.PI * cycles + phase));
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke();
    c.restore();
  }

  // True S-shaped Doppler curve mapped cleanly across the graticule with f0 on the centerline.
  if (curveAlpha > .01 && sweep > .003) {
    const fHigh = pass.f0 / (1 - pass.v / SPEED_OF_SOUND);
    const fLow = pass.f0 / (1 + pass.v / SPEED_OF_SOUND);
    const span = Math.max(fHigh - pass.f0, pass.f0 - fLow) * 1.16;
    const xAt = p => (.065 + .87 * p) * w;
    const yAt = p => {
      const f = dopplerFrequency((p - .5) * pass.duration, pass);
      const norm = clamp((f - pass.f0) / span, -1, 1);
      return h * (.50 - .36 * norm);
    };

    const steps = Math.max(2, Math.round(sweep * 64));
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const p = (i / steps) * sweep;
      pts.push([xAt(p), yAt(p), p]);
    }

    // Soft P1 phosphor outer bloom along the full swept S-curve.
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#7ee89b';
    c.lineWidth = Math.max(4.5, w * .022);
    c.globalAlpha = .24 * curveAlpha;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();

    // Persistence-graded core trace: older tail glows steadily, leading arc burns hotter.
    c.shadowColor = '#b8f796';
    c.shadowBlur = 5;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, p0] = pts[i - 1], [x1, y1, p1] = pts[i];
      const age = sweep - (p0 + p1) * .5;
      const fresh = staticEnd ? .65 : Math.exp(-age * 2.2);
      c.strokeStyle = fresh > .55 ? '#ebffd2' : '#ccf2a0';
      c.lineWidth = Math.max(1.9, w * (.0085 + fresh * .0035));
      c.globalAlpha = (.56 + .44 * fresh) * curveAlpha;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
    }

    // Subtle closest-approach hairline at t = 0 once the tone crosses the centerline.
    if (sweep >= .50) {
      const mark = staticEnd ? 1 : smoothstep(.50, .57, sweep);
      const cx = xAt(.5), cy = yAt(.5);
      c.shadowBlur = 0;
      c.strokeStyle = '#d4f3a9';
      c.lineWidth = 1;
      c.globalAlpha = .42 * mark * curveAlpha;
      c.beginPath();
      c.moveTo(cx, cy - h * .075);
      c.lineTo(cx, cy + h * .075);
      c.stroke();
    }

    // Moving phosphor beam spot sliding down the S-curve.
    if (!staticEnd && sweep < 1) {
      const [hx, hy] = pts[pts.length - 1];
      const haloR = (7.5 + 5.5 * ampNow) * (w / 256);
      const halo = c.createRadialGradient(hx, hy, 0, hx, hy, haloR);
      halo.addColorStop(0, 'rgba(246,255,232,0.95)');
      halo.addColorStop(.32, 'rgba(184,247,150,0.62)');
      halo.addColorStop(1, 'rgba(126,232,155,0)');
      c.shadowBlur = 0;
      c.globalAlpha = (.58 + .42 * ampNow) * curveAlpha;
      c.fillStyle = halo;
      c.beginPath();
      c.arc(hx, hy, haloR, 0, Math.PI * 2);
      c.fill();

      c.globalAlpha = curveAlpha;
      c.fillStyle = '#f8ffeb';
      c.beginPath();
      c.arc(hx, hy, (2.2 + .9 * ampNow) * (w / 256), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  c.restore();
}

export default function flyoverCharm(desk) {
  const { model, stage } = desk;
  if (!model?.scopeScreen) return {};

  const flicks = createFlickDetector();
  const drapes = model.targets?.get('window-drapes')?.root.children.filter(c => c.userData.liveCloth) || [];
  const drapeCover = () => drapes.reduce((max, c) => Math.max(max, c.morphTargetInfluences?.[0] || 0), 0);
  const windowOpen = () => stage.querySelector('[data-object="window-sash"]')?.getAttribute('aria-pressed') === 'true';
  const recordingPlaying = () => [...document.querySelectorAll('#desk-audio,#recording')].some(a => a.paused === false);

  let active = null;
  let profileCursor = Math.floor(Math.random() * FLYOVER_PROFILES.length);
  const born = performance.now();
  let nextIdle = born + randRange(FIRST_WAIT);
  let scopeHover = 0;
  let restCanvas = null;
  let lastTexVersion = -1;
  let scopeYielded = false;
  let lastPaint = 0;
  let carrierPhase = 0;
  let propBias = 0;
  let reducedTimer = 0;

  function scopeBusy() {
    const screen = model.scopeScreen;
    if (!screen?.map?.image) return true;
    if (scopeHover > .004) return true;
    if (screen.emissiveIntensity > .042) return true;
    const strip = model.details.get('scope-strip');
    if (strip?.visible) return true;
    const glow = model.details.get('scope-glow');
    if (glow?.children.some(c => c.visible)) return true;
    const cable = model.details.get('cable');
    if (cable && (Math.abs(cable.position.x - .12) > .01 || Math.abs(cable.position.y - .032) > .01 || Math.abs(cable.position.z - 1.13) > .01)) return true;
    return false;
  }

  function yieldScope(externalRepaint) {
    if (scopeYielded) return;
    if (!externalRepaint) restoreScope();
    else { restCanvas = null; lastTexVersion = -1; }
    scopeYielded = true;
  }

  function restoreScope() {
    const screen = model.scopeScreen;
    if (!scopeYielded && restCanvas && screen?.map?.image &&
        (lastTexVersion < 0 || screen.map.version === lastTexVersion)) {
      const ctx = screen.map.image.getContext('2d');
      ctx.save();
      ctx.resetTransform();
      ctx.drawImage(restCanvas, 0, 0);
      ctx.restore();
      screen.map.needsUpdate = true;
    }
    if (!scopeYielded && screen && scopeHover <= .004) screen.emissiveIntensity = .035;
    restCanvas = null;
    lastTexVersion = -1;
    scopeYielded = false;
  }

  function stopSound() {
    stage._sound?.('flyover', { active: false });
  }

  function finishPass(commitBias) {
    clearTimeout(reducedTimer);
    reducedTimer = 0;
    if (active && commitBias) propBias += active.settledTurn;
    active = null;
    stopSound();
    restoreScope();
  }

  function captureScopeOnce() {
    const screen = model.scopeScreen;
    const canvas = screen?.map?.image;
    if (!canvas || restCanvas) return;
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.getContext('2d').drawImage(canvas, 0, 0);
    restCanvas = copy;
  }

  function startPass(now, { profile, duration, progress = 0, forced = false } = {}) {
    clearTimeout(reducedTimer);
    reducedTimer = 0;
    const base = typeof profile === 'number'
      ? FLYOVER_PROFILES[((profile % FLYOVER_PROFILES.length) + FLYOVER_PROFILES.length) % FLYOVER_PROFILES.length]
      : FLYOVER_PROFILES[profileCursor++ % FLYOVER_PROFILES.length];
    const pass = duration ? { ...base, duration } : base;
    const open = windowOpen();
    const strength = open ? 1.45 : 1;
    const settledTurn = propellerStirAngle(1, pass.panDir, strength).settled;

    // Keep any already-saved resting snapshot when re-triggering mid-pass.
    if (active) {
      stopSound();
      if (scopeYielded) { restCanvas = null; scopeYielded = false; lastTexVersion = -1; }
    } else {
      scopeYielded = false;
      lastTexVersion = -1;
    }

    if (desk.reduced()) {
      // Reduced motion shows the settled end state statically via one timer (0 animation frames).
      if (!forced && !desk.watching()) return false;
      if (!scopeBusy()) {
        captureScopeOnce();
        paintFlyoverScope(model.scopeScreen.map.image, .85, pass, 0, { staticEnd: true });
        model.scopeScreen.map.needsUpdate = true;
        lastTexVersion = model.scopeScreen.map.version;
      } else {
        scopeYielded = true;
      }
      propBias += settledTurn;
      active = { pass, start: now, durationMs: 0, strength, settledTurn, forced, reducedStatic: true };
      reducedTimer = setTimeout(() => {
        if (!active?.reducedStatic) return;
        active = null;
        restoreScope();
        desk.redraw();
      }, 4500);
      desk.redraw();
      return true;
    }

    const durationMs = pass.duration * 1000;
    const u = clamp(progress, 0, .995);
    active = {
      pass,
      start: now - u * durationMs,
      durationMs,
      strength,
      settledTurn,
      forced,
      reducedStatic: false,
    };
    lastPaint = 0;
    if (!forced) nextIdle = now + durationMs + randRange(PASS_GAP);
    desk.redraw();
    return true;
  }

  // Rare idle flyover: never behind an open sheet, never while recording plays or scope is busy.
  desk.every(25000, 40000, () => {
    if (active || desk.reduced() || !desk.watching()) return;
    const now = performance.now();
    if (now < nextIdle) return;
    if (recordingPlaying() || scopeBusy()) return;
    startPass(now);
  });

  // Three brisk propeller flicks call an unseen flyover in right away.
  function onPropFlick(event) {
    if (!desk.watching()) return;
    if (!flicks.record(event.detail, performance.now())) return;
    startPass(performance.now(), { forced: true });
  }
  stage.addEventListener('desk-prop-flick', onPropFlick);

  // Review hook for the desk harness to trigger, inspect, or stop the flyover on demand.
  function review(arg, opts = {}) {
    if (arg === 'stop') {
      finishPass(false);
      desk.redraw();
      return true;
    }
    if (arg === 'status') {
      const now = performance.now();
      return {
        active: Boolean(active),
        u: active && active.durationMs ? clamp((now - active.start) / active.durationMs, 0, 1) : 0,
        pass: active?.pass || null,
        scopeYielded,
        propBias,
        flicks: flicks.count(),
        reduced: desk.reduced(),
      };
    }
    const config = typeof arg === 'object' && arg ? arg : opts;
    return startPass(performance.now(), { ...config, forced: true });
  }
  window.__unseenFlyover = review;

  return {
    hover(id, amount) {
      if (id === 'scope') {
        scopeHover = amount;
        if (amount > .004 && active && !scopeYielded) {
          const screen = model.scopeScreen;
          const externalRepaint = lastTexVersion >= 0 && screen?.map?.version !== lastTexVersion;
          yieldScope(externalRepaint);
          if (active.reducedStatic) {
            clearTimeout(reducedTimer);
            reducedTimer = 0;
            active = null;
          }
          desk.redraw();
        }
      }
    },
    frame(time, dt) {
      const prop = model.details.get('propeller');
      if (!active) {
        if (prop && propBias) prop.rotation.z += propBias;
        return false;
      }
      if (active.reducedStatic) {
        if (prop && propBias) prop.rotation.z += propBias;
        const screen = model.scopeScreen;
        const externalRepaint = lastTexVersion >= 0 && screen?.map?.version !== lastTexVersion;
        if (!desk.watching() || externalRepaint || scopeBusy()) {
          yieldScope(externalRepaint);
          clearTimeout(reducedTimer);
          reducedTimer = 0;
          active = null;
        }
        return false;
      }
      if (desk.reduced() || !desk.watching()) {
        finishPass(false);
        return false;
      }
      const u = (time - active.start) / active.durationMs;
      if (u >= 1) {
        finishPass(true);
        if (prop && propBias) prop.rotation.z += propBias;
        desk.shadows();
        return false;
      }

      const { pass, strength } = active;
      const sweep = clamp((u - .05) / .80, 0, 1);
      const t = (sweep - .5) * pass.duration;
      const freq = dopplerFrequency(t, pass);
      const amp = dopplerAmplitude(t, pass);

      // Stir the model airplane's propeller a few degrees near closest approach.
      const stir = propellerStirAngle(u, pass.panDir, strength);
      if (prop) prop.rotation.z += propBias + stir.angle;
      const airframe = model.details.get('airframe');
      if (airframe && stir.roll) airframe.rotation.z += stir.roll;

      // Yield the CRT cleanly if the visitor hovers/uses the scope or triggers another readout.
      const screen = model.scopeScreen;
      if (!scopeYielded) {
        const externalRepaint = lastTexVersion >= 0 && screen.map.version !== lastTexVersion;
        if (externalRepaint || scopeBusy()) yieldScope(externalRepaint);
      }
      if (!scopeYielded && screen?.map?.image) {
        captureScopeOnce();
        carrierPhase = (carrierPhase + dt * (2.8 + 1.8 * (freq / pass.f0))) % (Math.PI * 2);
        if (!lastPaint || time - lastPaint >= 1000 / 24) {
          paintFlyoverScope(screen.map.image, u, pass, carrierPhase, { restCanvas });
          screen.map.needsUpdate = true;
          lastTexVersion = screen.map.version;
          lastPaint = time;
        }
        const glowEnv = smoothstep(0, .08, u) * (1 - smoothstep(.86, 1, u));
        screen.emissiveIntensity = .035 + (.11 + .30 * amp) * glowEnv;
      }

      // Faint distant engine drone only if the visitor has enabled Desk sound.
      if (stage._sound && !recordingPlaying()) {
        const soundAmp = amp * smoothstep(.04, .12, u) * (1 - smoothstep(.84, .94, u));
        stage._sound('flyover', {
          active: soundAmp > .003,
          freq,
          amp: soundAmp,
          pan: (sweep * 2 - 1) * .56 * pass.panDir,
          windowOpen: windowOpen(),
          drapes: drapeCover(),
        });
      }

      // The trace, the drone and a few degrees of propeller: nothing here moves a shadow worth a pass per frame.
      return 'unshadowed';
    },
    dispose() {
      if (window.__unseenFlyover === review) delete window.__unseenFlyover;
      stage.removeEventListener('desk-prop-flick', onPropFlick);
      finishPass(false);
      propBias = 0;
    },
  };
}
