# دليل الأمان الشامل - حماية قاعدة البيانات

## نظرة عامة

هذا الدليل يوضح كيفية حماية قاعدة البيانات من الاختراق والوصول غير المصرح به.

## 1. حماية الاتصال (Network Security)

### SSL/TLS Encryption

Supabase يستخدم SSL/TLS تلقائياً لجميع الاتصالات:

✅ **جميع الاتصالات مشفرة** - Supabase يستخدم HTTPS/SSL لجميع الاتصالات
✅ **لا يمكن اعتراض البيانات** - البيانات مشفرة أثناء النقل
✅ **شهادات SSL صالحة** - Supabase يدير الشهادات تلقائياً

**التحقق:**
- جميع الاتصالات تتم عبر `https://` وليس `http://`
- Supabase Client يستخدم SSL تلقائياً

### حماية API Keys

```typescript
// ✅ صحيح - استخدام ANON_KEY في Frontend (آمن مع RLS)
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ❌ خطأ - لا تستخدم SERVICE_ROLE_KEY في Frontend أبداً!
// const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
```

**قواعد:**
- ✅ `ANON_KEY`: آمن للاستخدام في Frontend (محمي بـ RLS)
- ❌ `SERVICE_ROLE_KEY`: للاستخدام في Edge Functions فقط، لا تنشره أبداً

## 2. Row Level Security (RLS) - حماية البيانات

### التحقق من تفعيل RLS

```sql
-- التحقق من أن RLS مفعل على جميع الجداول
SELECT 
  schemaname,
  tablename,
  rowsecurity as rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('clients', 'income', 'expenses', 'debts', 'goals', 'invoices')
ORDER BY tablename;
```

**يجب أن ترى:** `rls_enabled = true` لجميع الجداول

### التحقق من وجود Policies

```sql
-- التحقق من وجود RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('clients', 'income', 'expenses', 'debts')
ORDER BY tablename, policyname;
```

**يجب أن ترى:** policies لكل جدول تسمح فقط للمستخدمين بقراءة/كتابة بياناتهم الخاصة

### مثال على Policy صحيح:

```sql
-- Policy صحيح - يسمح فقط للمستخدم بقراءة بياناته
CREATE POLICY clients_owner_select
ON public.clients
FOR SELECT
USING (user_id = auth.uid());

-- Policy صحيح - يسمح فقط للمستخدم بكتابة بياناته
CREATE POLICY clients_owner_insert
ON public.clients
FOR INSERT
WITH CHECK (user_id = auth.uid());
```

## 3. Authentication & Authorization

### التحقق من Authentication

```sql
-- التحقق من أن المستخدم مسجل دخول
SELECT auth.uid() as current_user_id;

-- إذا كانت النتيجة NULL، المستخدم غير مسجل دخول
```

### حماية Edge Functions

```typescript
// ✅ صحيح - التحقق من Authentication في Edge Functions
const authHeader = req.headers.get('Authorization');
if (!authHeader) {
  return new Response(JSON.stringify({ error: 'Not authenticated' }), {
    status: 401
  });
}

const token = authHeader.replace('Bearer ', '');
const { data: { user }, error } = await supabase.auth.getUser(token);
if (error || !user) {
  return new Response(JSON.stringify({ error: 'Invalid token' }), {
    status: 401
  });
}
```

## 4. Encryption at Rest - التشفير في قاعدة البيانات

### البيانات المشفرة

✅ **OAuth Tokens**: مشفرة في `ads_connections`
✅ **المعلومات الشخصية**: مشفرة في `clients` (name, email, phone)
✅ **البيانات المالية**: مشفرة في `income`, `expenses`, `debts` (notes)

### التحقق من التشفير

```sql
-- التحقق من حالة التشفير
SELECT * FROM check_encryption_status();

-- يجب أن تكون النتيجة 100% مشفرة
```

### حماية مفتاح التشفير

```sql
-- التحقق من أن جدول encryption_keys محمي
SELECT 
  tablename,
  rowsecurity as rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename = 'encryption_keys';

-- التحقق من RLS policies على encryption_keys
SELECT policyname, cmd, qual
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'encryption_keys';
```

**يجب أن ترى:** فقط `service_role` يمكنه الوصول إلى `encryption_keys`

## 5. حماية من SQL Injection

### استخدام Parameterized Queries

```typescript
// ✅ صحيح - استخدام parameters
const { data } = await supabase
  .from('clients')
  .select('*')
  .eq('id', clientId); // آمن - Supabase يهرب البيانات تلقائياً

// ❌ خطأ - لا تستخدم string concatenation
// const query = `SELECT * FROM clients WHERE id = ${clientId}`; // خطير!
```

### في SQL Functions

