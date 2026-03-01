import { useCallback, useEffect, useState } from 'react';
import Card from '../../../components/ui/Card';
import { supabase } from '../../../services/supabase/client';

export default function InsightsTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState(null);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    try {
      const { data: profilesData, error: profilesError } = await supabase
        .from('user_profiles')
        .select('primary_role, referral_source, onboarding_completed_at');
      
      if (profilesError) {
        throw profilesError;
      }

      // Calculate counts
      const roleCounts = {};
      const referralCounts = {};
      let completedOnboarding = 0;
      let totalProfiles = profilesData?.length || 0;

      (profilesData || []).forEach((profile) => {
        // Count roles
        const role = profile.primary_role || 'not_set';
        roleCounts[role] = (roleCounts[role] || 0) + 1;

        // Count referral sources
        const referral = profile.referral_source || 'not_set';
        referralCounts[referral] = (referralCounts[referral] || 0) + 1;

        // Count completed onboarding
        if (profile.onboarding_completed_at) {
          completedOnboarding++;
        }
      });

      setInsights({
        roleCounts,
        referralCounts,
        completedOnboarding,
        totalProfiles,
      });
    } catch (e) {
      onError?.(e?.message || String(e));
      setInsights(null);
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-white mb-2">User Segmentation Insights</h2>
            <p className="text-slate-400 text-sm">
              Analytics on user roles, referral sources, and onboarding completion.
            </p>
          </div>

          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500 mx-auto"></div>
              <p className="text-slate-400 mt-2">Loading insights...</p>
            </div>
          ) : insights ? (
            <>
              {/* Summary Stats */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass border border-white/10 rounded-xl p-4">
                  <div className="text-sm text-slate-400">Total Profiles</div>
                  <div className="text-2xl font-bold text-white mt-1">{insights.totalProfiles}</div>
                </div>
                <div className="glass border border-white/10 rounded-xl p-4">
                  <div className="text-sm text-slate-400">Completed Onboarding</div>
                  <div className="text-2xl font-bold text-emerald-400 mt-1">
                    {insights.completedOnboarding}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {insights.totalProfiles > 0
                      ? Math.round((insights.completedOnboarding / insights.totalProfiles) * 100)
                      : 0}%
                  </div>
                </div>
                <div className="glass border border-white/10 rounded-xl p-4">
                  <div className="text-sm text-slate-400">Pending Onboarding</div>
                  <div className="text-2xl font-bold text-amber-400 mt-1">
                    {insights.totalProfiles - insights.completedOnboarding}
                  </div>
                </div>
              </div>

              {/* Role Distribution */}
              <div>
                <h3 className="text-lg font-semibold text-white mb-4">Primary Role Distribution</h3>
                <div className="space-y-2">
                  {Object.entries(insights.roleCounts)
                    .sort(([, a], [, b]) => b - a)
                    .map(([role, count]) => {
                      const percentage = insights.totalProfiles > 0
                        ? Math.round((count / insights.totalProfiles) * 100)
                        : 0;
                      const roleLabel = role === 'not_set' ? 'Not Set' : role.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                      return (
                        <div key={role} className="flex items-center gap-4">
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm text-slate-300">{roleLabel}</span>
                              <span className="text-sm font-semibold text-white">{count}</span>
                            </div>
                            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                          <div className="text-sm text-slate-400 w-12 text-right">{percentage}%</div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Referral Source Distribution */}
              <div>
                <h3 className="text-lg font-semibold text-white mb-4">Referral Source Distribution</h3>
                <div className="space-y-2">
                  {Object.entries(insights.referralCounts)
                    .sort(([, a], [, b]) => b - a)
                    .map(([source, count]) => {
                      const percentage = insights.totalProfiles > 0
                        ? Math.round((count / insights.totalProfiles) * 100)
                        : 0;
                      const sourceLabel = source === 'not_set' ? 'Not Set' : source.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                      return (
                        <div key={source} className="flex items-center gap-4">
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm text-slate-300">{sourceLabel}</span>
                              <span className="text-sm font-semibold text-white">{count}</span>
                            </div>
                            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                          <div className="text-sm text-slate-400 w-12 text-right">{percentage}%</div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-8 text-slate-400">
              No insights data available. Users need to complete onboarding first.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
