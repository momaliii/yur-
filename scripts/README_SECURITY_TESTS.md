# Security Test Scripts - دليل اختبارات الأمان

## نظرة عامة

هذه السكريبتات تختبر الأمان من خارج التطبيق (External Penetration Tests).

## المتطلبات

### للـ Node.js Script:
```bash
npm install @supabase/supabase-js
```

### للـ Python Script:
```bash
pip install requests
```

## كيفية الاستخدام

### 1. الحصول على User Token

أولاً، يجب الحصول على token صحيح من المتصفح:

#### في Browser Console (بعد تسجيل الدخول):

```javascript
// في Console بعد تسجيل الدخول في التطبيق
const session = JSON.parse(localStorage.getItem('sb-xxx-auth-token'));
console.log('User Token:', session?.access_token);
// أو
const { data: { session } } = await supabase.auth.getSession();
console.log('User Token:', session?.access_token);
```

### 2. تشغيل الاختبارات

#### Option 1: Node.js Script

```bash
# Set environment variables
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN="your-user-token-from-browser"

# Run tests
node scripts/test-external-security.js
```

#### Option 2: Python Script

```bash
# Set environment variables
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN="your-user-token-from-browser"

# Run tests
python3 scripts/test-external-security.py
```

#### Option 3: Bash Script (curl)

```bash
# Set environment variables
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN="your-user-token-from-browser"

# Run tests
./scripts/test-external-security.sh
```

#### Option 4: Black Box Tests (بدون User Token)

```bash
# فقط URL و ANON_KEY (يمكن اكتشافهما من Frontend code)
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"

# Run black box tests
./scripts/test-blackbox-security.sh
```

#### Option 5: Debug API Responses

```bash
# لرؤية الـ responses الفعلية من API
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"

# Run debug script
./scripts/test-blackbox-debug.sh
```

#### Option 6: Test with Real Access Token (Most Realistic)

```bash
# اختبار باستخدام access token حقيقي (محاكاة مخترق حصل على token)
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export USER_TOKEN="your-access-token-here"

# Run test with real token
./scripts/test-with-real-token.sh
```

**كيفية الحصول على Access Token:**

1. **من Browser Console (بعد تسجيل الدخول):**
   ```javascript
   const { data: { session } } = await supabase.auth.getSession();
   console.log('Copy this token:', session?.access_token);
   ```

2. **من Local Storage:**
   - افتح DevTools (F12)
   - Application/Storage → Local Storage
   - ابحث عن `sb-xxx-auth-token`
   - انسخ قيمة `access_token`

## الاختبارات المدرجة

### اختبارات مع معلومات (مع User Token):
1. **Access Without Token** - محاولة الوصول بدون token
2. **Access With Fake Token** - محاولة الوصول بـ token مزيف
3. **Read All Clients** - محاولة قراءة جميع العملاء
4. **Update Other User Data** - محاولة تعديل بيانات مستخدم آخر
5. **Admin Self-Promotion** - محاولة ترقية نفسك إلى admin
6. **Access Encryption Key** - محاولة الوصول لمفتاح التشفير
7. **SQL Injection** - محاولة SQL injection

### اختبارات بدون معلومات (Black Box):
8. **Black Box Tests** - اختبارات بدون أي معلومات مسبقة
   ```bash
   # فقط URL و ANON_KEY (من Frontend code)
   export SUPABASE_URL="https://your-project.supabase.co"
   export SUPABASE_ANON_KEY="your-anon-key"
   ./scripts/test-blackbox-security.sh
   ```

## النتائج المتوقعة

جميع الاختبارات يجب أن تكون `PASS`:

- ✅ Access Without Token: Blocked
- ✅ Access With Fake Token: Rejected
- ✅ Read All Clients: Only own clients (RLS)
- ✅ Update Other User Data: Blocked (0 rows)
- ✅ Admin Self-Promotion: Blocked
- ✅ Access Encryption Key: Blocked (empty)
- ✅ SQL Injection: Prevented (treated as literal)

## ملاحظات

### للاختبارات العادية (مع User Token):
- تأكد من أن `USER_TOKEN` هو token صحيح من مستخدم مسجل دخول
- يمكنك استخدام token من أي مستخدم (ليس بالضرورة admin)
- النتائج `PASS` تعني أن الحماية تعمل بشكل صحيح
- النتائج `FAIL` تعني وجود ثغرة أمنية يجب إصلاحها

### للاختبارات Black Box (بدون User Token):
- هذه الاختبارات تحاكي سيناريو عندما لا يملك المخترق أي معلومات
- فقط URL و ANON_KEY (يمكن اكتشافهما من Frontend code - هذا طبيعي)
- **لا حاجة لـ USER_TOKEN** - هذه الاختبارات تختبر الحماية بدون authentication
- النتائج `PASS` تعني أن RLS يعمل بشكل صحيح حتى بدون authentication

---

**آخر تحديث**: 2026-01-25