```sql
-- ✅ صحيح - استخدام parameters
CREATE FUNCTION get_client(client_id BIGINT)
RETURNS TABLE (...)
AS $$
  SELECT * FROM clients WHERE id = client_id; -- آمن
$$;

-- ❌ خطأ - string concatenation
-- CREATE FUNCTION get_client(client_id TEXT)
-- AS $$
--   EXECUTE 'SELECT * FROM clients WHERE id = ' || client_id; -- خطير!
-- $$;
```

## 6. حماية من XSS (Cross-Site Scripting)

### في Frontend

```typescript
// ✅ صحيح - React يهرب البيانات تلقائياً
<div>{client.name}</div>

// ❌ خطأ - لا تستخدم dangerouslySetInnerHTML إلا عند الضرورة
// <div dangerouslySetInnerHTML={{ __html: userInput }} />
```

## 7. Rate Limiting & DDoS Protection

### Supabase Built-in Protection

✅ **Supabase يوفر حماية تلقائية** من DDoS
✅ **Rate limiting** على API calls
✅ **Connection pooling** لإدارة الاتصالات

### في Edge Functions

```typescript
// يمكنك إضافة rate limiting مخصص
const rateLimit = new Map();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const userLimit = rateLimit.get(userId) || { count: 0, resetAt: now + 60000 };
  
  if (now > userLimit.resetAt) {
    userLimit.count = 0;
    userLimit.resetAt = now + 60000;
  }
  
  if (userLimit.count >= 100) { // 100 request per minute
    return false;
  }
  
  userLimit.count++;
  rateLimit.set(userId, userLimit);
  return true;
}
```

## 8. Audit Logging - تسجيل العمليات

### تفعيل Audit Logs

```sql
-- التحقق من وجود audit log
SELECT COUNT(*) as audit_count
FROM public.auditLog
WHERE "createdAt" > NOW() - INTERVAL '24 hours';
```

### مراقبة الأنشطة المشبوهة

```sql
-- البحث عن أنشطة مشبوهة
SELECT 
  "userId",
  action,
  table_name,
  COUNT(*) as attempt_count
FROM public.auditLog
WHERE "createdAt" > NOW() - INTERVAL '1 hour'
GROUP BY "userId", action, table_name
HAVING COUNT(*) > 100; -- أكثر من 100 محاولة في ساعة
```

## 9. Checklist الأمان الشامل

### ✅ Network Security
- [ ] جميع الاتصالات تستخدم HTTPS/SSL
- [ ] لا توجد اتصالات غير مشفرة
- [ ] API keys محمية ولا تُنشر في Git

### ✅ Authentication
- [ ] جميع Edge Functions تتحقق من Authentication
- [ ] Tokens يتم التحقق منها قبل كل request
- [ ] Session management آمن

### ✅ Authorization (RLS)
- [ ] RLS مفعل على جميع الجداول
- [ ] Policies تمنع الوصول بين المستخدمين
- [ ] فقط `service_role` يمكنه الوصول إلى `encryption_keys`

### ✅ Encryption
- [ ] جميع البيانات الحساسة مشفرة
- [ ] مفتاح التشفير محمي في `encryption_keys` table
- [ ] التشفير التلقائي مفعل للبيانات الجديدة

### ✅ Input Validation
- [ ] جميع المدخلات يتم التحقق منها
- [ ] استخدام parameterized queries
- [ ] لا يوجد SQL injection vulnerabilities

### ✅ Monitoring
- [ ] Audit logs مفعلة
- [ ] مراقبة الأنشطة المشبوهة
- [ ] تنبيهات للأخطاء الأمنية

## 10. اختبارات الأمان

### اختبار RLS

```sql
-- اختبار: محاولة قراءة بيانات مستخدم آخر (يجب أن تفشل)
-- قم بتسجيل الدخول كمستخدم A
SELECT * FROM clients WHERE user_id != auth.uid();
-- يجب أن ترى فقط بيانات المستخدم A

-- قم بتسجيل الدخول كمستخدم B
SELECT * FROM clients WHERE user_id != auth.uid();
-- يجب أن ترى فقط بيانات المستخدم B
```

### اختبار Encryption

```sql
-- التحقق من أن البيانات مشفرة (يجب أن تكون غير قابلة للقراءة)
SELECT 
  id,
  email_encrypted,
  -- يجب أن تكون email_encrypted غير قابلة للقراءة مباشرة
  decrypt_data(email_encrypted) as email_decrypted -- فقط مع المفتاح
FROM clients
LIMIT 1;
```

### اختبار Authentication

```typescript
// اختبار: محاولة الوصول بدون token (يجب أن تفشل)
const response = await fetch('/api/protected-endpoint', {
  method: 'GET'
  // بدون Authorization header
});
// يجب أن ترى 401 Unauthorized
```

## 11. Best Practices

### 1. لا تنشر Secrets أبداً

```bash
# ✅ صحيح - استخدام .env.local (في .gitignore)
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...

# ❌ خطأ - لا تضف secrets في Git
# VITE_SUPABASE_SERVICE_ROLE_KEY=... # خطير!
```

### 2. استخدام Environment Variables

