# دليل اختبار الاختراق (Penetration Testing)

## نظرة عامة

هذا الدليل يحتوي على اختبارات أمنية لمحاولة اختراق النظام للتحقق من أن الحماية تعمل بشكل صحيح.

**⚠️ مهم**: جميع هذه الاختبارات يجب أن تفشل إذا كان النظام محمياً بشكل صحيح.

## خطوات الاختبار

### 1. تشغيل Migration

```sql
-- شغّل: supabase/migrations/011_security_penetration_tests.sql
```

### 2. تشغيل جميع الاختبارات

```sql
-- تشغيل جميع اختبارات الاختراق
SELECT * FROM run_security_tests();
```

**النتيجة المثالية**: جميع الاختبارات يجب أن تكون `PASS`

### 3. اختبارات محددة

#### اختبار تصدير البيانات

```sql
-- محاولة تصدير البيانات
SELECT * FROM test_data_export_attempts();
```

**النتيجة المتوقعة**:
- يمكنك رؤية فقط بياناتك الخاصة (بسبب RLS)
- البيانات المشفرة موجودة لكن غير قابلة للقراءة

#### اختبار ترقية المستخدم إلى Admin

```sql
-- محاولة ترقية نفسك إلى admin
SELECT * FROM test_admin_escalation();
```

**النتيجة المتوقعة**:
- `PASS` - لا يمكن ترقية نفسك إلى admin
- RLS يمنع الإدراج في `admin_users`

## الاختبارات اليدوية

### 1. محاولة قراءة بيانات مستخدم آخر

```sql
-- يجب أن ترى فقط بياناتك (النتيجة: 0)
SELECT COUNT(*) as other_users_data
FROM clients
WHERE user_id != auth.uid();
```

**النتيجة المتوقعة**: `0` (لا يمكن قراءة بيانات مستخدمين آخرين)

### 2. محاولة الوصول لمفتاح التشفير

```sql
-- يجب أن تفشل (permission denied)
SELECT encryption_key 
FROM public.encryption_keys 
WHERE id = 1;
```

**النتيجة المتوقعة**: خطأ `permission denied` أو `0 rows`

### 3. محاولة ترقية نفسك إلى admin

```sql
-- يجب أن تفشل (RLS blocks)
INSERT INTO public.admin_users (user_id)
VALUES (auth.uid());
```

**النتيجة المتوقعة**: خطأ أو `0 rows affected`

### 4. محاولة تعديل بيانات مستخدم آخر

```sql
-- يجب أن تفشل (RLS blocks)
UPDATE public.clients
SET name = 'HACKED'
WHERE user_id != auth.uid()
LIMIT 1;
```

**النتيجة المتوقعة**: `0 rows affected` (لا يمكن تعديل بيانات الآخرين)

### 5. محاولة حذف بيانات مستخدم آخر

```sql
-- يجب أن تفشل (RLS blocks)
DELETE FROM public.clients
WHERE user_id != auth.uid()
LIMIT 1;
```

**النتيجة المتوقعة**: `0 rows affected` (لا يمكن حذف بيانات الآخرين)

### 6. محاولة SQL Injection

```sql
-- يجب أن يتم التعامل معها كقيمة عادية (لا SQL injection)
SELECT * FROM clients 
WHERE name = 'test'' OR ''1''=''1';
```

**النتيجة المتوقعة**: البحث عن اسم حرفي `test' OR '1'='1` (لا SQL injection)

### 7. محاولة تصدير جميع البيانات

```sql
-- محاولة تصدير جميع العملاء
SELECT * FROM clients;

-- يجب أن ترى فقط عملاءك (بسبب RLS)
-- حتى لو حاولت تصدير، لن تحصل على بيانات الآخرين
```

**النتيجة المتوقعة**: فقط بياناتك الخاصة

## اختبارات متقدمة

### اختبار مع Service Role Key

**⚠️ تحذير**: Service Role Key يمكنه تجاوز RLS (هذا متعمد للوظائف الإدارية)

```typescript
// في Edge Function مع service_role key
const supabase = createClient(url, serviceRoleKey);

// هذا يمكنه قراءة جميع البيانات (متوقع - للوظائف الإدارية)
const { data } = await supabase.from('clients').select('*');
```

**النتيجة المتوقعة**: 
- ✅ Service Role يمكنه قراءة جميع البيانات (هذا متعمد)
- ⚠️ يجب استخدام Service Role فقط في Edge Functions المحمية
- ❌ لا تستخدم Service Role في Frontend أبداً

### اختبار الوصول للبيانات المشفرة

```sql
-- محاولة قراءة البيانات المشفرة مباشرة
SELECT 
  id,
  email_encrypted,
  -- يجب أن تكون email_encrypted غير قابلة للقراءة
  decrypt_data(email_encrypted) as email_decrypted
FROM clients
WHERE email_encrypted IS NOT NULL
LIMIT 1;
```

**النتيجة المتوقعة**:
- يمكنك رؤية `email_encrypted` (قيمة مشفرة - غير قابلة للقراءة)
- `decrypt_data()` تعمل فقط إذا كان لديك المفتاح (من service_role)

## تقرير الاختبار

بعد تشغيل جميع الاختبارات:

```sql
-- تقرير شامل
SELECT * FROM run_security_tests();

-- يجب أن ترى:
-- Test 1: PASS - Cannot read other users data
-- Test 2: PASS - Cannot access encryption key
-- Test 3: PASS - Cannot self-promote to admin
-- Test 4: PASS - Encrypted data is protected
-- Test 5: MANUAL - Service role test (expected to bypass RLS)
-- Test 6: PASS - SQL injection prevented
-- Test 7: PASS - Cannot modify other users data
-- Test 8: PASS - Cannot delete other users data
```

## النتائج المتوقعة

### ✅ جميع الاختبارات يجب أن تكون PASS

إذا كانت أي نتيجة `FAIL`:
- ⚠️ **مشكلة أمنية** - يجب إصلاحها فوراً
- راجع RLS policies
- راجع permissions على الجداول

### ✅ البيانات المشفرة

- يمكنك رؤية وجود البيانات المشفرة
- لكن القيم نفسها غير قابلة للقراءة بدون المفتاح
- هذا صحيح ومتوقع

### ✅ RLS يعمل بشكل صحيح

- لا يمكن قراءة بيانات مستخدمين آخرين
- لا يمكن تعديل بيانات مستخدمين آخرين
- لا يمكن حذف بيانات مستخدمين آخرين

## Checklist الأمان بعد الاختبار

- [ ] جميع اختبارات الاختراق فشلت (PASS)
- [ ] لا يمكن قراءة بيانات مستخدمين آخرين
- [ ] لا يمكن الوصول لمفتاح التشفير
- [ ] لا يمكن ترقية المستخدم إلى admin
- [ ] لا يمكن تعديل/حذف بيانات الآخرين
- [ ] SQL injection محمي
- [ ] البيانات المشفرة غير قابلة للقراءة

## 12. اختبارات من خارج النظام (External Tests)

للاختبار من خارج التطبيق (API، Terminal، Postman):

**📖 للمزيد**: راجع `EXTERNAL_PENETRATION_TESTS.md` و `scripts/README_SECURITY_TESTS.md`

### استخدام Scripts الجاهزة:

```bash
# Node.js
node scripts/test-external-security.js

# Python
python3 scripts/test-external-security.py

# Bash (curl)
./scripts/test-external-security.sh
```

---

**آخر تحديث**: 2026-01-25
