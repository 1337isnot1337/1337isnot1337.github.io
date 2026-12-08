// Quiet responses to a few typed words and numbers from Cinna's desk.
// Nothing on screen hints at them; keys are observed without intercepting shortcuts.

const lampDigits = [
  // 2 - 0 - 2 - 2 in seconds: [start, end, level]
  [0.00, 0.20, 1], [0.32, 0.52, 1],
  [0.78, 1.24, 0.36],
  [1.48, 1.68, 1], [1.80, 2.00, 1],
  [2.26, 2.46, 1], [2.58, 2.78, 1],
];
const lampEnd = 3.04;

function paintIndexCard(ctx, w, h) {
  ctx.fillStyle = '#efe1c4';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c8b698';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.strokeStyle = '#ad433c';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(22, 70); ctx.lineTo(w - 22, 70);
  ctx.stroke();
  ctx.strokeStyle = '#7b99a675';
  ctx.lineWidth = 2;
  for (let y = 122; y < h - 22; y += 48) {
    ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(w - 22, y); ctx.stroke();
  }
  ctx.fillStyle = '#8b312d';
  ctx.font = 'bold 23px monospace';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText('OFF-CATALOGUE · 607', 26, 50);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5c4e43';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('TOP SHELF', w - 26, 50);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#2b1c24';
  ctx.font = 'italic bold 40px Georgia, serif';
  ctx.fillText('Erdős problem 607', 26, 114);
  ctx.fillStyle = '#362730';
  ctx.font = '600 28px Georgia, serif';
  ctx.fillText('Finite Euler product;', 26, 162);
  ctx.fillText('the √ factor stays.', 26, 210);
  ctx.fillStyle = '#4f443c';
  ctx.font = 'bold 21px monospace';
  ctx.fillText('Green volume — Research notes', 26, 294);
}

