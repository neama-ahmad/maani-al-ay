/* تسجيل التطبيق (PWA) وزر «تثبيت التطبيق» */
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* بلا دعم أو بلا HTTPS */ }) });
  }

  let deferred = null;
  function showInstall() {
    const bar = document.querySelector('.top-bar');
    if (!bar || document.getElementById('installBtn') || !deferred) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'installBtn'; b.className = 'theme-toggle'; b.style.marginInlineStart = '8px';
    const i = document.createElement('i'); i.className = 'fa-solid fa-download';
    const t = document.createElement('span'); t.textContent = 'تثبيت التطبيق';
    b.append(i, t);
    b.onclick = async () => { b.disabled = true; deferred.prompt(); try { await deferred.userChoice } catch (e) { /* */ } deferred = null; b.remove() };
    bar.append(b);
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; showInstall() });
  window.addEventListener('appinstalled', () => { deferred = null; const b = document.getElementById('installBtn'); if (b) b.remove() });
})();
