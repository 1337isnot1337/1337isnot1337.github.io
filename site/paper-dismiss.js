(() => {
  const surfaces = [
    ['.put-down-surface', '.back-to-desk'],
    ['.drawer-post', '.return-post'],
    ['.calling-card-dialog', '.return-calling-card'],
    ['.pickup', '.put-down'],
    ['.open-project', '#close-dialog']
  ];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 680px)');
  // Focus, history and the page behind are ready as soon as a dialog closes. Only its picture goes down slowly.
  function layDown(dialog) {
    let motion = null;
    new MutationObserver(() => {
      motion?.cancel();
      // A sheet pulled down by hand goes on from where the hand left it.
      const pulled = dialog.style.transform;
      dialog.style.transform = '';
      if (dialog.open || reducedMotion.matches || typeof dialog.animate !== 'function') return;
      dialog.classList.add('laid-down');
      // A hidden dialog would have let go of the keyboard at once. Its picture must not hold on to it.
      if (dialog.contains(document.activeElement)) document.activeElement.blur();
      const leaving = motion = dialog.animate([{opacity:1, transform:pulled || 'none'},
        {opacity:0, transform:pulled ? pulled + ' translateY(90px)' : phone.matches ? 'translateY(48px)' : 'translateY(14px) scale(.94)'}],
      {duration:170, easing:'cubic-bezier(.4,0,.9,.6)'});
      const settle = () => { if (motion === leaving || dialog.open) dialog.classList.remove('laid-down'); };
      leaving.finished.then(settle, settle);
    }).observe(dialog, {attributes:true, attributeFilter:['open']});
  }
  for (const [selector, control] of surfaces) {
    const surface = document.querySelector(selector);
    const paper = surface.tagName === 'DIALOG';
    if (paper) layDown(surface);
    let press = null;
    function outside(event) {
      if (event.target !== surface) return false;
      if (!paper) return true;
      const box = surface.getBoundingClientRect();
      return event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom;
    }
    surface.addEventListener('pointerdown', event => {
      press = event.isPrimary && event.button === 0 && outside(event)
        ? {x:event.clientX, y:event.clientY, id:event.pointerId} : null;
    }, true);
    surface.addEventListener('pointermove', event => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX-press.x, event.clientY-press.y) > 6) press=null;
    });
    surface.addEventListener('pointercancel', () => { press=null; });
    surface.addEventListener('click', event => {
      const dismiss = press && outside(event) && Math.hypot(event.clientX-press.x,event.clientY-press.y) <= 6;
      press=null;
      if (dismiss || (!paper && event.detail===0)) document.querySelector(control).click();
    });
  }
})();
