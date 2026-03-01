import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Bot,
  User,
  Send,
  Loader2,
  TrendingUp,
  Eye,
  MousePointerClick,
  Target,
  DollarSign,
  Calendar,
  FileText,
  Sparkles,
  AlertCircle,
  Globe,
  Coins,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { Select } from '../components/ui/Input';
import reportService from '../services/reports/reportService';
import { t, getDirection, formatCurrency, supportedLocales } from '../utils/i18n';
import currencyService from '../services/currency/currencyService';
import ReportPreview from '../components/reports/ReportPreview';

export default function ShareReport() {
  const { token } = useParams();
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [locale, setLocale] = useState(null);
  const [currency, setCurrency] = useState(null);
  const [rates, setRates] = useState(null);
  const didInitFromReport = useRef(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    loadReport();
  }, [token]);

  useEffect(() => {
    // Update document direction for RTL
    const effectiveLocale = locale || 'en';
    document.documentElement.dir = getDirection(effectiveLocale);
    document.documentElement.lang = effectiveLocale;
  }, [locale]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadReport = async () => {
    try {
      setLoading(true);
      // Always fetch base numbers; convert client-side using live rates
      const data = await reportService.getPublicReport(token, null);
      setReportData(data);
      const report = data?.report;

      // Initialize locale/currency from report once (or if unset)
      if (!didInitFromReport.current || !locale) {
        setLocale(report?.defaultLocale || 'en');
      }
      if (!didInitFromReport.current || !currency) {
        setCurrency(data?.currency || report?.defaultCurrencyView || report?.baseCurrency || 'USD');
      }
      didInitFromReport.current = true;

      // Always refresh live rates (fallback to snapshot if live fails)
      const base = report?.baseCurrency || 'USD';
      try {
        const live = await currencyService.getExchangeRates(base);
        setRates(live);
      } catch {
        const snapshotRates =
          report?.currencyRates && Object.keys(report.currencyRates || {}).length > 0
            ? report.currencyRates
            : null;
        setRates(snapshotRates);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Keep currency rates updated periodically (every 30 minutes)
  useEffect(() => {
    const base = reportData?.report?.baseCurrency || 'USD';
    let cancelled = false;
    const refresh = async () => {
      try {
        const live = await currencyService.getExchangeRates(base);
        if (!cancelled) setRates(live);
      } catch {
        // ignore; keep last known rates
      }
    };
    const id = setInterval(refresh, 30 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [reportData?.report?.baseCurrency]);

  const handleSendMessage = async () => {
    const question = inputValue.trim();
    if (!question || chatLoading) return;

    const userMessage = question;
    setInputValue('');
    setMessages((prev) => [...prev, { role: 'user', content: userMessage, timestamp: new Date() }]);
    setChatLoading(true);

    try {
      const response = await reportService.chat(token, question, null, locale, currency);
      setMessages((prev) => [...prev, { role: 'assistant', content: response.answer, timestamp: new Date() }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${err.message}`, timestamp: new Date() }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCurrencyChange = (newCurrency) => {
    setCurrency(newCurrency);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const report = reportData?.report;
  const client = reportData?.client;
  const contract = reportData?.contract;
  const metrics = reportData?.metrics || [];
  const totals = reportData?.totals || { spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0 };
  const kpis = reportData?.kpis || { ctr: 0, cvr: 0, cpa: 0, roas: 0 };

  const effectiveLocale = locale || report?.defaultLocale || 'en';
  const dir = getDirection(effectiveLocale);
  const baseCurrency = report?.baseCurrency || 'USD';
  const effectiveCurrency = currency || report?.defaultCurrencyView || baseCurrency;

  const availableLocales = useMemo(() => {
    // Always allow Arabic toggle (union report locales + supported locales)
    const fromReport = Array.isArray(report?.availableLocales) ? report.availableLocales : [];
    const set = new Set([...fromReport, ...supportedLocales]);
    return Array.from(set);
  }, [report?.availableLocales]);

  const currencyOptions = useMemo(() => {
    const r = rates || report?.currencyRates;
    return r ? Object.keys(r) : [baseCurrency];
  }, [rates, report?.currencyRates, baseCurrency]);
  
  // Format currency-aware values
  const formatValue = (value) => {
    const r = rates || report?.currencyRates || null;
    if (r && effectiveCurrency !== baseCurrency) {
      const baseRate = r[baseCurrency] || 1;
      const targetRate = r[effectiveCurrency] || 1;
      const converted = (value / baseRate) * targetRate;
      return formatCurrency(converted, effectiveCurrency, effectiveLocale);
    }
    return formatCurrency(value, baseCurrency, effectiveLocale);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin text-indigo-400 mx-auto mb-4" size={48} />
          <p className="text-slate-400">Loading report...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <div className="text-center">
            <AlertCircle className="text-red-400 mx-auto mb-4" size={48} />
            <h2 className="text-xl font-bold text-white mb-2">Report Not Found</h2>
            <p className="text-slate-400">{error}</p>
          </div>
        </Card>
      </div>
    );
  }

  if (!reportData || !report) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900" dir={dir}>
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header with Language & Currency Controls */}
        <div className="mb-8">
          <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
            <div className="flex-1">
              <h1 className="text-4xl font-bold gradient-text mb-2">{report.title}</h1>
              <div className="flex items-center gap-4 text-slate-400">
                <div className="flex items-center gap-2">
                  <Calendar size={18} />
                  <span>
                    {report.periodStart && report.periodEnd
                      ? `${new Date(report.periodStart).toLocaleDateString(effectiveLocale)} - ${new Date(report.periodEnd).toLocaleDateString(effectiveLocale)}`
                      : t('report.period', effectiveLocale)}
                  </span>
                </div>
                {client?.name && (
                  <div className="flex items-center gap-2">
                    <FileText size={18} />
                    <span>{client.name}</span>
                  </div>
                )}
              </div>
            </div>
            {/* Language & Currency Selectors */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Globe size={18} className="text-slate-400" />
                <Select
                  value={effectiveLocale}
                  onChange={(e) => setLocale(e.target.value)}
                  className="bg-white/5 border-white/10 text-white"
                >
                  {availableLocales.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc === 'en' ? 'English' : loc === 'ar-EG' ? 'العربية (مصر)' : 'العربية (السعودية)'}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Coins size={18} className="text-slate-400" />
                <Select
                  value={effectiveCurrency}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className="bg-white/5 border-white/10 text-white"
                >
                  {currencyOptions.map((curr) => (
                    <option key={curr} value={curr}>
                      {curr}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* Contract Info */}
          {contract && (
            <Card className="mb-6 border-l-4 border-indigo-500">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-white mb-2">{t('report.contract', effectiveLocale)}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <span className="text-slate-400">{t('report.contractNumber', effectiveLocale)}:</span>
                      <p className="text-white font-medium">{contract.contractNumber}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">{t('report.contractValue', effectiveLocale)}:</span>
                      <p className="text-white font-medium">
                        {formatValue(contract.contractValue || 0)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">{t('report.status', effectiveLocale)}:</span>
                      <p className="text-white font-medium capitalize">{contract.status}</p>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Layout-driven blocks (Contract/KPIs/Table/Chart) */}
        <div className="mb-8">
          <ReportPreview
            hideHeader
            report={report}
            client={client}
            contract={contract}
            layout={reportData.layout || []}
            metrics={metrics}
            locale={effectiveLocale}
            currency={effectiveCurrency}
            rates={rates}
          />
        </div>

        {/* AI Chat Section */}
        <Card className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="text-purple-400" size={24} />
            <h3 className="text-lg font-semibold text-white">{t('chat.title', effectiveLocale)}</h3>
          </div>
          <div className="flex flex-col h-[500px]">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 border border-white/10 rounded-lg mb-4">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center">
                  <div>
                    <Sparkles size={48} className="mx-auto mb-4 text-indigo-400 opacity-50" />
                    <h3 className="text-lg font-medium text-slate-400 mb-2">AI Report Assistant</h3>
                    <p className="text-slate-500 max-w-sm mx-auto mb-4">
                      Ask me anything about this report. I can explain metrics, analyze performance, and provide insights.
                    </p>
                    <div className={`text-sm text-slate-600 space-y-2 max-w-md mx-auto ${dir === 'rtl' ? 'text-right' : 'text-left'}`}>
                      <p className="font-medium text-slate-400 mb-2">{t('chat.example', effectiveLocale)}</p>
                      <ul className={`space-y-1 ${dir === 'rtl' ? 'text-right' : 'text-left'} list-disc list-inside`}>
                        <li>"What's our best performing platform?"</li>
                        <li>"How is our ROAS trending?"</li>
                        <li>"What's the average CPA?"</li>
                        <li>"Which campaigns had the highest conversions?"</li>
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg, index) => (
                  <div
                    key={index}
                    className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center flex-shrink-0">
                        <Bot size={18} className="text-white" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-indigo-500 text-white'
                          : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                      <div
                        className={`text-xs mt-1 ${
                          msg.role === 'user' ? 'text-indigo-200' : 'text-slate-500'
                        }`}
                      >
                        {msg.timestamp.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-8 h-8 rounded-lg bg-slate-600 flex items-center justify-center flex-shrink-0">
                        <User size={18} className="text-white" />
                      </div>
                    )}
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center">
                    <Bot size={18} className="text-white" />
                  </div>
                  <div className="bg-white/10 rounded-2xl px-4 py-3">
                    <Loader2 className="animate-spin text-indigo-400" size={20} />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="flex gap-3">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={t('chat.placeholder', effectiveLocale)}
                className="flex-1 px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                disabled={chatLoading}
                dir={dir}
              />
              <Button onClick={handleSendMessage} disabled={!inputValue.trim() || chatLoading} icon={Send}>
                {t('chat.send', effectiveLocale)}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
