# Troubleshooting Guide

## خطأ markedUnread (يناير 2026 - Issue #5736)

إذا ظهر الخطأ: `TypeError: Cannot read properties of undefined (reading 'markedUnread')`، فالإصلاح موجود في الفرع الرئيسي (main) من whatsapp-web.js ولم يُنشر في npm بعد.

**الحل المطبق في هذا المشروع:** تم تكوين `package.json` للتثبيت من الفرع الرئيسي:
```json
"whatsapp-web.js": "github:pedroslopez/whatsapp-web.js#main"
```
بعد `npm install`، أضف في `.env` (اختياري لكن موصى به):
```env
WEB_VERSION=2.3000.1031980585
WEB_VERSION_CACHE_TYPE=none
```
ثم أعد تشغيل الخدمة وأعد ربط واتساب ويب (مسح QR من جديد).

**مرجع:** [GitHub Issue #5736](https://github.com/pedroslopez/whatsapp-web.js/issues/5736)

---

## Browser Initialization Error

إذا واجهت خطأ "Browser initialization error" أو "Protocol error (Target.setDiscoverTargets): Target closed"، جرب الحلول التالية:

### 1. تثبيت Chromium يدوياً

```bash
cd whatsapp-web-service
npm install puppeteer
npx puppeteer browsers install chrome
```

### 2. استخدام Chrome المثبت على النظام

إذا كان Chrome مثبتاً على النظام، يمكنك استخدامه بدلاً من Chromium المدمج:

في `whatsapp-client.js`، غيّر:
```javascript
puppeteer: {
    headless: true,
    // ...
}
```

إلى:
```javascript
puppeteer: {
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', // Windows
    // أو
    // executablePath: '/usr/bin/google-chrome', // Linux
    // executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', // macOS
    // ...
}
```

### 3. استخدام headless: false للاختبار

في `whatsapp-client.js`، غيّر:
```javascript
headless: true,
```

إلى:
```javascript
headless: false,
```

هذا سيفتح نافذة متصفح مرئية ويساعد في تشخيص المشكلة.

### 4. تنظيف الجلسات

احذف مجلد `sessions` وأعد المحاولة:
```bash
cd whatsapp-web-service
rm -rf sessions  # Linux/Mac
# أو
rmdir /s sessions  # Windows
```

### 5. زيادة الذاكرة المتاحة

إذا كان النظام محدود الذاكرة، أضف:
```javascript
args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--max-old-space-size=4096', // زيادة الذاكرة
    // ...
]
```

### 6. تحديث Dependencies

```bash
cd whatsapp-web-service
npm update whatsapp-web.js puppeteer
```

### 7. استخدام إصدار محدد من whatsapp-web.js

في `package.json`:
```json
{
  "dependencies": {
    "whatsapp-web.js": "^1.34.0"
  }
}
```

ثم:
```bash
npm install
```

### 8. التحقق من Logs

راقب console output في terminal حيث يعمل Node.js service لرؤية الأخطاء التفصيلية.

### 9. إعادة تشغيل الخدمة

بعد أي تغييرات، أعد تشغيل الخدمة:
```bash
# أوقف الخدمة (Ctrl+C)
# ثم أعد التشغيل
npm start
```

## مشاكل أخرى

### Service لا يستجيب
- تأكد من أن المنفذ 3000 متاح
- تحقق من firewall settings
- تأكد من أن الخدمة تعمل: `curl http://localhost:3000/health`

### QR Code لا يظهر
- تحقق من console logs
- تأكد من أن الجلسة لم تنتهِ
- جرب إنشاء جلسة جديدة

### رسائل لا تُرسل
- تأكد من أن الجلسة متصلة (status: connected)
- تحقق من تنسيق رقم الهاتف (يجب أن يكون بالصيغة الدولية)
- راجع logs في console

### أخطاء عميل واتساب ويب (markedUnread / static.whatsapp.net)
إذا ظهرت أخطاء مثل `markedUnread` أو `undefined (reading)` أو أخطاء من `static.whatsapp.net`، فهي عادة من واجهة واتساب ويب أو المكتبة. الخدمة تسجّل التفاصيل الكاملة في console وتُرجع للمستخدم رسالة موحدة. الحلول:
1. حدّث المكتبات: `npm update whatsapp-web.js` ثم أعد تشغيل الخدمة.
2. أعد ربط واتساب: قطع الجلسة ثم مسح QR من جديد (واتساب يغيّر واجهته أحياناً وتصبح الجلسة القديمة غير متوافقة).
3. إن استمرت المشاكل، يمكن تقييم استخدام **Baileys** كبديل لـ whatsapp-web.js (مكتبة أخرى لواتساب؛ راجع التوثيق الخاص بها).