// A sideways swipe turns a project page or a notebook page by pressing its own arrows. The paper leans
// after the finger. The browser keeps vertical scrolling, pinching and anything that scrolls or slides by itself.
(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Someone who has zoomed in drags sideways to read the rest of a line.
  const zoomed = () => (window.visualViewport?.scale || 1) > 1.02;
  const own = 'input, audio, select, button, textarea, .toy, .spectrum, .numberline-strips';
  function takesDrag(target, surface) {
    if (target.closest(own)) return true;
    for (let part = target; part && part !== surface; part = part.parentElement) {
      const { touchAction, overflowX } = getComputedStyle(part);
      if (touchAction && touchAction !== 'auto') return true;
      if (/auto|scroll/.test(overflowX) && part.scrollWidth > part.clientWidth + 1) return true;
    }
    return false;
  }
  // The experiments' own drags need the same claim as a page turn below, or the tap after a quick one is lost.
  for (const toy of document.querySelectorAll(
    '.desk-spectrum, .desk-playing-cards, .numberline-strips, .schedule-example-input, #rook-board')) {
    let from = null;
    toy.addEventListener('touchstart', event => { from = event.touches.length === 1 ? event.touches[0] : null; }, {passive:true});
    toy.addEventListener('touchmove', event => {
      if (!from || !event.cancelable) return;
      const to = event.touches[0];
      const sideways = Math.abs(to.clientX - from.clientX) > Math.abs(to.clientY - from.clientY);
      if (sideways || getComputedStyle(event.target).touchAction === 'none') event.preventDefault();
    }, {passive:false});
  }
  // Back or Escape can put paper away while a finger is still on it. What the finger does next no longer counts.
  const away = surface => Boolean(surface.closest('[hidden], [inert], dialog:not([open])'));
  // On a phone the project reader comes up from the bottom edge. Pulling its top bar down puts it back,
  // unless the page is scrolled, when the same move scrolls it.
  const phone = matchMedia('(max-width: 680px)');
  const bar = document.querySelector('.modal-top'), sheet = document.querySelector('.open-project');
  let pull = null;
  bar.addEventListener('pointerdown', event => {
    pull = event.pointerType !== 'mouse' && event.isPrimary && phone.matches && !zoomed() && sheet.scrollTop <= 0
      ? {id:event.pointerId, x:event.clientX, y:event.clientY, dy:0, time:event.timeStamp} : null;
  });
  bar.addEventListener('pointermove', event => {
    if (pull?.id !== event.pointerId) return;
    if (away(sheet)) { pull = null; return; }
    const dy = event.clientY - pull.y;
    if (!pull.dy && Math.hypot(event.clientX - pull.x, dy) < 8) return;
    if (!pull.dy && dy < Math.abs(event.clientX - pull.x)) { pull = null; return; }
    pull.dy = Math.max(1, dy);
    if (!reducedMotion.matches) sheet.style.transform = 'translateY(' + pull.dy + 'px)';
  });
  bar.addEventListener('touchmove', event => { if (pull?.dy && event.cancelable) event.preventDefault(); }, {passive:false});
  function letGo(event) {
    if (pull?.id !== event.pointerId) return;
    const {dy, time} = pull;
    pull = null;
    if (!dy || away(sheet)) return;
    if (event.type === 'pointerup' && (dy > 110 || (dy > 40 && event.timeStamp - time < 260))) {
      document.querySelector('#close-dialog').click();
      return;
    }
    const from = sheet.style.transform;
    sheet.style.transform = '';
    if (from) sheet.animate([{transform:from}, {transform:'none'}], {duration:180, easing:'cubic-bezier(.2,.8,.3,1)'});
  }
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, letGo);
  for (const [selector, previous, next] of [
    ['#detail-slot', '#previous-detail', '#next-detail'],
    ['.notebook-spread', '#leaf-prev', '#leaf-next']
  ]) {
    const surface = document.querySelector(selector);
    let swipe = null;
    window.visualViewport?.addEventListener('resize', () => { surface.style.touchAction = zoomed() ? 'auto' : ''; });
    surface.addEventListener('pointerdown', event => {
      swipe = event.pointerType !== 'mouse' && event.isPrimary && !zoomed() && !takesDrag(event.target, surface)
        ? {id:event.pointerId, x:event.clientX, y:event.clientY, dx:0, time:event.timeStamp} : null;
    });
    surface.addEventListener('pointermove', event => {
      if (swipe?.id !== event.pointerId) return;
      if (away(surface)) { swipe = null; surface.style.transform = ''; return; }
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      if (!swipe.dx && Math.hypot(dx, dy) < 10) return;
      // A steep move is a scroll, and one after a long press selects words. A page held by its corner is already turning.
      if ((!swipe.dx && (Math.abs(dx) < Math.abs(dy) * 1.4 || event.timeStamp - swipe.time > 400)) || surface.querySelector('[data-page-curl]')) {
        swipe = null; surface.style.transform = '';
        return;
      }
      swipe.dx = dx || 1;
      if (!reducedMotion.matches) surface.style.transform = 'translateX(' + dx * .3 + 'px)';
    });
    // Claim the finger once it is turning the page. Otherwise Chromium runs a hidden fling after it and drops the next tap.
    surface.addEventListener('touchmove', event => {
      if (swipe?.dx && event.cancelable) event.preventDefault();
    }, {passive:false});
    function end(event) {
      if (swipe?.id !== event.pointerId) return;
      const {dx, time} = swipe;
      swipe = null;
      surface.style.transform = '';
      if (away(surface)) return;
      const far = Math.abs(dx) > Math.min(110, surface.clientWidth * .28);
      const quick = Math.abs(dx) > 36 && event.timeStamp - time < 260;
      if (event.type === 'pointerup' && (far || quick)) document.querySelector(dx < 0 ? next : previous).click();
      else if (dx && !reducedMotion.matches) surface.animate(
        [{transform:'translateX(' + dx * .3 + 'px)'}, {transform:'none'}], {duration:160, easing:'ease-out'});
    }
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, end);
  }
})();
