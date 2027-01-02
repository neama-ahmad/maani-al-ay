/* تسجيل التطبيق (PWA) + التحديث التلقائي + زر «تثبيت التطبيق» */
(function () {
  if ('serviceWorker' in navigator) {
    /* عند تفعيل نسخة جديدة من sw.js تُعاد الصفحة مرة واحدة لتعمل بآخر الملفات (لا حذف ولا إعادة تثبيت) */
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;          // أول تثبيت: لا حاجة لإعادة التحميل
      reloading = true; location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        const check = () => reg.update().catch(() => { /* دون اتصال */ });
        check();                                                         // عند كل فتح
        document.addEventListener('visibilitychange', () => { if (!document.hidden) check() });   // عند العودة للتطبيق
        setInterval(check, 30 * 60 * 1000);                              // وكل نصف ساعة إن بقي مفتوحًا
      }).catch(() => { /* بلا دعم أو بلا HTTPS */ });
    });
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