```typescript
// ✅ صحيح
const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

// ❌ خطأ
// const serviceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // خطير!
```

### 3. تحديث Dependencies بانتظام

```bash
# تحقق من vulnerabilities
npm audit

# تحديث dependencies
npm update
```

### 4. استخدام Strong Passwords

- طول 12+ حرف
- مزيج من أحرف كبيرة وصغيرة وأرقام ورموز
- لا تستخدم كلمات شائعة

### 5. تفعيل 2FA (Two-Factor Authentication)

- تفعيل 2FA على حساب Supabase
- تفعيل 2FA للمستخدمين (إن أمكن)

## 12. Monitoring & Alerts

### مراقبة الأخطاء

```sql
-- البحث عن أخطاء authentication
SELECT 
  COUNT(*) as failed_auth_count,
  DATE_TRUNC('hour', "createdAt") as hour
FROM public.auditLog
WHERE action = 'auth_failed'
  AND "createdAt" > NOW() - INTERVAL '24 hours'
GROUP BY hour
ORDER BY hour DESC;
```

### تنبيهات للأحداث المشبوهة

- محاولات تسجيل دخول فاشلة متعددة
- محاولات الوصول إلى بيانات مستخدمين آخرين
- استعلامات SQL غير عادية
- زيادة مفاجئة في API calls

## 13. Backup & Recovery

### Backup منتظم

```sql
-- Supabase يقوم بعمل backup تلقائي
-- يمكنك أيضاً عمل backup يدوي:
-- pg_dump -h db.xxx.supabase.co -U postgres -d postgres > backup.sql
```

### Recovery Plan

1. **Backup Encryption Key**: احفظ نسخة آمنة من مفتاح التشفير
2. **Test Restores**: اختبر استعادة البيانات بانتظام
3. **Documentation**: وثّق عملية الاستعادة

## 14. Security Audit - فحص أمني شامل

### استخدام Security Audit Functions

شغّل migration أولاً:

```sql
-- شغّل: supabase/migrations/009_security_audit.sql
```

### فحص شامل للأمان

```sql
-- تقرير أمني شامل
SELECT * FROM generate_security_report();
```

**النتيجة ستظهر:**
- ✅ `PASS`: كل شيء آمن
- ⚠️ `WARNING`: يحتاج انتباه
- ❌ `FAIL`: مشكلة أمنية يجب إصلاحها

### فحص RLS

```sql
-- التحقق من حالة RLS على جميع الجداول
SELECT * FROM check_rls_status();
```

**يجب أن ترى:**
- `rls_enabled = true` لجميع الجداول
- `policy_count > 0` لكل جدول
- `has_owner_policy = true` (policies تمنع الوصول بين المستخدمين)

### فحص أمان مفتاح التشفير

```sql
-- التحقق من أمان مفتاح التشفير
SELECT * FROM check_encryption_key_security();
```

**يجب أن ترى:**
- `has_encryption_key = true`
- `rls_enabled = true`
- `only_service_role_access = true` ⚠️ إذا كانت `false`، شغّل `010_fix_encryption_key_security.sql`

**إذا كانت `only_service_role_access = false`:**
```sql
-- شغّل: supabase/migrations/010_fix_encryption_key_security.sql
-- ثم تحقق مرة أخرى
SELECT * FROM check_encryption_key_security();
```

### فحص Authentication

```sql
-- التحقق من متطلبات Authentication
SELECT * FROM check_auth_requirements();
```

**يجب أن ترى:**
- `requires_auth = true` لجميع الجداول
- `has_auth_policy = true` (policies تستخدم `auth.uid()`)

## 15. Penetration Testing - اختبار الاختراق

### تشغيل اختبارات الاختراق

```sql
-- شغّل migration أولاً: 011_security_penetration_tests.sql
-- ثم شغّل:
SELECT * FROM run_security_tests();
```

**النتيجة المثالية**: جميع الاختبارات `PASS`

### اختبارات محددة

```sql
-- اختبار تصدير البيانات
SELECT * FROM test_data_export_attempts();

-- اختبار ترقية المستخدم
SELECT * FROM test_admin_escalation();
```

**📖 للمزيد**: راجع `PENETRATION_TEST_GUIDE.md` للتفاصيل الكاملة

## 16. Security Audit Checklist

قم بمراجعة هذه النقاط بانتظام:

- [ ] جميع الاتصالات مشفرة (HTTPS)
- [ ] RLS مفعل على جميع الجداول
- [ ] Policies تمنع الوصول غير المصرح به
- [ ] جميع البيانات الحساسة مشفرة
- [ ] مفتاح التشفير محمي
- [ ] لا توجد secrets في Git
- [ ] Edge Functions تتحقق من Authentication
- [ ] Input validation على جميع المدخلات
- [ ] Audit logs مفعلة
- [ ] Dependencies محدثة
- [ ] Backup منتظم

---

**آخر تحديث**: 2026-01-25
