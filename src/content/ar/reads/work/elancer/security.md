---
# The Elancer security case study in Arabic (Ahmed, 2026-12-08): the words of
# src/content/reads/work/elancer/security.md in casual Palestinian Arabic, the technical names kept in English. Same
# sections, same claims, same links. A draft until Ahmed approves it.
title: إيلانسر، من جهة المهاجم
kicker: دراسة حالة · أمان
lede: منصة العمل الحر بتنقل مصاري ورسائل خاصة وملفات بين ناس غُرب عن بعض. هون ست طرق ممكن حدا يحاول يستغل فيها إيلانسر، وشو اللي بوقّف كل وحدة فيهم بالكود، والتستات اللي بتثبت هالحكي.
description: دراسة حالة أمنية لإيلانسر، منصة عمل حر بـ Laravel و React بناها أحمد حمدان، خريج أمن سيبراني. ست هجمات وشو اللي بوقّف كل وحدة، مع روابط للكود وللتستات.
facts:
  - { label: المشروع, value: 'إيلانسر، منصة عمل حر بالعربي والإنجليزي' }
  - { label: التقنيات }
  - { label: التستات, value: '69 ملف feature test' }
  - { label: الكود }
checked: راجعته على كود إيلانسر بتاريخ 7 كانون الأول 2026.
---

## تزوير دفعة

**الهجوم.** العقد بيبلّش لما العميل يدفع. ممكن حدا يبعت رسالة «الدفع تم» مزوّرة للـ webhook تبع الدفع، أو يرجع يبعت رسالة حقيقية بعدين، عشان يبلّش شغل ما حدا دفع حقه.

**شو اللي بوقّفه.**

- كل رسالة من Stripe معها توقيع: HMAC-SHA256 لوقتها ومحتواها، معمول بسرّ ما بيعرفه غير Stripe والسيرفر. السيرفر بيقارن التواقيع بوقت ثابت (constant time)، وبيرفض أي رسالة عمرها أكتر من خمس دقايق، فالرسالة اللي حدا مسكها ما بيقدر يعيدها بعدين.
- وحتى الرسالة الموقّعة صح بتحكي بس أي checkout لازم نشوف. بعدها السيرفر بيسأل Stripe عن حالة هالـ checkout، فالرسالة نفسها عمرها ما بتموّل عقد.
- نفس الرسالة إذا انبعتت مرتين، العقد بيتموّل مرة وحدة. والـ refund بيسمّي الدفعة اللي السيرفر اتأكد منها، ومعه idempotency key، فالطلب اللي بينعاد ما بيرجّع المصاري مرتين.
- بيقبل بس مفاتيح التجربة (`sk_test_`). المفتاح الحقيقي بيطفّي الدفع بدل ما يسحب مصاري من حدا.

**بالكود.** [PaymentWebhookController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/PaymentWebhookController.php)، [StripeGateway.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Payments/StripeGateway.php). التست بيبعت رسالة من غير توقيع، ورسالة قديمة، ورسالة مزوّرة، وبيتأكد إنه كل وحدة فيهم بتنرفض، وبعدين بيتأكد إنه رسالة حقيقية ما بتموّل إشي طول ما Stripe لسا بيحكي إنها مش مدفوعة: [ContractCancellationTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ContractCancellationTest.php).

## السيطرة على حساب

**الهجوم.** حدا بياخد كم دقيقة على متصفح صاحب الحساب داخل فيه. لحد 25 تشرين التاني 2026، صفحة الإعدادات بإيلانسر كانت تغيّر إيميل الحساب فورًا. كان بيقدر يحط إيميله هو، يطلب إعادة تعيين كلمة السر عليه، ويقفل الحساب على صاحبه. وكمان إعادة تعيين كلمة السر كانت تخلّي كل المتصفحات التانية داخلة عالحساب. هاد كان أصعب bug صلّحته بإيلانسر.

**شو اللي بوقّفه هلأ.**

- تغيير الإيميل بيطلب كلمة السر مرة تانية، وبعدين بيبعت عالإيميل الجديد رابط بيضل شغال ساعة وحدة. بنخزّن بس hash للتوكن تبع الرابط، والإيميل القديم بيضل شغال لحد ما الجديد يتأكد.
- إعادة تعيين كلمة السر بتعطي الحساب recovery generation جديدة. كل طلب من حدا داخل عالحساب بيفحصها، فكل جلسة بمتصفح تاني وكل دخول «تذكّرني» بيخلص.

**بالكود.** [ProfileController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/Settings/ProfileController.php)، [CheckRecoverySession.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Middleware/CheckRecoverySession.php)، [ResetUserPassword.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/Fortify/ResetUserPassword.php). التستات: [ProfileUpdateTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/Settings/ProfileUpdateTest.php)، [PasswordResetTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/Auth/PasswordResetTest.php).

## استغلال صلاحيات الأدمن

**الهجوم.** كلمة سر أدمن بتتسرّب، أو جلسته بتضل مفتوحة على كمبيوتر مشترك.

**شو اللي بوقّفه.**

