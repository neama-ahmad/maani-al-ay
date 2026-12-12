/* منطق البحث (يعمل في المتصفح وفي Node للاختبار) — لا يعتمد على أي خادم */
(function (root) {
  const SURAHS = 'الفاتحة،البقرة،آل عمران،النساء،المائدة،الأنعام،الأعراف،الأنفال،التوبة،يونس،هود،يوسف،الرعد،إبراهيم،الحجر،النحل،الإسراء،الكهف،مريم،طه،الأنبياء،الحج،المؤمنون،النور،الفرقان،الشعراء،النمل،القصص،العنكبوت،الروم،لقمان،السجدة،الأحزاب،سبأ،فاطر،يس،الصافات،ص،الزمر،غافر،فصلت،الشورى،الزخرف،الدخان،الجاثية،الأحقاف،محمد،الفتح،الحجرات،ق،الذاريات،الطور،النجم،القمر،الرحمن،الواقعة،الحديد،المجادلة،الحشر،الممتحنة،الصف،الجمعة،المنافقون،التغابن،الطلاق،التحريم،الملك،القلم،الحاقة،المعارج،نوح،الجن،المزمل،المدثر،القيامة،الإنسان،المرسلات،النبأ،النازعات،عبس،التكوير،الانفطار،المطففين،الانشقاق،البروج،الطارق،الأعلى،الغاشية،الفجر،البلد،الشمس،الليل،الضحى،الشرح،التين،العلق،القدر،البينة،الزلزلة،العاديات،القارعة،التكاثر،العصر،الهمزة،الفيل،قريش،الماعون،الكوثر،الكافرون،النصر،المسد،الإخلاص،الفلق،الناس'.split('،');

  const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u08D3-\u08FF\u0640\u200C\u200D\s]+/g;
  const MAP = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ء': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };
  /* dagger=false: تُحذف الألف الخنجرية (ذَٰلِكَ=ذلك) | true: تصير ألفًا (ٱلصَّٰلِحَٰتِ=الصالحات) */
  function norm(s, dagger) {
    s = (s || '').replace(MARKS, '').replace(/\u0670/g, dagger ? 'ا' : '');
    return s.replace(/[أإآٱءىةؤئ]/g, c => MAP[c]).replace(/ا+/g, 'ا');
  }
  const loose = s => norm(s, false).replace(/ا/g, '');   // مفتاح مرن لمطابقة معاني الغريب

  /* أول مدى كلمات في الآية يطابق عبارة الكتاب: [من، إلى، دقيق] */
  function align(wk, t) {
    if (!t) return null;
    const n = wk.length;
    for (let i = 0; i < n; i++) {
      let acc = '';
      for (let j = i; j < Math.min(i + 10, n); j++) {
        acc += wk[j];
        if (acc === t) return [i + 1, j + 1, 1];
        if (acc.length > t.length) break;
      }
    }
    for (let len = 1; len <= 3; len++)
      for (let i = 0; i + len <= n; i++)
        if (wk.slice(i, i + len).join('').includes(t)) return [i + 1, i + len, 0];
    return null;
  }

  function push(map, k, id) { if (!k) return; let a = map.get(k); if (!a) map.set(k, a = []); if (a[a.length - 1] !== id) a.push(id); }

  function buildIndex(P, M) {
    const words = [], verses = new Map(), direct = new Map(), rootMap = new Map(), wk = new Map(), mean = new Map();
    for (const a of P) {
      const ws = a.morphology.words, key = a.surah + ':' + a.ayah;
      verses.set(key, ws.map(w => w.text).join(' '));
      wk.set(key, ws.map(w => loose(w.text)));
      for (const w of ws) {
        const id = words.length;
        const st = w.segments.find(g => g.role === 'stem') || null;
        words.push({ s: a.surah, a: a.ayah, no: w.number, text: w.text, tr: w.translation || '',
          lemma: st ? st.lemma || '' : '', root: st ? st.root || '' : '', pos: st ? st.pos || '' : '' });
        for (const d of [false, true]) {
          push(direct, norm(w.text, d), id);
          if (st) { push(direct, norm(st.form, d), id); push(direct, norm(st.lemma, d), id); }
        }
        if (st && st.root) push(rootMap, norm(st.root, false), id);
      }
    }
    const books = new Map(), stat = { exact: 0, near: 0, none: 0, total: 0 };
    for (const a of M) {
      const key = a.surah + ':' + a.ayah, k = wk.get(key) || [];
      for (const b of a.meanings) {
        const bi = b.book_info; books.set(bi.id, bi);
        for (const w of b.words) {
          const al = align(k, loose(w.text)); stat.total++;
          stat[al ? (al[2] ? 'exact' : 'near') : 'none']++;
          if (!al) continue;
          let arr = mean.get(key); if (!arr) mean.set(key, arr = []);
          arr.push({ from: al[0], to: al[1], exact: al[2], bid: bi.id, book: bi.name, author: bi.author || '', entry: w.text, meaning: w.meaning });
        }
      }
    }
    return { words, verses, direct, rootMap, mean, stat, count: words.length };
  }

  function search(idx, q) {
    const vars = [...new Set([norm(q, false), norm(q, true)])];
    if (!vars[0]) return { found: false };
    const dset = new Set(), hit = new Set();
    for (const v of vars) {
      (idx.direct.get(v) || []).forEach(i => { dset.add(i); hit.add(i); });
      (idx.rootMap.get(v) || []).forEach(i => hit.add(i));
    }
    if (!hit.size) return { found: false };
    const W = idx.words;
    const ids = [...hit].sort((x, y) => (W[x].s - W[y].s) || (W[x].a - W[y].a) || (W[x].no - W[y].no)).slice(0, 4000);
    const groups = new Map(), summary = new Map(), verseSet = new Set();
    for (const id of ids) {
      const w = idx.words[id], vk = w.s + ':' + w.a; verseSet.add(vk);
      const ms = [];
      for (const m of idx.mean.get(vk) || []) if (m.from <= w.no && w.no <= m.to) {
        ms.push(m);
        const sk = m.bid + '|' + norm(m.meaning, true);
        let s = summary.get(sk); if (!s) summary.set(sk, s = { bid: m.bid, book: m.book, author: m.author, meaning: m.meaning, entry: m.entry, span: m.to > m.from, refs: [] });
        s.refs.push([w.s, SURAHS[w.s - 1], w.a]);
      }
      const gk = w.lemma || w.text;
      let g = groups.get(gk); if (!g) groups.set(gk, g = { lemma: gk, root: w.root, pos: w.pos, direct: false, items: [] });
      g.direct = g.direct || dset.has(id);
      g.items.push({ surah: w.s, surah_name: SURAHS[w.s - 1], ayah: w.a, verse: idx.verses.get(vk), hl: w.no - 1, gloss: w.tr, meanings: ms.map(m => ({ book: m.book, author: m.author, entry: m.entry, meaning: m.meaning, span: m.to > m.from })) });
    }
    const gl = [...groups.values()].sort((a, b) => (b.direct - a.direct) || (b.items.length - a.items.length));
    const byBook = new Map();
    for (const s of summary.values()) {
      let b = byBook.get(s.bid); if (!b) byBook.set(s.bid, b = { book: s.book, author: s.author, items: [] });
      b.items.push({ meaning: s.meaning, entry: s.entry, span: s.span, count: s.refs.length, refs: s.refs.slice(0, 12) });
    }
    const books = [...byBook.values()];
    books.forEach(b => { b.items.sort((x, y) => y.count - x.count); b.varies = b.items.length > 1; });
    return { found: true, verses: verseSet.size, words: ids.length, groups: gl, books };
  }

  root.Core = { norm, loose, buildIndex, search, SURAHS };
  if (typeof module !== 'undefined') module.exports = root.Core;
})(typeof window !== 'undefined' ? window : globalThis);
