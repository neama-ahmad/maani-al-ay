(function () {
  const $ = id => document.getElementById(id);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  const icon = (cls) => { const i = document.createElement('i'); i.className = cls; return i };
  let IDX = null;

  /* ---------- المظهر (ليلي/نهاري) ---------- */
  function setTheme(dark) {
    document.body.classList.toggle('dark', dark);
    $('themeIcon').replaceChildren(icon(dark ? 'fa-solid fa-sun' : 'fa-solid fa-moon'));
    $('themeText').textContent = dark ? 'الوضع النهاري' : 'الوضع الليلي';
    try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch (e) { /* بلا تخزين */ }
  }
  let saved = null; try { saved = localStorage.getItem('theme') } catch (e) { /* */ }
  setTheme(saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
  $('themeToggle').onclick = () => setTheme(!document.body.classList.contains('dark'));

  /* ---------- تحميل البيانات (json أو json.gz) ---------- */
  async function toJSON(buf) {
    let u = new Uint8Array(buf);
    if (u[0] === 0x1f && u[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error('المتصفح قديم ولا يدعم فك الضغط');
      const ds = new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip')));
      u = new Uint8Array(await ds.arrayBuffer());
    }
    return JSON.parse(new TextDecoder('utf-8').decode(u));
  }
  async function fetchJSON(base) {
    for (const u of [base, base + '.gz']) {
      try { const r = await fetch(u); if (r.ok) return await toJSON(await r.arrayBuffer()); } catch (e) { /* التالي */ }
    }
    throw new Error(base);
  }
  async function init() {
    try {
      const [P, M] = await Promise.all([fetchJSON('data/morphology.json'), fetchJSON('data/meanings.json')]);
      ready(P.data, M.data);
    } catch (e) {
      if (navigator.onLine === false) { location.replace('offline.html'); return }   // دون اتصال: صفحة «لا يوجد اتصال»
      $('status').textContent = 'تعذّر التحميل التلقائي للبيانات.';
      $('picker').hidden = false;
    }
  }
  $('load').onclick = async () => {
    const f1 = $('fm').files[0], f2 = $('fe').files[0];
    if (!f1 || !f2) { $('status').textContent = 'اختر الملفين أولًا.'; return }
    try {
      $('status').textContent = 'جاري قراءة الملفات...';
      const [P, M] = await Promise.all([f1, f2].map(f => f.arrayBuffer().then(toJSON)));
      ready(P.data, M.data);
    } catch (e) { $('status').textContent = 'ملف غير صالح: ' + e.message }
  };
  function ready(P, M) {
    $('status').textContent = 'جاري بناء الفهرس...';
    setTimeout(() => {
      IDX = Core.buildIndex(P, M);
      $('picker').hidden = true; $('q').disabled = false; $('q').focus();
      $('status').textContent = READY_MSG();
    }, 30);
  }

  /* ---------- البحث والعرض ---------- */
  const READY_MSG = () => `جاهز — ${IDX.verses.size} آية و${IDX.count} كلمة. ابدأ الكتابة للبحث.`;
  function run() {
    const q = $('q').value.trim(); if (!IDX) return;
    const out = $('results'); out.replaceChildren();
    if (!q) { $('status').textContent = READY_MSG(); return }
    if (/\s/.test(q)) { $('status').textContent = ''; out.append(el('div', 'empty', 'يجب أن تبحث عن كلمة واحدة فقط بدون مسافات')); return }
    const R = Core.search(IDX, q);
    if (!R.found) { $('status').textContent = ''; out.append(el('div', 'empty', 'هذه الكلمة ليست من القرآن')); return }

    /* إن وُجد لفظ مطابق للكلمة نعرضه وحده؛ وإن كان المدخل جذرًا فنعرض ألفاظه */
    let groups = R.groups.filter(g => g.direct); if (!groups.length) groups = R.groups;
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    $('status').textContent = `وردت ${total} مرة في ${new Set(groups.flatMap(g => g.items.map(i => i.surah + ':' + i.ayah))).size} آية`;

    groups.forEach(g => {
      const a = Core.analyze(g.items);
      if (groups.length > 1 || g.root) {
        const t = el('div', 'group-title'); t.append(icon('fa-solid fa-feather'), document.createTextNode(`${g.lemma}${g.root ? ' — الجذر: ' + g.root : ''} · ${g.items.length} موضع`));
        out.append(t);
      }
      a.clusters.forEach(c => out.append(senseBox(c)));
      if (a.rest.length) out.append(restBox(a));
    });
  }

  /* مواضع مختصرة مجمَّعة بالسورة: البقرة (128، 134) · آل عمران (104) */
  function refsText(pos, cap = 300) {
    const by = new Map(); let n = 0;
    for (const [, name, ay] of pos) { if (n++ >= cap) break; if (!by.has(name)) by.set(name, []); const L = by.get(name); if (L[L.length - 1] !== ay) L.push(ay) }
    return [...by].map(([name, ays]) => `${name} (${ays.join('، ')})`).join(' · ') + (pos.length > cap ? ` … و${pos.length - cap} أخرى` : '');
  }

  /* آية واحدة: الموضع ثم النص والكلمة مظلَّلة */
  function verseEl(i) {
    const box = el('div', 'example');
    const head = el('div', 'example-head'), ref = el('div', 'ref');
    ref.append(icon('fa-solid fa-location-dot'), document.createTextNode(`سورة ${i.surah_name} — الآية ${i.ayah}`));
    const cp = el('button', 'copy-btn'); cp.type = 'button'; cp.append(icon('fa-regular fa-copy'), document.createTextNode(' نسخ'));
    cp.onclick = async () => {
      try { await navigator.clipboard.writeText(`${i.verse} [${i.surah_name}: ${i.ayah}]`) } catch (e) { return }
      cp.classList.add('copied'); cp.replaceChildren(icon('fa-solid fa-check'), document.createTextNode(' تم النسخ'));
      setTimeout(() => { cp.classList.remove('copied'); cp.replaceChildren(icon('fa-regular fa-copy'), document.createTextNode(' نسخ')) }, 1500);
    };
    head.append(ref, cp); box.append(head);
    const txt = el('div', 'txt');
    i.verse.split(' ').forEach((w, k) => { txt.append(k === i.hl ? el('mark', null, w) : document.createTextNode(w), document.createTextNode(' ')) });
    box.append(txt); return box;
  }

  /* مثالان من المواضع. لمعنى «المطر» اختار مالك الموقع سورتي نوح وهود؛ وغير ذلك أقصر آيتين من سورتين مختلفتين */
  const PREFERRED = { 'المطر': [71, 11] };
  function pickExamples(items, meaningText) {
    const pref = PREFERRED[Core.norm(meaningText || '', true)] || [];
    const out = [];
    pref.forEach(sn => {
      const hit = items.filter(i => i.surah === sn).sort((x, y) => x.verse.length - y.verse.length)[0];
      if (hit && !out.includes(hit)) out.push(hit);
    });
    if (out.length >= 2) return out.slice(0, 2);
    const by = [...items].sort((x, y) => x.verse.length - y.verse.length).filter(i => !out.includes(i));
    while (out.length < 2 && by.length) out.push(by.splice(by.findIndex(i => !out.some(o => o.surah === i.surah)) >= 0 ? by.findIndex(i => !out.some(o => o.surah === i.surah)) : 0, 1)[0]);
    return out;
  }

  /* المواضع: خمسة فأقل تُعرض بآياتها، وأكثر من ذلك أسماء السور وأرقام الآيات (ومعها مثالان إن طُلب) */
  function positionsEl(items, label, withExamples, meaningText) {
    const wrap = el('div'), refsOf = list => list.map(i => [i.surah, i.surah_name, i.ayah]);
    if (items.length <= 5) { items.forEach(i => wrap.append(verseEl(i))); return wrap }
    if (!withExamples) {                                     // مواضع بلا معنى: أسماء السور وأرقام الآيات فقط
      const m = el('div', 'sense-meta'); m.append(el('b', null, `${label} (${items.length}): `), document.createTextNode(refsText(refsOf(items))));
      wrap.append(m); return wrap;
    }
    /* مواضع كثيرة لمعنى واحد: مثالان بآيتيهما أولًا، ثم المواضع الأخرى لها المعنى نفسه بعنوان واضح */
    const ex = pickExamples(items, meaningText), others = items.filter(i => !ex.includes(i));
    wrap.append(el('div', 'mean-label', `مثالان على هذا المعنى (من ${items.length} موضعًا)`));
    ex.forEach(i => wrap.append(verseEl(i)));
    if (others.length) {
      const box = el('div', 'others');
      box.append(el('div', 'mean-label', `المواضع الأخرى التي لها المعنى نفسه (${others.length})`), el('div', 'sense-meta', refsText(refsOf(others))));
      wrap.append(box);
    }
    return wrap;
  }

  function meaningLine(m, cls) {
    const d = el('div', cls);
    if (m.span) d.append(el('span', 'ent', `«${m.entry}»: `));
    d.append(document.createTextNode(m.text + (m.incomplete ? ' …' : '')));
    return d;
  }

  /* صندوق لكل معنى: نصّ الكتب كما ورد، ثم المواضع التي ورد فيها */
  function senseBox(c) {
    const card = el('div', 'verse sense'), mb = el('div', 'meanings');
    mb.append(meaningLine(c.main, 'mean-main'));
    c.variants.slice(0, 6).forEach(v => mb.append(meaningLine(v, 'mean-alt')));
    const more = c.variants.slice(6);
    if (more.length) {                                    // لا تُخفى أي صياغة: تظهر كلها بضغطة
      const box = el('div', 'hidden'); more.forEach(v => box.append(meaningLine(v, 'mean-alt')));
      const n = more.length, label = n === 1 ? 'عرض صياغة أخرى' : n === 2 ? 'عرض صياغتين أخريين' : `عرض ${n} صياغات أخرى`;
      const btn = el('button', 'var-toggle', label); btn.type = 'button';
      btn.onclick = () => { const h = box.classList.toggle('hidden'); btn.textContent = h ? label : 'إخفاء الصياغات الأخرى' };
      mb.append(box, btn);
    }
    card.append(mb, positionsEl(c.items, 'المواضع', true, c.main.text));
    return card;
  }

  /* مواضع الكلمة التي لم يرد لها نص في الكتب: بلا أي معنى */
  function restBox(a) {
    const card = el('div', 'verse sense sense-rest');
    const label = a.clusters.length
      ? `مواضع أخرى للكلمة (${a.rest.length})`
      : 'لا يوجد لهذه الكلمة معنى في كتب الغريب المعتمدة في مصادرنا لوضوحها';
    card.append(el('div', 'mean-label', label), positionsEl(a.rest, 'المواضع'));
    return card;
  }

  /* بحث فوري أثناء الكتابة (بعد توقف قصير عن الكتابة) */
  let timer = null;
  $('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250) });
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); run() } });
  init();
})();
