// Companion volumes on the upper hutch shelf lean and settle into the gap when
// Solved Conjectures (or Research notes) is pulled out, and stand upright again
// when it returns. Three War cards leaning on Solved Conjectures lay back flat
// onto the shelf while the volume is away so they never float or get clipped.

const MIN_GAP = .003;
const HALF_PI = Math.PI / 2;
const CARD_FLAT = -(HALF_PI - .16);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (x, lo, hi) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

// Pivot a book around whichever bottom corner is down so neither edge ever dips
// into the shelf or lifts clear of it.
export function placeBook(book, side) {
  const theta = side * book.a;
  const s = Math.sign(theta);
  const bx = book.x + side * (book.slide || 0);
  return {
    x: bx - s * (book.t / 2) * (1 - Math.cos(theta)),
    y: book.y + (book.t / 2) * Math.abs(Math.sin(theta)),
    rotZ: theta,
  };
}

export function bookRect(book, side) {
  const { x, y, rotZ } = placeBook(book, side);
  const ux = Math.cos(rotZ), uy = Math.sin(rotZ);
  const vx = -uy, vy = ux;
  return {
    cx: x + (book.h / 2) * vx,
    cy: y + (book.h / 2) * vy,
    ux, uy, vx, vy,
    ht: book.t / 2,
    hh: book.h / 2,
  };
}

// Signed separation between two 2D oriented rectangles (positive = gap, negative = overlap).
export function boxesClearance(a, b) {
  const dx = b.cx - a.cx, dy = b.cy - a.cy;
  let best = -Infinity;
  const axes = [[a.ux, a.uy], [a.vx, a.vy], [b.ux, b.uy], [b.vx, b.vy]];
  for (let k = 0; k < 4; k++) {
    const ax = axes[k][0], ay = axes[k][1];
    const dist = Math.abs(dx * ax + dy * ay);
    const ra = a.ht * Math.abs(a.ux * ax + a.uy * ay) + a.hh * Math.abs(a.vx * ax + a.vy * ay);
    const rb = b.ht * Math.abs(b.ux * ax + b.uy * ay) + b.hh * Math.abs(b.vx * ax + b.vy * ay);
    const sep = dist - ra - rb;
    if (sep > best) best = sep;
  }
  return best;
}

function updateSlide(book, maxSlide) {
  book.slide = maxSlide > 0 ? maxSlide * smoothstep(book.a, .35, 1.45) : 0;
}

function maxAngleAgainst(book, blockerRect, side, lo, hi, maxSlide = 0) {
  const savedA = book.a, savedSlide = book.slide;
  let aLo = lo, aHi = hi;
  for (let k = 0; k < 16; k++) {
    const mid = (aLo + aHi) * .5;
    book.a = mid;
    updateSlide(book, maxSlide);
    if (boxesClearance(bookRect(book, side), blockerRect) >= MIN_GAP) aLo = mid;
    else aHi = mid;
  }
  book.a = savedA;
  book.slide = savedSlide;
  return aLo;
}

function minAngleAgainst(book, blockerRect, side, lo, hi, maxSlide = 0) {
  const savedA = book.a, savedSlide = book.slide;
  let aLo = lo, aHi = hi;
  for (let k = 0; k < 16; k++) {
    const mid = (aLo + aHi) * .5;
    book.a = mid;
    updateSlide(book, maxSlide);
    if (boxesClearance(bookRect(book, side), blockerRect) >= MIN_GAP) aHi = mid;
    else aLo = mid;
  }
  book.a = savedA;
  book.slide = savedSlide;
  return aHi;
}

export function createShelfRow(specs, options = {}) {
  const side = options.side ?? -1;
  const books = specs.map(spec => {
    const restA = side * (spec.restTilt || 0);
    return {
      name: spec.name || '',
      x: spec.x,
      y: spec.y,
      t: spec.thickness,
      h: spec.height,
      restA,
      a: restA,
      v: 0,
      slide: 0,
    };
  });
  return {
    side,
    books,
    narrow: Boolean(options.narrow),
    maxOutwardA: options.maxOutwardA ?? -.17,
    maxAgainstVolume: options.maxAgainstVolume ?? .136,
    hoverGain: options.hoverGain ?? .056,
    maxSlide0: options.maxSlide0 ?? 0,
    pulledOut: false,
    hover: 0,
    returnProgress: 1,
    wasMoving: false,
  };
}

