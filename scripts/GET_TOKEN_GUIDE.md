# كيفية الحصول على Access Token الكامل

## المشكلة الحالية

الخطأ: `Expected 3 parts in JWT; got 1`

هذا يعني أن الـ token غير مكتمل. JWT token يجب أن يحتوي على **3 أجزاء** مفصولة بنقاط:

```
header.payload.signature
```

## الحل: الحصول على Token كامل

### الطريقة 1: من Browser Console (الأسهل)

1. **افتح موقعك في المتصفح**
2. **سجّل الدخول**
3. **افتح DevTools** (F12 أو Cmd+Option+I)
4. **اذهب إلى Console**
5. **الصق هذا الكود:**

```javascript
// إذا كان supabase متاحاً
const { data: { session } } = await supabase.auth.getSession();
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('Access Token:');
console.log(session?.access_token);
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('Token length:', session?.access_token?.length, 'characters');
console.log('Token parts:', session?.access_token?.split('.').length, '(should be 3)');
```

6. **انسخ الـ token الكامل** (يجب أن يكون 200+ حرف)

### الطريقة 2: من Local Storage

1. **افتح DevTools** (F12)
2. **Application** → **Local Storage** → اختر domain موقعك
3. **ابحث عن key** يبدأ بـ `sb-` (مثل `sb-xxx-auth-token`)
4. **افتح القيمة** (JSON object)
5. **انسخ `access_token`** (يجب أن يكون طويل جداً)

### الطريقة 3: من Network Tab

1. **افتح DevTools** (F12) → **Network**
2. **قم بأي action** في الموقع (مثل فتح صفحة)
3. **ابحث عن request** إلى Supabase (مثل `/rest/v1/clients`)
4. **افتح Request** → **Headers**
5. **ابحث عن `Authorization: Bearer ...`**
6. **انسخ الـ token** بعد `Bearer `

## التحقق من Token

بعد الحصول على Token، تحقق منه:

```bash
# في Terminal
export USER_TOKEN='YOUR_TOKEN_HERE'

# تحقق من الطول (يجب أن يكون 200+)
echo ${#USER_TOKEN}

# تحقق من الأجزاء (يجب أن يكون 3)
echo $USER_TOKEN | tr '.' '\n' | wc -l
```

## استخدام Token في الاختبارات

```bash
# Set environment variables
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN='YOUR_FULL_TOKEN_HERE'  # استخدم single quotes

# Run test
./scripts/test-with-real-token.sh
```

## مثال على Token صحيح

Token صحيح يبدو هكذا:

```
eyJhbGciOiJFUzI1NiIsImtpZCI6IjM1YzdlNmYzLTUzNTAtNDJhYy04OTU4LTRmZjZhMjU4NmUzZiIsInR5cCI6IkpXVCJ9.eyJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzM3ODk2MDAwLCJpYXQiOjE3Mzc4OTI0MDAsImlzcyI6Imh0dHBzOi8veW91ci1wcm9qZWN0LnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiIxMjM0NTY3OC05MGFiLWNkZWYtMTIzNC01Njc4OTBhYmNkZWYifQ.SIGNATURE_PART_HERE
```

**ملاحظة:** Token أعلاه هو مثال فقط. الـ token الحقيقي أطول بكثير (عادة 400+ حرف).

## Troubleshooting

### ❌ Error: "Expected 3 parts in JWT; got 1"
**الحل:** Token غير مكتمل. احصل على Token كامل من المتصفح.

### ❌ Error: "Token expired"
**الحل:** Token انتهت صلاحيته. احصل على token جديد من المتصفح.

### ❌ Error: "Invalid token"
**الحل:** 
- تأكد من نسخ Token كامل (بدون spaces في البداية/النهاية)
- استخدم single quotes: `export USER_TOKEN='...'`

---

**آخر تحديث**: 2026-01-25
