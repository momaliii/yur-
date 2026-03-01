import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, X, Image as ImageIcon } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input, { Select } from '../components/ui/Input';
import { supabase } from '../services/supabase/client';
import { useAuthStore } from '../stores/useAuthStore';
import { isValidPhoneE164, normalizePhoneE164 } from '../utils/validation';

export default function Profile() {
  const { user, plan, isPlanLoading, setSession } = useAuthStore();
  const normalizeLogoPath = (p) => {
    if (!p) return '';
    // Backward-compat: older versions stored `invoice-logos/...` instead of just the object path.
    return p.startsWith('invoice-logos/') ? p.slice('invoice-logos/'.length) : p;
  };
  const logoInputRef = useRef(null);

  const formatDateTime = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString();
  };

  const initialName = useMemo(() => {
    return (
      user?.user_metadata?.full_name ||
      user?.user_metadata?.name ||
      user?.email?.split('@')?.[0] ||
      ''
    );
  }, [user]);

  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(user?.email || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingName, setSavingName] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // Profile fields from user_profiles table
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [primaryRole, setPrimaryRole] = useState('');
  const [referralSource, setReferralSource] = useState('');
  const [referralSourceOther, setReferralSourceOther] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);

  // Invoice branding fields
  const [invoiceBrandName, setInvoiceBrandName] = useState('');
  const [invoiceLabel, setInvoiceLabel] = useState('INVOICE');
  const [invoicePrimaryColor, setInvoicePrimaryColor] = useState('#6366f1');
  const [invoiceAccentColor, setInvoiceAccentColor] = useState('#8b5cf6');
  const [invoiceTextColor, setInvoiceTextColor] = useState('#ffffff');
  const [invoiceLogoPath, setInvoiceLogoPath] = useState('');
  const [logoUploading, setLogoUploading] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);
  const [resettingBranding, setResettingBranding] = useState(false);

  useEffect(() => {
    setName(initialName);
    setEmail(user?.email || '');
  }, [initialName, user?.email]);

  // Load user profile data
  useEffect(() => {
    if (!user) {
      setProfileLoading(false);
      return;
    }

    const loadProfile = async () => {
      try {
        const { data, error: fetchError } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (fetchError && fetchError.code !== 'PGRST116') {
          console.error('Error loading profile:', fetchError);
        }

        if (data) {
          setPhone(data.phone || '');
          setJobTitle(data.job_title || '');
          setPrimaryRole(data.primary_role || '');
          setReferralSource(data.referral_source || '');
          setReferralSourceOther(data.referral_source_other || '');
          
          // Invoice branding
          setInvoiceBrandName(data.invoice_brand_name || '');
          setInvoiceLabel(data.invoice_label || 'INVOICE');
          setInvoicePrimaryColor(data.invoice_primary_color || '#6366f1');
          setInvoiceAccentColor(data.invoice_accent_color || '#8b5cf6');
          setInvoiceTextColor(data.invoice_text_color || '#ffffff');
          setInvoiceLogoPath(normalizeLogoPath(data.invoice_logo_path));
        } else {
          // If no profile exists, try to get phone from user metadata
          const phoneFromMeta = user.user_metadata?.phone || '';
          setPhone(phoneFromMeta);
          
          // Set default brand name from user name or email
          const defaultBrandName = initialName || user?.email?.split('@')[0] || '';
          setInvoiceBrandName(defaultBrandName);
        }
      } catch (err) {
        console.error('Error loading profile:', err);
      } finally {
        setProfileLoading(false);
      }
    };

    loadProfile();
  }, [user]);

  const refreshAuthState = async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data?.session || null);
  };

  const handleSaveName = async () => {
    setError(null);
    setMessage(null);
    if (!user) return;
    setSavingName(true);
    try {
      const nextName = name.trim();
      const { error: updateError } = await supabase.auth.updateUser({
        data: { full_name: nextName },
      });
      if (updateError) throw updateError;
      await refreshAuthState();
      setMessage('Name updated.');
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSavingName(false);
    }
  };

  const handleSaveEmail = async () => {
    setError(null);
    setMessage(null);
    if (!user) return;
    const nextEmail = email.trim();
    if (!nextEmail) {
      setError('Email is required.');
      return;
    }
    setSavingEmail(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ email: nextEmail });
      if (updateError) throw updateError;
      setMessage('Email update requested. Check your inbox to confirm (if confirmation is enabled).');
      await refreshAuthState();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSavePassword = async () => {
    setError(null);
    setMessage(null);
    if (!user) return;
    if (!newPassword || newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password updated.');
      await refreshAuthState();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveProfile = async () => {
    setError(null);
    setMessage(null);
    if (!user) return;
    
    if (!phone || !phone.trim()) {
      setError('Phone number is required.');
      return;
    }
    if (!isValidPhoneE164(phone)) {
      setError('Enter a valid phone number with country code (example: +201012345678).');
      return;
    }

    setSavingProfile(true);
    try {
      const normalizedPhone = normalizePhoneE164(phone);
      const { error: upsertError } = await supabase
        .from('user_profiles')
        .upsert({
          user_id: user.id,
          phone: normalizedPhone,
          job_title: jobTitle.trim() || null,
          primary_role: primaryRole || null,
          referral_source: referralSource || null,
          referral_source_other: referralSource === 'other' ? referralSourceOther.trim() || null : null,
        }, {
          onConflict: 'user_id',
        });

      if (upsertError) throw upsertError;

      // Also update phone in user metadata
      const { error: metaError } = await supabase.auth.updateUser({
        data: { phone: normalizedPhone },
      });
      if (metaError) console.warn('Failed to update phone in metadata:', metaError);

      setMessage('Profile updated.');
      await refreshAuthState();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    // Validate file type
    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setError('Please upload a PNG, JPG, or WebP image');
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      setError('Logo file size must be less than 2MB');
      return;
    }

    setLogoUploading(true);
    setError(null);

    try {
      const fileExt = String(file.name.split('.').pop() || 'png').toLowerCase();
      const filePath = `${user.id}/logo.${fileExt}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('invoice-logos')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadError) {
        // If bucket doesn't exist, try to create it (this will fail gracefully if user doesn't have permission)
        throw uploadError;
      }

      setInvoiceLogoPath(normalizeLogoPath(filePath));
      setMessage('Logo uploaded successfully!');
    } catch (e) {
      setError(`Failed to upload logo: ${e.message || 'Please ensure the invoice-logos bucket exists in Supabase Storage'}`);
    } finally {
      // Allow re-uploading the same file
      if (event?.target) event.target.value = '';
      setLogoUploading(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!invoiceLogoPath || !user) return;

    try {
      const { error } = await supabase.storage
        .from('invoice-logos')
        .remove([normalizeLogoPath(invoiceLogoPath)]);

      if (error) throw error;

      setInvoiceLogoPath('');
      setMessage('Logo removed');
    } catch (e) {
      setError(`Failed to remove logo: ${e.message}`);
    }
  };

  const handleSaveBranding = async () => {
    setError(null);
    setMessage(null);
    if (!user) return;

    setSavingBranding(true);
    try {
      // Check if profile already exists
      const { data: existingProfile, error: existingProfileError } = await supabase
        .from('user_profiles')
        .select('user_id, phone')
        .eq('user_id', user.id)
        .maybeSingle();
      
      if (existingProfileError && existingProfileError.code !== 'PGRST116') {
        throw existingProfileError;
      }

      const brandingData = {
        invoice_brand_name: invoiceBrandName.trim() || null,
        invoice_label: invoiceLabel.trim() || 'INVOICE',
        invoice_primary_color: invoicePrimaryColor || '#6366f1',
        invoice_accent_color: invoiceAccentColor || '#8b5cf6',
        invoice_text_color: invoiceTextColor || '#ffffff',
        invoice_logo_path: normalizeLogoPath(invoiceLogoPath) || null,
        invoice_footer_mode: 'powered_by',
      };

      if (existingProfile) {
        // Profile exists - use UPDATE to only modify branding fields
        const { error: updateError } = await supabase
          .from('user_profiles')
          .update(brandingData)
          .eq('user_id', user.id);

        if (updateError) throw updateError;
      } else {
        // Profile doesn't exist - need to INSERT with required phone field
        const phoneFromMeta = user.user_metadata?.phone;
        const phoneToInsert =
          (isValidPhoneE164(phone) ? normalizePhoneE164(phone) : null) ||
          (isValidPhoneE164(phoneFromMeta) ? normalizePhoneE164(phoneFromMeta) : null);

        if (!phoneToInsert) {
          throw new Error('Please add your phone number in Profile Information (required) and click "Save profile" first.');
        }

        const { error: insertError } = await supabase
          .from('user_profiles')
          .insert({
            user_id: user.id,
            phone: phoneToInsert,
            ...brandingData,
          });

        if (insertError) throw insertError;
      }

      setMessage('Invoice branding saved successfully!');
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSavingBranding(false);
    }
  };

  const handleResetBranding = async () => {
    setError(null);
    setMessage(null);
    if (!user) return;

    // Default values
    const defaultBrandName = initialName || user?.email?.split('@')[0] || '';
    const defaultLabel = 'INVOICE';
    const defaultPrimaryColor = '#6366f1';
    const defaultAccentColor = '#8b5cf6';
    const defaultTextColor = '#ffffff';

    setResettingBranding(true);
    try {
      // Check if profile exists
      const { data: existingProfile, error: existingProfileError } = await supabase
        .from('user_profiles')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingProfileError && existingProfileError.code !== 'PGRST116') {
        throw existingProfileError;
      }

      if (existingProfile) {
        // Update with default values and remove logo
        const { error: updateError } = await supabase
          .from('user_profiles')
          .update({
            invoice_brand_name: defaultBrandName || null,
            invoice_label: defaultLabel,
            invoice_primary_color: defaultPrimaryColor,
            invoice_accent_color: defaultAccentColor,
            invoice_text_color: defaultTextColor,
            invoice_logo_path: null,
            invoice_footer_mode: 'powered_by',
          })
          .eq('user_id', user.id);

        if (updateError) throw updateError;
      }

      // Remove logo from storage if exists
      if (invoiceLogoPath) {
        try {
          await supabase.storage
            .from('invoice-logos')
            .remove([normalizeLogoPath(invoiceLogoPath)]);
        } catch {
          // Ignore logo removal errors
        }
      }

      // Reset local state
      setInvoiceBrandName(defaultBrandName);
      setInvoiceLabel(defaultLabel);
      setInvoicePrimaryColor(defaultPrimaryColor);
      setInvoiceAccentColor(defaultAccentColor);
      setInvoiceTextColor(defaultTextColor);
      setInvoiceLogoPath('');

      setMessage('Invoice branding reset to default!');
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setResettingBranding(false);
    }
  };

  const getLogoUrl = () => {
    if (!invoiceLogoPath) return null;
    const { data } = supabase.storage
      .from('invoice-logos')
      .getPublicUrl(invoiceLogoPath);
    return data?.publicUrl || null;
  };

  const PRIMARY_ROLES = [
    { value: 'media_buyer', label: 'Media Buyer' },
    { value: 'marketer', label: 'Marketer' },
    { value: 'content_creator', label: 'Content Creator' },
    { value: 'graphic_designer', label: 'Graphic Designer' },
    { value: 'agency_owner', label: 'Agency Owner' },
    { value: 'freelancer', label: 'Freelancer' },
    { value: 'other', label: 'Other' },
  ];

  const REFERRAL_SOURCES = [
    { value: 'facebook', label: 'Facebook' },
    { value: 'tiktok', label: 'TikTok' },
    { value: 'google', label: 'Google Search' },
    { value: 'youtube', label: 'YouTube' },
    { value: 'friend', label: 'Friend/Colleague' },
    { value: 'community', label: 'Online Community' },
    { value: 'other', label: 'Other' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold gradient-text">Profile</h1>
        <p className="text-slate-400 mt-1">Manage your account details and plan.</p>
      </div>

      {error ? (
        <Card className="border border-red-500/30">
          <div className="text-sm text-red-300">{error}</div>
        </Card>
      ) : null}

      {message ? (
        <Card className="border border-emerald-500/30">
          <div className="text-sm text-emerald-300">{message}</div>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <div className="space-y-2">
            <div className="text-sm text-slate-400">Current plan</div>
            <div className="text-2xl font-bold text-white">
              {isPlanLoading ? 'Loading…' : (plan || 'free').toUpperCase()}
            </div>
            <div className="text-xs text-slate-500">
              Manual activation for now (admin can change this from Admin Panel).
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="space-y-4">
            <div className="text-lg font-semibold text-white">Account</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
              <Input
                label="User ID"
                value={user?.id || ''}
                readOnly
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Created"
                value={formatDateTime(user?.created_at)}
                readOnly
              />
              <Input
                label="Last sign-in"
                value={formatDateTime(user?.last_sign_in_at)}
                readOnly
              />
            </div>

            <div className="flex justify-end">
              <Button onClick={handleSaveName} loading={savingName}>
                Save name
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="space-y-4">
          <div className="text-lg font-semibold text-white">Email</div>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@domain.com"
          />
          <div className="flex justify-end">
            <Button onClick={handleSaveEmail} loading={savingEmail}>
              Update email
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <div className="text-lg font-semibold text-white">Password</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="New password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
            />
            <Input
              label="Confirm password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <div className="flex justify-end">
            <Button onClick={handleSavePassword} loading={savingPassword}>
              Update password
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <div className="text-lg font-semibold text-white">Profile Information</div>
          {profileLoading ? (
            <div className="text-sm text-slate-400">Loading profile...</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Phone Number"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    const digits = String(e.target.value || '').replace(/\D/g, '');
                    setPhone(digits ? `+${digits}` : '');
                  }}
                  placeholder="+1234567890"
                  required
                />
                <Input
                  label="Job Title"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Senior Media Buyer, Marketing Manager"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  label="Primary Role"
                  value={primaryRole}
                  onChange={(e) => setPrimaryRole(e.target.value)}
                >
                  <option value="">Select your role</option>
                  {PRIMARY_ROLES.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </Select>

                <Select
                  label="How did you hear about us?"
                  value={referralSource}
                  onChange={(e) => {
                    setReferralSource(e.target.value);
                    if (e.target.value !== 'other') {
                      setReferralSourceOther('');
                    }
                  }}
                >
                  <option value="">Select an option</option>
                  {REFERRAL_SOURCES.map((source) => (
                    <option key={source.value} value={source.value}>
                      {source.label}
                    </option>
                  ))}
                </Select>
              </div>

              {referralSource === 'other' && (
                <Input
                  label="Please specify"
                  value={referralSourceOther}
                  onChange={(e) => setReferralSourceOther(e.target.value)}
                  placeholder="How did you hear about us?"
                />
              )}

              <div className="flex justify-end">
                <Button onClick={handleSaveProfile} loading={savingProfile}>
                  Save profile
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <div className="text-lg font-semibold text-white">Invoice Branding</div>
          <p className="text-sm text-slate-400">
            Customize how your invoices appear to clients. Your branding will be used on all invoices you create.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Brand Name"
              value={invoiceBrandName}
              onChange={(e) => setInvoiceBrandName(e.target.value)}
              placeholder={initialName || user?.email?.split('@')[0] || 'Your Company Name'}
            />
            <p className="text-xs text-slate-500 -mt-2">This will appear as the sender name on invoices.</p>
            <Input
              label="Invoice Label"
              value={invoiceLabel}
              onChange={(e) => setInvoiceLabel(e.target.value)}
              placeholder="INVOICE"
            />
            <p className="text-xs text-slate-500 -mt-2">Label shown on invoice header (e.g., “INVOICE”, “فاتورة”).</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Primary Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={invoicePrimaryColor}
                  onChange={(e) => setInvoicePrimaryColor(e.target.value)}
                  className="w-16 h-10 rounded-lg border border-white/10 cursor-pointer"
                />
                <Input
                  value={invoicePrimaryColor}
                  onChange={(e) => setInvoicePrimaryColor(e.target.value)}
                  placeholder="#6366f1"
                  className="flex-1"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">Header background</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Accent Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={invoiceAccentColor}
                  onChange={(e) => setInvoiceAccentColor(e.target.value)}
                  className="w-16 h-10 rounded-lg border border-white/10 cursor-pointer"
                />
                <Input
                  value={invoiceAccentColor}
                  onChange={(e) => setInvoiceAccentColor(e.target.value)}
                  placeholder="#8b5cf6"
                  className="flex-1"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">Table headers</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Text Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={invoiceTextColor}
                  onChange={(e) => setInvoiceTextColor(e.target.value)}
                  className="w-16 h-10 rounded-lg border border-white/10 cursor-pointer"
                />
                <Input
                  value={invoiceTextColor}
                  onChange={(e) => setInvoiceTextColor(e.target.value)}
                  placeholder="#ffffff"
                  className="flex-1"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">Header text</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Logo
            </label>
            <div className="flex items-center gap-4">
              {getLogoUrl() ? (
                <div className="relative">
                  <img
                    src={getLogoUrl()}
                    alt="Invoice logo"
                    className="h-16 w-auto rounded-lg border border-white/10 bg-white/5 p-2"
                  />
                  <button
                    onClick={handleRemoveLogo}
                    className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full hover:bg-red-600 transition-colors"
                    title="Remove logo"
                  >
                    <X size={14} className="text-white" />
                  </button>
                </div>
              ) : (
                <div className="h-16 w-32 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center">
                  <ImageIcon size={24} className="text-slate-500" />
                </div>
              )}
              <div className="flex-1">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                  disabled={logoUploading}
                />
                <Button
                  type="button"
                  variant="secondary"
                  icon={Upload}
                  loading={logoUploading}
                  disabled={logoUploading}
                  onClick={() => logoInputRef.current?.click()}
                >
                  {invoiceLogoPath ? 'Replace Logo' : 'Upload Logo'}
                </Button>
                <p className="text-xs text-slate-500 mt-1">
                  PNG, JPG, or WebP. Max 2MB. Recommended: 200x200px or larger.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/10">
            <p className="text-xs text-slate-400 mb-4">
              Footer on invoices: "Created by {invoiceBrandName || 'Your Brand'} • Powered by YUR Finance"
            </p>
            <div className="flex justify-end gap-3">
              <Button 
                variant="secondary" 
                onClick={handleResetBranding} 
                loading={resettingBranding}
                disabled={savingBranding}
              >
                Reset to Default
              </Button>
              <Button onClick={handleSaveBranding} loading={savingBranding} disabled={resettingBranding}>
                Save Branding
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