export function settledAngles(row, pulledOut) {
  const { books, side, maxSlide0 } = row;
  const out = new Array(books.length);
  if (!books.length) return out;
  if (!pulledOut) {
    for (let i = 0; i < books.length; i++) {
      const hoverBoost = i === 0 ? row.hover * row.hoverGain : i === 1 ? row.hover * row.hoverGain * .35 : 0;
      out[i] = Math.min(row.maxAgainstVolume, books[i].restA + hoverBoost);
    }
    return out;
  }
  out[0] = HALF_PI;
  const scratch = { ...books[0], a: HALF_PI, slide: maxSlide0 };
  let prevRect = bookRect(scratch, side);
  for (let i = 1; i < books.length; i++) {
    const probe = { ...books[i], a: 0, slide: 0 };
    const lim = maxAngleAgainst(probe, prevRect, side, 0, out[i - 1], 0);
    out[i] = lim;
    probe.a = lim;
    prevRect = bookRect(probe, side);
  }
  return out;
}

export function snapRow(row, pulledOut = row.pulledOut) {
  row.pulledOut = pulledOut;
  const goals = settledAngles(row, pulledOut);
  for (let i = 0; i < row.books.length; i++) {
    const b = row.books[i];
    b.a = goals[i];
    b.v = 0;
    updateSlide(b, i === 0 ? row.maxSlide0 : 0);
  }
  row.returnProgress = 1;
  row.wasMoving = false;
}

export function nudgeBook(row, index, impulse) {
  const b = row.books[index];
  if (!b) return false;
  b.v = clamp(b.v + impulse, -6.5, 6.5);
  return true;
}

function resolvePair(row, i, upper0, pinnedIn, pinnedOut) {
  const { books, side, maxOutwardA, maxSlide0 } = row;
  const inner = books[i], outer = books[i + 1];
  const rIn = bookRect(inner, side), rOut = bookRect(outer, side);
  if (boxesClearance(rIn, rOut) >= MIN_GAP) return false;
  const inFixed = pinnedIn[i];
  const outFixed = pinnedOut[i + 1];
  const rel = outer.v - inner.v;
  if (inFixed && !outFixed) {
    outer.a = maxAngleAgainst(outer, rIn, side, maxOutwardA, outer.a, 0);
    if (rel > 0) outer.v = outer.v > .55 ? -outer.v * .18 : 0;
    pinnedIn[i + 1] = true;
  } else if (outFixed && !inFixed) {
    inner.a = minAngleAgainst(inner, rOut, side, inner.a, upper0, i === 0 ? maxSlide0 : 0);
    updateSlide(inner, i === 0 ? maxSlide0 : 0);
    if (rel > 0) inner.v = inner.v < -.55 ? -inner.v * .18 : 0;
    pinnedOut[i] = true;
  } else {
    // Split separation proportionally between the two touching volumes.
    const limOut = maxAngleAgainst(outer, rIn, side, maxOutwardA, outer.a, 0);
    const limIn = minAngleAgainst(inner, rOut, side, inner.a, upper0, i === 0 ? maxSlide0 : 0);
    const needOut = Math.max(0, outer.a - limOut);
    const needIn = Math.max(0, limIn - inner.a);
    inner.a = Math.min(upper0, inner.a + needIn * .52);
    updateSlide(inner, i === 0 ? maxSlide0 : 0);
    outer.a = Math.max(maxOutwardA, outer.a - needOut * .52);
    const checkIn = bookRect(inner, side);
    if (boxesClearance(checkIn, bookRect(outer, side)) < MIN_GAP) {
      outer.a = maxAngleAgainst(outer, checkIn, side, maxOutwardA, outer.a, 0);
    }
    if (rel > 0) {
      const imp = (1 + .22) * rel * .5;
      inner.v += imp * .85;
      outer.v -= imp * .85;
    }
  }
  return true;
}

