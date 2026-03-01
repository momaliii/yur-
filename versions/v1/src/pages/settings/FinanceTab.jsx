import {
  Calendar,
  Check,
  DollarSign,
  Percent,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input, { Select } from '../../components/ui/Input';

export default function FinanceTab({
  baseCurrency,
  currencies,
  setBaseCurrency,
  exchangeRates,
  lastRateUpdate,
  isUpdatingRates,
  handleUpdateRates,
  saveStatus,
  setSaveStatus,
  localVfFee,
  setLocalVfFee,
  handleSaveVfFee,
  localVatRate,
  setLocalVatRate,
  localTaxYear,
  setLocalTaxYear,
  setVatRate,
  setTaxYear,
  openingBalances,
  openingBalanceDrafts,
  setOpeningBalanceDrafts,
  newOpeningBalance,
  setNewOpeningBalance,
  setOpeningBalance,
  deleteOpeningBalance,
  currencyService,
}) {
  return (
    <div className="space-y-6">
      {/* Base Currency */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 flex items-center justify-center">
            <DollarSign size={24} className="text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Base Currency</h3>
            <p className="text-sm text-slate-400 mb-4">
              All amounts will be converted to this currency for reporting
            </p>
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <Select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)}>
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
              <Button onClick={handleUpdateRates} variant="secondary" loading={isUpdatingRates}>
                <RefreshCw size={18} />
                Update Rates
              </Button>
            </div>
            {lastRateUpdate && (
              <p className="text-xs text-slate-500 mt-2">
                Last updated: {new Date(lastRateUpdate).toLocaleString()}
              </p>
            )}
            {saveStatus === 'rates' && (
              <p className="text-xs text-emerald-400 mt-2 flex items-center gap-1">
                <Check size={14} />
                Exchange rates updated successfully
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Opening Balances */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center">
            <Calendar size={24} className="text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Opening Balances</h3>
            <p className="text-sm text-slate-400 mb-4">
              Set your starting balance per currency (with an as-of date). Used for estimated cash balance calculations.
            </p>

            <div className="space-y-3">
              {/* Add new opening balance */}
              {(() => {
                const used = new Set((openingBalances || []).map((b) => b.currency));
                const available = currencies.filter((c) => !used.has(c));
                const canAdd = available.length > 0;

                return (
                  <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                    <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-300 mb-1">Currency</p>
                          <Select
                            value={newOpeningBalance.currency}
                            onChange={(e) =>
                              setNewOpeningBalance((prev) => ({ ...prev, currency: e.target.value }))
                            }
                            disabled={!canAdd}
                          >
                            <option value="">
                              {canAdd ? 'Select currency' : 'All currencies added'}
                            </option>
                            {available.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-300 mb-1">Amount</p>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={newOpeningBalance.amount}
                            onChange={(e) =>
                              setNewOpeningBalance((prev) => ({ ...prev, amount: e.target.value }))
                            }
                            disabled={!canAdd}
                          />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-300 mb-1">As-of date</p>
                          <Input
                            type="date"
                            value={newOpeningBalance.asOfDate}
                            onChange={(e) =>
                              setNewOpeningBalance((prev) => ({ ...prev, asOfDate: e.target.value }))
                            }
                            disabled={!canAdd}
                          />
                        </div>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <Button
                          type="button"
                          size="sm"
                          disabled={!canAdd || !newOpeningBalance.currency}
                          onClick={async () => {
                            const amountNum =
                              newOpeningBalance.amount === '' ? 0 : parseFloat(newOpeningBalance.amount);
                            if (Number.isNaN(amountNum) || !newOpeningBalance.currency) return;
                            await setOpeningBalance(newOpeningBalance.currency, {
                              amount: amountNum,
                              asOfDate: newOpeningBalance.asOfDate,
                            });
                            setSaveStatus(`opening-add-${newOpeningBalance.currency}`);
                            setTimeout(() => setSaveStatus(null), 1500);
                            setNewOpeningBalance({
                              currency: '',
                              amount: '',
                              asOfDate: new Date().toISOString().split('T')[0],
                            });
                          }}
                        >
                          {saveStatus?.startsWith('opening-add-') ? <Check size={18} /> : 'Add'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!canAdd}
                          onClick={() =>
                            setNewOpeningBalance({
                              currency: '',
                              amount: '',
                              asOfDate: new Date().toISOString().split('T')[0],
                            })
                          }
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Existing opening balances */}
              {(openingBalances || [])
                .slice()
                .sort((a, b) => (a.currency || '').localeCompare(b.currency || ''))
                .map((b) => {
                  const curr = b.currency;
                  const draft = openingBalanceDrafts[curr] || {
                    amount:
                      b?.amount !== undefined && b?.amount !== null ? b.amount.toString() : '',
                    asOfDate: b?.asOfDate || new Date().toISOString().split('T')[0],
                  };

                  return (
                    <div key={curr} className="p-3 rounded-lg bg-white/5 border border-white/10">
                      <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <p className="text-sm font-medium text-slate-300 mb-1">{curr}</p>
                            <Input
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              value={draft.amount}
                              onChange={(e) =>
                                setOpeningBalanceDrafts((prev) => ({
                                  ...prev,
                                  [curr]: { ...draft, amount: e.target.value },
                                }))
                              }
                            />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-300 mb-1">As-of date</p>
                            <Input
                              type="date"
                              value={draft.asOfDate}
                              onChange={(e) =>
                                setOpeningBalanceDrafts((prev) => ({
                                  ...prev,
                                  [curr]: { ...draft, asOfDate: e.target.value },
                                }))
                              }
                            />
                          </div>
                          <div className="sm:flex sm:flex-col sm:justify-end">
                            <p className="text-xs text-slate-500">
                              Stored:{' '}
                              <span className="text-slate-300">
                                {`${currencyService.formatCurrency(b.amount || 0, curr)} (as of ${b.asOfDate})`}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex gap-2 justify-end">
                          <Button
                            type="button"
                            size="sm"
                            onClick={async () => {
                              const amountNum = draft.amount === '' ? 0 : parseFloat(draft.amount);
                              if (Number.isNaN(amountNum)) return;
                              await setOpeningBalance(curr, { amount: amountNum, asOfDate: draft.asOfDate });
                              setSaveStatus(`opening-${curr}`);
                              setTimeout(() => setSaveStatus(null), 1500);
                            }}
                          >
                            {saveStatus === `opening-${curr}` ? <Check size={18} /> : 'Save'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setOpeningBalanceDrafts((prev) => ({
                                ...prev,
                                [curr]: {
                                  amount:
                                    b?.amount !== undefined && b?.amount !== null ? b.amount.toString() : '',
                                  asOfDate: b?.asOfDate || new Date().toISOString().split('T')[0],
                                },
                              }))
                            }
                          >
                            Clear
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              await deleteOpeningBalance(curr);
                              setSaveStatus(`opening-remove-${curr}`);
                              setTimeout(() => setSaveStatus(null), 1500);
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}

              {(openingBalances || []).length === 0 && (
                <p className="text-sm text-slate-500">No opening balances yet. Add one using the row above.</p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Vodafone Cash Fee */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center">
            <Percent size={24} className="text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Vodafone Cash Fee</h3>
            <p className="text-sm text-slate-400 mb-4">
              Default fee percentage for VF Cash payments (1-1.5%)
            </p>
            <div className="flex gap-3">
              <Input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={localVfFee}
                onChange={(e) => setLocalVfFee(e.target.value)}
                className="w-32"
              />
              <Button onClick={handleSaveVfFee}>
                {saveStatus === 'vf' ? <Check size={18} /> : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Tax Settings */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center">
            <Receipt size={24} className="text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Tax Settings</h3>
            <p className="text-sm text-slate-400 mb-4">
              Configure VAT/GST rate and tax year for tax reporting
            </p>
            <div className="space-y-4">
              <div className="flex gap-3 items-end">
                <div className="flex-1">
                  <Input
                    label="VAT/GST Rate %"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={localVatRate}
                    onChange={(e) => setLocalVatRate(e.target.value)}
                    placeholder="e.g., 14 for 14%"
                  />
                </div>
                <Button
                  onClick={() => {
                    const rate = parseFloat(localVatRate);
                    if (!isNaN(rate) && rate >= 0 && rate <= 100) {
                      setVatRate(rate);
                      setSaveStatus('vat');
                      setTimeout(() => setSaveStatus(null), 2000);
                    }
                  }}
                >
                  {saveStatus === 'vat' ? <Check size={18} /> : 'Save'}
                </Button>
              </div>
              <div className="flex gap-3 items-end">
                <div className="flex-1">
                  <Input
                    label="Tax Year"
                    type="number"
                    min="2000"
                    max="2100"
                    value={localTaxYear}
                    onChange={(e) => setLocalTaxYear(e.target.value)}
                  />
                </div>
                <Button
                  onClick={() => {
                    const year = parseInt(localTaxYear);
                    if (!isNaN(year) && year >= 2000 && year <= 2100) {
                      setTaxYear(year);
                      setSaveStatus('taxYear');
                      setTimeout(() => setSaveStatus(null), 2000);
                    }
                  }}
                >
                  {saveStatus === 'taxYear' ? <Check size={18} /> : 'Save'}
                </Button>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              VAT/GST rate is used to calculate estimated tax in tax reports
            </p>
          </div>
        </div>
      </Card>

      {/* Exchange Rates Display */}
      {Object.keys(exchangeRates).length > 0 && (
        <Card>
          <h3 className="text-lg font-semibold mb-4">Current Exchange Rates (Base: USD)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 md:gap-4">
            {currencies.map((currency) => (
              <div key={currency} className="p-3 rounded-lg bg-white/5">
                <p className="text-sm text-slate-400">{currency}</p>
                <p className="text-lg font-semibold">{exchangeRates[currency]?.toFixed(4) || 'N/A'}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

