import { useCallback, useEffect, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Textarea } from '../../../components/ui/Input';
import { supabase } from '../../../services/supabase/client';

export default function PricingPlansTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [pricingPlans, setPricingPlans] = useState([]);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planDraft, setPlanDraft] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const loadPricingPlans = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('landing_pricing_plans')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      setPricingPlans(Array.isArray(data) ? data : []);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadPricingPlans();
  }, [loadPricingPlans]);

  const openPlanEditor = (plan) => {
    setPlanDraft({
      id: plan?.id || null,
      name: plan?.name || '',
      price: plan?.price || '',
      period: plan?.period || '',
      description: plan?.description || '',
      cta: plan?.cta || '',
      featuresText: Array.isArray(plan?.features) ? plan.features.join('\n') : '',
      hidden: !!plan?.hidden,
      popular: !!plan?.popular,
      sort_order: typeof plan?.sort_order === 'number' ? plan.sort_order : 0,
    });
    setPlanModalOpen(true);
  };

  const savePlan = async () => {
    if (!planDraft) return;
    setLoading(true);
    try {
      const payload = {
        ...(planDraft.id ? { id: planDraft.id } : {}),
        name: String(planDraft.name || '').trim() || 'Plan',
        price: String(planDraft.price || '').trim() || '$0',
        period: String(planDraft.period || '').trim() || null,
        description: String(planDraft.description || '').trim() || null,
        cta: String(planDraft.cta || '').trim() || null,
        features: String(planDraft.featuresText || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        hidden: !!planDraft.hidden,
        popular: !!planDraft.popular,
        sort_order: Number.isFinite(Number(planDraft.sort_order)) ? Number(planDraft.sort_order) : 0,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('landing_pricing_plans')
        .upsert(payload, { onConflict: 'id' })
        .select()
        .maybeSingle();
      if (error) throw error;

      // Ensure only one popular
      if (payload.popular && data?.id) {
        await supabase
          .from('landing_pricing_plans')
          .update({ popular: false, updated_at: new Date().toISOString() })
          .neq('id', data.id);
      }

      setPlanModalOpen(false);
      setPlanDraft(null);
      await loadPricingPlans();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const deletePlan = async (id) => {
    setLoading(true);
    try {
      const { error } = await supabase.from('landing_pricing_plans').delete().eq('id', id);
      if (error) throw error;
      await loadPricingPlans();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const seedDefaultPricingPlans = async () => {
    setLoading(true);
    try {
      const rows = [
        {
          name: 'Free',
          price: '$0',
          period: 'forever',
          description: 'Start tracking today',
          cta: 'Start Free',
          features: ['Unlimited transactions', 'Clients + receivables', 'Core dashboards', 'PDF exports (basic)', 'Mobile & web'],
          popular: false,
          hidden: false,
          sort_order: 0,
          updated_at: new Date().toISOString(),
        },
        {
          name: 'Pro',
          price: '$29',
          period: 'month',
          description: 'For operators who want speed + insight',
          cta: 'Start Pro Trial',
          features: ['Everything in Free', 'Advanced analytics', 'Smart insights', 'Custom report templates', 'Priority support', 'Export to PDF/Excel'],
          popular: true,
          hidden: false,
          sort_order: 1,
          updated_at: new Date().toISOString(),
        },
        {
          name: 'Enterprise',
          price: 'Custom',
          period: '',
          description: 'For teams, agencies, and advanced workflows',
          cta: 'Talk to Sales',
          features: ['Everything in Pro', 'Team collaboration', 'Advanced permissions', 'API access', 'Dedicated support', 'Custom integrations'],
          popular: false,
          hidden: false,
          sort_order: 2,
          updated_at: new Date().toISOString(),
        },
      ];

      const { error } = await supabase.from('landing_pricing_plans').insert(rows);
      if (error) throw error;

      await loadPricingPlans();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const toggleHiddenPlan = async (plan) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('landing_pricing_plans')
        .update({ hidden: !plan.hidden, updated_at: new Date().toISOString() })
        .eq('id', plan.id);
      if (error) throw error;
      await loadPricingPlans();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const setPopular = async (plan) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('landing_pricing_plans')
        .update({ popular: true, updated_at: new Date().toISOString() })
        .eq('id', plan.id);
      if (error) throw error;
      await supabase
        .from('landing_pricing_plans')
        .update({ popular: false, updated_at: new Date().toISOString() })
        .neq('id', plan.id);
      await loadPricingPlans();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Landing Pricing Plans</h2>
          <p className="text-sm text-slate-400">
            These plans appear on the public landing page. You can hide, reorder, or mark one as "Popular".
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => openPlanEditor(null)}>
            Add plan
          </Button>
          <Button variant="outline" onClick={loadPricingPlans} loading={loading}>
            Reload
          </Button>
        </div>
      </div>

      <Card>
        {pricingPlans.length === 0 ? (
          <div className="space-y-3">
            <div className="text-slate-400 text-sm">
              No plans found in `landing_pricing_plans`. The landing page is currently showing the built-in fallback.
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={seedDefaultPricingPlans} loading={loading}>
                Create default plans
              </Button>
              <Button variant="outline" onClick={() => openPlanEditor(null)}>
                Add plan manually
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-6 lg:mx-0">
            <table className="w-full min-w-[960px]">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Name</th>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Price</th>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Status</th>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Sort</th>
                  <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pricingPlans.map((p) => (
                  <tr key={p.id} className="hover:bg-white/5 transition-colors">
                    <td className="p-3 md:p-4 text-sm text-white font-medium">{p.name}</td>
                    <td className="p-3 md:p-4 text-sm text-slate-200">
                      {p.price}{p.period ? ` / ${p.period}` : ''}
                    </td>
                    <td className="p-3 md:p-4 text-sm">
                      <div className="flex items-center gap-2">
                        {p.popular ? <span className="text-indigo-300">Popular</span> : <span className="text-slate-400">—</span>}
                        {p.hidden ? <span className="text-amber-300">Hidden</span> : <span className="text-emerald-300">Visible</span>}
                      </div>
                    </td>
                    <td className="p-3 md:p-4 text-sm text-slate-200">{p.sort_order ?? 0}</td>
                    <td className="p-3 md:p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => openPlanEditor(p)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => toggleHiddenPlan(p)}>
                          {p.hidden ? 'Show' : 'Hide'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setPopular(p)}>
                          Set popular
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setConfirmModal({
                              action: 'delete_pricing_plan',
                              planId: p.id,
                              planName: p.name,
                              onConfirm: async () => {
                                await deletePlan(p.id);
                                setConfirmModal(null);
                              },
                            })
                          }
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={planModalOpen}
        onClose={() => {
          setPlanModalOpen(false);
          setPlanDraft(null);
        }}
        title={planDraft?.id ? 'Edit Pricing Plan' : 'Add Pricing Plan'}
        size="lg"
      >
        {planDraft ? (
          <div className="space-y-4">
            <Input
              label="Name"
              value={planDraft.name}
              onChange={(e) => setPlanDraft((d) => ({ ...d, name: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Price"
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
              placeholder="Start free"
            />
            <Input
              label="Sort order"
              type="number"
              value={planDraft.sort_order}
              onChange={(e) => setPlanDraft((d) => ({ ...d, sort_order: e.target.value }))}
            />
            <Input
              label="Description"
              value={planDraft.description}
              onChange={(e) => setPlanDraft((d) => ({ ...d, description: e.target.value }))}
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-300">Features (one per line)</label>
              <textarea
                className="w-full min-h-[140px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                value={planDraft.featuresText}
                onChange={(e) => setPlanDraft((d) => ({ ...d, featuresText: e.target.value }))}
              />
            </div>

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

            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setPlanModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={savePlan} loading={loading}>
                Save
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {confirmModal && (
        <Modal
          isOpen={!!confirmModal}
          onClose={() => setConfirmModal(null)}
          title="Delete Pricing Plan"
        >
          <div className="space-y-4">
            <p className="text-slate-300">
              Are you sure you want to delete plan <strong>{confirmModal.planName}</strong>?
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setConfirmModal(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={confirmModal.onConfirm} loading={loading}>
                Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
