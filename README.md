# Moaz Osman | منصة تعليمية

HTML + CSS + JavaScript عادي (بدون أدوات بناء) مع Supabase للمصادقة وقاعدة البيانات والتخزين. جاهز للنشر على GitHub Pages.

## الهيكل
`index.html` `style.css` `script.js` · `admin/` (لوحة الإدارة) · `config/supabase-config.js` · `database/schema.sql` · `data/site-data.js` (بيانات النسخة المنشورة) · `assets/images/owner.jpg` (صورتك)

## 1) إعداد Supabase (مرة واحدة)
1. افتح **SQL Editor** والصق محتوى `database/schema.sql` كاملاً ثم **Run**. (يمكن إعادة تشغيله بأمان في أي وقت، ولا يحذف بياناتك.)
2. **Authentication ← Sign In / Providers ← Email:** عطّل **Confirm email** ليدخل المستخدم مباشرة بعد التسجيل.
3. **Authentication ← URL Configuration:** ضع رابط موقعك (مثل `https://USERNAME.github.io/REPO/`) في Site URL وRedirect URLs.
4. الرابط والمفتاح العام موجودان في `config/supabase-config.js`. ممنوع وضع service_role أو secret key.

## 2) منح حسابك صلاحية الأدمن
أنشئ حسابك من الموقع، ثم في SQL Editor:
```sql
update public.profiles set role = 'admin' where email = 'your@email.com';
```
كلمة سر الأدمن = كلمة مرور حسابك هذا. الدور محفوظ في قاعدة البيانات ومحمي بـ trigger وRLS.

## 3) طرق الدخول للأدمن
1. ضغط مطوّل 11 ثانية على صورتك. 2. ٧ نقرات سريعة على الصورة. 3. اختصار `Alt+Shift+A`. 4. افتح الرابط `الموقع/#admin`. 5. افتح `admin/admin.html` مباشرة (فيها نموذج دخول خاص). كلها تتطلب بريد وكلمة مرور حساب أدمن حقيقي.

## 4) التشغيل محلياً
`python3 -m http.server 8000` ثم `http://localhost:8000` (لا تفتح الملف بدبل كليك).

## 5) التصدير والنشر على GitHub
لوحة الإدارة ← **إدارة وتصدير النسخة** ← اختر:
- **تصدير المشروع ZIP:** موقع كامل مع لوحة الإدارة (موصى به). فك الضغط وارفع المحتوى على مستودع GitHub، ثم Settings ← Pages ← Deploy from branch.
- **تصدير index.html واحد:** الموقع كله في ملف واحد (الصور بداخله). لو أردت لوحة الإدارة أونلاين ارفع معه مجلدي `admin` و`config`.

النسخة المنشورة مربوطة بنفس Supabase (القيم في الإعدادات ← ربط Supabase، معبّأة تلقائياً وقابلة للتعديل)، وتعرض البيانات لحظة التصدير فقط، فلا تتغير إلا إذا صدّرت نسخة جديدة وأعدت رفعها.

## 6) الإعجابات والتعليقات (v2)
شغّل `database/schema.sql` المحدّث مرة أخرى في SQL Editor (آمن ولا يحذف بياناتك). يضيف جداول الإعجابات والتعليقات والتحديث اللحظي (Realtime). بدون هذه الخطوة تظهر رسالة تطلب تشغيله عند الضغط على إعجاب/تعليق.
