import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/useAuthStore';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import Input, { Textarea } from '../components/ui/Input';
import { supabase } from '../services/supabase/client';
import {
  Wallet,
  TrendingUp,
  Users,
  FileText,
  BarChart3,
  Shield,
  CheckCircle2,
  ChevronDown,
  Menu,
  X,
  ArrowRight,
  Sparkles,
  Target,
  Star,
} from 'lucide-react';

export default function Landing() {
  const navigate = useNavigate();
  const { session, isAuthLoading, isAdmin } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(null);

  const adminEditEnabled = (() => {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash || '';
    const queryString = hash.includes('?') ? hash.split('?').slice(1).join('?') : window.location.search.slice(1);
    const params = new URLSearchParams(queryString || '');
    return params.get('edit') === '1';
  })();

  // Redirect authenticated users to app
  useEffect(() => {
    if (!isAuthLoading && session && !(isAdmin && adminEditEnabled)) {
      navigate('/app', { replace: true });
    }
  }, [session, isAuthLoading, navigate, isAdmin, adminEditEnabled]);

  const features = [
    {
      icon: TrendingUp,
      title: 'Income + profit clarity',
      description: 'Track income, expenses, and net profit—fast. No spreadsheet chaos.',
    },
    {
      icon: Users,
      title: 'Client ops that pay',
      description: 'Manage clients, receivables, and overdue follow-ups in one place.',
    },
    {
      icon: FileText,
      title: 'Client-ready reports',
      description: 'Generate polished reports and share them in minutes.',
    },
    {
      icon: BarChart3,
      title: 'Actionable analytics',
      description: 'See what’s working, what’s leaking, and what to do next.',
    },
    {
      icon: Target,
      title: 'Goals that stick',
      description: 'Set targets, track progress, and stay consistent month over month.',
    },
    {
      icon: Shield,
      title: 'Secure by default',
      description: 'Your data stays protected. You control access and visibility.',
    },
  ];

  const DEFAULT_PRO_PRICE = '$29';
  const defaultPricingPlans = [
    {
      id: 'free',
      name: 'Free',
      price: '$0',
      period: 'forever',
      description: 'Start tracking today',
      features: [
        'Unlimited transactions',
        'Clients + receivables',
        'Core dashboards',
        'PDF exports (basic)',
        'Mobile & web',
      ],
      cta: 'Start Free',
      popular: false,
      hidden: false,
    },
    {
      id: 'pro',
      name: 'Pro',
      price: DEFAULT_PRO_PRICE,
      period: 'month',
      description: 'For operators who want speed + insight',
      features: [
        'Everything in Free',
        'Advanced analytics',
        'Smart insights',
        'Custom report templates',
        'Priority support',
        'Export to PDF/Excel',
      ],
      cta: 'Start Pro Trial',
      popular: true,
      hidden: false,
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      price: 'Custom',
      period: '',
      description: 'For teams, agencies, and advanced workflows',
      features: [
        'Everything in Pro',
        'Team collaboration',
        'Advanced permissions',
        'API access',
        'Dedicated support',
        'Custom integrations',
      ],
      cta: 'Talk to Sales',
      popular: false,
      hidden: false,
    },
  ];

  const stats = [
    { label: 'Time saved per week', value: '6+ hrs' },
    { label: 'Reports in minutes', value: '< 5 min' },
    { label: 'Clients managed', value: '100+' },
    { label: 'Always-on sync', value: 'Offline' },
  ];

  const trustedBy = ['Meta Ads', 'TikTok Ads', 'Google Ads', 'Stripe', 'Shopify', 'Supabase'];

  const [pricingPlans, setPricingPlans] = useState(() => {
    return defaultPricingPlans;
  });

  useEffect(() => {
    let cancelled = false;
    const loadPlans = async () => {
      try {
        const { data, error } = await supabase
          .from('landing_pricing_plans')
          .select('*')
          .order('sort_order', { ascending: true });
        if (error) throw error;
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          // Normalize shape to what the UI expects
          const normalized = data.map((p) => ({
            id: p.id,
            name: p.name,
            price: p.price,
            period: p.period || '',
            description: p.description || '',
            cta: p.cta || 'Get Started',
            features: Array.isArray(p.features) ? p.features : [],
            popular: !!p.popular,
            hidden: !!p.hidden,
            sort_order: typeof p.sort_order === 'number' ? p.sort_order : 0,
          }));
          setPricingPlans(normalized);
        }
      } catch {
        // keep defaults if DB isn't ready yet
      }
    };
    loadPlans();
    return () => {
      cancelled = true;
    };
  }, []);

  const visiblePricingPlans = pricingPlans.filter((p) => !p.hidden);

  const [isPlansModalOpen, setIsPlansModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planDraft, setPlanDraft] = useState(null);

  const startEditPlan = (plan) => {
    setEditingPlanId(plan?.id || null);
    setPlanDraft({
      id: plan?.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
      name: plan?.name || '',
      price: plan?.price || '',
      period: plan?.period || '',
      description: plan?.description || '',
      cta: plan?.cta || 'Get Started',
      popular: !!plan?.popular,
      hidden: !!plan?.hidden,
      featuresText: Array.isArray(plan?.features) ? plan.features.join('\n') : '',
    });
  };

  const savePlanDraft = () => {
    if (!planDraft) return;
    const next = {
      id: planDraft.id,
      name: String(planDraft.name || '').trim() || 'Plan',
      price: String(planDraft.price || '').trim() || '$0',
      period: String(planDraft.period || '').trim(),
      description: String(planDraft.description || '').trim(),
      cta: String(planDraft.cta || '').trim() || 'Get Started',
      popular: !!planDraft.popular,
      hidden: !!planDraft.hidden,
      sort_order: Number.isFinite(Number(planDraft.sort_order)) ? Number(planDraft.sort_order) : 0,
      features: String(planDraft.featuresText || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    };

    // Optimistic UI update
    setPricingPlans((prev) => {
      const without = prev.filter((p) => p.id !== next.id);
      const withPopularFixed = next.popular ? without.map((p) => ({ ...p, popular: false })) : without;
      const merged = [...withPopularFixed, next];
      return merged.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    });

    // Persist to DB (admins only, enforced by RLS)
    supabase
      .from('landing_pricing_plans')
      .upsert(
        {
          id: next.id,
          name: next.name,
          price: next.price,
          period: next.period || null,
          description: next.description || null,
          cta: next.cta || null,
          features: next.features,
          popular: next.popular,
          hidden: next.hidden,
          sort_order: next.sort_order ?? 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      )
      .then(async ({ error }) => {
        if (error) return;
        // If popular, ensure only one popular in DB.
        if (next.popular) {
          await supabase
            .from('landing_pricing_plans')
            .update({ popular: false, updated_at: new Date().toISOString() })
            .neq('id', next.id);
        }
      })
      .catch(() => {});

    setEditingPlanId(null);
    setPlanDraft(null);
  };

  const deletePlan = (id) => {
    setPricingPlans((prev) => prev.filter((p) => p.id !== id));
    if (editingPlanId === id) {
      setEditingPlanId(null);
      setPlanDraft(null);
    }
    supabase.from('landing_pricing_plans').delete().eq('id', id).catch(() => {});
  };

  const togglePlanHidden = (id) => {
    setPricingPlans((prev) => prev.map((p) => (p.id === id ? { ...p, hidden: !p.hidden } : p)));
    const nextHidden = pricingPlans.find((p) => p.id === id)?.hidden;
    supabase
      .from('landing_pricing_plans')
      .update({ hidden: !nextHidden, updated_at: new Date().toISOString() })
      .eq('id', id)
      .catch(() => {});
  };

  const setPopularPlan = (id) => {
    setPricingPlans((prev) => prev.map((p) => ({ ...p, popular: p.id === id })));
    supabase
      .from('landing_pricing_plans')
      .update({ popular: true, updated_at: new Date().toISOString() })
      .eq('id', id)
      .then(() =>
        supabase
          .from('landing_pricing_plans')
          .update({ popular: false, updated_at: new Date().toISOString() })
          .neq('id', id),
      )
      .catch(() => {});
  };

  const resetPlansToDefault = () => {
    setPricingPlans(defaultPricingPlans);
    setEditingPlanId(null);
    setPlanDraft(null);
  };

  const testimonials = [
    {
      name: 'Sarah Chen',
      role: 'Media Buyer',
      company: 'Digital Ads Co.',
      content: 'YUR Finance transformed how I manage my finances. The client reporting feature alone saved me hours every week.',
      avatar: 'SC',
    },
    {
      name: 'Marcus Johnson',
      role: 'Freelance Consultant',
      company: 'Independent',
      content: 'Finally, a finance tool built for creators and marketers. The analytics are incredible and the interface is so intuitive.',
      avatar: 'MJ',
    },
    {
      name: 'Emily Rodriguez',
      role: 'Agency Owner',
      company: 'Growth Marketing Agency',
      content: 'We switched our entire team to YUR Finance. The collaboration features and detailed reporting are game-changers.',
      avatar: 'ER',
    },
  ];

  const faqs = [
    {
      question: 'Is my financial data secure?',
      answer: 'Yes, absolutely. We use bank-level encryption and store your data securely. Your privacy is our top priority, and we never share your financial information with third parties.',
    },
    {
      question: 'Can I use YUR Finance offline?',
      answer: 'Yes! YUR Finance works offline and syncs your data when you reconnect. Perfect for working on the go without internet access.',
    },
    {
      question: 'What payment methods do you accept?',
      answer: 'We accept all major credit cards, debit cards, and PayPal. Enterprise plans can be paid via invoice.',
    },
    {
      question: 'Can I export my data?',
      answer: 'Yes, you can export all your data at any time in multiple formats including CSV, PDF, and Excel. Your data belongs to you.',
    },
    {
      question: 'Do you offer a free trial?',
      answer: 'Yes! The Starter plan is free forever, and Professional plans come with a 14-day free trial. No credit card required.',
    },
    {
      question: 'Is there a mobile app?',
      answer: 'Yes, YUR Finance is available as a native mobile app for iOS and Android, as well as a web app that works on any device.',
    },
  ];

  const toggleFaq = (index) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute -top-32 -left-32 h-[520px] w-[520px] rounded-full bg-indigo-500/20 blur-3xl animate-pulse" />
        <div className="absolute top-24 -right-32 h-[520px] w-[520px] rounded-full bg-cyan-500/20 blur-3xl animate-pulse" />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 h-[640px] w-[640px] rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-slate-900/40 to-slate-950/70" />
      </div>

      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center">
                <Wallet size={24} className="text-white" />
              </div>
              <span className="font-bold text-xl gradient-text">YUR Finance</span>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-8">
              <a href="#features" className="text-slate-300 hover:text-white transition-colors">
                Features
              </a>
              <a href="#pricing" className="text-slate-300 hover:text-white transition-colors">
                Pricing
              </a>
              <a href="#faq" className="text-slate-300 hover:text-white transition-colors">
                FAQ
              </a>
              <Link
                to="/login"
                className="text-slate-300 hover:text-white transition-colors"
              >
                Sign In
              </Link>
              <Link to="/signup">
                <Button icon={ArrowRight} iconPosition="right" className="animate-pulse-glow">
                  Get Started
                </Button>
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button
              className="md:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>

          {/* Mobile Menu */}
          {mobileMenuOpen && (
            <div className="md:hidden py-4 space-y-4 border-t border-white/10">
              <a
                href="#features"
                className="block text-slate-300 hover:text-white transition-colors"
                onClick={() => setMobileMenuOpen(false)}
              >
                Features
              </a>
              <a
                href="#pricing"
                className="block text-slate-300 hover:text-white transition-colors"
                onClick={() => setMobileMenuOpen(false)}
              >
                Pricing
              </a>
              <a
                href="#faq"
                className="block text-slate-300 hover:text-white transition-colors"
                onClick={() => setMobileMenuOpen(false)}
              >
                FAQ
              </a>
              <Link
                to="/login"
                className="block text-slate-300 hover:text-white transition-colors"
                onClick={() => setMobileMenuOpen(false)}
              >
                Sign In
              </Link>
              <Link to="/signup" className="w-full block">
                <Button className="w-full" icon={ArrowRight} iconPosition="right">
                  Get Started
                </Button>
              </Link>
            </div>
          )}
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass border border-white/10 mb-8 animate-fade-in">
            <Sparkles size={16} className="text-indigo-400" />
            <span className="text-sm text-slate-300">Built for Creators, Marketers & Freelancers</span>
          </div>
          
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold mb-6 animate-fade-in tracking-tight">
            <span className="gradient-text">Track profit.</span>{' '}
            <span className="text-white">Invoice clients.</span>
            <br />
            <span className="text-white">Ship reports—</span>
            <span className="gradient-text">fast.</span>
          </h1>
          
          <p className="text-xl sm:text-2xl text-slate-300 max-w-3xl mx-auto mb-10 animate-fade-in">
            One dashboard to run your finances: income, receivables, expenses, reporting, and the next action—without busywork.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 mb-10 animate-fade-in">
            <div className="glass border border-white/10 rounded-full px-4 py-2 text-sm text-slate-300">
              <span className="text-emerald-400 font-semibold">Offline-first</span> sync when ready
            </div>
            <div className="glass border border-white/10 rounded-full px-4 py-2 text-sm text-slate-300">
              <span className="text-indigo-400 font-semibold">Client-ready</span> PDF reports
            </div>
            <div className="glass border border-white/10 rounded-full px-4 py-2 text-sm text-slate-300">
              <span className="text-cyan-400 font-semibold">Insights</span> in seconds
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mb-16 animate-fade-in">
            <Link to="/signup">
              <Button
                size="lg"
                icon={ArrowRight}
                iconPosition="right"
                className="text-lg px-8 py-4 animate-pulse-glow"
              >
                Start Free
              </Button>
            </Link>
            <Link to="/demo">
              <Button
                variant="secondary"
                size="lg"
                className="text-lg px-8 py-4"
              >
                Try Demo
              </Button>
            </Link>
            <Link to="/login">
              <Button
                variant="outline"
                size="lg"
                className="text-lg px-8 py-4"
              >
                Sign In
              </Button>
            </Link>
          </div>

          <div className="text-sm text-slate-400 -mt-10 mb-12 animate-fade-in">
            No credit card for Free. Upgrade to Pro anytime.
          </div>

          {/* Social proof */}
          <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
            {stats.map((s) => (
              <div key={s.label} className="glass border border-white/10 rounded-2xl p-4 text-left">
                <div className="text-2xl font-bold text-white">{s.value}</div>
                <div className="text-sm text-slate-400">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="max-w-5xl mx-auto">
            <div className="text-xs uppercase tracking-widest text-slate-500 mb-3">Trusted by teams working with</div>
            <div className="flex flex-wrap justify-center gap-3">
              {trustedBy.map((name) => (
                <div
                  key={name}
                  className="glass border border-white/10 rounded-full px-4 py-2 text-sm text-slate-300"
                >
                  {name}
                </div>
              ))}
            </div>
          </div>

          {/* Preview Mockup */}
          <div className="relative max-w-6xl mx-auto mt-12 animate-fade-in">
            <div className="absolute -inset-6 rounded-3xl bg-gradient-to-r from-indigo-500/20 via-cyan-500/15 to-emerald-500/10 blur-2xl" />
            <div className="relative glass rounded-2xl p-4 border border-white/10 shadow-2xl">
              <div className="bg-slate-950/60 rounded-xl overflow-hidden border border-white/10">
                <div className="flex items-center justify-between gap-2 p-4 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-500"></div>
                    <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                    <div className="w-3 h-3 rounded-full bg-green-500"></div>
                  </div>
                  <div className="text-xs text-slate-400">Dashboard preview</div>
                </div>

                <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm text-slate-400">This month</div>
                        <div className="text-2xl font-bold text-white">$48,320</div>
                      </div>
                      <div className="glass border border-white/10 rounded-xl px-3 py-2 text-sm text-emerald-300">
                        +18.4%
                      </div>
                    </div>
                    <div className="h-40 rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-500/10 via-cyan-500/10 to-emerald-500/10" />
                    <div className="grid grid-cols-3 gap-3">
                      <div className="glass border border-white/10 rounded-2xl p-3">
                        <div className="text-xs text-slate-400">Receivables</div>
                        <div className="text-lg font-semibold text-white">$9,240</div>
                      </div>
                      <div className="glass border border-white/10 rounded-2xl p-3">
                        <div className="text-xs text-slate-400">Expenses</div>
                        <div className="text-lg font-semibold text-white">$12,870</div>
                      </div>
                      <div className="glass border border-white/10 rounded-2xl p-3">
                        <div className="text-xs text-slate-400">Net</div>
                        <div className="text-lg font-semibold text-emerald-300">$35,450</div>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-4">
                    <div className="glass border border-white/10 rounded-2xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="text-sm font-semibold text-white">Top clients</div>
                        <div className="text-xs text-slate-400">Last 30 days</div>
                      </div>
                      <div className="space-y-3">
                        {[
                          { name: 'Atlas Media', value: '$14.2k' },
                          { name: 'Nova Growth', value: '$9.8k' },
                          { name: 'Peak Labs', value: '$7.1k' },
                        ].map((c) => (
                          <div key={c.name} className="flex items-center justify-between">
                            <div className="text-sm text-slate-300">{c.name}</div>
                            <div className="text-sm font-semibold text-white">{c.value}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="glass border border-white/10 rounded-2xl p-4">
                      <div className="text-sm font-semibold text-white mb-3">Next actions</div>
                      <div className="space-y-2 text-sm text-slate-300">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 size={18} className="text-emerald-400" />
                          Send 2 overdue invoices
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 size={18} className="text-indigo-400" />
                          Generate January client report
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 size={18} className="text-cyan-400" />
                          Review expenses categories
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 px-4 sm:px-6 lg:px-8 bg-slate-900/50 scroll-mt-24">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold mb-4">
              Everything You Need to <span className="gradient-text">Manage Your Finances</span>
            </h2>
            <p className="text-xl text-slate-300 max-w-2xl mx-auto">
              Powerful features designed specifically for creators, marketers, designers, and freelancers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <div
                key={index}
                className="glass rounded-2xl p-6 card-hover border border-white/10 relative overflow-hidden"
              >
                <div className="absolute -top-16 -right-16 h-40 w-40 rounded-full bg-gradient-to-br from-indigo-500/20 to-cyan-500/10 blur-2xl" />
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center mb-4">
                  <feature.icon size={24} className="text-white" />
                </div>
                <h3 className="text-xl font-bold mb-2 text-white">{feature.title}</h3>
                <p className="text-slate-300">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 px-4 sm:px-6 lg:px-8 scroll-mt-24">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold mb-4">
              Simple, <span className="gradient-text">Transparent Pricing</span>
            </h2>
            <p className="text-xl text-slate-300 max-w-2xl mx-auto">
              Choose the plan that fits your needs. Upgrade or downgrade anytime.
            </p>

            {isAdmin && adminEditEnabled ? (
              <div className="mt-6 flex items-center justify-center gap-3">
                <Button variant="secondary" onClick={() => setIsPlansModalOpen(true)}>
                  Manage pricing plans
                </Button>
                <Button variant="outline" onClick={resetPlansToDefault}>
                  Reset defaults
                </Button>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {visiblePricingPlans.map((plan, index) => (
              <div
                key={index}
                className={`glass rounded-2xl p-8 border-2 card-hover relative overflow-visible
                  ${plan.popular 
                    ? 'border-indigo-500 scale-105' 
                    : 'border-white/10'
                  }`}
              >
                <div className="pointer-events-none absolute -top-24 -right-24 -z-10 h-64 w-64 rounded-full bg-gradient-to-br from-indigo-500/20 via-cyan-500/10 to-emerald-500/10 blur-2xl" />
                {plan.popular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full text-sm font-medium z-10">
                    Most Popular
                  </div>
                )}
                <div className="mb-6">
                  <h3 className="text-2xl font-bold mb-2 text-white">{plan.name}</h3>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-4xl font-bold gradient-text">{plan.price}</span>
                    {plan.period && (
                      <span className="text-slate-400">/{plan.period}</span>
                    )}
                  </div>
                  <p className="text-slate-300 text-sm">{plan.description}</p>
                </div>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((feature, fIndex) => (
                    <li key={fIndex} className="flex items-start gap-3">
                      <CheckCircle2 size={20} className="text-emerald-400 flex-shrink-0 mt-0.5" />
                      <span className="text-slate-300">{feature}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/signup" className="w-full block">
                  <Button
                    variant={plan.popular ? 'primary' : 'outline'}
                    className="w-full"
                    size="lg"
                  >
                    {plan.cta}
                  </Button>
                </Link>
                {plan.name === 'Pro' ? (
                  <div className="mt-3 text-xs text-slate-400 text-center">
                    14-day trial. Cancel anytime.
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </section>

      {isAdmin && adminEditEnabled ? (
        <PlansAdminModal
          isOpen={isPlansModalOpen}
          onClose={() => {
            setIsPlansModalOpen(false);
            setEditingPlanId(null);
            setPlanDraft(null);
          }}
          plans={[...pricingPlans].sort((a, b) => (a.id === 'pro' ? -1 : b.id === 'pro' ? 1 : 0))}
          onEdit={(p) => startEditPlan(p)}
          onAdd={() => startEditPlan(null)}
          onDelete={deletePlan}
          onToggleHidden={togglePlanHidden}
          onSetPopular={setPopularPlan}
          planDraft={planDraft}
          setPlanDraft={setPlanDraft}
          onSaveDraft={savePlanDraft}
        />
      ) : null}

      {/* Testimonials Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-slate-900/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold mb-4">
              Loved by <span className="gradient-text">Thousands</span>
            </h2>
            <p className="text-xl text-slate-300 max-w-2xl mx-auto">
              See what our users are saying about YUR Finance.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {testimonials.map((testimonial, index) => (
              <div
                key={index}
                className="glass rounded-2xl p-6 border border-white/10 card-hover relative overflow-hidden"
              >
                <div className="absolute -top-20 -right-20 h-48 w-48 rounded-full bg-gradient-to-br from-indigo-500/15 to-cyan-500/10 blur-2xl" />
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-white font-bold">
                    {testimonial.avatar}
                  </div>
                  <div>
                    <div className="font-bold text-white">{testimonial.name}</div>
                    <div className="text-sm text-slate-400">
                      {testimonial.role} at {testimonial.company}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 mb-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={16} className="text-amber-400" />
                  ))}
                </div>
                <p className="text-slate-300 leading-relaxed">"{testimonial.content}"</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-20 px-4 sm:px-6 lg:px-8 scroll-mt-24">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold mb-4">
              Frequently Asked <span className="gradient-text">Questions</span>
            </h2>
            <p className="text-xl text-slate-300 max-w-2xl mx-auto">
              Everything you need to know about YUR Finance.
            </p>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, index) => (
              <div
                key={index}
                className="glass rounded-xl border border-white/10 overflow-hidden"
              >
                <button
                  onClick={() => toggleFaq(index)}
                  className="w-full p-6 flex items-center justify-between text-left hover:bg-white/5 transition-colors"
                >
                  <span className="text-lg font-semibold text-white pr-8">
                    {faq.question}
                  </span>
                  <ChevronDown
                    size={24}
                    className={`text-slate-400 flex-shrink-0 transition-transform
                      ${openFaq === index ? 'rotate-180' : ''}`}
                  />
                </button>
                {openFaq === index && (
                  <div className="px-6 pb-6 text-slate-300 leading-relaxed animate-fade-in">
                    {faq.answer}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center glass rounded-2xl p-12 border border-white/10">
          <h2 className="text-4xl sm:text-5xl font-bold mb-4">
            Ready to <span className="gradient-text">Get Started?</span>
          </h2>
          <p className="text-xl text-slate-300 mb-8 max-w-2xl mx-auto">
            Join thousands of creators, marketers, designers, and freelancers who trust YUR Finance to manage their finances.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/signup">
              <Button
                size="lg"
                icon={ArrowRight}
                iconPosition="right"
                className="text-lg px-8 py-4"
              >
                Start Free Trial
              </Button>
            </Link>
            <Link to="/demo">
              <Button
                variant="secondary"
                size="lg"
                className="text-lg px-8 py-4"
              >
                Try Demo
              </Button>
            </Link>
            <Link to="/login">
              <Button
                variant="outline"
                size="lg"
                className="text-lg px-8 py-4"
              >
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center">
                  <Wallet size={24} className="text-white" />
                </div>
                <span className="font-bold text-xl gradient-text">YUR Finance</span>
              </div>
              <p className="text-slate-400 text-sm">
                Financial management made simple for creators, marketers, designers, and freelancers.
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4">Product</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#pricing" className="hover:text-white transition-colors">Pricing</a></li>
                <li><Link to="/login" className="hover:text-white transition-colors">Sign In</Link></li>
                <li><Link to="/signup" className="hover:text-white transition-colors">Sign Up</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4">Resources</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><a href="#faq" className="hover:text-white transition-colors">FAQ</a></li>
                <li><Link to="/app/help" className="hover:text-white transition-colors">Help Center</Link></li>
                <li><a href="#" className="hover:text-white transition-colors">Documentation</a></li>
                <li><a href="#" className="hover:text-white transition-colors">API</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4">Company</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><a href="#" className="hover:text-white transition-colors">About</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Blog</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Contact</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Privacy</a></li>
              </ul>
            </div>
          </div>
          <div className="pt-8 border-t border-white/10 text-center text-sm text-slate-400">
            <p>&copy; {new Date().getFullYear()} YUR Finance. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function PlansAdminModal({
  isOpen,
  onClose,
  plans,
  onEdit,
  onAdd,
  onDelete,
  onToggleHidden,
  onSetPopular,
  planDraft,
  setPlanDraft,
  onSaveDraft,
}) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Manage pricing plans" size="xl">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-slate-400">Plans</div>
            <Button variant="primary" onClick={onAdd}>
              Add plan
            </Button>
          </div>

          <div className="space-y-2">
            {plans.map((p) => (
              <div key={p.id} className="glass border border-white/10 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="font-semibold text-white">{p.name}</div>
                      {p.popular ? (
                        <div className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-500/30">
                          popular
                        </div>
                      ) : null}
                      {p.hidden ? (
                        <div className="text-xs px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-200 border border-white/10">
                          hidden
                        </div>
                      ) : null}
                    </div>
                    <div className="text-sm text-slate-400">
                      {p.price}{p.period ? ` / ${p.period}` : ''} • {p.cta}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => onEdit(p)}>
                      Edit
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onToggleHidden(p.id)}>
                      {p.hidden ? 'Show' : 'Hide'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onSetPopular(p.id)}>
                      Set popular
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => onDelete(p.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass border border-white/10 rounded-xl p-4">
          <div className="text-sm text-slate-400 mb-4">Edit plan</div>
          {planDraft ? (
            <div className="space-y-4">
              <Input
                label="Name"
                value={planDraft.name}
                onChange={(e) => setPlanDraft((d) => ({ ...d, name: e.target.value }))}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Price (string)"
                  value={planDraft.price}
                  onChange={(e) => setPlanDraft((d) => ({ ...d, price: e.target.value }))}
                  placeholder="$29"
                />
                <Input
                  label="Period"
                  value={planDraft.period}
                  onChange={(e) => setPlanDraft((d) => ({ ...d, period: e.target.value }))}
                  placeholder="month / year / forever"
                />
              </div>
              <Input
                label="CTA"
                value={planDraft.cta}
                onChange={(e) => setPlanDraft((d) => ({ ...d, cta: e.target.value }))}
              />
              <Textarea
                label="Description"
                value={planDraft.description}
                onChange={(e) => setPlanDraft((d) => ({ ...d, description: e.target.value }))}
              />
              <Textarea
                label="Features (one per line)"
                value={planDraft.featuresText}
                onChange={(e) => setPlanDraft((d) => ({ ...d, featuresText: e.target.value }))}
              />

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={!!planDraft.hidden}
                    onChange={(e) => setPlanDraft((d) => ({ ...d, hidden: e.target.checked }))}
                  />
                  Hidden
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={!!planDraft.popular}
                    onChange={(e) => setPlanDraft((d) => ({ ...d, popular: e.target.checked }))}
                  />
                  Popular
                </label>
              </div>

              <div className="flex gap-3">
                <Button variant="primary" onClick={onSaveDraft}>
                  Save
                </Button>
                <Button variant="secondary" onClick={() => setPlanDraft(null)}>
                  Cancel
                </Button>
              </div>
              <div className="text-xs text-slate-400">
                Changes are saved in your browser (localStorage) and will affect the landing page immediately.
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-400">
              Select a plan to edit, or click “Add plan”.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
