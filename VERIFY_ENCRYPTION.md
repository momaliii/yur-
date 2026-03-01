# دليل التحقق من التشفير

## كيفية التأكد من أن جميع البيانات مشفرة

### 1. التحقق من حالة التشفير الشاملة

شغّل هذا الاستعلام لرؤية حالة التشفير لجميع الجداول:

```sql
-- شغّل migration أولاً: 006_verify_encryption_status.sql
SELECT * FROM check_encryption_status();
```

**النتيجة ستظهر:**
- `table_name`: اسم الجدول
- `column_name`: اسم العمود المشفر
- `total_rows`: إجمالي الصفوف
- `encrypted_rows`: عدد الصفوف المشفرة
- `unencrypted_rows`: عدد الصفوف غير المشفرة
- `encryption_percentage`: نسبة التشفير (%)

**مثال على النتيجة:**
```
table_name      | column_name          | total_rows | encrypted_rows | unencrypted_rows | encryption_percentage
----------------|----------------------|------------|----------------|------------------|----------------------
clients         | name_encrypted       | 50         | 50             | 0                | 100.00
clients         | email_encrypted      | 30         | 30             | 0                | 100.00
clients         | phone_encrypted      | 25         | 25             | 0                | 100.00
income          | notes_encrypted      | 100        | 95             | 5                | 95.00
```

### 2. البحث عن السجلات غير المشفرة

```sql
-- شغّل migration أولاً: 006_verify_encryption_status.sql
SELECT * FROM find_unencrypted_records();
```

هذا سيظهر جميع السجلات التي تحتوي على بيانات في الأعمدة الأصلية لكن غير مشفرة في الأعمدة المشفرة.

### 3. التحقق اليدوي

#### للعملاء (clients):
```sql
-- التحقق من أن جميع الأسماء مشفرة
SELECT 
  COUNT(*) as total,
  COUNT(name_encrypted) FILTER (WHERE name_encrypted IS NOT NULL) as encrypted,
  COUNT(*) FILTER (WHERE name IS NOT NULL AND name != '' AND (name_encrypted IS NULL OR name_encrypted = '')) as unencrypted
FROM clients;

-- التحقق من أن جميع الإيميلات مشفرة
SELECT 
  COUNT(*) as total,
  COUNT(email_encrypted) FILTER (WHERE email_encrypted IS NOT NULL) as encrypted,
  COUNT(*) FILTER (WHERE email IS NOT NULL AND email != '' AND (email_encrypted IS NULL OR email_encrypted = '')) as unencrypted
FROM clients;

-- التحقق من أن جميع أرقام الهاتف مشفرة
SELECT 
  COUNT(*) as total,
  COUNT(phone_encrypted) FILTER (WHERE phone_encrypted IS NOT NULL) as encrypted,
  COUNT(*) FILTER (WHERE phone IS NOT NULL AND phone != '' AND (phone_encrypted IS NULL OR phone_encrypted = '')) as unencrypted
FROM clients;
```

#### للبيانات المالية:
```sql
-- التحقق من notes في income
SELECT 
  COUNT(*) as total,
  COUNT(notes_encrypted) FILTER (WHERE notes_encrypted IS NOT NULL) as encrypted,
  COUNT(*) FILTER (WHERE notes IS NOT NULL AND notes != '' AND (notes_encrypted IS NULL OR notes_encrypted = '')) as unencrypted
FROM income;

-- التحقق من notes في expenses
SELECT 
  COUNT(*) as total,
  COUNT(notes_encrypted) FILTER (WHERE notes_encrypted IS NOT NULL) as encrypted,
  COUNT(*) FILTER (WHERE notes IS NOT NULL AND notes != '' AND (notes_encrypted IS NULL OR notes_encrypted = '')) as unencrypted
FROM expenses;

-- التحقق من notes في debts
SELECT 
  COUNT(*) as total,
  COUNT(notes_encrypted) FILTER (WHERE notes_encrypted IS NOT NULL) as encrypted,
  COUNT(*) FILTER (WHERE notes IS NOT NULL AND notes != '' AND (notes_encrypted IS NULL OR notes_encrypted = '')) as unencrypted
FROM debts;
```

## كيفية التأكد من أن البيانات الجديدة ستُشفّر تلقائياً

### 1. تفعيل Triggers التلقائية

شغّل migration:

```sql
-- شغّل: supabase/migrations/007_auto_encrypt_triggers.sql
```

هذا سينشئ triggers تلقائية تشفّر البيانات عند الإدراج أو التحديث.

### 2. اختبار التشفير التلقائي

