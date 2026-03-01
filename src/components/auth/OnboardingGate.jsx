import { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/useAuthStore';
import { supabase } from '../../services/supabase/client';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input, { Select } from '../ui/Input';
import { isValidPhoneE164, normalizePhoneE164 } from '../../utils/validation';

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

export default function OnboardingGate({ children }) {
  const { user, session } = useAuthStore();
  const [isLoading, setIsLoading] = useState(true);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [profile, setProfile] = useState(null);
  
  // Form state
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [primaryRole, setPrimaryRole] = useState('');
  const [referralSource, setReferralSource] = useState('');
  const [referralSourceOther, setReferralSourceOther] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user || !session) {
      setIsLoading(false);
      return;
    }

    const checkOnboarding = async () => {
      try {
        // Check if profile exists and if onboarding is completed
        const { data, error: fetchError } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (fetchError && fetchError.code !== 'PGRST116') {
          // PGRST116 is "not found", which is expected for new users
          console.error('Error fetching user profile:', fetchError);
          setIsLoading(false);
          return;
        }

        if (data) {
          setProfile(data);
          setPhone(data.phone || user.user_metadata?.phone || '');
          // If onboarding is completed, allow access
          if (data.onboarding_completed_at) {
            setNeedsOnboarding(false);
          } else {
            // Profile exists but onboarding not completed
            setNeedsOnboarding(true);
            setJobTitle(data.job_title || '');
            setPrimaryRole(data.primary_role || '');
            setReferralSource(data.referral_source || '');
            setReferralSourceOther(data.referral_source_other || '');
          }
        } else {
          // No profile exists - need to create one
          setNeedsOnboarding(true);
          // Get phone from user metadata if available
          const phoneFromMeta = user.user_metadata?.phone || '';
          setPhone(phoneFromMeta);
          if (phoneFromMeta) setProfile({ phone: phoneFromMeta });
        }
      } catch (err) {
        console.error('Error checking onboarding status:', err);
      } finally {
        setIsLoading(false);
      }
    };

    checkOnboarding();
  }, [user, session]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!phone || !phone.trim()) {
      setError('Phone number is required');
      return;
    }
    if (!isValidPhoneE164(phone)) {
      setError('Enter a valid phone number with country code (example: +201012345678).');
      return;
    }

    if (!jobTitle || !jobTitle.trim()) {
      setError('Job title is required');
      return;
    }

    if (!primaryRole) {
      setError('Primary role is required');
      return;
    }

    if (!referralSource) {
      setError('Referral source is required');
      return;
    }

    if (referralSource === 'other' && !referralSourceOther?.trim()) {
      setError('Please specify how you heard about us');
      return;
    }

    setSaving(true);

    try {
      const nextPhone = normalizePhoneE164(phone);

      // Keep phone in auth metadata too (so other parts of app can access it)
      const { error: metaError } = await supabase.auth.updateUser({
        data: { phone: nextPhone },
      });
      if (metaError) {
        // Not fatal; we'll still try to save to user_profiles
        console.warn('Failed to update phone in user metadata:', metaError);
      }

      // Upsert user profile
      const { error: upsertError } = await supabase
        .from('user_profiles')
        .upsert({
          user_id: user.id,
          phone: nextPhone,
          job_title: jobTitle.trim(),
          primary_role: primaryRole,
          referral_source: referralSource,
          referral_source_other: referralSource === 'other' ? referralSourceOther.trim() : null,
          onboarding_completed_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id',
        });

      if (upsertError) {
        throw upsertError;
      }

      // Mark onboarding as complete
      setNeedsOnboarding(false);
    } catch (err) {
      console.error('Error saving onboarding data:', err);
      setError(err?.message || 'Failed to save onboarding data. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Show loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  // If no user/session, show children (will be handled by ProtectedRoute)
  if (!user || !session) {
    return children;
  }

  // If onboarding is needed, show the modal
  if (needsOnboarding) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-950">
        <Card className="w-full max-w-2xl">
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold gradient-text mb-2">Welcome to YUR Finance!</h1>
              <p className="text-slate-400">
                Let's get to know you better. This will help us personalize your experience.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                required
              />

              <Select
                label="Primary Role"
                value={primaryRole}
                onChange={(e) => setPrimaryRole(e.target.value)}
                required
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
                required
              >
                <option value="">Select an option</option>
                {REFERRAL_SOURCES.map((source) => (
                  <option key={source.value} value={source.value}>
                    {source.label}
                  </option>
                ))}
              </Select>

              {referralSource === 'other' && (
                <Input
                  label="Please specify"
                  value={referralSourceOther}
                  onChange={(e) => setReferralSourceOther(e.target.value)}
                  placeholder="How did you hear about us?"
                  required
                />
              )}

              {error && (
                <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                  {error}
                </div>
              )}

              <Button type="submit" loading={saving} className="w-full" size="lg">
                Complete Setup
              </Button>
            </form>
          </div>
        </Card>
      </div>
    );
  }

  // Onboarding complete, show children
  return children;
}
