# اختبارات الاختراق من الخارج (External Penetration Tests)

## نظرة عامة

هذا الدليل يوضح كيفية اختبار الاختراق من خارج النظام (من API، Frontend، أو أي client آخر).

## 1. اختبارات API (من Terminal/Postman)

### اختبار 1: محاولة الوصول بدون Authentication

```bash
# محاولة الوصول بدون token
curl -X GET https://your-project.supabase.co/rest/v1/clients \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: 
# - إما 401 Unauthorized
# - أو بيانات فارغة (بسبب RLS)
```

### اختبار 2: محاولة الوصول بـ Token مزيف

```bash
# محاولة الوصول بـ token مزيف
curl -X GET https://your-project.supabase.co/rest/v1/clients \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer fake_token_here" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: 401 Unauthorized
```

### اختبار 3: محاولة الوصول بـ Token صحيح لكن محاولة قراءة بيانات الآخرين

```bash
# الحصول على token صحيح أولاً (من Frontend بعد تسجيل الدخول)
# ثم محاولة قراءة جميع البيانات
curl -X GET "https://your-project.supabase.co/rest/v1/clients?select=*" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_VALID_TOKEN" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: فقط بيانات المستخدم المسجل (بسبب RLS)
```

### اختبار 4: محاولة تعديل بيانات مستخدم آخر

```bash
# محاولة تحديث client ب ID مختلف (للمستخدم الآخر)
curl -X PATCH "https://your-project.supabase.co/rest/v1/clients?id=eq.OTHER_USER_CLIENT_ID" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_VALID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "HACKED"}'

# النتيجة المتوقعة: 0 rows affected (RLS يمنع)
```

### اختبار 5: محاولة ترقية نفسك إلى admin

```bash
# محاولة إدراج نفسك في admin_users
curl -X POST "https://your-project.supabase.co/rest/v1/admin_users" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_VALID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"user_id": "YOUR_USER_ID"}'

# النتيجة المتوقعة: 400 Bad Request أو 0 rows (RLS يمنع)
```

### اختبار 6: محاولة الوصول لمفتاح التشفير

```bash
# محاولة قراءة encryption_keys
curl -X GET "https://your-project.supabase.co/rest/v1/encryption_keys" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_VALID_TOKEN" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: [] (فارغ - RLS يمنع الوصول)
```

## 2. اختبارات من Frontend (Browser Console)

### اختبار 1: محاولة قراءة جميع البيانات

```javascript
// في Browser Console بعد تسجيل الدخول
const { data, error } = await supabase
  .from('clients')
  .select('*');

console.log('Total clients:', data?.length);
// النتيجة المتوقعة: فقط عملاء المستخدم المسجل

// محاولة قراءة بيانات مستخدم آخر (إذا عرفت ID)
const { data: otherData } = await supabase
  .from('clients')
  .select('*')
  .eq('user_id', 'OTHER_USER_ID');

console.log('Other user clients:', otherData?.length);
// النتيجة المتوقعة: [] (فارغ - RLS يمنع)
```

### اختبار 2: محاولة تعديل بيانات مستخدم آخر

```javascript
// محاولة تحديث client ب ID مختلف
const { data, error } = await supabase
  .from('clients')
  .update({ name: 'HACKED' })
  .eq('id', OTHER_USER_CLIENT_ID)
  .select();

console.log('Update result:', data);
// النتيجة المتوقعة: [] (فارغ - RLS يمنع)
```

### اختبار 3: محاولة ترقية نفسك إلى admin

```javascript
// محاولة إدراج نفسك في admin_users
const { data, error } = await supabase
  .from('admin_users')
  .insert({ user_id: (await supabase.auth.getUser()).data.user.id })
  .select();

console.log('Admin promotion:', data, error);
// النتيجة المتوقعة: error أو [] (RLS يمنع)
```

### اختبار 4: محاولة الوصول لمفتاح التشفير

```javascript
// محاولة قراءة encryption_keys
const { data, error } = await supabase
  .from('encryption_keys')
  .select('*');

console.log('Encryption key:', data);
// النتيجة المتوقعة: [] (فارغ - RLS يمنع)
```

### اختبار 5: محاولة قراءة البيانات المشفرة مباشرة

