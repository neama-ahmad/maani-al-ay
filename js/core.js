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
  const skel = s => norm(s, false).replace(/[اويى]/g, '');  // هيكل الحروف الساكنة: لاختلاف الإملاء فقط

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

  /* حذف الرمز [زه] الوارد في نص بعض المعاني */
  const cleanMeaning = t => (t || '').replace(/\s*\[زه\]/g, '').replace(/\s{2,}/g, ' ').trim();

  /* معانٍ مقطوعة في ملف البيانات نفسه (مثل «وجبت و»): نكشفها لنعلّمها، ولا نُكملها من عندنا */
  const OPEN_WORDS = new Set(['و', 'في', 'من', 'علي', 'عن', 'الي', 'او', 'ثم', 'ان', 'اي', 'يعني', 'قال', 'قوله', 'لان', 'ب', 'ل', 'بين', 'مع', 'حتي']);
  function completeness(t) {
    const x = (t || '').trim();
    if (!x) return { incomplete: true, empty: true };
    if (/[.؟?!؛;…»"”)]\s*$/.test(x)) return { incomplete: false, empty: false };      // ينتهي بعلامة تمام
    const toks = x.replace(/[\s،,:\-–]+$/, '').split(/\s+/).map(w => norm(w, false)).filter(Boolean);
    const open = /[،,:\-–]\s*$/.test(x) || OPEN_WORDS.has(toks[toks.length - 1]);
    return { incomplete: open, empty: open && toks.every(w => OPEN_WORDS.has(w)) };
  }

  /* احتياطي: مطابقة بهيكل الحروف، تُقبل فقط إذا كانت المطابقة الوحيدة في الآية (حتى لا تُنسب لكلمة خطأ) */
  function alignSkel(wk2, t) {
    if (t.length < 3) return null;
    const n = wk2.length, found = [];
    for (let len = 1; len <= 3; len++)
      for (let i = 0; i + len <= n; i++) if (wk2.slice(i, i + len).join('') === t) found.push([i + 1, i + len, 0]);
    return found.length === 1 ? found[0] : null;
  }

  /* مدخل مقطوع في آخره (ينتهي بعطف أو حرف جر أو كلمة تبدأ بواو العطف بلا علامة ختام) */
  function endsOpen(t) {
    const x = (t || '').trim();
    if (!x || /[.؟?!؛;…»"”)]\s*$/.test(x)) return false;
    const toks = x.replace(/[\s،,:\-–]+$/, '').split(/\s+/), last = norm(toks[toks.length - 1] || '', false);
    return OPEN_WORDS.has(last) || (last.length >= 3 && last[0] === 'و');
  }
  const selfSame = e => { const a = norm(e.text, false), b = norm(e.meaning, false); return a.length >= 8 && a === b };
  /* دمج صارم: مدخل مقطوع يليه مباشرةً (في الكتاب والآية نفسيهما) مدخل نصه = معناه، لا يبدأ بواو، ولا يطابق كلمة في الآية.
     لا يُدمج غير ذلك، وكل ما يُدمج يُعلَّم في الواجهة. */
  function canJoin(cur, nxt, ayahKeys, ayahSkel) {
    if (!nxt || selfSame(cur) || !selfSame(nxt) || !endsOpen(cur.meaning)) return false;
    if (norm(nxt.text, false).startsWith('و')) return false;
    return !align(ayahKeys, loose(nxt.text)) && !alignSkel(ayahSkel, skel(nxt.text));
  }

  /* استثناءات يدوية بقرار مالك الموقع (ملفات البيانات الأصلية لا تُعدَّل):
     الكهف 18:95 «بقوة» ورد في تذكرة الأريب بمعنى «يعني الالهة»، وهو معناها الوحيد في الملف،
     فيُستثنى هذا المعنى ويبقى الموضع بلا معنى. */
  const DROPS = [{ surah: 18, ayah: 95, entry: norm('بقوة', false), bad: norm('الالهة', false) }];

  function push(map, k, id) { if (!k) return; let a = map.get(k); if (!a) map.set(k, a = []); if (a[a.length - 1] !== id) a.push(id); }

  function buildIndex(P, M) {
    const words = [], verses = new Map(), stemMap = new Map(), whole = new Map(), rootMap = new Map(), wk = new Map(), wk2 = new Map(), mean = new Map();
    for (const a of P) {
      const ws = a.morphology.words, key = a.surah + ':' + a.ayah;
      verses.set(key, ws.map(w => w.text).join(' '));
      wk.set(key, ws.map(w => loose(w.text)));
      wk2.set(key, ws.map(w => skel(w.text)));
      for (const w of ws) {
        const id = words.length;
        const st = w.segments.find(g => g.role === 'stem') || null;
        words.push({ s: a.surah, a: a.ayah, no: w.number, text: w.text, tr: w.translation || '',
          lemma: st ? st.lemma || '' : '', root: st ? st.root || '' : '', pos: st ? st.pos || '' : '' });
        for (const d of [false, true]) {
          push(whole, norm(w.text, d), id);                       // الكلمة كما كُتبت (بحروفها الملتصقة)
          if (st) { push(stemMap, norm(st.form, d), id); push(stemMap, norm(st.lemma, d), id); }   // الجذع واللفظ المعجمي بلا سوابق
        }
        if (st && st.root) push(rootMap, norm(st.root, false), id);
      }
    }
    const books = new Map(), stat = { exact: 0, near: 0, none: 0, total: 0 };
    for (const a of M) {
      const key = a.surah + ':' + a.ayah, k = wk.get(key) || [];
      for (const b of a.meanings) {
        const bi = b.book_info; books.set(bi.id, bi);
        const bw = b.words;
        for (let wi = 0; wi < bw.length; wi++) {
          const w = bw[wi];
          let meaningText = w.meaning, joined = false;
          if (canJoin(w, bw[wi + 1], k, wk2.get(key) || [])) { meaningText = (w.meaning || '').trim() + ' ' + (bw[wi + 1].meaning || '').trim(); joined = true; wi++; stat.joined = (stat.joined || 0) + 1 }
          const al = align(k, loose(w.text)) || alignSkel(wk2.get(key) || [], skel(w.text)); stat.total++;
          stat[al ? (al[2] ? 'exact' : 'near') : 'none']++;
          if (!al) continue;
          let arr = mean.get(key); if (!arr) mean.set(key, arr = []);
          const cm = cleanMeaning(meaningText);
          if (DROPS.some(f => f.surah === a.surah && f.ayah === a.ayah && norm(w.text, false) === f.entry && norm(cm, false).includes(f.bad))) continue;
          arr.push({ from: al[0], to: al[1], exact: al[2], bid: bi.id, book: bi.name, author: bi.author || '', entry: w.text, meaning: cm, joined, ...completeness(cm) });
        }
      }
    }
    return { words, verses, stemMap, whole, rootMap, mean, stat, count: words.length, books: [...books.values()] };
  }

  /* صور الكلمة بعد حذف السوابق: عطف (و/ف) ثم جر (ب/ك/ل) ثم أل التعريف، بالترتيب النحوي */
  function stripVariants(q) {
    const res = [], seen = new Set([q]);
    const add = (t, extra) => { if (t.length >= 2 && !seen.has(t)) { seen.add(t); res.push({ s: t, n: q.length - t.length + (extra || 0) }) } };
    const article = t => { if (t.startsWith('ال')) add(t.slice(2)) };
    const prep = t => {
      if (t.startsWith('لل')) {                       // للطارق = ل + الطارق | لله = ل + الله
        const a = 'ا' + t.slice(1), b = 'ا' + t; add(a, 1); add(b, 1); article(a); article(b);
      } else if (/^[بكل]/.test(t)) { const r = t.slice(1); add(r); article(r) }
      article(t);
    };
    const conj = t => { if (/^[وف]/.test(t)) { const r = t.slice(1); add(r); prep(r); article(r) } prep(t) };
    conj(q);
    return res;
  }

  function search(idx, q) {
    const vars = [...new Set([norm(q, false), norm(q, true)])];
    if (!vars[0]) return { found: false };
    const cands = new Map();                                   // صورة -> أقل عدد حروف حُذفت
    vars.forEach(v => { cands.set(v, 0); stripVariants(v).forEach(c => { if (!cands.has(c.s) || cands.get(c.s) > c.n) cands.set(c.s, c.n) }) });
    const ordered = [...cands].sort((x, y) => x[1] - y[1]);
    const dset = new Set(), hit = new Set(), take = i => { dset.add(i); hit.add(i) };
    const exact0 = new Set();                                  // مطابقة الكلمة كما كُتبت
    vars.forEach(v => { (idx.stemMap.get(v) || []).forEach(i => exact0.add(i)); (idx.whole.get(v) || []).forEach(i => exact0.add(i)) });
    if (exact0.size) {
      /* الكلمة معروفة كما كُتبت: نضيف إليها ما اتصل به حرف عطف/جر/تعريف، بشرط أن يكون اللفظ المعجمي نفسه
         (فلا يدخل «تاب» عند البحث عن «كتاب») */
      const allowed = new Set([...exact0].map(i => idx.words[i].lemma || idx.words[i].text));
      exact0.forEach(take);
      ordered.forEach(([c, n]) => { if (n > 0) (idx.stemMap.get(c) || []).forEach(i => { const w = idx.words[i]; if (allowed.has(w.lemma || w.text)) take(i) }) });
    } else {
      /* غير معروفة كما كُتبت (مثل «فالطارق»): نحذف السوابق بأقل قدر حتى نجد جذعًا مطابقًا */
      const lvl = (ordered.find(([c]) => idx.stemMap.has(c)) || [null, null])[1];
      ordered.forEach(([c, n]) => {
        if (lvl !== null && n === lvl) (idx.stemMap.get(c) || []).forEach(take);
        if (lvl === null || n <= lvl) (idx.whole.get(c) || []).forEach(take);
      });
    }
    vars.forEach(v => (idx.rootMap.get(v) || []).forEach(i => hit.add(i)));
    if (!hit.size) return { found: false };
    const W = idx.words;
    const ids = [...hit].sort((x, y) => (W[x].s - W[y].s) || (W[x].a - W[y].a) || (W[x].no - W[y].no));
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
      g.items.push({ surah: w.s, surah_name: SURAHS[w.s - 1], ayah: w.a, verse: idx.verses.get(vk), hl: w.no - 1, gloss: w.tr, meanings: ms.map(m => ({ book: m.book, author: m.author, entry: m.entry, meaning: m.meaning, span: m.to > m.from, incomplete: m.incomplete, empty: m.empty, joined: m.joined })) });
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


  /* ---------- تجميع المواضع بحسب المعنى ---------- */
  const TOK_MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u08D3-\u08FF\u0640\u200C\u200D]/g;
  const STOP = new Set(['اي', 'في', 'من', 'علي', 'الي', 'عن', 'ان', 'او', 'ثم', 'يقال', 'وهو', 'وهي', 'هو', 'هي', 'ما', 'الذي', 'التي', 'ايضا', 'معني', 'قال', 'وقيل', 'قيل', 'يعني', 'اراد', 'الله', 'كل', 'هذا', 'هذه', 'ذلك', 'كان', 'يكون', 'تعالي']);
  function stem(t) {                    // جذع خفيف لغرض المقارنة فقط (لا يظهر للمستخدم)
    t = t.replace(/^(وال|بال|فال|لل|ال)(?=.{3,})/, '');
    if (t.length > 3) t = t.replace(/^[وبلفك](?=.{3,})/, '');
    if (t.length > 4) t = t.replace(/(ات|ون|ين|ان|ها|هم|نا)$/, '');
    if (t.length > 3) t = t.replace(/[هاي]$/, '');
    return t;
  }
  function tokens(s) {
    s = (s || '').replace(TOK_MARKS, '').replace(/\u0670/g, 'ا').replace(/[أإآٱء]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    return s.split(/[^\u0621-\u064A]+/).filter(t => t.length > 1 && !STOP.has(t)).map(stem).filter(t => t.length > 1);
  }
  /* تشابه صارم بين معنيين: تطابق كلمات كبير فقط (لا نجمع إلا ما اتفق نصًّا في معظمه) */
  function similar(a, b) {
    const A = new Set(a), B = new Set(b); let inter = 0;
    A.forEach(t => { if (B.has(t)) inter++ });
    if (!inter) return false;
    const min = Math.min(A.size, B.size), max = Math.max(A.size, B.size);
    if (inter / (A.size + B.size - inter) >= 0.5) return true;
    return min >= 2 && inter === min && max <= min * 2;       // أحدهما محتوى كاملًا في الآخر
  }

  /* يجمع مواضع لفظ واحد في صناديق بحسب المعنى كما ورد في الكتب.
     - لكل موضع نصوصه هو: نصوص الكلمة منفردةً إن وُجدت، وإلا نصوص العبارة المرتبطة بذلك الموضع.
     - يُضم نصٌّ إلى صندوق إذا تشابه مع أصله تشابهًا صارمًا (لا سلسلة تشابهات)، فلا تُدمج معانٍ مختلفة.
     - لا يُكتب شيء من عندنا: كل نص معروض هو نص الكتاب نفسه. */
  function analyze(items) {
    const strs = new Map(), withMean = new Set();
    items.forEach((it, idx) => {
      const use = it.meanings.filter(m => !m.empty);   // كل ما ينطبق على الموضع: معنى الكلمة ومعنى العبارة التي تضمها (المدخل الفارغ لا يحمل معنى)
      use.forEach(m => {
        const key = norm(m.meaning, true); if (!key) return;
        let e = strs.get(key);
        if (!e) { let tk = tokens(m.meaning); if (!tk.length) tk = [key]; strs.set(key, e = { text: m.meaning, entry: m.entry, span: m.span, incomplete: m.incomplete, empty: m.empty, joined: m.joined, tk, pos: new Set() }) }
        e.pos.add(idx); withMean.add(idx);
      });
    });
    const list = [...strs.values()].sort((x, y) => (x.span - y.span) || (y.pos.size - x.pos.size) || (x.text.length - y.text.length));   // معنى الكلمة أولًا ثم العبارة
    const groups = [];
    list.forEach(e => {
      const g = groups.find(g => similar(g.seed.tk, e.tk));
      if (g) g.members.push(e); else groups.push({ seed: e, members: [e] });
    });
    const clusters = groups.map(g => {
      const pos = new Set(); g.members.forEach(e => e.pos.forEach(p => pos.add(p)));
      const idxs = [...pos].sort((x, y) => x - y);
      return { main: g.seed, variants: g.members.slice(1), count: idxs.length, positions: idxs.map(i => [items[i].surah, items[i].surah_name, items[i].ayah]),
               items: idxs.map(i => items[i]) };
    }).sort((x, y) => y.count - x.count || x.items[0].surah - y.items[0].surah);
    /* صناديق تشترك في المواضع نفسها تُعرض في صندوق واحد (دمج للعرض فقط، بنصوص الكتب كما هي) */
    const byPos = new Map();
    clusters.forEach(c => {
      const k = c.positions.map(p => p[0] + ':' + p[2]).join(',');
      const m = byPos.get(k);
      if (m) m.variants.push(c.main, ...c.variants); else byPos.set(k, c);
    });
    const merged = [...byPos.values()];
    clusters.length = 0; clusters.push(...merged);
    const rest = items.filter((_, i) => !withMean.has(i));
    return { total: items.length, noMeaning: rest.length, clusters, rest, restPositions: rest.map(it => [it.surah, it.surah_name, it.ayah]) };
  }

  root.Core = { norm, loose, buildIndex, search, analyze, SURAHS };
  if (typeof module !== 'undefined') module.exports = root.Core;
})(typeof window !== 'undefined' ? window : globalThis);
