import { CircleHelp } from 'lucide-react';

export default function Card({ 
  children, 
  className = '', 
  hover = false,
  gradient = false,
  padding = true,
}) {
  return (
    <div
      className={`
        rounded-2xl
        ${gradient 
          ? 'bg-gradient-to-br from-slate-800/50 to-slate-900/50' 
          : 'glass'
        }
        ${hover ? 'card-hover' : ''}
        ${padding ? 'p-6' : ''}
        ${className}
      `}
    >
      {children}
    </div>
  );
}

export function StatCard({ 
  title, 
  value, 
  subtitle, 
  icon: Icon, 
  trend, 
  trendValue,
  color = 'indigo',
  helpText,
}) {
  const colors = {
    indigo: 'from-indigo-500 to-indigo-600',
    cyan: 'from-cyan-500 to-cyan-600',
    green: 'from-emerald-500 to-emerald-600',
    red: 'from-red-500 to-red-600',
    amber: 'from-amber-500 to-amber-600',
  };

  return (
    <Card hover className="relative overflow-hidden">
      {/* Background gradient accent */}
      <div 
        className={`absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl opacity-20
          bg-gradient-to-br ${colors[color]}`}
      />
      
      <div className="relative">
        <div className="flex items-start justify-between mb-4">
          <div
            className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colors[color]}
              flex items-center justify-center shadow-lg`}
          >
            {Icon && <Icon size={24} className="text-white" />}
          </div>
          
          {trend && (
            <div
              className={`flex items-center gap-1 text-sm font-medium
                ${trend === 'up' ? 'text-emerald-400' : 'text-red-400'}`}
            >
              {trend === 'up' ? '↑' : '↓'} {trendValue}
            </div>
          )}
        </div>
        
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <p className="text-slate-400 text-sm font-medium">{title}</p>
            {helpText ? (
              <div className="relative group">
                <button
                  type="button"
                  className="p-1 rounded-md hover:bg-white/10 text-slate-500 hover:text-slate-300 transition-colors"
                  aria-label={`How ${title} is calculated`}
                >
                  <CircleHelp size={16} />
                </button>
                <div
                  className="pointer-events-none absolute left-0 top-full mt-2 w-72 max-w-[80vw]
                    rounded-xl border border-white/10 bg-slate-900/95 text-slate-200 text-xs leading-relaxed
                    shadow-lg opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150 z-50 p-3"
                  role="tooltip"
                >
                  {helpText}
                </div>
              </div>
            ) : null}
          </div>
          <div className="text-2xl font-bold text-white">{value}</div>
          {subtitle && (
            <p className="text-slate-500 text-sm">{subtitle}</p>
          )}
        </div>
      </div>
    </Card>
  );
}

