# Quick Start Guide - Security Tests

## المشكلة: Terminal عالق في dquote>

إذا رأيت `dquote>` في Terminal:

1. **اضغط `Ctrl+C`** للخروج
2. ابدأ من جديد

## الطريقة الصحيحة لتعيين Token

### الطريقة 1: استخدام Single Quotes (الأسهل)

```bash
export USER_TOKEN='eyJhbGciOiJFUzI1NiIsImtpZCI6IjM1YzdlNmYzLTUzNTAtNDJhYy04OTU4LTRmZjZhMjU4NmUzZiIsInR5cCI6IkpXVCJ9.YOUR_FULL_TOKEN_HERE'
```

### الطريقة 2: استخدام Double Quotes (مع escape)

```bash
export USER_TOKEN="eyJhbGciOiJFUzI1NiIsImtpZCI6IjM1YzdlNmYzLTUzNTAtNDJhYy04OTU4LTRmZjZhMjU4NmUzZiIsInR5cCI6IkpXVCJ9.YOUR_FULL_TOKEN_HERE"
```

### الطريقة 3: بدون Quotes (إذا Token لا يحتوي على spaces)

```bash
export USER_TOKEN=eyJhbGciOiJFUzI1NiIsImtpZCI6IjM1YzdlNmYzLTUzNTAtNDJhYy04OTU4LTRmZjZhMjU4NmUzZiIsInR5cCI6IkpXVCJ9.YOUR_FULL_TOKEN_HERE
```

## Setup كامل للاختبارات

### الخطوة 1: احصل على Token من المتصفح

في Browser Console (بعد تسجيل الدخول):

```javascript
const { data: { session } } = await supabase.auth.getSession();
console.log('Copy this:', session?.access_token);
```

### الخطوة 2: Set Environment Variables

```bash
# من .env file (إذا موجود)
source .env

# أو يدوياً
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN="YOUR_FULL_TOKEN_FROM_BROWSER"
```

### الخطوة 3: شغّل الاختبارات

```bash
# اختبار مع token حقيقي
./scripts/test-with-real-token.sh

# اختبار بدون token (black box)
./scripts/test-blackbox-security.sh

# اختبار Node.js
node scripts/test-external-security.js
```

## ملاحظات مهمة

⚠️ **Token يجب أن يكون كامل:**
- JWT token يحتوي على 3 أجزاء مفصولة بنقاط: `header.payload.signature`
- عادة يكون 200+ حرف
- الـ token الذي أرسلته يبدو غير مكتمل (فقط header)

✅ **للتحقق من Token:**
```bash
echo $USER_TOKEN | wc -c
# يجب أن يكون 200+ حرف
```

## Troubleshooting

### مشكلة: Token غير صحيح
```bash
# تحقق من Token
echo ${USER_TOKEN:0:50}...
# يجب أن يبدأ بـ eyJ

# تحقق من الطول
echo ${#USER_TOKEN}
# يجب أن يكون 200+
```

### مشكلة: Environment variables لا تعمل
```bash
# تحقق من القيم
echo $SUPABASE_URL
echo $SUPABASE_ANON_KEY
echo ${USER_TOKEN:0:20}...
```

### مشكلة: Script لا يعمل
```bash
# تأكد من الصلاحيات
chmod +x scripts/*.sh

# شغّل مباشرة
bash scripts/test-with-real-token.sh
```

---

**آخر تحديث**: 2026-01-25
