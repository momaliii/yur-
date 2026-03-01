# دليل إعداد التشفير في Supabase

## نظرة عامة

تم تنفيذ نظام تشفير شامل للبيانات الحساسة في قاعدة البيانات باستخدام `pgcrypto` extension. النظام يقوم بتشفير:

- **OAuth Tokens**: Access tokens و refresh tokens في جدول `ads_connections`
- **المعلومات الشخصية**: Email و phone في جدول `clients`
- **البيانات المالية**: Notes في جداول `income`, `expenses`, و `debts`

## ملخص سريع: تشفير البيانات الحالية والجديدة

### ✅ البيانات الحالية (الموجودة بالفعل)

**سيتم تشفيرها تلقائياً عند تشغيل migrations:**

1. شغّل `encryption_functions.sql` في SQL Editor
2. شغّل migrations عبر Edge Function:
   ```bash
   curl -X POST https://your-project.supabase.co/functions/v1/run-migrations \
     -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
     -d '{"migration": "all"}'
   ```

**ماذا تفعل migrations:**
- ✅ Migration 001: تشفير جميع OAuth tokens الموجودة
- ✅ Migration 002: تشفير جميع emails و phones الموجودة
- ✅ Migration 003: تشفير جميع notes المالية الموجودة

### ✅ البيانات الجديدة (عند الإدراج)

**OAuth Tokens**: ✅ جاهز - يتم التشفير تلقائياً في `facebook-oauth/index.ts`

**البيانات الشخصية والمالية**: 
- **الطريقة 1**: استخدم RPC functions بعد تشغيل `004_auto_encrypt_triggers.sql`
- **الطريقة 2**: استخدم `encryptData()` في Edge Functions عند الإدراج

**مثال:**
```typescript
import { encryptData } from '../_shared/encryption-utils.ts';

// عند إضافة client جديد
const encryptedEmail = await encryptData(supabase, clientData.email);
await supabase.from('clients').insert({
  ...clientData,
  email_encrypted: encryptedEmail,
});
```

📖 **للمزيد من التفاصيل**: راجع قسم "كيفية تشفير البيانات الحالية والجديدة" أدناه

## المتطلبات الأساسية

1. `pgcrypto` extension مفعل (موجود بالفعل في `schema.sql`)
2. مفتاح تشفير قوي (32+ bytes)
3. إعداد مفتاح التشفير في Supabase Secrets

## خطوات الإعداد

### 1. إنشاء مفتاح التشفير

قم بإنشاء مفتاح تشفير قوي باستخدام أحد الطرق التالية:

#### الطريقة 1: استخدام OpenSSL (موصى بها)
```bash
openssl rand -base64 32
```

#### الطريقة 2: استخدام Node.js
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

#### الطريقة 3: استخدام Python
```bash
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

**مثال على مفتاح:**
```
K8j3mN9pQ2rT5vX7yZ1aB4cD6eF8gH0iJ2kL4mN6pQ8rS0tU2vW4xY6zA8bC0dE
```

### 2. إعداد مفتاح التشفير (للاستخدام في SQL Editor)

**⚠️ مهم**: عند استخدام SQL Editor فقط، ستحتاج إلى تمرير المفتاح كمعامل في كل استدعاء. 

**الطريقة الموصى بها: تخزين المفتاح في جدول آمن**

قم بتشغيل هذا في SQL Editor لإنشاء جدول آمن لتخزين المفتاح:

```sql
-- إنشاء جدول لتخزين مفتاح التشفير (محمي بـ RLS)
CREATE TABLE IF NOT EXISTS public.encryption_keys (
  id INTEGER PRIMARY KEY DEFAULT 1,
  encryption_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT single_row CHECK (id = 1)
);

-- تفعيل RLS
ALTER TABLE public.encryption_keys ENABLE ROW LEVEL SECURITY;

-- فقط service_role يمكنه الوصول (لا يمكن للمستخدمين العاديين)
CREATE POLICY encryption_keys_service_only ON public.encryption_keys
  FOR ALL
  USING (auth.jwt() ->> 'role' = 'service_role')
  WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- إدراج المفتاح (شغّل هذا مرة واحدة فقط!)
