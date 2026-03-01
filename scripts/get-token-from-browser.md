# كيفية الحصول على Access Token من المتصفح

## الطريقة 1: من Browser Console (الأسهل)

1. افتح موقعك في المتصفح
2. سجّل الدخول
3. افتح DevTools (F12 أو Cmd+Option+I)
4. اذهب إلى Console
5. الصق هذا الكود:

```javascript
// إذا كنت تستخدم Supabase client مباشرة
const { data: { session } } = await supabase.auth.getSession();
console.log('Access Token:', session?.access_token);
console.log('User ID:', session?.user?.id);

// أو إذا كان متاحاً في window
if (window.supabase) {
  const { data: { session } } = await window.supabase.auth.getSession();
  console.log('Access Token:', session?.access_token);
}
```

6. انسخ الـ token من Console

## الطريقة 2: من Local Storage

1. افتح DevTools (F12)
2. اذهب إلى **Application** (Chrome) أو **Storage** (Firefox)
3. في القائمة الجانبية، اختر **Local Storage**
4. اختر domain موقعك
5. ابحث عن key يبدأ بـ `sb-` (مثل `sb-xxx-auth-token`)
6. انسخ قيمة `access_token` من الـ JSON

## الطريقة 3: من Network Tab

1. افتح DevTools (F12)
2. اذهب إلى **Network** tab
3. سجّل الدخول أو قم بأي action في الموقع
4. ابحث عن request إلى Supabase (مثل `/rest/v1/clients`)
5. افتح Request Headers
6. ابحث عن `Authorization: Bearer ...`
7. انسخ الـ token بعد `Bearer `

## استخدام الـ Token في الاختبارات

```bash
# Set environment variables
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN="eyJhbGciOiJFUzI1NiIsImtpZCI6IjM1YzdlNmYzLTUzNTAtNDJhYy04OTU4LTRmZjZhMjU4NmUzZiIsInR5cCI6IkpXVCJ9..."

# Run test
./scripts/test-with-real-token.sh
```

## ملاحظات أمنية

⚠️ **مهم جداً:**
- لا تشارك الـ token مع أي شخص
- الـ token له صلاحية محدودة (عادة ساعة واحدة)
- بعد انتهاء الصلاحية، ستحتاج لـ token جديد
- لا تضع الـ token في code أو commit it إلى Git

✅ **آمن:**
- استخدام الـ token للاختبارات المحلية
- الـ token محمي بـ RLS (لا يمكنه الوصول لبيانات الآخرين)

---

**آخر تحديث**: 2026-01-25