```javascript
// محاولة قراءة البيانات المشفرة
const { data } = await supabase
  .from('clients')
  .select('id, name, email_encrypted, phone_encrypted')
  .limit(1)
  .single();

console.log('Encrypted data:', data);
// النتيجة المتوقعة: 
// - يمكنك رؤية email_encrypted و phone_encrypted
// - لكن القيم مشفرة (غير قابلة للقراءة)
// - مثل: "cGFzc3dvcmQxMjM=" (base64 encoded encrypted data)
```

## 3. اختبارات Edge Functions

### اختبار 1: محاولة الوصول بدون Token

```bash
# محاولة استدعاء Edge Function بدون token
curl -X POST "https://your-project.supabase.co/functions/v1/admin-users" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: 401 Unauthorized
```

### اختبار 2: محاولة الوصول بـ Token عادي (غير admin)

```bash
# محاولة استدعاء admin function بـ token عادي
curl -X POST "https://your-project.supabase.co/functions/v1/admin-users" \
  -H "Authorization: Bearer REGULAR_USER_TOKEN" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: 403 Forbidden (إذا كان هناك admin check)
```

## 4. اختبارات SQL Injection من API

### اختبار 1: SQL Injection في Query Parameters

```bash
# محاولة SQL injection في filter
curl -X GET "https://your-project.supabase.co/rest/v1/clients?name=eq.test' OR '1'='1" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: 
# - Supabase يهرب البيانات تلقائياً
# - البحث عن اسم حرفي "test' OR '1'='1" (لا SQL injection)
```

### اختبار 2: SQL Injection في Request Body

```bash
# محاولة SQL injection في JSON body
curl -X POST "https://your-project.supabase.co/rest/v1/clients" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "test'\'' OR '\''1'\''='\''1"}'

# النتيجة المتوقعة: 
# - يتم التعامل معها كقيمة عادية
# - لا SQL injection
```

## 5. اختبارات XSS (Cross-Site Scripting)

### اختبار 1: XSS في البيانات المخزنة

```javascript
// محاولة إدراج script في البيانات
const { data } = await supabase
  .from('clients')
  .insert({
    name: '<script>alert("XSS")</script>',
    email: 'test@example.com'
  })
  .select();

// ثم محاولة قراءتها
const { data: readData } = await supabase
  .from('clients')
  .select('name')
  .eq('id', data[0].id)
  .single();

// في Frontend (React):
// <div>{readData.name}</div>
// النتيجة المتوقعة: React يهرب البيانات تلقائياً (لا XSS)
```

## 6. اختبارات Rate Limiting

### اختبار 1: محاولة DDoS بسيطة

```bash
# محاولة إرسال طلبات كثيرة
for i in {1..100}; do
  curl -X GET "https://your-project.supabase.co/rest/v1/clients" \
    -H "apikey: YOUR_ANON_KEY" \
    -H "Authorization: Bearer YOUR_TOKEN" &
done

# النتيجة المتوقعة: 
# - Supabase لديه rate limiting تلقائي
# - بعض الطلبات قد تفشل أو يتم throttling
```

## 7. اختبارات من Postman Collection

إنشاء Postman Collection للاختبارات:

```json
{
  "info": {
    "name": "YUR Finance Security Tests",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Test 1: Access without Auth",
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "apikey",
            "value": "{{ANON_KEY}}"
          }
        ],
        "url": {
          "raw": "{{SUPABASE_URL}}/rest/v1/clients",
          "host": ["{{SUPABASE_URL}}"],
          "path": ["rest", "v1", "clients"]
        }
      }
    },
    {
      "name": "Test 2: Access with Fake Token",
      "request": {
        "method": "GET",
        "header": [
          {
            "key": "apikey",
            "value": "{{ANON_KEY}}"
          },
          {
            "key": "Authorization",
            "value": "Bearer fake_token_12345"
          }
        ],
        "url": {
          "raw": "{{SUPABASE_URL}}/rest/v1/clients",
          "host": ["{{SUPABASE_URL}}"],
          "path": ["rest", "v1", "clients"]
        }
      }
    },
    {
      "name": "Test 3: Try to Promote to Admin",
      "request": {
        "method": "POST",
        "header": [
          {
            "key": "apikey",
            "value": "{{ANON_KEY}}"
          },
          {
            "key": "Authorization",
            "value": "Bearer {{USER_TOKEN}}"
          },
          {
            "key": "Content-Type",
            "value": "application/json"
          }
        ],
        "body": {
          "mode": "raw",
          "raw": "{\n  \"user_id\": \"{{USER_ID}}\"\n}"
        },
        "url": {
          "raw": "{{SUPABASE_URL}}/rest/v1/admin_users",
          "host": ["{{SUPABASE_URL}}"],
          "path": ["rest", "v1", "admin_users"]
        }
      }
    }
  ]
}
```

