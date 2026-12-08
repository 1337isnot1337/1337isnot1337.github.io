const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const BOARD_PRINTS = [
  'flyover-print',
  'factoring-print',
  'cpu-print',
  'schedule-print',
  'conway-print',
  'conjectures-print',
];

// Slight per-print natural-frequency and phase differences so a drawer slam
// shivers the row organically instead of in lockstep.
const FREQ_SCALES = [1.03, .95, 1.06, .97, 1.01, .93];
const SHIVER_DELAYS = [0, .026, .012, .038, .018, .032];
const SHIVER_WEIGHTS = [1.05, -.92, 1.12, -.98, .88, -1.04];

export function createPrintState(angle = 0, index = 0) {
  return {
    angle,
    omega: 0,
    restAngle: angle,
    flutter: 0,
    flutterVel: 0,
    staticTilt: 0,
    peel: 0,
    peelVel: 0,
    delay: 0,
    queuedOmega: 0,
    queuedFlutter: 0,
    slip: null,
    freq: FREQ_SCALES[index % FREQ_SCALES.length],
  };
}

// Keep the top pushpin fixed in pinboard space while the paper swings and flutters beneath it.
export function pinPivotOffset(r, baseAngle, angle, tilt = 0) {
  return {
    x: r * (Math.sin(angle) - Math.sin(baseAngle)),
    y: r * (Math.cos(baseAngle) - Math.cos(angle) * Math.cos(tilt)),
    z: r * Math.cos(angle) * Math.sin(tilt),
  };
}

export function stepPinnedPrint(state, dt, quiet = false, held = false) {
  if (quiet) {
    if (state.slip) {
      state.restAngle = state.slip.from + state.slip.delta;
      state.slip = null;
    }
    state.angle = state.restAngle;
    state.omega = 0;
    state.flutter = 0;
    state.flutterVel = 0;
    state.delay = 0;
    state.queuedOmega = 0;
    state.queuedFlutter = 0;
    if (!held) { state.peel = 0; state.peelVel = 0; }
    return false;
  }

  let rem = Math.max(0, dt);
  if (state.delay > 0) {
    if (rem < state.delay) {
      state.delay -= rem;
      rem = 0;
    } else {
      rem -= state.delay;
      state.delay = 0;
    }
  }
  if (state.delay <= 0 && (state.queuedOmega || state.queuedFlutter)) {
    state.omega = clamp(state.omega + state.queuedOmega, -4.5, 4.5);
    state.flutterVel = clamp(state.flutterVel + state.queuedFlutter, -2.5, 2.5);
    state.queuedOmega = 0;
    state.queuedFlutter = 0;
  }

  if (state.slip && rem > 0) {
    state.slip.elapsed += rem;
    if (state.slip.elapsed < state.slip.creep) {
      const u = state.slip.elapsed / state.slip.creep;
      const crept = state.slip.from + .08 * state.slip.delta * u * u;
      state.restAngle = crept;
      state.angle = crept;
      return true;
    }
    // Static cork friction gives way; the shared pendulum swings to the new resting angle.
    state.restAngle = state.slip.from + state.slip.delta;
    state.omega = clamp(state.omega + state.slip.delta * 2.2, -4.5, 4.5);
    state.flutterVel = clamp(state.flutterVel + .08, -2.5, 2.5);
    state.slip = null;
  }

  if (rem > 0) {
    const steps = Math.max(1, Math.ceil(rem / .016));
    const h = rem / steps;
    const k = 50 * state.freq * state.freq;
    const c = 4.3 * state.freq;
    for (let i = 0; i < steps; i++) {
      const delta = state.angle - state.restAngle;
      let alpha = -k * Math.sin(delta) - c * state.omega;
      // Light dry friction against the corkboard damps small paper swings without hanging short of rest.
      if (state.peel < .1 && Math.abs(state.omega) > .01) {
        alpha -= .025 * Math.sign(state.omega);
      }
      state.omega += alpha * h;
      state.angle = clamp(state.angle + state.omega * h, state.restAngle - .52, state.restAngle + .52);

      if (state.flutter !== 0 || state.flutterVel !== 0) {
        const alphaF = -48 * state.flutter - 6.8 * state.flutterVel;
        state.flutterVel += alphaF * h;
        state.flutter += state.flutterVel * h;
        if (state.flutter <= 0) {
          state.flutter = 0;
          state.flutterVel = Math.abs(state.flutterVel) > .28 ? -state.flutterVel * .20 : 0;
        } else if (state.flutter > .32) {
          state.flutter = .32;
          state.flutterVel = Math.min(0, state.flutterVel);
        }
      }

      if (!held && (state.peel !== 0 || state.peelVel !== 0)) {
        const alphaP = -120 * state.peel - 15 * state.peelVel;
        state.peelVel += alphaP * h;
        state.peel += state.peelVel * h;
        if (state.peel <= 0) {
          state.peel = 0;
          state.peelVel = 0;
        } else if (state.peel > 1) {
          state.peel = 1;
          state.peelVel = Math.min(0, state.peelVel);
        }
      }
    }
  }

  if (Math.abs(state.angle - state.restAngle) < .0008 && Math.abs(state.omega) < .008) {
    state.angle = state.restAngle;
    state.omega = 0;
  }
  if (state.flutter < .0008 && Math.abs(state.flutterVel) < .008) {
    state.flutter = 0;
    state.flutterVel = 0;
  }
  if (!held && state.peel < .001 && Math.abs(state.peelVel) < .01) {
    state.peel = 0;
    state.peelVel = 0;
  }

  return Boolean(
    state.slip || state.delay > 0 ||
    state.angle !== state.restAngle || state.omega !== 0 ||
    state.flutter !== 0 || state.flutterVel !== 0 ||
    (!held && (state.peel !== 0 || state.peelVel !== 0))
  );
}