export function stepShelfRow(row, dt, quiet = false) {
  const { books, side, maxOutwardA, maxAgainstVolume, maxSlide0 } = row;
  if (!books.length) return { moving: false, settled: false };
  if (quiet) {
    const changed = row.wasMoving || row.returnProgress < 1 || books.some((b, i) => {
      const target = settledAngles(row, row.pulledOut)[i];
      return Math.abs(b.a - target) > 1e-4 || Math.abs(b.v) > 1e-4;
    });
    snapRow(row, row.pulledOut);
    return { moving: false, settled: changed };
  }

  const upper0 = row.pulledOut ? HALF_PI : maxAgainstVolume;
  const steps = Math.max(1, Math.ceil(dt / .008));
  const h = dt / steps;
  const returning = !row.pulledOut && row.returnProgress < 1;

  for (let s = 0; s < steps; s++) {
    if (row.pulledOut) {
      for (let i = 0; i < books.length; i++) {
        const b = books[i];
        // Stagger the slump outward so each companion begins giving way as its neighbor tilts away.
        const triggered = i === 0 || books[i - 1].a > .15;
        if (triggered) {
          const grav = (25 - i * 1.2) * Math.sin(Math.max(b.a, .24));
          b.v += (grav - 1.55 * b.v) * h;
        } else {
          b.v *= Math.exp(-h * 5);
        }
        b.a += b.v * h;
        if (i === 0) updateSlide(b, maxSlide0);
      }
    } else {
      const goals = settledAngles(row, false);
      for (let i = 0; i < books.length; i++) {
        const b = books[i];
        // Returning from a pull-out rights book 0 with weight and a slight damped overshoot.
        const k = returning ? 24 - i * 2 : 48;
        const c = returning ? 6.4 : 9.4;
        const accel = k * (goals[i] - b.a) - c * b.v;
        b.v += accel * h;
        b.a += b.v * h;
        if (i === 0) updateSlide(b, maxSlide0);
      }
    }

    // Clamp outer bounds and resolve all adjacent pairs in both sweep directions.
    if (books[0].a > upper0) {
      books[0].a = upper0;
      updateSlide(books[0], maxSlide0);
      if (books[0].v > 0) books[0].v = books[0].v > .65 ? -books[0].v * .22 : 0;
    }
    const last = books[books.length - 1];
    if (last.a < maxOutwardA) {
      last.a = maxOutwardA;
      if (last.v < 0) last.v = last.v < -.45 ? -last.v * .18 : 0;
    }
    const pinnedIn = new Array(books.length).fill(false);
    const pinnedOut = new Array(books.length).fill(false);
    if (books[0].a >= upper0 - 1e-4) pinnedIn[0] = true;
    if (last.a <= maxOutwardA + 1e-4) pinnedOut[books.length - 1] = true;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < books.length - 1; i++) resolvePair(row, i, upper0, pinnedIn, pinnedOut);
      for (let i = books.length - 2; i >= 0; i--) resolvePair(row, i, upper0, pinnedIn, pinnedOut);
    }
    if (books[0].a > upper0) {
      books[0].a = upper0;
      updateSlide(books[0], maxSlide0);
      if (books[0].v > 0) books[0].v = 0;
    }
    if (last.a < maxOutwardA) {
      last.a = maxOutwardA;
      if (last.v < 0) last.v = 0;
    }
  }

  if (returning) {
    // Let the volume finish sliding into its slot as War nears upright.
    const rate = books[0].a < .24 ? 1.85 : .95;
    row.returnProgress = Math.min(1, row.returnProgress + dt * rate);
  }

  const goals = settledAngles(row, row.pulledOut);
  let moving = row.returnProgress < 1;
  for (let i = 0; i < books.length; i++) {
    const b = books[i];
    if (Math.abs(b.a - goals[i]) < .0025 && Math.abs(b.v) < .014) {
      b.a = goals[i];
      b.v = 0;
      if (i === 0) updateSlide(b, maxSlide0);
    } else {
      moving = true;
    }
  }
  const settled = row.wasMoving && !moving;
  row.wasMoving = moving;
  return { moving, settled };
}