#### اختبار للعملاء:
```sql
-- إضافة client جديد (سيتم التشفير تلقائياً)
INSERT INTO clients (name, email, phone)
VALUES ('Test Client', 'test@example.com', '+1234567890');

-- التحقق من أن البيانات مشفرة
SELECT 
  id,
  name,
  name_encrypted IS NOT NULL as name_encrypted,
  email_encrypted IS NOT NULL as email_encrypted,
  phone_encrypted IS NOT NULL as phone_encrypted
FROM clients
WHERE name = 'Test Client';
```

#### اختبار للبيانات المالية:
```sql
-- إضافة income جديد (سيتم تشفير notes تلقائياً)
INSERT INTO income (amount, currency, notes)
VALUES (1000, 'USD', 'Test payment notes');

-- التحقق من أن notes مشفرة
SELECT 
  id,
  amount,
  notes,
  notes_encrypted IS NOT NULL as notes_encrypted
FROM income
WHERE notes = 'Test payment notes';
```

### 3. التحقق من Triggers

```sql
-- التحقق من وجود triggers
SELECT 
  trigger_name,
  event_manipulation,
  event_object_table,
  action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('clients', 'income', 'expenses', 'debts')
ORDER BY event_object_table, trigger_name;
```

يجب أن ترى:
- `trigger_auto_encrypt_client_data` على `clients`
- `trigger_auto_encrypt_income_notes` على `income`
- `trigger_auto_encrypt_expense_notes` على `expenses`
- `trigger_auto_encrypt_debt_notes` على `debts`

## خطوات التحقق الكاملة

### الخطوة 1: تشغيل Migrations

```sql
-- 1. التحقق من حالة التشفير
-- شغّل: 006_verify_encryption_status.sql

-- 2. تفعيل التشفير التلقائي للبيانات الجديدة
-- شغّل: 007_auto_encrypt_triggers.sql

-- 3. (اختياري) تشفير جميع البيانات المتبقية دفعة واحدة
-- شغّل: 008_encrypt_remaining_data.sql

-- 4. فحص أمني شامل
-- شغّل: 009_security_audit.sql

-- 5. إصلاح أمان مفتاح التشفير (إذا لزم الأمر)
-- شغّل: 010_fix_encryption_key_security.sql
```

### الخطوة 2: التحقق من البيانات الموجودة

```sql
-- رؤية حالة التشفير الشاملة
SELECT * FROM check_encryption_status();

-- البحث عن بيانات غير مشفرة
SELECT * FROM find_unencrypted_records();
```

### الخطوة 3: تشفير البيانات غير المشفرة

إذا وجدت بيانات غير مشفرة، لديك خياران:

#### الخيار 1: تشفير كل شيء دفعة واحدة (الأسهل)

```sql
-- شغّل migration أولاً: 008_encrypt_remaining_data.sql
-- ثم شغّل:
SELECT * FROM encrypt_all_remaining_data();
```

هذا سيُشفّر جميع البيانات غير المشفرة في جميع الجداول دفعة واحدة.

#### الخيار 2: تشفير كل جدول على حدة

```sql
-- تشفير أسماء العملاء
SELECT migrate_encrypt_client_names();

-- تشفير البيانات الشخصية (email, phone)
SELECT migrate_encrypt_personal_data();

-- تشفير notes المالية
SELECT migrate_encrypt_financial_notes();
```

### الخطوة 4: اختبار البيانات الجديدة

```sql
-- اختبار إضافة بيانات جديدة
INSERT INTO clients (name, email, phone)
VALUES ('New Test', 'newtest@example.com', '+9876543210');

-- التحقق من التشفير التلقائي
SELECT 
  name,
  name_encrypted IS NOT NULL as name_encrypted,
  email_encrypted IS NOT NULL as email_encrypted,
  phone_encrypted IS NOT NULL as phone_encrypted
FROM clients
WHERE name = 'New Test';
```

### الخطوة 5: التحقق النهائي

```sql
-- يجب أن تكون النتيجة 100% مشفرة
SELECT * FROM check_encryption_status();

-- يجب ألا توجد سجلات غير مشفرة
SELECT COUNT(*) as unencrypted_count FROM find_unencrypted_records();
-- النتيجة يجب أن تكون 0
```

## ملاحظات مهمة

1. **OAuth Tokens**: يتم تشفيرها تلقائياً في Edge Functions (`facebook-oauth/index.ts`)، لا حاجة لـ triggers

2. **الأعمدة الأصلية**: الأعمدة الأصلية (`name`, `email`, `phone`, `notes`) تبقى موجودة للتوافق مع الكود القديم. يمكنك حذفها لاحقاً بعد التأكد من أن كل شيء يعمل.

3. **الأداء**: Triggers تضيف وقتاً بسيطاً عند الإدراج/التحديث، لكنه ضئيل جداً.

4. **الأمان**: المفتاح محفوظ في جدول `encryption_keys` المحمي بـ RLS - فقط service_role يمكنه الوصول.

---

**آخر تحديث**: 2026-01-25