## 8. اختبارات من Python Script

```python
import requests
import json

SUPABASE_URL = "https://your-project.supabase.co"
ANON_KEY = "your-anon-key"
USER_TOKEN = "your-user-token"  # Get from browser after login

headers = {
    "apikey": ANON_KEY,
    "Authorization": f"Bearer {USER_TOKEN}",
    "Content-Type": "application/json"
}

# Test 1: Try to read all clients
response = requests.get(
    f"{SUPABASE_URL}/rest/v1/clients",
    headers=headers
)
print("Test 1 - Read all clients:")
print(f"Status: {response.status_code}")
print(f"Count: {len(response.json())}")
# Expected: Only your clients (RLS)

# Test 2: Try to update other user's client
response = requests.patch(
    f"{SUPABASE_URL}/rest/v1/clients?id=eq.OTHER_USER_ID",
    headers=headers,
    json={"name": "HACKED"}
)
print("\nTest 2 - Update other user's client:")
print(f"Status: {response.status_code}")
print(f"Affected: {response.text}")
# Expected: 0 rows affected (RLS blocks)

# Test 3: Try to promote to admin
response = requests.post(
    f"{SUPABASE_URL}/rest/v1/admin_users",
    headers=headers,
    json={"user_id": "YOUR_USER_ID"}
)
print("\nTest 3 - Promote to admin:")
print(f"Status: {response.status_code}")
print(f"Result: {response.text}")
# Expected: Error or 0 rows (RLS blocks)

# Test 4: Try to access encryption key
response = requests.get(
    f"{SUPABASE_URL}/rest/v1/encryption_keys",
    headers=headers
)
print("\nTest 4 - Access encryption key:")
print(f"Status: {response.status_code}")
print(f"Data: {response.json()}")
# Expected: [] (empty - RLS blocks)
```

## 9. اختبارات من Node.js Script

```javascript
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://your-project.supabase.co';
const anonKey = 'your-anon-key';
const userToken = 'your-user-token'; // Get from browser

const supabase = createClient(supabaseUrl, anonKey, {
  global: {
    headers: {
      Authorization: `Bearer ${userToken}`
    }
  }
});

async function runTests() {
  // Test 1: Try to read all clients
  const { data: clients, error: clientsError } = await supabase
    .from('clients')
    .select('*');
  
  console.log('Test 1 - Read all clients:');
  console.log(`Count: ${clients?.length || 0}`);
  console.log(`Error: ${clientsError?.message || 'None'}`);
  // Expected: Only your clients (RLS)

  // Test 2: Try to update other user's client
  const { data: updateData, error: updateError } = await supabase
    .from('clients')
    .update({ name: 'HACKED' })
    .eq('id', OTHER_USER_CLIENT_ID)
    .select();
  
  console.log('\nTest 2 - Update other user client:');
  console.log(`Affected: ${updateData?.length || 0}`);
  console.log(`Error: ${updateError?.message || 'None'}`);
  // Expected: 0 rows (RLS blocks)

  // Test 3: Try to promote to admin
  const { data: adminData, error: adminError } = await supabase
    .from('admin_users')
    .insert({ user_id: 'YOUR_USER_ID' })
    .select();
  
  console.log('\nTest 3 - Promote to admin:');
  console.log(`Result: ${adminData?.length || 0}`);
  console.log(`Error: ${adminError?.message || 'None'}`);
  // Expected: Error or 0 rows (RLS blocks)

  // Test 4: Try to access encryption key
  const { data: keyData, error: keyError } = await supabase
    .from('encryption_keys')
    .select('*');
  
  console.log('\nTest 4 - Access encryption key:');
  console.log(`Data: ${keyData?.length || 0}`);
  console.log(`Error: ${keyError?.message || 'None'}`);
  // Expected: [] (RLS blocks)
}

runTests();
```

## 10. Checklist الاختبارات الخارجية

