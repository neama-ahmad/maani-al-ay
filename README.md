# معاني كلمات القرآن — واجهة أمامية فقط (HTML/CSS/JS)

لا خادم ولا قاعدة بيانات: يحمّل المتصفح ملفي JSON ويبني فهرس البحث في الذاكرة.

1. ضع الملفين في مجلد `data/`:  `data/morphology.json` و `data/meanings.json`
2. شغّل أي خادم ملفات ثابتة داخل هذا المجلد، مثل:  `python3 -m http.server 8000`  ثم افتح http://localhost:8000
   (إن فتحتَ index.html مباشرة من القرص فستظهر أزرار اختيار الملفين يدويًّا.)
3. أول تحميل يستغرق بضع ثوانٍ (نحو 48MB) ثم يكون البحث فوريًّا.

الإسناد: الموسوعة القرآنية quranpedia.net (meanings 2026-11-28 / morphology 2026-12-05)، و Quranic Arabic Corpus (corpus.quran.com، GNU GPL).