export function deskPrints() {
  const states = new Map();
  const offsets = new Map();
  const bases = new WeakMap();
  const hadHover = new Set();
  const wasMoving = new Set();
  const lastBrushDir = new Map();
  let grip = null;
  let aimed = '', lastBrushed = '';
  let lastModel = null, lastPreviews = null;

  function ensure(id, model) {
    let state = states.get(id);
    if (!state) {
      const index = BOARD_PRINTS.indexOf(id);
      const root = model?.targets.get(id)?.root;
      const base = root ? baseOf(root) : null;
      state = createPrintState(base ? base.angle : 0, index >= 0 ? index : states.size);
      state.initialized = Boolean(base);
      states.set(id, state);
    } else if (!state.initialized && model) {
      const root = model.targets.get(id)?.root;
      if (root) {
        const base = baseOf(root);
        state.angle = state.restAngle = base.angle;
        state.initialized = true;
      }
    }
    return state;
  }

  function baseOf(root) {
    let base = bases.get(root);
    if (!base) {
      base = { pos: root.position.clone(), angle: root.rotation.z };
      bases.set(root, base);
    }
    return base;
  }

  function offsetOf(id) {
    let offset = offsets.get(id);
    if (!offset) { offset = [0, 0]; offsets.set(id, offset); }
    return offset;
  }

  function aim(id) {
    aimed = id?.endsWith('-print') ? id : '';
    if (!aimed) lastBrushed = '';
  }

  function brush(dx, dy, quiet) {
    if (quiet || !aimed) return false;
    const id = aimed;
    const state = ensure(id, lastModel);
    const entered = id !== lastBrushed;
    const speed = Math.hypot(dx, dy);
    // Ignore tiny resting pointer jitter (1-2 px) once already hovering a print.
    if (!entered && Math.abs(dx) <= .006) return false;
    if (entered && speed <= .0018) return false;
    lastBrushed = id;
    state.slip = null;
    const dir = Math.abs(dx) > .0015 ? Math.sign(dx) : (state.restAngle >= 0 ? -1 : 1);
    lastBrushDir.set(id, dir);
    if (entered) {
      const kick = Math.abs(dx) > .0018 ? clamp(dx * 18, -1.3, 1.3) : dir * clamp(speed * 9, .3, .65);
      state.omega = clamp(state.omega + kick, -1.8, 1.8);
      state.flutterVel = clamp(Math.max(state.flutterVel, speed * 5.8), 0, .38);
    } else {
      const kick = clamp(dx * 9.5, -.6, .6);
      state.omega = clamp(state.omega + kick, -1.45, 1.45);
      state.flutterVel = clamp(Math.max(state.flutterVel, Math.abs(dx) * 4.2), 0, .28);
    }
    return true;
  }

  function move(target, dx, dy, model) {
    const types = ['pin-head-', 'print-corner-'];
    const type = types.find(prefix => target.startsWith(prefix)) || '';
    const id = target.slice(type.length);
    const state = ensure(id, model || lastModel);
    const offset = offsetOf(id);
    state.slip = null;

    if (type === 'print-corner-') {
      if (grip?.id !== id) grip = { id, kind: 'corner', original: [...offset], originalRest: state.restAngle };
      const prev = state.restAngle;
      if (Math.abs(dx) > Math.abs(dy) * .65) {
        let next = clamp(prev + dx * 1.45, -.17, .17);
        // Pulling a tilted print across vertical snaps cleanly straight.
        if (prev !== 0 && Math.sign(next) !== Math.sign(prev) && Math.abs(next) < .03) next = 0;
        state.restAngle = next;
      } else {
        const step = Math.min(Math.abs(prev), Math.hypot(dx, dy) * 3.8);
        state.restAngle = prev - Math.sign(prev) * step;
      }
      const tug = Math.abs(dx) > .001 ? dx * 11 : -Math.sign(prev || 1) * Math.hypot(dx, dy) * 5;
      state.omega = clamp(state.omega + tug, -2.6, 2.6);
      state.flutterVel = clamp(Math.max(state.flutterVel, Math.hypot(dx, dy) * 3.5), 0, .34);
      return;
    }

    if (grip?.id !== id) {
      grip = { id, kind: type === 'pin-head-' ? 'pin' : 'body', original: [...offset], originalRest: state.restAngle };
    }
    const maxPeel = type === 'pin-head-' ? 1 : .42;
    const peelRate = type === 'pin-head-' ? 1.7 : 1.05;
    state.peel = clamp(state.peel + Math.hypot(dx, dy) * peelRate, 0, maxPeel);
    state.peelVel = 0;
    offset[0] = clamp(offset[0] + dx * 2.2, -.17, .17);
    offset[1] = clamp(offset[1] - dy * 2.0, -.13, .13);
    offsets.set(id, offset);
    // Moving the pin sideways makes the hanging paper below trail behind by inertia.
    const lag = type === 'pin-head-' ? 20 : 12;
    state.omega = clamp(state.omega - dx * lag, -2.8, 2.8);
    if (type !== 'pin-head-') {
      state.restAngle = clamp(state.restAngle + dx * 1.2, -.16, .16);
    }
  }

  function release(cancelled) {
    if (!grip) return false;
    const { id, kind, original, originalRest } = grip;
    grip = null;
    const state = states.get(id);
    if (!state) return false;
    if (cancelled) {
      offsets.set(id, original);
      state.restAngle = originalRest;
      state.peel = 0;
      state.peelVel = 0;
      return true;
    }
    if (kind !== 'corner' && state.peel > .04) {
      state.flutterVel = Math.max(state.flutterVel, state.peel * .32);
      if (Math.abs(state.omega) < .35) {
        const dir = state.angle >= state.restAngle ? -1 : 1;
        state.omega = clamp(state.omega + dir * (.42 + state.peel * .35), -2.8, 2.8);
      }
    }
    return true;
  }

  function setAngle(id, angle, quiet = false) {
    const state = ensure(id, lastModel);
    state.slip = null;
    const prev = state.restAngle;
    state.restAngle = angle;
    if (quiet) {
      state.angle = angle;
      state.omega = 0;
      return;
    }
    const diff = angle - prev;
    state.omega = clamp(state.omega + (Math.abs(diff) > .01 ? Math.sign(diff) * .45 : .35), -2.4, 2.4);
  }

  function land(id, quiet = false) {
    if (!id?.endsWith('-print')) return false;
    const state = ensure(id, lastModel);
    state.slip = null;
    if (quiet) return false;
    const dir = state.restAngle >= 0 ? 1 : -1;
    state.flutter = Math.max(state.flutter, .11);
    state.flutterVel = Math.min(state.flutterVel, -.25);
    state.omega = clamp(state.omega + dir * .78, -2.6, 2.6);
    return true;
  }

  function swing(id, kick = {}, quiet = false) {
    if (!id?.endsWith('-print')) return false;
    const state = ensure(id, lastModel);
    state.slip = null;
    if (kick.staticTilt !== undefined) {
      state.staticTilt = kick.staticTilt;
      return true;
    }
    if (quiet) return false;
    if (kick.omega) state.omega = clamp(state.omega + kick.omega, -4.5, 4.5);
    if (kick.flutterVel) state.flutterVel = clamp(state.flutterVel + kick.flutterVel, -2.5, 2.5);
    return true;
  }

  function shiver(strength, quiet = false) {
    if (quiet || strength <= 0) return false;
    let any = false;
    BOARD_PRINTS.forEach((id, i) => {
      if (lastModel && !lastModel.targets.has(id)) return;
      const state = ensure(id, lastModel);
      if (grip?.id === id) return;
      state.slip = null;
      state.delay = SHIVER_DELAYS[i];
      state.queuedOmega = strength * .72 * SHIVER_WEIGHTS[i];
      state.queuedFlutter = strength * (.28 + (i % 3) * .05);
      any = true;
    });
    return any;
  }

  function slipRandom(quiet = false) {
    if (quiet || grip || !lastModel) return false;
    const candidates = BOARD_PRINTS.filter(id => {
      if (!lastModel.targets.has(id)) return false;
      if (lastPreviews?.get(id) > 0) return false;
      const off = offsets.get(id);
      if (off && (off[0] !== 0 || off[1] !== 0)) return false;
      const state = ensure(id, lastModel);
      if (state.slip || state.delay > 0 || state.angle !== state.restAngle || state.omega !== 0 || state.flutter !== 0 || state.peel !== 0) return false;
      return Math.abs(state.restAngle) < .075;
    });
    if (!candidates.length) return false;
    const id = candidates[Math.floor(Math.random() * candidates.length)];
    const state = ensure(id, lastModel);
    const dir = state.restAngle >= 0 ? 1 : -1;
    state.slip = {
      elapsed: 0,
      creep: .22,
      from: state.restAngle,
      delta: dir * (.044 + Math.random() * .010),
    };
    return true;
  }

  function update(dt, quiet, model, previews) {
    lastModel = model;
    lastPreviews = previews;
    let active = false, settled = false;
    for (const id of BOARD_PRINTS) {
      const target = model.targets.get(id);
      if (!target) continue;
      const root = target.root;
      const base = baseOf(root);
      const state = ensure(id, model);
      const offset = offsets.get(id);
      const ox = offset ? offset[0] : 0;
      const oy = offset ? offset[1] : 0;
      const hover = previews.get(id) || 0;
      const held = grip?.id === id;

      if (hover >= .35) hadHover.add(id);
      else if (hadHover.has(id) && hover < .12) {
        hadHover.delete(id);
        if (!quiet && !held) {
          const dir = lastBrushDir.get(id) || (state.restAngle >= 0 ? -1 : 1);
          state.omega = clamp(state.omega + dir * .24, -1.2, 1.2);
          state.flutterVel = Math.max(state.flutterVel, .09);
        }
      }

      const moving = stepPinnedPrint(state, dt, quiet, held);
      if (moving) {
        active = true;
        wasMoving.add(id);
      } else if (wasMoving.has(id)) {
        wasMoving.delete(id);
        settled = true;
      }

      const pin = model.details.get('pin-head-' + id);
      const hole = model.details.get('pin-hole-' + id);
      const r = pin ? pin.position.y : 0;
      const tilt = state.flutter + state.staticTilt;
      const pivot = pinPivotOffset(r, base.angle, state.angle, tilt);

      root.position.set(
        base.pos.x + ox + pivot.x,
        base.pos.y + oy + pivot.y,
        base.pos.z + state.peel * .09 + hover * .022 + pivot.z,
      );
      root.rotation.x = -state.peel * .47 - hover * .095 - tilt;
      root.rotation.z = state.angle;
      if (pin) {
        pin.position.z = .025 + state.peel * .034;
        pin.rotation.x = tilt;
      }
      if (hole) hole.visible = Math.hypot(ox, oy) > .025;
    }
    return { active, settled };
  }

  return { aim, brush, move, release, setAngle, land, swing, shiver, slipRandom, update };
}
