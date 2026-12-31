# دليل مشروع مُعلّمي

## ملخص

مُعلّمي موقع سحابي لإدارة الصفوف والطلاب والتقييمات والحضور والملاحظات. لكل معلم حساب ومساحة بيانات مستقلة في Supabase. الموقع واجهة ثابتة تُنشر من `static/` ولا يتطلب خادماً للتطبيق ضمن المشروع.

## مسار البيانات

1. `static/account.html` و`static/account.js` يعرضان تسجيل الدخول وإنشاء الحساب واستعادة كلمة المرور عبر Supabase Auth.
2. `static/cloud-storage.js` يتحقق من الجلسة ويجددها عند الحاجة.
3. بعد تسجيل الدخول، `static/app.js` يقرأ مساحة المستخدم من `teacher_workspaces`.
4. تحفظ تغييرات الطلاب والصفوف عبر RPC `save_teacher_workspace` مع رقم إصدار يمنع الكتابة فوق تعديل أحدث.
5. سياسات RLS تربط كل صف في `teacher_workspaces` بهوية `auth.uid()`.

## الملفات

- `static/index.html`: هيكل واجهة المعلم.
- `static/app.js`: تنقل الصفحات، إدارة النماذج، حساب الدرجات، وعرض بيانات مساحة الحساب.
- `static/styles.css`: تصميم الواجهة.
- `static/account.html` و`static/account.js`: واجهة الحساب.
- `static/cloud-storage.js`: الاتصال بالمخزن السحابي.
- `static/supabase-config.js`: عنوان Supabase ومفتاح الواجهة العام.
- `static/admin.html`, `static/admin.js`, `static/admin.css`: لوحة الإدارة.
- `supabase/migrations/`: مخطط مساحة المعلم وسياسات الوصول.
- `supabase/functions/admin-users/`: وظيفة إدارة حسابات Auth.

## حدود الأمان

مفتاح publishable مخصص للنشر في المتصفح ولا يمنح وحده وصولاً إلى بيانات المستخدمين. حماية السجلات تعتمد على سياسات RLS وعلى التحقق من الجلسة. مفتاح secret/service-role لا يوضع في أي ملف من ملفات الموقع. خدمة إدارة الحسابات تستخدم أسرار الخادم فقط.

## النشر

انشر محتويات `static/` كموقع ثابت. أضف عنوان الموقع المنشور إلى Site URL وRedirect URLs في Supabase Auth. راجع `ACCOUNT_SETUP.md` و`CLOUD_MIGRATION.md` قبل فتح التسجيل العام.