-- ⚠️ استبدل 'YOUR_ENCRYPTION_KEY_HERE' بالمفتاح الفعلي
INSERT INTO public.encryption_keys (encryption_key)
VALUES ('YOUR_ENCRYPTION_KEY_HERE')
ON CONFLICT (id) DO UPDATE 
SET encryption_key = EXCLUDED.encryption_key, updated_at = NOW();
```

**⚠️ تحذير أمني**: 
- هذا الجدول محمي بـ RLS - فقط service_role يمكنه الوصول
- لا تقم بنشر المفتاح في Git
- احتفظ بنسخة آمنة من المفتاح في مكان منفصل

**الطريقة البديلة: تمرير المفتاح يدوياً**

إذا لم ترد استخدام جدول، يمكنك تمرير المفتاح كمعامل في كل استدعاء (لكن هذا أقل أماناً).

### 3. تشغيل Migrations في SQL Editor

قم بتشغيل الملفات التالية بالترتيب في Supabase SQL Editor:

#### الخطوة 1: إعداد جدول المفتاح

```sql
-- شغّل: supabase/migrations/000_setup_encryption_key_table.sql
```

ثم أدخل مفتاح التشفير:

```sql
-- ⚠️ استبدل 'YOUR_ENCRYPTION_KEY_HERE' بالمفتاح الفعلي
INSERT INTO public.encryption_keys (encryption_key)
VALUES ('YOUR_ENCRYPTION_KEY_HERE')
ON CONFLICT (id) DO UPDATE 
SET encryption_key = EXCLUDED.encryption_key, updated_at = NOW();
```

#### الخطوة 2: إنشاء دوال التشفير

```sql
-- شغّل: supabase/migrations/encryption_functions.sql
```

#### الخطوة 3: إضافة الأعمدة المشفرة

```sql
-- شغّل: supabase/migrations/002_add_encrypted_personal_data.sql
-- شغّل: supabase/migrations/003_add_encrypted_financial_notes.sql
```

#### الخطوة 4: تشفير البيانات الموجودة

```sql
-- Migration 001: تشفير OAuth tokens الموجودة
-- يمكنك تمرير المفتاح يدوياً أو استخدام المفتاح من الجدول
SELECT migrate_encrypt_existing_tokens(
  (SELECT encryption_key FROM public.encryption_keys WHERE id = 1)
);

-- Migration 002: تشفير البيانات الشخصية
SELECT migrate_encrypt_personal_data(
  (SELECT encryption_key FROM public.encryption_keys WHERE id = 1)
);

-- Migration 003: تشفير notes المالية
SELECT migrate_encrypt_financial_notes(
  (SELECT encryption_key FROM public.encryption_keys WHERE id = 1)
);

