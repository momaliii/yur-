import { useMemo, useState, useEffect } from 'react';
import { Select } from '../components/ui/Input';
import { useDataStore, useSettingsStore } from '../stores/useStore';
import currencyService from '../services/currency/currencyService';
import notificationService from '../services/notifications/notificationService';
import PrivacyNotificationsTab from './settings/PrivacyNotificationsTab';
import FinanceTab from './settings/FinanceTab';
import AITab from './settings/AITab';
import DataTab from './settings/DataTab';
import IntegrationsTab from './settings/IntegrationsTab';

export default function Settings() {
  const { openingBalances, setOpeningBalance, deleteOpeningBalance } = useDataStore();
  const {
    openaiApiKey,
    baseCurrency,
    vfFeePercentage,
    currencies,
    exchangeRates,
    lastRateUpdate,
    privacyMode,
    notificationsEnabled,
    notificationPermission,
    setOpenaiApiKey,
    setBaseCurrency,
    setVfFeePercentage,
    setExchangeRates,
    setPrivacyMode,
    setNotificationsEnabled,
    setNotificationPermission,
    vatRate,
    setVatRate,
    taxYear,
    setTaxYear,
  } = useSettingsStore();

  const [localApiKey, setLocalApiKey] = useState(openaiApiKey);
  const [localVfFee, setLocalVfFee] = useState(vfFeePercentage.toString());
  const [localVatRate, setLocalVatRate] = useState(vatRate?.toString() || '0');
  const [localTaxYear, setLocalTaxYear] = useState(taxYear?.toString() || new Date().getFullYear().toString());
  const [saveStatus, setSaveStatus] = useState(null);
  const [isUpdatingRates, setIsUpdatingRates] = useState(false);

  const [activeTab, setActiveTab] = useState('privacy'); // privacy | finance | ai | integrations | data

  const [openingBalanceDrafts, setOpeningBalanceDrafts] = useState({});
  const [newOpeningBalance, setNewOpeningBalance] = useState({
    currency: '',
    amount: '',
    asOfDate: new Date().toISOString().split('T')[0],
  });

  const handleSaveApiKey = () => {
    setOpenaiApiKey(localApiKey);
    setSaveStatus('api');
    setTimeout(() => setSaveStatus(null), 2000);
  };

  const handleSaveVfFee = () => {
    const fee = parseFloat(localVfFee);
    if (!isNaN(fee) && fee >= 0 && fee <= 100) {
      setVfFeePercentage(fee);
      setSaveStatus('vf');
      setTimeout(() => setSaveStatus(null), 2000);
    }
  };

  const handleUpdateRates = async () => {
    setIsUpdatingRates(true);
    try {
      const rates = await currencyService.getExchangeRates('USD');
      setExchangeRates(rates);
      setSaveStatus('rates');
      setTimeout(() => setSaveStatus(null), 2000);
    } catch (error) {
      console.error('Failed to update rates:', error);
    }
    setIsUpdatingRates(false);
  };

  // Check notification permission on mount
  useEffect(() => {
    const checkPermission = async () => {
      const permission = await notificationService.checkPermission();
      if (permission) {
        setNotificationPermission(permission);
      }
    };
    checkPermission();
  }, [setNotificationPermission]);

  const handleRequestNotificationPermission = async () => {
    const granted = await notificationService.requestPermission();
    if (granted) {
      setNotificationPermission('granted');
      setNotificationsEnabled(true);
      // Test notification
      await notificationService.showNotification('Notifications Enabled', {
        body: 'You will now receive reminders for overdue debts, recurring expenses, and goal progress.',
      });
    } else {
      setNotificationPermission('denied');
    }
  };

  const tabs = useMemo(
    () => [
      { id: 'privacy', label: 'Privacy & Notifications' },
      { id: 'finance', label: 'Finance' },
      { id: 'ai', label: 'AI' },
      { id: 'integrations', label: 'Integrations' },
      { id: 'data', label: 'Data' },
    ],
    []
  );

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl w-full">
      <div>
        <h1 className="text-3xl font-bold gradient-text">Settings</h1>
        <p className="text-slate-400 mt-1">Configure your dashboard preferences</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'bg-white/5 text-slate-400 hover:bg-white/10 border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'privacy' && (
        <PrivacyNotificationsTab
          privacyMode={privacyMode}
          setPrivacyMode={setPrivacyMode}
          notificationsEnabled={notificationsEnabled}
          setNotificationsEnabled={setNotificationsEnabled}
          notificationPermission={notificationPermission}
          handleRequestNotificationPermission={handleRequestNotificationPermission}
        />
      )}

      {activeTab === 'finance' && (
        <FinanceTab
          baseCurrency={baseCurrency}
          currencies={currencies}
          setBaseCurrency={setBaseCurrency}
          exchangeRates={exchangeRates}
          lastRateUpdate={lastRateUpdate}
          isUpdatingRates={isUpdatingRates}
          handleUpdateRates={handleUpdateRates}
          saveStatus={saveStatus}
          setSaveStatus={setSaveStatus}
          localVfFee={localVfFee}
          setLocalVfFee={setLocalVfFee}
          handleSaveVfFee={handleSaveVfFee}
          localVatRate={localVatRate}
          setLocalVatRate={setLocalVatRate}
          localTaxYear={localTaxYear}
          setLocalTaxYear={setLocalTaxYear}
          setVatRate={setVatRate}
          setTaxYear={setTaxYear}
          openingBalances={openingBalances}
          openingBalanceDrafts={openingBalanceDrafts}
          setOpeningBalanceDrafts={setOpeningBalanceDrafts}
          newOpeningBalance={newOpeningBalance}
          setNewOpeningBalance={setNewOpeningBalance}
          setOpeningBalance={setOpeningBalance}
          deleteOpeningBalance={deleteOpeningBalance}
          currencyService={currencyService}
        />
      )}

      {activeTab === 'ai' && (
        <AITab
          openaiApiKey={openaiApiKey}
          localApiKey={localApiKey}
          setLocalApiKey={setLocalApiKey}
          handleSaveApiKey={handleSaveApiKey}
          saveStatus={saveStatus}
        />
      )}

      {activeTab === 'integrations' && (
        <IntegrationsTab />
      )}

      {activeTab === 'data' && (
        <DataTab />
      )}
    </div>
  );
}

