(function () {
  const $ = id => document.getElementById(id);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e };
  let IDX = null;

  async function init() {
    try {
      $('status').textContent = 'جارٍ تحميل الملفات (نحو 48 ميغابايت)…';
      const [P, M] = await Promise.all(['data/morphology.json', 'data/meanings.json'].map(u =>
        fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json() })));
      ready(P.data, M.data);
    } catch (e) {
      $('status').textContent = 'تعذّر التحميل التلقائي.';
      $('picker').hidden = false;
    }
  }
  $('load').onclick = async () => {
    const f1 = $('fm').files[0], f2 = $('fe').files[0];
    if (!f1 || !f2) { $('status').textContent = 'اختر الملفين أولًا.'; return }
    try {
      $('status').textContent = 'جارٍ قراءة الملفات…';
      const [P, M] = await Promise.all([f1, f2].map(f => f.text().then(JSON.parse)));
      ready(P.data, M.data);
    } catch (e) { $('status').textContent = 'ملف غير صالح: ' + e.message }
  };

  function ready(P, M) {
    $('status').textContent = 'جارٍ بناء الفهرس…';
    setTimeout(() => {
      IDX = Core.buildIndex(P, M);
      const s = IDX.stat;
      $('status').textContent = `جاهز ✓ — ${IDX.verses.size} آية، ${IDX.count} كلمة، ${s.total} مدخل غريب (${s.exact + s.near} مربوط بكلمة)`;
      $('picker').hidden = true; $('q').disabled = $('go').disabled = false; $('q').focus();
    }, 30);
  }

  function search() {
    const out = $('out'); out.replaceChildren();
    const q = $('q').value.trim(); if (!q || !IDX) return;
    const r = Core.search(IDX, q);
    if (!r.found) { out.append(el('div', 'card err', 'هذه الكلمة ليست من القرآن')); return }

    const s = el('div', 'card'); s.append(el('h2', null, `وردت في ${r.verses} آية (${r.words} موضعًا)`)); out.append(s);

    r.books.forEach(b => {                                  // معاني كل كتاب مجمَّعة
      const c = el('div', 'card'); c.append(el('h2', null, `${b.book} — ${b.author}`));
      if (b.items.length > 1) c.append(el('div', 'mut', `${b.items.length} صياغات مختلفة في مواضع الكلمة`));
      b.items.forEach(m => {
        const d = el('div', 'mean');
        if (m.span) d.append(el('span', 'ent', `«${m.entry}»: `));
        d.append(document.createTextNode(m.meaning));
        d.append(el('div', 'mut', `${m.count} موضع: ` + m.refs.map(x => `${x[1]} ${x[2]}`).join('، ') + (m.count > m.refs.length ? ' …' : '')));
        c.append(d);
      });
      out.append(c);
    });
    if (!r.books.length) out.append(el('div', 'card mut', 'لا يوجد لهذه الكلمة معنى في كتب الغريب المتاحة في الملف.'));

    r.groups.forEach(g => {                                 // المواضع مجمَّعة حسب اللفظ
      const c = el('div', 'card');
      c.append(el('h2', null, `${g.lemma}${g.root ? ' (الجذر: ' + g.root + ')' : ''} — ${g.items.length} موضع ${g.direct ? '• مطابق لبحثك' : '• من نفس الجذر'}`));
      const list = el('div'); c.append(list);
      let n = 0; const more = el('button', 's', 'عرض المزيد');
      const page = () => { g.items.slice(n, n + 25).forEach(i => list.append(verse(i))); n += 25; more.style.display = n >= g.items.length ? 'none' : 'inline-block' };
      more.onclick = page; c.append(more); page(); out.append(c);
    });
  }

  function verse(i) {
    const d = el('div', 'v'); d.append(el('div', 'ref', `سورة ${i.surah_name} — الآية ${i.ayah}`));
    const a = el('div', 'ayah');
    i.verse.split(' ').forEach((w, k) => { a.append(k === i.hl ? el('mark', null, w) : document.createTextNode(w), document.createTextNode(' ')) });
    d.append(a);
    if (i.gloss) d.append(el('div', 'mut', 'English: ' + i.gloss));
    i.meanings.forEach(m => {
      const x = el('div', 'mean'); x.append(el('span', 'tag', m.book));
      if (m.span) x.append(el('span', 'ent', `«${m.entry}»: `));
      x.append(document.createTextNode(m.meaning)); d.append(x);
    });
    return d;
  }

  $('go').onclick = search;
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') search() });
  init();
})();