export function stepWarCards(cards, pulledOut, returnProgress, dt, quiet = false) {
  const goal = pulledOut ? CARD_FLAT : returnProgress < .08 ? CARD_FLAT : 0;
  if (quiet) {
    const changed = Math.abs(cards.angle - goal) > 1e-4 || Math.abs(cards.vel) > 1e-4;
    cards.angle = goal;
    cards.vel = 0;
    cards.wasMoving = false;
    return { moving: false, settled: changed };
  }
  const steps = Math.max(1, Math.ceil(dt / .01));
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    if (pulledOut) {
      const accel = -22 * Math.sin(Math.max(.18, -cards.angle + .16)) - 2.4 * cards.vel;
      cards.vel += accel * h;
      cards.angle += cards.vel * h;
      if (cards.angle <= CARD_FLAT) {
        cards.angle = CARD_FLAT;
        cards.vel = cards.vel < -.55 ? -cards.vel * .16 : 0;
      }
    } else if (returnProgress >= .08) {
      const accel = 92 * (0 - cards.angle) - 14.5 * cards.vel;
      cards.vel += accel * h;
      cards.angle += cards.vel * h;
      if (cards.angle > 0) {
        cards.angle = 0;
        cards.vel = 0;
      }
    }
  }
  let moving = true;
  if (Math.abs(cards.angle - goal) < .003 && Math.abs(cards.vel) < .015) {
    cards.angle = goal;
    cards.vel = 0;
    moving = false;
  }
  const settled = cards.wasMoving && !moving;
  cards.wasMoving = moving;
  return { moving, settled };
}

function collectRow(model, prefix) {
  const groups = [];
  for (let i = 0; i < 6; i++) {
    const g = model.details.get(prefix + i);
    if (!g || !g.userData.book) break;
    groups.push(g);
  }
  return groups;
}

