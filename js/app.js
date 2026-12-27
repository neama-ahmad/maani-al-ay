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

  /* المواضع: خمسة فأقل تُعرض بآياتها، وأكثر من ذلك يُكتفى بأسماء السور وأرقام الآيات */
  function positionsEl(items, label) {
    const wrap = el('div');
    if (items.length <= 5) { items.forEach(i => wrap.append(verseEl(i))); return wrap }
    const m = el('div', 'sense-meta'); m.append(el('b', null, `${label} (${items.length}): `), document.createTextNode(refsText(items.map(i => [i.surah, i.surah_name, i.ayah]))));
    wrap.append(m); return wrap;
  }

  function meaningLine(m, cls) {
    const d = el('div', cls);
    if (m.span || m.empty) d.append(el('span', 'ent', `«${m.entry}»: `));
    if (m.empty) d.append(el('span', 'mean-note', '(المعنى غير مكتمل في المصادر المعتمدة)'));
    else {
      d.append(document.createTextNode(m.text));
      if (m.incomplete) d.append(document.createTextNode(' …'), el('span', 'mean-note', '(النص غير مكتمل في في المصادر المعتمدة)'));
    }
    return d;
  }

  /* صندوق لكل معنى: نصّ الكتب كما ورد، ثم المواضع التي ورد فيها */
  function senseBox(c) {
    const card = el('div', 'verse sense'), mb = el('div', 'meanings');
    mb.append(meaningLine(c.main, 'mean-main'));
    c.variants.slice(0, 3).forEach(v => mb.append(meaningLine(v, 'mean-alt')));
    const more = c.variants.slice(3);
    if (more.length) {                                    // لا تُخفى أي صياغة: تظهر كلها بضغطة
      const box = el('div', 'hidden'); more.forEach(v => box.append(meaningLine(v, 'mean-alt')));
      const n = more.length, label = n === 1 ? 'عرض صياغة أخرى' : n === 2 ? 'عرض صياغتين أخريين' : `عرض ${n} صياغات أخرى`;
      const btn = el('button', 'var-toggle', label); btn.type = 'button';
      btn.onclick = () => { const h = box.classList.toggle('hidden'); btn.textContent = h ? label : 'إخفاء الصياغات الأخرى' };
      mb.append(box, btn);
    }
    card.append(mb, positionsEl(c.items, 'المواضع'));
    return card;
  }

  /* مواضع الكلمة التي لم يرد لها نص في الكتب: بلا أي معنى */
  function restBox(a) {
    const card = el('div', 'verse sense sense-rest');
    const label = a.clusters.length
      ? `مواضع أخرى للكلمة (${a.rest.length})`
      : `لا يوجد لهذه الكلمة معنى في كتب الغريب المعتمدة في المصادر — مواضعها (${a.rest.length})`;
    card.append(el('div', 'mean-label', label), positionsEl(a.rest, 'المواضع'));
    return card;
  }

  /* بحث فوري أثناء الكتابة (بعد توقف قصير عن الكتابة) */
  let timer = null;
  $('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250) });
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); run() } });
  init();
})();
