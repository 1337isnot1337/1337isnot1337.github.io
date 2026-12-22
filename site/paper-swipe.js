// A sideways swipe turns a project page or a notebook page by pressing its own arrows. The paper leans
// after the finger. The browser keeps vertical scrolling, pinching and anything that scrolls or slides by itself.
(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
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
  for (const [selector, previous, next] of [
    ['#detail-slot', '#previous-detail', '#next-detail'],
    ['.notebook-spread', '#leaf-prev', '#leaf-next']
  ]) {
    const surface = document.querySelector(selector);
    let swipe = null;
    surface.addEventListener('pointerdown', event => {
      swipe = event.pointerType !== 'mouse' && event.isPrimary && !takesDrag(event.target, surface)
        ? {id:event.pointerId, x:event.clientX, y:event.clientY, dx:0, time:event.timeStamp} : null;
    });
    surface.addEventListener('pointermove', event => {
      if (swipe?.id !== event.pointerId) return;
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      if (!swipe.dx && Math.hypot(dx, dy) < 10) return;
      // A steep move is a scroll. A page held by its corner is already turning.
      if ((!swipe.dx && Math.abs(dx) < Math.abs(dy) * 1.4) || surface.querySelector('[data-page-curl]')) {
        swipe = null; surface.style.transform = '';
        return;
      }
      swipe.dx = dx || 1;
      if (!reducedMotion.matches) surface.style.transform = 'translateX(' + dx * .3 + 'px)';
    });
    function end(event) {
      if (swipe?.id !== event.pointerId) return;
      const {dx, time} = swipe;
      swipe = null;
      surface.style.transform = '';
      const far = Math.abs(dx) > Math.min(110, surface.clientWidth * .28);
      const quick = Math.abs(dx) > 36 && event.timeStamp - time < 260;
      if (event.type === 'pointerup' && (far || quick)) document.querySelector(dx < 0 ? next : previous).click();
      else if (dx && !reducedMotion.matches) surface.animate(
        [{transform:'translateX(' + dx * .3 + 'px)'}, {transform:'none'}], {duration:160, easing:'ease-out'});
    }
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, end);
  }
})();