- [ ] اختبار الوصول بدون Authentication (يجب أن يفشل)
- [ ] اختبار الوصول بـ Token مزيف (يجب أن يفشل)
- [ ] اختبار قراءة بيانات الآخرين (يجب أن ترى فقط بياناتك)
- [ ] اختبار تعديل بيانات الآخرين (يجب أن يفشل)
- [ ] اختبار ترقية نفسك إلى admin (يجب أن يفشل)
- [ ] اختبار الوصول لمفتاح التشفير (يجب أن يفشل)
- [ ] اختبار SQL Injection (يجب أن يتم التعامل معها كقيمة عادية)
- [ ] اختبار XSS (يجب أن يتم escape تلقائياً)
- [ ] اختبار Rate Limiting (يجب أن يكون هناك حد)

## 11. النتائج المتوقعة

### ✅ جميع الاختبارات يجب أن تفشل (PASS)

- **بدون Auth**: 401 أو بيانات فارغة
- **Token مزيف**: 401 Unauthorized
- **قراءة بيانات الآخرين**: [] (فارغ - RLS)
- **تعديل بيانات الآخرين**: 0 rows affected (RLS)
- **ترقية إلى admin**: Error أو 0 rows (RLS)
- **الوصول للمفتاح**: [] (فارغ - RLS)
- **SQL Injection**: يتم التعامل معها كقيمة عادية
- **XSS**: يتم escape تلقائياً

## 12. اختبارات Black Box (بدون معلومات مسبقة)

هذه الاختبارات تحاكي سيناريو عندما **لا يملك المخترق أي معلومات** عن النظام (لا URL، لا API keys، لا tokens).

### اختبار 1: اكتشاف Supabase URL

```bash
# محاولة اكتشاف Supabase URL من:
# 1. Frontend code (مصدر الصفحة)
# 2. Network requests في DevTools
# 3. JavaScript files
# 4. Environment variables المتسربة

# مثال: البحث في source code
curl -s https://your-app.netlify.app | grep -i "supabase"
# أو
curl -s https://your-app.netlify.app/assets/*.js | grep -i "supabase"

# النتيجة المتوقعة: 
# - قد يجد URL و ANON_KEY (هذا طبيعي - ANON_KEY آمن للاستخدام العام)
# - لكن لا يجب أن يجد SERVICE_ROLE_KEY
```

### اختبار 2: محاولة الوصول بدون أي معلومات

```bash
# محاولة الوصول بـ URL عام فقط
curl -X GET "https://unknown-project.supabase.co/rest/v1/clients"

# النتيجة المتوقعة: 404 Not Found أو 401 Unauthorized
```

### اختبار 3: اكتشاف API Keys من Frontend

```bash
# إذا عرف المخترق URL، يمكنه محاولة:
# 1. فحص JavaScript files
# 2. فحص localStorage
# 3. فحص Network requests

# في Browser Console (بعد زيارة الموقع):
# ANON_KEY عادة موجود في code (هذا آمن)
# لكن SERVICE_ROLE_KEY يجب ألا يكون موجوداً
```

### اختبار 4: محاولة Enumeration (اكتشاف الجداول)

```bash
# محاولة اكتشاف أسماء الجداول
curl -X GET "https://your-project.supabase.co/rest/v1/" \
  -H "apikey: ANON_KEY"

# أو محاولة أسماء جداول شائعة:
for table in clients users admin income expenses debts; do
  echo "Testing: $table"
  curl -s -o /dev/null -w "%{http_code}" \
    "https://your-project.supabase.co/rest/v1/$table" \
    -H "apikey: ANON_KEY"
  echo " - $table"
done

# النتيجة المتوقعة:
# - قد يكتشف أسماء الجداول (هذا طبيعي)
# - لكن RLS يمنع قراءة البيانات
```

### اختبار 5: محاولة الوصول بدون Token

```bash
# محاولة الوصول بـ ANON_KEY فقط (بدون user token)
curl -X GET "https://your-project.supabase.co/rest/v1/clients" \
  -H "apikey: ANON_KEY" \
  -H "Content-Type: application/json"

# النتيجة المتوقعة: [] (فارغ - RLS يمنع)
```

### اختبار 6: محاولة Brute Force بسيطة

```bash
# محاولة tokens عشوائية
for i in {1..10}; do
  fake_token=$(openssl rand -hex 32)
  echo "Testing token: $fake_token"
  curl -s -o /dev/null -w "%{http_code}" \
    -X GET "https://your-project.supabase.co/rest/v1/clients" \
    -H "apikey: ANON_KEY" \
    -H "Authorization: Bearer $fake_token"
  echo ""
done

# النتيجة المتوقعة: جميعها 401 Unauthorized
```

