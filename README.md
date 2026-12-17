# وصل

صورة من كل منكما في اليوم، ولا تظهران إلا معًا.

هذا المستودع للكود فقط. صوركما ورسائلكما لا تُحفظ هنا أبدًا، بل في مشروع Supabase الخاص بك.

## 1. نشر التطبيق على GitHub

1. أنشئ مستودعًا عامًا (Public) باسم `wasl`.
2. اختر **Add file** ثم **Upload files**، وارفع كل الملفات التي في هذا المجلد دفعة واحدة، ثم **Commit changes**.
3. افتح **Settings** ثم **Pages**. اختر **Deploy from a branch**، ثم الفرع `main` والمجلد `/ (root)`، ثم **Save**.
4. بعد دقائق يعمل التطبيق على `https://wasl26.github.io/wasl/`. يمكنك تجربته من الآن مع طرف وهمي.

## 2. تجهيز Supabase

1. أنشئ مشروعًا جديدًا باسم `wasl`. احفظ كلمة مرور قاعدة البيانات عندك ولا ترسلها لأحد.
2. افتح ملف `setup.sql` هنا في GitHub وانسخه كاملًا بزر **Copy raw file**. الصقه في **SQL Editor** داخل Supabase ثم **Run**. إن ظهر تحذير من أوامر حذف، فهو بسبب تحديث قواعد الصلاحيات ولا يمس بياناتك.
3. في النتيجة يظهر رمزان: **رمزك** و**رمزها**. احفظهما في مكان خاص.
4. افتح **Authentication** ثم **Sign In / Providers**، وفعّل **Allow anonymous sign-ins** ثم احفظ.
5. افتح **Edge Functions** ثم **Deploy a new function** ثم **Via Editor**. امسح الموجود، والصق محتوى ملف `push.ts`. اكتب اسم الدالة `push` تمامًا، ثم انشرها.
6. من تفاصيل الدالة `push`، أوقف خيار التحقق من JWT (**Verify JWT**) واحفظ.

## 3. الربط

1. من زر **Connect** أو من إعدادات المشروع، انسخ **Project URL** و**Publishable key** (يبدأ بـ `sb_publishable_`).
2. افتح ملف `config.js` هنا في GitHub، واضغط رمز القلم، وضع القيمتين مكان النصين العربيين، ثم **Commit changes**.

لا تضع المفتاح السري (Secret أو service_role) في أي ملف هنا.

## 4. التجربة ثم الدعوة

1. افتح الرابط في جوالك، وأضفه إلى الشاشة الرئيسية، وافتحه من أيقونته، ثم أدخل رمزك وفعّل التنبيهات.
2. جرّب الرمز الثاني على جهاز آخر عندك قبل إرساله لها. حين تدخل هي برمزها من جوالها، ينتقل مكانه إليها تلقائيًا.
3. ما ترسله في التجربة يبقى في الألبوم. لتبدآ بألبوم فارغ، شغّل هذا السطر في SQL Editor قبل دعوتها:

```sql
truncate public.shots, public.reacts, public.breezes;
```

4. على الآيفون: افتح الرابط في Safari، ثم زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية». التنبيهات لا تعمل إلا من الأيقونة.

## إن لم يعمل شيء

- **«تعذّر الدخول»**: لم يُفعّل Allow anonymous sign-ins.
- **التطبيق يعمل والتنبيهات لا تصل**: اسم الدالة ليس `push`، أو خيار Verify JWT ما زال مفعّلًا.
- **توقف كل شيء بعد غياب طويل**: الخطة المجانية توقف المشروع بعد نحو أسبوع بلا استخدام. افتح لوحة Supabase واختر استعادة المشروع.

## صور الفصول

قُصّت الصور وأضيف إليها الضباب وتعتيم الليل.

- الربيع: Wetterhorn، [Rennett Stowe](https://www.flickr.com/photos/tomsaint/15404388871/)، [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
- الصيف: Oeschinensee، [Jorge Cancela](https://www.flickr.com/photos/jorgecancela/48346747051/)، [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
- الخريف: Zermatt، [mendhak](https://www.flickr.com/photos/mendhak/54199421724/)، [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)
- الشتاء: Saint-Cergue، [rocketheo](https://www.flickr.com/photos/rocketheo/46095432694/)، [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)

الخطان IBM Plex Sans Arabic وMarkazi Text مرخصان برخصة SIL Open Font License.