function paintScopeFactor(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.save();
  ctx.resetTransform();
  const glass = ctx.createRadialGradient(w * .42, h * .47, 0, w * .48, h * .47, w * .62);
  glass.addColorStop(0, '#20453b'); glass.addColorStop(.72, '#102e2d'); glass.addColorStop(1, '#061c20');
  ctx.fillStyle = glass; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#345248'; ctx.lineWidth = 1;
  for (let i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(w * i / 10, 0); ctx.lineTo(w * i / 10, h); ctx.stroke(); }
  for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, h * i / 6); ctx.lineTo(w, h * i / 6); ctx.stroke(); }
  ctx.shadowColor = '#b8f796'; ctx.shadowBlur = 7;
  ctx.fillStyle = '#9ee295';
  ctx.font = `bold ${Math.round(h * .115)}px monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('NOT PRIME', w / 2, h * .24);
  ctx.fillStyle = '#e0fbba';
  ctx.font = `bold ${Math.round(h * .185)}px monospace`;
  ctx.fillText('1337 = 7 × 191', w / 2, h * .53);
  ctx.strokeStyle = '#b4ee98'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i <= 70; i++) {
    const u = i / 70, x = w * (.14 + u * .72);
    const pulse = Math.exp(-(((u - .24) * 18) ** 2)) * .09 + Math.exp(-(((u - .74) * 18) ** 2)) * .12;
    const y = h * (.80 - pulse);
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
}

export default function (desk) {
  const { T, model, stage } = desk;
  const timers = new Set();
  const after = (ms, run) => {
    const id = setTimeout(() => { timers.delete(id); run(); }, ms);
    timers.add(id);
    return id;
  };
  const cancelTimer = id => { if (!id) return 0; clearTimeout(id); timers.delete(id); return 0; };

  // Build the off-catalogue index card tucked inside the manila folder (0 draw calls while hidden).
  const fileRoot = model.targets.get('file')?.root;
  const stockMat = model.details.get('folder-page-0')?.children[0]?.material;
  const faceTemplate = model.details.get('loose-sheet')?.children.find(m => m.isMesh && m.material?.transparent)?.material;
  let cardGroup = null, cardGeo = null, faceGeo = null, faceMat = null, cardTex = null;
  if (fileRoot && stockMat && faceTemplate) {
    const cw = 1.12, ch = .011, cd = .72;
    cardGroup = new T.Group();
    cardGroup.userData.detail = 'word-card';
    cardGroup.visible = false;
    cardGeo = new T.BoxGeometry(cw, ch, cd);
    const count = cardGeo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { colors[i * 3] = .94; colors[i * 3 + 1] = .88; colors[i * 3 + 2] = .77; }
    cardGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    if (stockMat.userData.deskFinish) {
      const finish = new Uint8Array(count * 2);
      for (let i = 0; i < count; i++) { finish[i * 2] = 232; finish[i * 2 + 1] = 0; }
      cardGeo.setAttribute('deskFinish', new T.BufferAttribute(finish, 2, true));
    }
    const stock = new T.Mesh(cardGeo, stockMat);
    stock.castShadow = true; stock.receiveShadow = true;
    cardGroup.add(stock);

    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 330;
    paintIndexCard(canvas.getContext('2d'), 512, 330);
    cardTex = new T.CanvasTexture(canvas);
    cardTex.colorSpace = T.SRGBColorSpace;
    cardTex.anisotropy = 4;
    faceMat = faceTemplate.clone();
    faceMat.map = cardTex;
    faceMat.onBeforeCompile = faceTemplate.onBeforeCompile;
    faceMat.customProgramCacheKey = faceTemplate.customProgramCacheKey;
    faceGeo = new T.PlaneGeometry(cw - .02, cd - .02);
    const face = new T.Mesh(faceGeo, faceMat);
    face.rotation.x = -Math.PI / 2;
    face.position.y = ch / 2 + .0016;
    face.castShadow = false;
    cardGroup.add(face);

    fileRoot.add(cardGroup);
    desk.touchable(cardGroup);
  }

  // Active effect states.
  let scopeState = null, scopeTimer = 0;
  let lampState = null, lampTimer = 0;
  let propState = null, propTimer = 0;
  let posterState = null;
  let cardState = { open: false, progress: 0, start: 0, duration: 0, hover: 0 };
  let printState = null, printTimer = 0;

  function restoreScope() {
    scopeTimer = cancelTimer(scopeTimer);
    if (!scopeState) return;
    const screen = model.scopeScreen;
    if (screen?.map?.image && scopeState.saved) {
      const ctx = screen.map.image.getContext('2d');
      ctx.save(); ctx.resetTransform();
      ctx.putImageData(scopeState.saved, 0, 0);
      ctx.restore();
      screen.map.needsUpdate = true;
    }
    const glow = model.details.get('scope-glow');
    const strip = model.details.get('scope-strip');
    if (glow && scopeState.hadGlow !== undefined) glow.visible = scopeState.hadGlow;
    if (strip && scopeState.hadStrip !== undefined) strip.visible = scopeState.hadStrip;
    scopeState = null;
  }

  function restorePrint() {
    printTimer = cancelTimer(printTimer);
    if (!printState) return;
    const { root, baseX, baseY, baseRotX, baseRotZ } = printState;
    root.position.x = baseX;
    root.position.y = baseY;
    root.rotation.x = baseRotX;
    root.rotation.z = baseRotZ;
    printState = null;
  }

  function trigger1337() {
    const screen = model.scopeScreen;
    const canvas = screen?.map?.image;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let saved = scopeState?.saved;
    const glow = model.details.get('scope-glow');
    const strip = model.details.get('scope-strip');
    const hadGlow = scopeState ? scopeState.hadGlow : glow?.visible;
    const hadStrip = scopeState ? scopeState.hadStrip : strip?.visible;
    if (!saved) {
      ctx.save(); ctx.resetTransform();
      saved = ctx.getImageData(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    scopeTimer = cancelTimer(scopeTimer);
    paintScopeFactor(canvas);
    screen.map.needsUpdate = true;
    const now = performance.now();
    if (desk.reduced()) {
      scopeState = { saved, hadGlow, hadStrip, phase: 'hold', glow: .42, start: now };
      scopeTimer = after(3200, () => { restoreScope(); desk.redraw(); });
    } else {
      scopeState = { saved, hadGlow, hadStrip, phase: 'in', glow: 0, start: now };
      scopeTimer = after(3000, () => {
        if (!scopeState) return;
        scopeState.phase = 'out';
        scopeState.start = performance.now();
        desk.redraw();
      });
    }
    desk.redraw();
  }

  function trigger2022() {
    lampTimer = cancelTimer(lampTimer);
    const wasOn = desk.lampOn();
    if (desk.reduced()) {
      lampState = null;
      desk.lampPulse(wasOn ? .45 : .85);
      desk.redraw();
      lampTimer = after(650, () => { desk.lampPulse(null); desk.redraw(); });
      return;
    }
    lampState = { start: performance.now(), wasOn, level: wasOn ? 1 : 0 };
    desk.redraw();
  }

  function triggerNocturnal() {
    const lampButton = stage.querySelector('[data-object="lamp"]');
    if (!desk.lampOn() && lampButton) lampButton.click();
    desk.summonMoth();
  }

  function triggerAlnst() {
    const drawerButton = stage.querySelector('[data-object="drawer"]');
    const open = drawerButton?.getAttribute('aria-expanded') === 'true';
    if (!open && drawerButton) drawerButton.click();
    if (desk.reduced() || open) {
      desk.setPosters('frivolous');
      posterState = desk.reduced() ? null : { phase: 'press', start: performance.now() };
      desk.redraw();
      return;
    }
    posterState = { phase: 'wait', start: performance.now() };
    desk.redraw();
  }

  function triggerDoppler() {
    propTimer = cancelTimer(propTimer);
    if (desk.reduced()) {
      desk.spinProp(.065);
      return;
    }
    desk.spinProp(-.024);
    propState = { phase: 'kick', start: performance.now() };
    propTimer = after(155, () => {
      desk.spinProp(.155);
      propState = { phase: 'shudder', start: performance.now() };
      desk.redraw();
    });
    desk.redraw();
  }

  function toggleCard(open = !cardState.open) {
    if (!cardGroup) return;
    cardState.open = open;
    if (desk.reduced()) {
      cardState.progress = open ? 1 : 0;
      cardState.duration = 0;
      placeCard(cardState.progress, 0);
      desk.shadows();
      desk.redraw();
      return;
    }
    cardState.start = performance.now();
    cardState.from = cardState.progress;
    cardState.to = open ? 1 : 0;
    cardState.duration = open ? 620 : 460;
    desk.redraw();
  }

  const restY = fileRoot ? (.047 - fileRoot.position.y) / fileRoot.scale.y + .0055 : .016;
  function placeCard(p, hoverLift) {
    if (!cardGroup) return;
    cardGroup.visible = p > .003;
    if (!cardGroup.visible) return;
    // Slide along the folder's front edge (+Z), clearing the paper lip onto the leather blotter.
    const z = .22 + p * .88;
    const drop = T.MathUtils.smoothstep(T.MathUtils.clamp(p, 0, 1), .48, .88);
    const y = T.MathUtils.lerp(.094, restY, drop) + hoverLift * .024;
    const tip = Math.sin(Math.PI * T.MathUtils.clamp((p - .42) / .48, 0, 1)) * .062;
    cardGroup.position.set(.16 + p * .07, y, z);
    cardGroup.rotation.set(tip - hoverLift * .045, p * .085, 0);
  }

  function trigger99() {
    const root = model.targets.get('conway-print')?.root;
    const pin = model.details.get('pin-head-conway-print');
    if (!root || !pin) return;
    restorePrint();
    const baseX = root.position.x, baseY = root.position.y;
    const baseRotX = root.rotation.x, baseRotZ = root.rotation.z;
    const r = pin.position.y;
    const pinX = baseX - r * Math.sin(baseRotZ);
    const pinY = baseY + r * Math.cos(baseRotZ);
    printState = { root, baseX, baseY, baseRotX, baseRotZ, r, pinX, pinY, start: performance.now() };
    if (desk.reduced()) {
      root.rotation.x = baseRotX - .09;
      desk.redraw();
      printTimer = after(1100, () => { restorePrint(); desk.redraw(); });
      return;
    }
    desk.redraw();
  }

  const vocabulary = [
    ['1337', trigger1337],
    ['2022', trigger2022],
    ['607', () => toggleCard()],
    ['99', trigger99],
    ['nocturnal', triggerNocturnal],
    ['alnst', triggerAlnst],
    ['doppler', triggerDoppler],
  ];

  let buffer = '', bufferTimer = 0;
  const overview = stage.closest('.desk-overview');
  function onKeyDown(event) {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!/^[a-z0-9]$/i.test(event.key)) return;
    if (document.documentElement.dataset.view !== 'desk' || !desk.watching()) return;
    if (overview?.inert || document.querySelector('dialog[open]')) return;
    if (event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
    buffer = (buffer + event.key.toLowerCase()).slice(-12);
    bufferTimer = cancelTimer(bufferTimer);
    bufferTimer = after(2400, () => { buffer = ''; });
    for (const [word, run] of vocabulary) {
      if (buffer.endsWith(word)) {
        buffer = '';
        bufferTimer = cancelTimer(bufferTimer);
        run();
        return;
      }
    }
  }
  document.addEventListener('keydown', onKeyDown);

  return {
    parts: ['word-card'],
    frame(time, dt) {
      let moving = false;

      if (scopeState) {
        const glow = model.details.get('scope-glow');
        const strip = model.details.get('scope-strip');
        if (glow) glow.visible = false;
        if (strip) strip.visible = false;
        if (scopeState.phase === 'in') {
          const u = Math.min(1, (time - scopeState.start) / 260);
          scopeState.glow = .52 * (1 - (1 - u) ** 3) + .08 * Math.sin(Math.PI * u);
          if (u >= 1) scopeState.phase = 'hold';
          else moving = true;
        } else if (scopeState.phase === 'out') {
          const u = Math.min(1, (time - scopeState.start) / 560);
          scopeState.glow = .52 * (1 - u) ** 2;
          if (u >= 1) restoreScope();
          else moving = true;
        }
        if (scopeState) model.scopeScreen.emissiveIntensity += scopeState.glow;
      }

      if (lampState) {
        const t = (time - lampState.start) / 1000;
        if (t >= lampEnd) {
          lampState = null;
          desk.lampPulse(null);
        } else {
          let beat = 0;
          for (const [a, b, v] of lampDigits) if (t >= a && t <= b) { beat = v; break; }
          const goal = lampState.wasOn
            ? (t > 2.78 ? 1 : beat ? .08 + beat * 1.25 : .08)
            : beat * 2.55;
          lampState.level += (goal - lampState.level) * (1 - Math.exp(-dt * 30));
          desk.lampPulse(lampState.level);
          moving = true;
        }
      }

      if (propState) {
        if (propState.phase === 'kick') {
          moving = (time - propState.start) < 200;
        } else {
          const u = (time - propState.start) / 920;
          if (u >= 1) propState = null;
          else {
            const airframe = model.details.get('airframe');
            if (airframe) {
              airframe.rotation.z += Math.sin(u * 26) * Math.exp(-u * 4.8) * .065;
              airframe.position.y += Math.sin(Math.PI * Math.min(1, u * 2.2)) * Math.exp(-u * 4.0) * .022;
            }
            moving = true;
          }
        }
      }

      if (posterState) {
        if (posterState.phase === 'wait') {
          const reached = model.drawer.position.z >= 2.98 || (time - posterState.start) > 900;
          if (reached) {
            desk.setPosters('frivolous');
            posterState = { phase: 'press', start: time };
          }
          moving = true;
        } else {
          const u = (time - posterState.start) / 220;
          if (u >= 1) {
            model.posterCap.position.y = .034;
            posterState = null;
          } else {
            model.posterCap.position.y = .034 - Math.sin(Math.PI * u) * .014;
            moving = true;
          }
        }
      }

      if (cardState.duration) {
        const raw = Math.min(1, (time - cardState.start) / cardState.duration);
        const eased = 1 - (1 - raw) ** 3;
        cardState.progress = T.MathUtils.lerp(cardState.from, cardState.to, eased);
        const shown = cardState.open ? cardState.progress + .024 * Math.sin(Math.PI * raw) : cardState.progress;
        placeCard(shown, cardState.hover);
        if (model.flap) model.flap.rotation.x -= Math.sin(Math.PI * raw) * .15;
        if (raw >= 1) {
          cardState.progress = cardState.to;
          cardState.duration = 0;
          placeCard(cardState.progress, cardState.hover);
          desk.shadows();
        } else moving = true;
      }

      if (printState && !desk.reduced()) {
        const t = (time - printState.start) / 1000;
        if (t >= 2.6) {
          restorePrint();
        } else {
          const angle = .24 * Math.sin(t * 6.8) * Math.exp(-t * 1.35);
          const tilt = -.18 * Math.sin(Math.PI * Math.min(1, t / 1.0)) * Math.exp(-t * 1.2);
          const z = printState.baseRotZ + angle;
          printState.root.position.x = printState.pinX + printState.r * Math.sin(z);
          printState.root.position.y = printState.pinY - printState.r * Math.cos(z);
          printState.root.rotation.z = z;
          printState.root.rotation.x = printState.baseRotX + tilt;
          moving = true;
        }
      }

      return moving;
    },
    hover(id, amount) {
      if (id !== 'word-card' || !cardGroup?.visible) return;
      cardState.hover = amount;
      placeCard(cardState.progress, amount);
    },
    tap(part) {
      if (part !== 'word-card' || !cardState.open) return false;
      toggleCard(false);
      return true;
    },
    dispose() {
      document.removeEventListener('keydown', onKeyDown);
      for (const id of timers) clearTimeout(id);
      timers.clear();
      restoreScope();
      restorePrint();
      desk.lampPulse(null);
      if (cardGroup) {
        cardGroup.removeFromParent();
        cardGeo?.dispose(); faceGeo?.dispose();
        faceMat?.dispose(); cardTex?.dispose();
      }
    },
  };
}