export default function shelfBooks(desk) {
  const { model } = desk;
  const proofVolume = model.details.get('proof-volume');
  const archiveVolume = model.details.get('archive-volume');
  const leftGroups = collectRow(model, 'shelf-book-');
  const rightGroups = collectRow(model, 'shelf-right-');
  if (!leftGroups.length && !rightGroups.length) return;

  const narrow = model.lamp.position.x < 3;
  const leftRow = createShelfRow(
    leftGroups.map((g, i) => ({ name: 'shelf-book-' + i, ...g.userData.book })),
    {
      side: -1,
      narrow,
      maxOutwardA: narrow ? -.09 : -.17,
      maxAgainstVolume: narrow ? .096 : .136,
      hoverGain: narrow ? .020 : .055,
      // In the narrow hutch, War's base kicks gently left as it falls so its top clears the War cards.
      maxSlide0: narrow ? .095 : 0,
    },
  );
  const rightRow = createShelfRow(
    rightGroups.map((g, i) => ({ name: 'shelf-right-' + i, ...g.userData.book })),
    {
      side: 1,
      narrow,
      maxOutwardA: -.07,
      maxAgainstVolume: .09,
      hoverGain: .035,
      maxSlide0: 0,
    },
  );

  const cards = { angle: 0, vel: 0, wasMoving: false };
  const findWarCards = () => {
    const root = model.desk.children.find(c => c.userData.detail === 'war-cards');
    if (!root) return null;
    // Rotate only the card mesh so any flat shelf contact-shadow child stays on the wood.
    return root.children.find(c => c.isMesh && !c.material?.isMeshBasicMaterial) || root;
  };
  const proofHome = proofVolume ? { y: proofVolume.position.y, z: -1.56 } : null;
  const archiveHome = archiveVolume ? { y: archiveVolume.position.y, z: -1.56 } : null;

  let prevProofOut = false, prevArchiveOut = false;
  let prevHeld = '', prevOpenConj = false;
  let proofHover = 0, archiveHover = 0;
  const projectDialog = typeof document !== 'undefined' ? document.querySelector('.open-project') : null;
  const isConjecturesOpen = () => Boolean(projectDialog?.open && projectDialog.querySelector('article')?.id === 'conjectures');

  const onDialogChange = () => desk.redraw();
  let observer = null;
  if (projectDialog && typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(onDialogChange);
    observer.observe(projectDialog, { attributes: true, attributeFilter: ['open', 'aria-labelledby'] });
    projectDialog.addEventListener('close', onDialogChange);
  }

  function applyRow(row, groups) {
    for (let i = 0; i < groups.length; i++) {
      const pose = placeBook(row.books[i], row.side);
      groups[i].position.x = pose.x;
      groups[i].position.y = pose.y;
      groups[i].rotation.z = pose.rotZ;
    }
  }

  function applyCards() {
    const node = findWarCards();
    if (node) node.rotation.x = cards.angle;
  }

  function findPart(part) {
    if (!part) return null;
    if (part.startsWith('shelf-book-')) {
      const index = Number(part.slice(11));
      if (index >= 0 && index < leftRow.books.length) return { row: leftRow, index };
    }
    if (part.startsWith('shelf-right-')) {
      const index = Number(part.slice(12));
      if (index >= 0 && index < rightRow.books.length) return { row: rightRow, index };
    }
    return null;
  }

  return {
    hover(id, amount) {
      if (id === 'proof' && leftRow.books.length) {
        if (proofHover !== amount) {
          proofHover = amount;
          leftRow.hover = amount;
          if (desk.reduced()) {
            snapRow(leftRow, leftRow.pulledOut);
            applyRow(leftRow, leftGroups);
          }
          desk.redraw();
        }
      } else if (id === 'archive' && rightRow.books.length) {
        if (archiveHover !== amount) {
          archiveHover = amount;
          rightRow.hover = amount;
          if (desk.reduced()) {
            snapRow(rightRow, rightRow.pulledOut);
            applyRow(rightRow, rightGroups);
          }
          desk.redraw();
        }
      }
      return false;
    },
    tap(part) {
      const hit = findPart(part);
      if (!hit) return false;
      const { row, index } = hit;
      const b = row.books[index];
      if (desk.reduced()) {
        snapRow(row, row.pulledOut);
        applyRow(row, row === leftRow ? leftGroups : rightGroups);
        desk.shadows();
        desk.redraw();
        return true;
      }
      if (b.a > b.restA + .12) nudgeBook(row, index, -3.4);
      else nudgeBook(row, index, index === 0 ? -1.85 : 1.55);
      desk.redraw();
      return true;
    },
    drag(part, dx) {
      const hit = findPart(part);
      if (!hit) return false;
      const { row, index } = hit;
      if (desk.reduced()) return true;
      // Dragging right on the left bay increases lean (side=-1 -> -side=+1).
      nudgeBook(row, index, -row.side * dx * 28);
      desk.redraw();
      return true;
    },
    frame(time, dt) {
      const pv = desk.pulledVolume?.() || {};
      const held = pv.held || '';
      const openConj = isConjecturesOpen();
      const proofOut = held === 'proof' || openConj;
      const archiveOut = held === 'archive';
      const quiet = desk.reduced();

      const proofPull = pv.pickedUp === 'proof-volume' && pv.pickupTravel < 0 && !proofOut ? clamp(-pv.pickupTravel / .085, 0, 1) : 0;
      const archivePull = pv.pickedUp === 'archive-volume' && pv.pickupTravel < 0 && !archiveOut ? clamp(-pv.pickupTravel / .085, 0, 1) : 0;
      leftRow.hover = Math.max(proofHover, proofPull);
      rightRow.hover = Math.max(archiveHover, archivePull);

      // When picked up into the 3D inspector, pose the slumped row immediately so the
      // blurred room backdrop snapshot taken on this frame shows the emptied bay honestly.
      if (held === 'proof' && prevHeld !== 'proof') {
        snapRow(leftRow, true);
        cards.angle = CARD_FLAT;
        cards.vel = 0;
        cards.wasMoving = false;
        applyRow(leftRow, leftGroups);
        applyCards();
        model.desk.updateMatrixWorld(true);
      }
      if (held === 'archive' && prevHeld !== 'archive') {
        snapRow(rightRow, true);
        applyRow(rightRow, rightGroups);
        model.desk.updateMatrixWorld(true);
      }

      if (proofOut !== prevProofOut) {
        leftRow.pulledOut = proofOut;
        if (!proofOut) leftRow.returnProgress = quiet ? 1 : 0;
        prevProofOut = proofOut;
      }
      if (openConj !== prevOpenConj) {
        if (proofVolume && held !== 'proof') proofVolume.visible = !openConj;
        desk.shadows();
        prevOpenConj = openConj;
      } else if (!proofOut && proofVolume && !proofVolume.visible) {
        proofVolume.visible = true;
      }
      if (archiveOut !== prevArchiveOut) {
        rightRow.pulledOut = archiveOut;
        if (!archiveOut) {
          rightRow.returnProgress = quiet ? 1 : 0;
          if (archiveVolume) archiveVolume.visible = true;
        }
        prevArchiveOut = archiveOut;
      }
      prevHeld = held;

      const leftRes = stepShelfRow(leftRow, dt, quiet);
      const rightRes = stepShelfRow(rightRow, dt, quiet);
      const cardRes = stepWarCards(cards, proofOut, leftRow.returnProgress, dt, quiet);

      applyRow(leftRow, leftGroups);
      applyRow(rightRow, rightGroups);
      applyCards();

      if (proofVolume && proofHome) {
        if (!proofOut && leftRow.returnProgress < 1) {
          // Settle Solved Conjectures down into its slot at home Z once the War cards lift clear.
          const ease = 1 - (1 - leftRow.returnProgress) ** 3;
          proofVolume.position.z = proofHome.z;
          proofVolume.position.y = proofHome.y + .11 * (1 - ease);
        } else if (proofPull > 0) {
          proofVolume.position.y = proofHome.y + proofPull * .075;
          proofVolume.position.z = Math.max(proofVolume.position.z, proofHome.z + proofPull * .085);
        } else {
          proofVolume.position.y = proofHome.y;
        }
      }
      if (archiveVolume && archiveHome) {
        if (!archiveOut && rightRow.returnProgress < 1) {
          const ease = 1 - (1 - rightRow.returnProgress) ** 3;
          archiveVolume.position.z = -1.26 + (archiveHome.z - -1.26) * ease;
          archiveVolume.position.y = archiveHome.y + .05 * (1 - ease);
        } else if (archivePull > 0) {
          archiveVolume.position.y = archiveHome.y + archivePull * .07;
        } else {
          archiveVolume.position.y = archiveHome.y;
        }
      }

      if (leftRes.settled || rightRes.settled || cardRes.settled) desk.shadows();
      return Boolean(leftRes.moving || rightRes.moving || cardRes.moving);
    },
    dispose() {
      observer?.disconnect();
      projectDialog?.removeEventListener('close', onDialogChange);
      snapRow(leftRow, false);
      leftRow.hover = 0;
      snapRow(leftRow, false);
      applyRow(leftRow, leftGroups);
      snapRow(rightRow, false);
      rightRow.hover = 0;
      snapRow(rightRow, false);
      applyRow(rightRow, rightGroups);
      cards.angle = 0;
      cards.vel = 0;
      applyCards();
      if (proofVolume && proofHome) {
        proofVolume.visible = true;
        proofVolume.position.y = proofHome.y;
        proofVolume.position.z = proofHome.z;
      }
      if (archiveVolume && archiveHome) {
        archiveVolume.visible = true;
        archiveVolume.position.y = archiveHome.y;
        archiveVolume.position.z = archiveHome.z;
      }
      desk.shadows();
    },
  };
}
