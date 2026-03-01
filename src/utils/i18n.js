// Internationalization utilities for Report Builder v2
// Supports: en, ar-EG, ar-SA

const translations = {
  en: {
    // Report labels
    'report.title': 'Report',
    'report.period': 'Period',
    'report.client': 'Client',
    'report.contract': 'Contract',
    'report.contractNumber': 'Contract Number',
    'report.contractValue': 'Contract Value',
    'report.status': 'Status',
    // KPIs
    'kpi.totalSpend': 'Total Spend',
    'kpi.totalImpressions': 'Total Impressions',
    'kpi.totalClicks': 'Total Clicks',
    'kpi.totalConversions': 'Total Conversions',
    'kpi.totalRevenue': 'Total Revenue',
    'kpi.profit': 'Profit',
    'kpi.roi': 'ROI',
    'kpi.cpc': 'CPC',
    'kpi.cpm': 'CPM',
    'kpi.messages': 'Messages',
    'kpi.leads': 'Leads',
    'kpi.views': 'Views',
    'kpi.pageEngagement': 'Page Engagement',
    'kpi.postEngagement': 'Post Engagement',
    'kpi.postComment': 'Post Comments',
    'kpi.postSave': 'Post Saves',
    'kpi.postShare': 'Post Shares',
    'kpi.ctr': 'CTR',
    'kpi.ctr.subtitle': 'Click-Through Rate',
    'kpi.cvr': 'CVR',
    'kpi.cvr.subtitle': 'Conversion Rate',
    'kpi.cpa': 'CPA',
    'kpi.cpa.subtitle': 'Cost Per Acquisition',
    'kpi.roas': 'ROAS',
    'kpi.roas.subtitle': 'Return on Ad Spend',
    // Table headers
    'table.date': 'Date',
    'table.platform': 'Platform',
    'table.spend': 'Spend',
    'table.impressions': 'Impressions',
    'table.clicks': 'Clicks',
    'table.conversions': 'Conversions',
    'table.revenue': 'Revenue',
    'table.service': 'Service',
    'table.product': 'Product',
    'table.offer': 'Offer',
    'table.detailedMetrics': 'Detailed Metrics',
    // Blocks
    'block.text': 'Summary',
    'block.text.title': 'Title',
    'block.text.body': 'Text',
    // Chat
    'chat.title': 'Ask Questions About This Report',
    'chat.placeholder': 'Ask about this report...',
    'chat.send': 'Send',
    'chat.example': 'Example questions:',
    // Currency
    'currency.usd': 'USD',
    'currency.egp': 'EGP',
    'currency.eur': 'EUR',
    'currency.sar': 'SAR',
    'currency.aed': 'AED',
  },
  'ar-EG': {
    'report.title': 'التقرير',
    'report.period': 'الفترة',
    'report.client': 'العميل',
    'report.contract': 'العقد',
    'report.contractNumber': 'رقم العقد',
    'report.contractValue': 'قيمة العقد',
    'report.status': 'الحالة',
    'kpi.totalSpend': 'إجمالي الإنفاق',
    'kpi.totalImpressions': 'إجمالي المشاهدات',
    'kpi.totalClicks': 'إجمالي النقرات',
    'kpi.totalConversions': 'إجمالي التحويلات',
    'kpi.totalRevenue': 'إجمالي الإيرادات',
    'kpi.profit': 'الربح',
    'kpi.roi': 'العائد',
    'kpi.cpc': 'تكلفة النقرة',
    'kpi.cpm': 'تكلفة الألف ظهور',
    'kpi.messages': 'الرسائل',
    'kpi.leads': 'عملاء محتملين',
    'kpi.views': 'المشاهدات',
    'kpi.pageEngagement': 'تفاعل الصفحة',
    'kpi.postEngagement': 'تفاعل المنشور',
    'kpi.postComment': 'تعليقات المنشور',
    'kpi.postSave': 'حفظ المنشور',
    'kpi.postShare': 'مشاركة المنشور',
    'kpi.ctr': 'معدل النقر',
    'kpi.ctr.subtitle': 'نسبة النقر إلى المشاهدة',
    'kpi.cvr': 'معدل التحويل',
    'kpi.cvr.subtitle': 'نسبة التحويل',
    'kpi.cpa': 'تكلفة التحويل',
    'kpi.cpa.subtitle': 'تكلفة الحصول على عميل',
    'kpi.roas': 'عائد الإنفاق',
    'kpi.roas.subtitle': 'العائد على الإنفاق الإعلاني',
    'table.date': 'التاريخ',
    'table.platform': 'المنصة',
    'table.spend': 'الإنفاق',
    'table.impressions': 'المشاهدات',
    'table.clicks': 'النقرات',
    'table.conversions': 'التحويلات',
    'table.revenue': 'الإيرادات',
    'table.service': 'الخدمة',
    'table.product': 'المنتج',
    'table.offer': 'العرض',
    'chat.title': 'اسأل عن هذا التقرير',
    'chat.placeholder': 'اسأل عن هذا التقرير...',
    'chat.send': 'إرسال',
    'chat.example': 'أمثلة على الأسئلة:',
    'currency.usd': 'دولار',
    'currency.egp': 'جنيه',
    'currency.eur': 'يورو',
    'currency.sar': 'ريال',
    'currency.aed': 'درهم',
    'block.text': 'الملخص',
    'block.text.title': 'العنوان',
    'block.text.body': 'النص',
  },
  'ar-SA': {
    'report.title': 'التقرير',
    'report.period': 'الفترة',
    'report.client': 'العميل',
    'report.contract': 'العقد',
    'report.contractNumber': 'رقم العقد',
    'report.contractValue': 'قيمة العقد',
    'report.status': 'الحالة',
    'kpi.totalSpend': 'إجمالي الإنفاق',
    'kpi.totalImpressions': 'إجمالي المشاهدات',
    'kpi.totalClicks': 'إجمالي النقرات',
    'kpi.totalConversions': 'إجمالي التحويلات',
    'kpi.totalRevenue': 'إجمالي الإيرادات',
    'kpi.profit': 'الربح',
    'kpi.roi': 'العائد',
    'kpi.cpc': 'تكلفة النقرة',
    'kpi.cpm': 'تكلفة الألف ظهور',
    'kpi.messages': 'الرسائل',
    'kpi.leads': 'عملاء محتملين',
    'kpi.views': 'المشاهدات',
    'kpi.pageEngagement': 'تفاعل الصفحة',
    'kpi.postEngagement': 'تفاعل المنشور',
    'kpi.postComment': 'تعليقات المنشور',
    'kpi.postSave': 'حفظ المنشور',
    'kpi.postShare': 'مشاركة المنشور',
    'kpi.ctr': 'معدل النقر',
    'kpi.ctr.subtitle': 'نسبة النقر إلى المشاهدة',
    'kpi.cvr': 'معدل التحويل',
    'kpi.cvr.subtitle': 'نسبة التحويل',
    'kpi.cpa': 'تكلفة التحويل',
    'kpi.cpa.subtitle': 'تكلفة الحصول على عميل',
    'kpi.roas': 'عائد الإنفاق',
    'kpi.roas.subtitle': 'العائد على الإنفاق الإعلاني',
    'table.date': 'التاريخ',
    'table.platform': 'المنصة',
    'table.spend': 'الإنفاق',
    'table.impressions': 'المشاهدات',
    'table.clicks': 'النقرات',
    'table.conversions': 'التحويلات',
    'table.revenue': 'الإيرادات',
    'table.service': 'الخدمة',
    'table.product': 'المنتج',
    'table.offer': 'العرض',
    'chat.title': 'اسأل عن هذا التقرير',
    'chat.placeholder': 'اسأل عن هذا التقرير...',
    'chat.send': 'إرسال',
    'chat.example': 'أمثلة على الأسئلة:',
    'currency.usd': 'دولار',
    'currency.egp': 'جنيه',
    'currency.eur': 'يورو',
    'currency.sar': 'ريال',
    'currency.aed': 'درهم',
    'block.text': 'الملخص',
    'block.text.title': 'العنوان',
    'block.text.body': 'النص',
  },
};

export function t(key, locale = 'en') {
  return translations[locale]?.[key] || translations.en[key] || key;
}

export function getDirection(locale) {
  return locale?.startsWith('ar') ? 'rtl' : 'ltr';
}

export function formatNumber(value, locale = 'en', options = {}) {
  return new Intl.NumberFormat(locale, options).format(value);
}

export function formatCurrency(amount, currency, locale = 'en', rates = null, baseCurrency = 'USD') {
  // Convert if rates provided and currency differs from base
  let displayAmount = amount;
  if (rates && currency !== baseCurrency) {
    const baseRate = rates[baseCurrency] || 1;
    const targetRate = rates[currency] || 1;
    displayAmount = (amount / baseRate) * targetRate;
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(displayAmount);
}

export function formatPercent(value, locale = 'en') {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

export const supportedLocales = ['en', 'ar-EG', 'ar-SA'];
export const defaultLocale = 'en';