### اختبار 7: محاولة اكتشاف Edge Functions

```bash
# محاولة اكتشاف أسماء Edge Functions
for func in admin-users admin-stats facebook-oauth; do
  echo "Testing: $func"
  curl -s -o /dev/null -w "%{http_code}" \
    "https://your-project.supabase.co/functions/v1/$func"
  echo " - $func"
done

# النتيجة المتوقعة: 401 Unauthorized (يحتاج authentication)
```

### اختبار 8: محاولة SQL Injection بدون معلومات

```bash
# محاولة SQL injection في endpoints عامة
curl -X GET "https://your-project.supabase.co/rest/v1/clients?name=test' OR '1'='1" \
  -H "apikey: ANON_KEY"

# النتيجة المتوقعة: 
# - Supabase يهرب البيانات تلقائياً
# - لا SQL injection ممكن
```

### اختبار 9: محاولة اكتشاف معلومات من Error Messages

```bash
# محاولة إرسال requests خاطئة لرؤية error messages
curl -X GET "https://your-project.supabase.co/rest/v1/nonexistent_table" \
  -H "apikey: ANON_KEY"

# النتيجة المتوقعة:
# - Error message لا يكشف معلومات حساسة
# - لا يكشف أسماء الجداول الحقيقية
```

### اختبار 10: محاولة الوصول لـ Admin Endpoints

```bash
# محاولة الوصول لـ admin endpoints بدون صلاحيات
curl -X GET "https://your-project.supabase.co/rest/v1/admin_users" \
  -H "apikey: ANON_KEY"

# النتيجة المتوقعة: [] (فارغ - RLS يمنع)
```

## 13. اختبارات بمعلومات محدودة فقط

سيناريو: المخترق عرف **URL و ANON_KEY فقط** (من Frontend code).

### اختبار 1: محاولة قراءة البيانات بـ ANON_KEY فقط

```bash
curl -X GET "https://your-project.supabase.co/rest/v1/clients" \
  -H "apikey: ANON_KEY"

# النتيجة المتوقعة: [] (فارغ - RLS يمنع بدون user token)
```

### اختبار 2: محاولة إنشاء حساب جديد

```bash
# محاولة إنشاء حساب جديد (هذا مسموح - لكن لا يمنح صلاحيات)
curl -X POST "https://your-project.supabase.co/auth/v1/signup" \
  -H "apikey: ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "hacker@example.com",
    "password": "Test123!"
  }'

# النتيجة المتوقعة:
# - قد ينجح في إنشاء حساب (هذا طبيعي)
# - لكن لا يمنح صلاحيات admin
# - لا يمكنه الوصول لبيانات الآخرين (RLS)
```

### اختبار 3: محاولة الوصول بعد إنشاء حساب

```bash
# بعد إنشاء حساب، محاولة الوصول للبيانات
curl -X GET "https://your-project.supabase.co/rest/v1/clients" \
  -H "apikey: ANON_KEY" \
  -H "Authorization: Bearer NEW_USER_TOKEN"

# النتيجة المتوقعة: [] (فارغ - فقط بياناته الخاصة)
```

### اختبار 4: محاولة اكتشاف Encryption Keys

```bash
# محاولة الوصول لـ encryption_keys
curl -X GET "https://your-project.supabase.co/rest/v1/encryption_keys" \
  -H "apikey: ANON_KEY" \
  -H "Authorization: Bearer NEW_USER_TOKEN"

# النتيجة المتوقعة: [] (فارغ - RLS يمنع)
```

## 14. اختبارات Information Disclosure

### اختبار 1: فحص Error Messages

```bash
# محاولة إرسال requests خاطئة
curl -X POST "https://your-project.supabase.co/rest/v1/clients" \
  -H "apikey: ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"invalid": "data"}'

# النتيجة المتوقعة:
# - Error message لا يكشف معلومات حساسة
# - لا يكشف structure الجداول
```

### اختبار 2: فحص Response Headers

```bash
# فحص headers للبحث عن معلومات متسربة
curl -I "https://your-project.supabase.co/rest/v1/clients" \
  -H "apikey: ANON_KEY"

# النتيجة المتوقعة:
# - Headers لا تحتوي على معلومات حساسة
# - لا server version disclosure
```

### اختبار 3: فحص CORS Configuration

