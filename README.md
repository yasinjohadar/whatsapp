# WhatsApp Web Service

خدمة Node.js لإدارة WhatsApp Web والتكامل مع Laravel.

## المتطلبات

- Node.js 16+ 
- npm أو yarn

## التثبيت

```bash
cd whatsapp-web-service
npm install
```

## الإعداد

1. انسخ ملف `.env.example` إلى `.env`:
```bash
cp .env.example .env
```

2. عدّل ملف `.env` وأضف:
```env
PORT=3000
NODE_ENV=development
API_TOKEN=your-secret-api-token-here
SESSION_STORAGE_PATH=./sessions
```

3. **API Token (توكن الواتساب ويب):** لا يوجد توكن من ميتا. التوكن سلسلة سرية يختارها المستخدم (أو تُولَّد عشوائياً) وتُكتب في مكانين حتى تتطابقا:
   - هنا في `.env` → `API_TOKEN=نفس_القيمة`
   - في Laravel → إعدادات WhatsApp → حقل "API Token" أو "توكن الواتساب ويب" (`whatsapp_web_api_token`).
   - في الإنتاج استخدم توكناً قوياً (مثلاً 32 حرفاً عشوائياً).

4. **الرد التلقائي (Auto-Reply):** لإرسال الرسائل الواردة إلى Laravel حتى يعمل الرد التلقائي، أضف في `.env`:
   ```env
   LARAVEL_WEBHOOK_URL=http://127.0.0.1:8000/api/webhooks/whatsapp
   ```
   (غيّر العنوان ليتوافق مع عنوان تطبيق Laravel.) في Laravel يجب تشغيل `php artisan queue:work` وتفعيل الرد التلقائي من الواجهة.

## التشغيل

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

### Using PM2 (Recommended for Production)
```bash
npm install -g pm2
pm2 start server.js --name whatsapp-web-service
pm2 save
pm2 startup
```

## API Endpoints

جميع endpoints تتطلب `Authorization: Bearer YOUR_API_TOKEN` في header (ما لم يكن API_TOKEN غير محدد).

### POST /api/whatsapp/connect
بدء عملية الربط وإنشاء جلسة جديدة

**Request:**
```json
{
  "session_id": "session_xxx"
}
```

**Response:**
```json
{
  "success": true,
  "qr_code": "data:image/png;base64,...",
  "status": "connecting"
}
```

### GET /api/whatsapp/qr/:sessionId
الحصول على QR Code للجلسة

**Response:**
```json
{
  "success": true,
  "qr_code": "data:image/png;base64,...",
  "status": "connecting"
}
```

### GET /api/whatsapp/status/:sessionId
الحصول على حالة الاتصال

**Response:**
```json
{
  "success": true,
  "connected": true,
  "phone_number": "+1234567890",
  "name": "User Name",
  "status": "connected"
}
```

### GET /api/whatsapp/status
الحصول على الحالة العامة (لاختبار الاتصال)

**Response:**
```json
{
  "success": true,
  "connected": true,
  "message": "Service is running and connected"
}
```

### POST /api/whatsapp/send
إرسال رسالة

**Request:**
```json
{
  "to": "+1234567890",
  "message": "Hello",
  "type": "text",
  "session_id": "session_xxx"
}
```

**Response:**
```json
{
  "success": true,
  "message_id": "xxx",
  "to": "+1234567890"
}
```

### POST /api/whatsapp/disconnect/:sessionId
قطع الاتصال

**Response:**
```json
{
  "success": true
}
```

## ملخص مرجعي (إعداد الواتساب ويب والرد التلقائي)

| المطلوب | الموقع |
|--------|--------|
| إنشاء توكن (سلسلة سرية) | يختاره المستخدم أو يُولَّد عشوائياً |
| وضع التوكن في Node | ملف `.env` → `API_TOKEN=...` |
| وضع التوكن في Laravel | إعدادات WhatsApp → حقل API Token / `whatsapp_web_api_token` |
| عنوان خدمة Node في Laravel | إعدادات WhatsApp → `whatsapp_web_service_url` (مثلاً `http://localhost:3000`) |
| تشغيل الرد التلقائي | تفعيل من واجهة Laravel + تشغيل `php artisan queue:work` |
| استقبال الرسائل في Laravel | تعيين `LARAVEL_WEBHOOK_URL` في `.env` (مثلاً `http://127.0.0.1:8000/api/webhooks/whatsapp`) |

## ملاحظات

- الجلسات تُحفظ تلقائياً في مجلد `sessions/`
- يمكن تشغيل عدة جلسات في نفس الوقت
- يجب تثبيت Chromium تلقائياً عند أول استخدام (يتم تثبيته تلقائياً بواسطة puppeteer)
- التحقق من الجلسة يتم تلقائياً قبل كل إرسال (الاتصال ووجود `client.info`). عند استمرار أخطاء العميل (مثل `markedUnread` أو أخطاء واتساب ويب)، يُوصى بإعادة الربط (مسح QR من جديد).
- الإصدار المستخدم من مكتبة واتساب: **whatsapp-web.js** من الفرع الرئيسي (راجع `package.json`: `github:pedroslopez/whatsapp-web.js#main`) لتفادي خطأ `markedUnread` (Issue #5736). إن استمرت المشاكل، يمكن تقييم استخدام **Baileys** كبديل (مكتبة أخرى لواتساب).

## Troubleshooting

### مشكلة في تثبيت Chromium
إذا واجهت مشكلة في تثبيت Chromium، يمكنك تثبيته يدوياً:
```bash
npm install puppeteer
```

### مشكلة في الاتصال
- تأكد من أن المنفذ 3000 متاح
- تأكد من أن API_TOKEN متطابق في Laravel و Node.js service
- راجع logs في console