-- Migration 005: تشفير أسماء العملاء (اختياري)
SELECT migrate_encrypt_client_names(
  (SELECT encryption_key FROM public.encryption_keys WHERE id = 1)
);
```

**ملاحظة**: الدوال `encrypt_data()` و `decrypt_data()` يمكن استخدامها بدون تمرير المفتاح إذا كان موجوداً في جدول `encryption_keys`:

```sql
-- بدون تمرير المفتاح (يستخدم المفتاح من الجدول)
SELECT encrypt_data('test data');
SELECT decrypt_data('encrypted_string');
```

#### الخطوة 5: (اختياري) تشفير أسماء العملاء

```sql
-- شغّل: supabase/migrations/005_add_encrypted_client_name.sql
```

ثم شغّل migration لتشفير الأسماء الموجودة:

```sql
-- Migration 005: تشفير أسماء العملاء
SELECT migrate_encrypt_client_names();
```

### 4. التحقق من الإعداد

قم بإنشاء Edge Function بسيط للتحقق من أن التشفير يعمل:

```typescript
// test-encryption.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { encryptData, decryptData, checkEncryptionSetup } from './_shared/encryption-utils.ts';

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // Check if encryption is set up
  if (!checkEncryptionSetup()) {
    return new Response('ENCRYPTION_KEY not set in secrets', { status: 500 });
  }

  // Test encryption/decryption
  const testData = 'test data';
  const encrypted = await encryptData(supabase, testData);
  const decrypted = await decryptData(supabase, encrypted);

  return new Response(JSON.stringify({
    original: testData,
    encrypted,
    decrypted,
    match: testData === decrypted
  }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
```

أو في SQL (يتطلب تمرير المفتاح يدوياً):

```sql
-- اختبار التشفير/فك التشفير (يتطلب المفتاح)
SELECT decrypt_data(
  encrypt_data('test data', 'YOUR_KEY_HERE'),
  'YOUR_KEY_HERE'
);
```

## استخدام التشفير في الكود

### في Edge Functions

تم تحديث Edge Functions التالية لاستخدام التشفير:

- `facebook-oauth/index.ts` - تشفير tokens
- `facebook-accounts/index.ts` - فك تشفير tokens
- `facebook-sync/index.ts` - فك تشفير tokens

### استخدام Helper Functions

```typescript
import { encryptData, decryptData } from '../_shared/encryption-utils.ts';

// تشفير البيانات
const encrypted = await encryptData(supabase, 'sensitive data');

// فك تشفير البيانات
const decrypted = await decryptData(supabase, encrypted);
```

### في SQL Queries

**ملاحظة**: الدوال SQL تتطلب تمرير مفتاح التشفير كمعامل. يُفضل استخدام Edge Functions حيث المفتاح متاح تلقائياً.

```sql
-- تشفير البيانات عند الإدراج (يتطلب المفتاح)
INSERT INTO ads_connections (accessTokenEncrypted)
VALUES (encrypt_data('token_value', 'YOUR_ENCRYPTION_KEY'));

-- فك تشفير البيانات عند القراءة (يتطلب المفتاح)
SELECT decrypt_data(accessTokenEncrypted, 'YOUR_ENCRYPTION_KEY') as access_token
FROM ads_connections
WHERE id = 1;

-- استخدام helper functions للمعلومات الشخصية (يتطلب المفتاح)
SELECT 
  id,
  name,
  get_client_email_decrypted_with_key(id, 'YOUR_ENCRYPTION_KEY') as email,
  get_client_phone_decrypted_with_key(id, 'YOUR_ENCRYPTION_KEY') as phone
FROM clients;
```

**⚠️ تحذير**: لا تقم بتمرير المفتاح مباشرة في SQL queries. استخدم Edge Functions بدلاً من ذلك.

## الأمان والممارسات الجيدة

### 1. حماية مفتاح التشفير

- **لا تقم أبداً** بتخزين مفتاح التشفير في الكود
- **لا تقم أبداً** بنشر مفتاح التشفير في Git
- استخدم Supabase Secrets فقط لتخزين المفتاح
- قم بعمل backup آمن لمفتاح التشفير

### 2. Key Rotation (تغيير المفتاح)

إذا احتجت لتغيير مفتاح التشفير:

1. قم بإنشاء مفتاح جديد
2. فك تشفير جميع البيانات بالمفتاح القديم
3. شفر البيانات مرة أخرى بالمفتاح الجديد
4. قم بتحديث `app.encryption_key` في Supabase

**⚠️ تحذير**: فقدان مفتاح التشفير يعني فقدان البيانات بشكل دائم!

### 3. Backup

- قم بعمل backup منتظم لقاعدة البيانات
- احفظ مفتاح التشفير في مكان آمن منفصل
- اختبر عملية الاستعادة بشكل دوري

### 4. Monitoring

راقب أخطاء التشفير/فك التشفير في logs:

```sql
-- البحث عن أخطاء التشفير
SELECT * FROM pg_stat_statements 
WHERE query LIKE '%encrypt%' OR query LIKE '%decrypt%';
```

## استكشاف الأخطاء

### خطأ: "ENCRYPTION_KEY not set in secrets"

**الحل**: تأكد من أنك قمت بإعداد `ENCRYPTION_KEY` في Supabase Edge Functions Secrets:
1. اذهب إلى **Project Settings** → **Edge Functions** → **Secrets**
2. أضف secret جديد باسم `ENCRYPTION_KEY`
3. أدخل قيمة المفتاح الذي أنشأته
4. احفظ التغييرات

### خطأ: "syntax error at or near ```bash" في SQL Editor

**السبب**: محاولة تشغيل أمر Terminal في SQL Editor

**الحل**: 
- إذا كنت تستخدم Supabase CLI، شغّل الأمر في Terminal وليس في SQL Editor
- أو استخدم Supabase Dashboard لإضافة الـ secret (الطريقة الأسهل)

### خطأ: "Failed to decrypt data"

**الأسباب المحتملة**:
1. مفتاح التشفير غير صحيح
2. البيانات تالفة أو مشفرة بمفتاح مختلف
3. البيانات غير مشفرة (قديمة)

**الحل**: تحقق من مفتاح التشفير وتأكد من أن البيانات مشفرة بشكل صحيح.

### البيانات لا تظهر

**الحل**: تأكد من استخدام helper functions لفك التشفير:
- `get_client_email_decrypted()`
- `get_client_phone_decrypted()`
- `get_income_notes_decrypted()`
- إلخ...

## البنية الحالية

### الجداول المشفرة

1. **ads_connections**
   - `accessTokenEncrypted` - Access token مشفر
   - `refreshTokenEncrypted` - Refresh token مشفر

2. **clients**
   - `name_encrypted` - Name مشفر
   - `email_encrypted` - Email مشفر
   - `phone_encrypted` - Phone مشفر

3. **income**
   - `notes_encrypted` - Notes مشفرة

4. **expenses**
   - `notes_encrypted` - Notes مشفرة

5. **debts**
   - `notes_encrypted` - Notes مشفرة

### SQL Functions

- `encrypt_data(text, text)` - تشفير البيانات (يتطلب المفتاح كمعامل)
- `decrypt_data(text, text)` - فك تشفير البيانات (يتطلب المفتاح كمعامل)
- `check_encryption_key(text)` - التحقق من صحة المفتاح
- `get_client_name_decrypted_with_key(bigint, text)` - فك تشفير name (يتطلب المفتاح)
- `get_client_email_decrypted_with_key(bigint, text)` - فك تشفير email (يتطلب المفتاح)
- `get_client_phone_decrypted_with_key(bigint, text)` - فك تشفير phone (يتطلب المفتاح)
- `migrate_encrypt_client_names(text)` - Migration لتشفير أسماء العملاء
- `get_income_notes_decrypted_with_key(bigint, text)` - فك تشفير income notes (يتطلب المفتاح)
- `get_expense_notes_decrypted_with_key(bigint, text)` - فك تشفير expense notes (يتطلب المفتاح)
- `get_debt_notes_decrypted_with_key(bigint, text)` - فك تشفير debt notes (يتطلب المفتاح)
- `migrate_encrypt_existing_tokens(text)` - Migration لتشفير tokens الموجودة
- `migrate_encrypt_personal_data(text)` - Migration لتشفير البيانات الشخصية
- `migrate_encrypt_financial_notes(text)` - Migration لتشفير notes المالية

## كيفية تشفير البيانات الحالية والجديدة

### 1. تشفير البيانات الحالية (الموجودة بالفعل)

البيانات الموجودة حالياً في قاعدة البيانات سيتم تشفيرها تلقائياً عند تشغيل migrations:

#### الخطوة 1: تشغيل encryption_functions.sql
```sql
-- في Supabase SQL Editor
-- شغّل ملف: supabase/migrations/encryption_functions.sql
```

#### الخطوة 2: تشغيل Migrations لتشفير البيانات الموجودة

**الطريقة 1: استخدام Edge Function (موصى به)**
```bash
# نشر Edge Function
supabase functions deploy run-migrations

# تشغيل جميع migrations
curl -X POST https://your-project.supabase.co/functions/v1/run-migrations \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"migration": "all"}'
```

**الطريقة 2: تشغيل يدوي في SQL Editor**
```sql
-- Migration 001: تشفير OAuth tokens الموجودة
SELECT migrate_encrypt_existing_tokens('YOUR_ENCRYPTION_KEY');

-- Migration 002: تشفير البيانات الشخصية (email, phone)
SELECT migrate_encrypt_personal_data('YOUR_ENCRYPTION_KEY');

-- Migration 003: تشفير notes المالية
SELECT migrate_encrypt_financial_notes('YOUR_ENCRYPTION_KEY');
```

**ماذا تفعل هذه Migrations:**
- ✅ Migration 001: تشفير جميع `accessTokenEncrypted` و `refreshTokenEncrypted` في `ads_connections`
- ✅ Migration 002: تشفير جميع `email` و `phone` في `clients` وحفظها في `email_encrypted` و `phone_encrypted`
- ✅ Migration 003: تشفير جميع `notes` في `income`, `expenses`, `debts` وحفظها في `notes_encrypted`

### 2. تشفير البيانات الجديدة (عند الإدراج)

البيانات الجديدة يجب تشفيرها عند الإدراج. النظام الحالي:

#### ✅ OAuth Tokens (جاهز)
- `facebook-oauth/index.ts` يستخدم `encryptData()` تلقائياً
- أي token جديد سيتم تشفيره تلقائياً

#### ⚠️ البيانات الشخصية والمالية (يحتاج تحديث)

**الخيار 1: استخدام Database Triggers (موصى به)**

قم بإنشاء triggers لتشفير البيانات تلقائياً عند الإدراج/التحديث:

```sql
-- Trigger لتشفير email عند الإدراج/التحديث
CREATE OR REPLACE FUNCTION encrypt_client_email_trigger()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email != '' THEN
    NEW.email_encrypted := encrypt_data(NEW.email, current_setting('app.encryption_key', true));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER encrypt_email_on_insert_update
BEFORE INSERT OR UPDATE ON clients
FOR EACH ROW
EXECUTE FUNCTION encrypt_client_email_trigger();
```

**⚠️ ملاحظة**: هذا يتطلب إعداد `app.encryption_key` في database settings، أو يمكنك استخدام Edge Functions.

**الخيار 2: تحديث Edge Functions/API (الأفضل)**

عند إضافة/تحديث بيانات من خلال Edge Functions، استخدم `encryptData()`:

```typescript
import { encryptData } from '../_shared/encryption-utils.ts';

// عند إضافة client جديد
const encryptedEmail = await encryptData(supabase, clientData.email);
const encryptedPhone = await encryptData(supabase, clientData.phone);

await supabase.from('clients').insert({
  ...clientData,
  email_encrypted: encryptedEmail,
  phone_encrypted: encryptedPhone,
  // احتفظ بـ email و phone للتوافق مع الكود القديم (اختياري)
  email: clientData.email,
  phone: clientData.phone,
});
```

**الخيار 2.5: استخدام RPC Functions (موصى به للبيانات الجديدة)**

بعد تشغيل `004_auto_encrypt_triggers.sql`، يمكنك استخدام RPC functions:

```typescript
const encryptionKey = Deno.env.get('ENCRYPTION_KEY');

// إضافة client جديد مع تشفير تلقائي
const { data: clientId } = await supabase.rpc('insert_client_with_encryption', {
  client_name: 'John Doe',
  client_email: 'john@example.com',
  client_phone: '+1234567890',
  encryption_key: encryptionKey,
  // ... باقي الحقول
});

// تحديث client مع تشفير تلقائي
await supabase.rpc('update_client_with_encryption', {
  client_id: 123,
  client_email: 'newemail@example.com',
  encryption_key: encryptionKey,
});
```

**الخيار 3: استخدام Database Functions مع RPC**

قم بإنشاء RPC functions تقبل البيانات وتشفّرها:

```sql
CREATE OR REPLACE FUNCTION insert_client_encrypted(
  client_name TEXT,
  client_email TEXT,
  client_phone TEXT,
  encryption_key TEXT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_id BIGINT;
BEGIN
  INSERT INTO clients (name, email, phone, email_encrypted, phone_encrypted)
  VALUES (
    client_name,
    client_email,
    client_phone,
    encrypt_data(client_email, encryption_key),
    encrypt_data(client_phone, encryption_key)
  )
  RETURNING id INTO new_id;
  
  RETURN new_id;
END;
$$;
```

ثم استدعها من Edge Function:

```typescript
const encryptionKey = Deno.env.get('ENCRYPTION_KEY');
await supabase.rpc('insert_client_encrypted', {
  client_name: 'John Doe',
  client_email: 'john@example.com',
  client_phone: '+1234567890',
  encryption_key: encryptionKey
});
```

### 3. قراءة البيانات المشفرة (فك التشفير)

عند قراءة البيانات، استخدم `decryptData()`:

```typescript
import { decryptData } from '../_shared/encryption-utils.ts';

// قراءة client
const { data: client } = await supabase
  .from('clients')
  .select('*')
  .eq('id', clientId)
  .single();

// فك تشفير البيانات
const email = await decryptData(supabase, client.email_encrypted);
const phone = await decryptData(supabase, client.phone_encrypted);
```

## الخطوات التالية

1. ✅ إعداد مفتاح التشفير
2. ✅ تشغيل migrations لتشفير البيانات الحالية
3. ✅ تفعيل التشفير التلقائي للبيانات الجديدة (007_auto_encrypt_triggers.sql)
4. ✅ التحقق من حالة التشفير (006_verify_encryption_status.sql)
5. ⏳ تحديث Frontend/Backend لاستخدام الأعمدة المشفرة عند القراءة
6. ⏳ إزالة الأعمدة القديمة (بعد التأكد من أن كل شيء يعمل)

**📖 للمزيد من التفاصيل**: راجع `VERIFY_ENCRYPTION.md` للتحقق من حالة التشفير

## الدعم

إذا واجهت أي مشاكل، تحقق من:
- Supabase Logs في Dashboard
- Edge Functions Logs
- Database Error Logs

---

**آخر تحديث**: 2026-01-25
