const turn = 2 * Math.PI;
export const HAMMER_REST = -.22;
export const STRIKE_STEP = 380;
export const STRIKE_IMPACT = 135;
export const STRIKE_TAIL = 520;

export function clockHands(root) {
  const hands = {};
  root.traverse(part => {
    const name = part.userData.shelfPart;
    if (name?.startsWith('clock-hand-')) hands[name.slice(11)] = part;
    else if (name === 'clock-hammer') hands.hammer = part;
  });
  return hands.second ? hands : null;
}

export function setClock(hands, time) {
  const seconds = time.getSeconds();
  const minutes = time.getMinutes() + seconds / 60;
  hands.second.rotation.z = -turn * seconds / 60;
  hands.minute.rotation.z = -turn * minutes / 60;
  hands.hour.rotation.z = -turn * (time.getHours() + minutes / 60) / 12;
}

export function hourStrikes(time = new Date()) {
  return (time.getHours() % 12) || 12;
}

// Delay in ms until just past the next local top-of-the-hour boundary.
export function msUntilNextHour(time = new Date()) {
  const next = new Date(time.getFullYear(), time.getMonth(), time.getDate(), time.getHours() + 1, 0, 0, 50);
  return Math.max(200, next.getTime() - time.getTime());
}

// Hammer cock-back, strike onto the brass dome, bounce and sympathetic hand recoil.
export function strikePose(elapsedMs, count) {
  const strikes = Math.max(1, Math.min(12, Math.floor(count)));
  const total = (strikes - 1) * STRIKE_STEP + STRIKE_IMPACT + STRIKE_TAIL;
  if (elapsedMs < 0 || elapsedMs >= total) {
    return { hammer: HAMMER_REST, tremor: 0, hitIndex: -1, done: elapsedMs >= total };
  }
  const beat = Math.min(strikes - 1, Math.floor(elapsedMs / STRIKE_STEP));
  const local = elapsedMs - beat * STRIKE_STEP;
  let hammer = HAMMER_REST, tremor = 0;
  if (local < STRIKE_IMPACT) {
    const u = local / STRIKE_IMPACT;
    if (u < .68) {
      const p = u / .68;
      hammer = HAMMER_REST - .56 * (1 - (1 - p) * (1 - p));
    } else {
      const p = (u - .68) / .32;
      hammer = -.78 + 1.12 * p * p;
    }
  } else {
    const t = (local - STRIKE_IMPACT) / 1000;
    hammer = HAMMER_REST + (.34 - HAMMER_REST) * Math.exp(-13 * t) * Math.cos(t * 22);
    tremor = Math.exp(-14 * t) * Math.sin(t * 42) * .042;
  }
  const hitIndex = elapsedMs < STRIKE_IMPACT
    ? -1
    : Math.min(strikes - 1, Math.floor((elapsedMs - STRIKE_IMPACT) / STRIKE_STEP));
  return { hammer, tremor, hitIndex, done: false };
}

export function applyStrike(hands, pose) {
  if (hands.hammer) hands.hammer.rotation.z = pose.hammer;
  if (pose.tremor) {
    hands.second.rotation.z += pose.tremor;
    hands.minute.rotation.z += pose.tremor * .45;
  }
}