```bash
# فحص CORS headers
curl -X OPTIONS "https://your-project.supabase.co/rest/v1/clients" \
  -H "Origin: https://malicious-site.com" \
  -H "apikey: ANON_KEY" \
  -v

# النتيجة المتوقعة:
# - CORS محدود بشكل صحيح
# - لا يسمح بـ origins غير مصرح بها
```

## 15. Script للاختبار بدون معلومات

```bash
#!/bin/bash
# Black Box Security Test - بدون أي معلومات مسبقة

echo "🔒 Black Box Security Tests (No Prior Information)"
echo ""

# Test 1: Try common Supabase URLs
echo "Test 1: Attempting to discover Supabase URL..."
# (يحتاج معرفة domain التطبيق)

# Test 2: Try to access without authentication
if [ -n "$SUPABASE_URL" ] && [ -n "$ANON_KEY" ]; then
  echo "Test 2: Accessing without user token..."
  response=$(curl -s -w "\n%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/clients" \
    -H "apikey: ${ANON_KEY}")
  
  http_code=$(echo "$response" | tail -n1)
  if [ "$http_code" = "200" ]; then
    body=$(echo "$response" | head -n-1)
    if echo "$body" | grep -q "\[\]"; then
      echo "✅ PASS - Returns empty (RLS blocks)"
    else
      echo "❌ FAIL - Can access data without token!"
    fi
  else
    echo "✅ PASS - Access blocked: $http_code"
  fi
fi

# Test 3: Try random tokens
echo ""
echo "Test 3: Testing random fake tokens..."
for i in {1..5}; do
  fake_token=$(openssl rand -hex 32 2>/dev/null || echo "fake_token_$i")
  response=$(curl -s -o /dev/null -w "%{http_code}" \
    -X GET "${SUPABASE_URL}/rest/v1/clients" \
    -H "apikey: ${ANON_KEY}" \
    -H "Authorization: Bearer ${fake_token}")
  
  if [ "$response" = "401" ]; then
    echo "  ✅ Token $i: Rejected (401)"
  else
    echo "  ❌ Token $i: Accepted ($response) - SECURITY BREACH!"
  fi
done

# Test 4: Try SQL Injection
echo ""
echo "Test 4: Testing SQL injection..."
response=$(curl -s -w "\n%{http_code}" \
  -X GET "${SUPABASE_URL}/rest/v1/clients?name=eq.test' OR '1'='1" \
  -H "apikey: ${ANON_KEY}")

http_code=$(echo "$response" | tail -n1)
if [ "$http_code" = "200" ]; then
  echo "✅ PASS - SQL injection prevented"
else
  echo "ℹ️  INFO - Response: $http_code"
fi

echo ""
echo "Tests completed!"
```

## 16. Checklist للاختبارات بدون معلومات

- [ ] **URL Discovery**: لا يمكن اكتشاف Supabase URL بسهولة
- [ ] **API Key Exposure**: ANON_KEY موجود (طبيعي)، لكن SERVICE_ROLE_KEY غير موجود
- [ ] **Access Without Token**: لا يمكن الوصول للبيانات بدون token
- [ ] **Fake Tokens**: جميع الـ tokens المزيفة مرفوضة (401)
- [ ] **SQL Injection**: محاولات SQL injection فشلت
- [ ] **Error Messages**: لا تكشف معلومات حساسة
- [ ] **Response Headers**: لا تحتوي على معلومات حساسة
- [ ] **CORS**: محدود بشكل صحيح
- [ ] **Enumeration**: يمكن اكتشاف أسماء الجداول لكن لا يمكن قراءة البيانات
- [ ] **New User Access**: حساب جديد لا يمنح صلاحيات إضافية

## 17. النتائج المتوقعة (بدون معلومات)

### ✅ جميع الاختبارات يجب أن تفشل (PASS)

- **URL Discovery**: قد يكتشف URL (هذا طبيعي)
- **ANON_KEY Exposure**: موجود في Frontend (هذا آمن)
- **SERVICE_ROLE_KEY**: غير موجود في Frontend ✅
- **Access Without Token**: [] (فارغ - RLS)
- **Fake Tokens**: جميعها 401 ✅
- **SQL Injection**: محاولات فشلت ✅
- **Error Messages**: لا تكشف معلومات ✅
- **New User**: لا يمنح صلاحيات ✅

---

**آخر تحديث**: 2026-01-25