- صفحات الأدمن بدها two-factor authentication متثبّت بنفس الجلسة. والإثبات مربوط ببصمة لسرّ الـ two-factor تبع الحساب، فلو حدا طفّى الـ two-factor أو رجع ضبطه من جديد، الإثبات بيلغى بكل الجلسات الأقدم.
- إيقاف عضو، وإخفاء محتوى، وتغيير مين أدمن، كلهم بدهم سبب مكتوب، وكل واحد فيهم بيترك سجل audit. والمحادثة اللي عليها بلاغ بتنعرض للأدمن لحالها، ولا إشي تاني من صندوق أي طرف، وكل مرة بتنفتح بتنسجّل.

**بالكود.** [EnsureCategoryAdministrator.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Middleware/EnsureCategoryAdministrator.php)، [AdminReportController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/AdminReportController.php)، [Reports.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/Reports/Reports.php).

## توكنات ووكلاء ذكاء اصطناعي بيتعدّوا حدودهم

**الهجوم.** توكن معمول لسكربت صغير، أو وكيل ذكاء اصطناعي موصول بحساب، بيعمل أكتر من اللي انعمل عشانه، أو بيغرّق الـ API.

**شو اللي بوقّفه.**

- كل route بالـ API بيسمّي الصلاحية الوحيدة اللي بيحتاجها: `projects:read` أو `proposals:read` أو `proposals:write`. التوكن المعمول لقراية المشاريع ما بيقدر يقرّب عالعروض.
- الكتابة محدودة بـ 20 بالدقيقة والقراية بـ 60، محسوبة لكل توكن، فبرنامج واحد ما بيقدر يخلّص حصة غيره. والحفظ اللي بيجي بنسخة قديمة بينرفض بـ `409` ومعه العرض الحالي، فالنسخة القديمة عمرها ما بتكتب فوق الأجدد.
- سرّ التوكن بينعرض مرة وحدة بس. وحسابات الديمو ما بتقدر تعمل توكنات.
- وكلاء الذكاء الاصطناعي بيتصلوا بـ OAuth 2.1 و PKCE. الـ access tokens بتعيش ساعة والـ refresh tokens تلاتين يوم، وقبل ما العضو يوافق، صفحة الموافقة بتسمّي التطبيق والعنوان اللي رح يرجع عليه.

**بالكود.** [routes/api.php](https://github.com/ahmedMhamdan/Elancer/blob/main/routes/api.php)، [AppServiceProvider.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Providers/AppServiceProvider.php)، [ProposalController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/Api/V1/ProposalController.php). التستات: [ApiV1Test.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ApiV1Test.php)، [ApiTokensTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ApiTokensTest.php)، [McpConnectTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/McpConnectTest.php).

## ملفات بتهاجم المتصفح

**الهجوم.** حدا بيرفع ملف HTML أو SVG جوّاه سكربت كمرفق، وبيخلّي عضو تاني يفتحه، فالسكربت بيشتغل كأنه إيلانسر. أو صورة بروفايل فيها المكان اللي انصوّرت فيه.

**شو اللي بوقّفه.**

- الملفات بتتخزّن بشكل خاص، والتطبيق ما بيعطيها إلا بعد ما يتأكد مين اللي طالبها، ودايمًا كتحميل (`application/octet-stream`، `nosniff`، `private, no-store`)، وعمرها ما بتنعرض كصفحة.
- صور البروفايل والبورتفوليو بيرجع ينعملها encode كـ JPEG عالسيرفر، وهاد بيشيل الـ metadata تبعتها، وبتنفحص بخدمة moderation للصور قبل ما تتخزّن. الرفض أو الـ timeout أو أي غلط بيخلّي الصورة القديمة.
- الرفع محدود بـ 25 MB لكل حساب و 750 MB للموقع كله.

**بالكود.** [ConversationController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/ConversationController.php)، [ProjectAttachmentController.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Http/Controllers/ProjectAttachmentController.php)، [PrepareProfilePhoto.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Actions/PrepareProfilePhoto.php). التستات: [MessageFilesTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/MessageFilesTest.php)، [ProfilePhotoUpdateTest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/tests/Feature/ProfilePhotoUpdateTest.php).

## تسريبات من الأطراف

**الهجوم.** ولا إشي بيخرب، بس أشياء خاصة بتتسرّب من الأماكن اللي ما حدا بيطلّع عليها: الإيميلات، اللوجز، والـ image تبع السيرفر.

**شو اللي بوقّفه.**

- الإيميل عن الرسائل الجديدة بيحكي قديش في رسائل مستنية، عمره ما بيحكي شو فيها.
- الـ access logs تبع السيرفر ما بتسجّل الـ paths ولا الـ query strings ولا الـ referrers، فالرابط اللي فيه توكن عمره ما بيوصل للّوج.
- مفاتيح التوقيع تبع OAuth برّا الـ Docker image، وبتنعطى للموقع وقت ما يشتغل.
- تغييرات الداتابيس بتشتغل بـ role خاص فيها، غير اللي بيستخدمه الموقع وهو شغال، والموقع بيتأكد من شهادة سيرفر الداتابيس قبل ما يتصل (`verify-full`).

**بالكود.** [SendMessageDigest.php](https://github.com/ahmedMhamdan/Elancer/blob/main/app/Jobs/SendMessageDigest.php)، [docker/apache.conf](https://github.com/ahmedMhamdan/Elancer/blob/main/docker/apache.conf)، [.dockerignore](https://github.com/ahmedMhamdan/Elancer/blob/main/.dockerignore)، [config/database.php](https://github.com/ahmedMhamdan/Elancer/blob/main/config/database.php).
