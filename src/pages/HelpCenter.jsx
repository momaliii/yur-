import { useState } from 'react';
import {
  HelpCircle,
  BookOpen,
  MessageSquare,
  Settings,
  DollarSign,
  Users,
  FileText,
  CreditCard,
  Target,
  TrendingUp,
  TrendingDown,
  Receipt,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Phone,
  Sparkles,
  Share2,
  BarChart3,
} from 'lucide-react';
import Card from '../components/ui/Card';

const faqCategories = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    icon: BookOpen,
    color: 'from-indigo-500 to-cyan-500',
    questions: [
      {
        q: 'How do I add my first client?',
        a: 'Navigate to the Clients page from the sidebar, then click the "Add Client" button. Fill in the client details including name, email, phone, and address. You can also add notes for additional information.',
      },
      {
        q: 'How do I set up my base currency?',
        a: 'Go to Settings and select your base currency from the dropdown. All amounts will be converted to this currency for reporting. You can update exchange rates manually by clicking "Update Rates".',
      },
      {
        q: 'How do I enable AI features?',
        a: 'Go to Settings and enter your OpenAI API key in the "OpenAI API Key" section. Once saved, you can use the AI Assistant for financial insights and predictions.',
      },
    ],
  },
  {
    id: 'income-expenses',
    title: 'Income & Expenses',
    icon: DollarSign,
    color: 'from-emerald-500 to-teal-500',
    questions: [
      {
        q: 'How do I add income entries?',
        a: 'Go to the Income page and click "Add Income". Fill in the amount, source, date received, and payment method. You can also add notes for additional context.',
      },
      {
        q: 'How do I track recurring expenses?',
        a: 'When adding an expense, you can mark it as recurring and set the frequency (daily, weekly, monthly, etc.). The system will automatically remind you about upcoming recurring expenses.',
      },
      {
        q: 'Can I categorize my expenses?',
        a: 'Yes! When adding an expense, you can select a category from the dropdown. Categories help you track spending patterns and generate better reports.',
      },
    ],
  },
  {
    id: 'invoices',
    title: 'Invoices',
    icon: Receipt,
    color: 'from-blue-500 to-indigo-500',
    questions: [
      {
        q: 'How do I create an invoice?',
        a: 'Navigate to the Invoices page and click "Add New Invoice". Fill in the client, invoice number, date, due date, items, and amounts. You can also add notes and tax information.',
      },
      {
        q: 'How do I track invoice status?',
        a: 'Each invoice has a status (Draft, Sent, Paid, Overdue). You can filter and sort invoices by status to see which ones need attention.',
      },
      {
        q: 'Can I export invoices?',
        a: 'Yes, you can view invoice details and the system stores all invoice information. Export functionality may be available in future updates.',
      },
    ],
  },
  {
    id: 'reports',
    title: 'Financial Reports & Analytics',
    icon: FileText,
    color: 'from-purple-500 to-pink-500',
    questions: [
      {
        q: 'What financial reports are available?',
        a: 'You can access financial reports from the Reports page, which shows income vs expenses, trends, and summaries. Tax Reports provide tax-related information based on your transactions.',
      },
      {
        q: 'How do I generate a tax report?',
        a: 'Go to Tax Reports and select the date range. The report will calculate estimated tax based on your VAT/GST rate set in Settings.',
      },
      {
        q: 'Can I export reports?',
        a: 'Report data can be viewed in the dashboard. Full export functionality may be available in future updates.',
      },
    ],
  },
  {
    id: 'client-reports',
    title: 'Client Reports',
    icon: BarChart3,
    color: 'from-violet-500 to-purple-500',
    questions: [
      {
        q: 'What are Client Reports?',
        a: 'Client Reports are professional performance reports you can create and share with your clients. They include campaign metrics, KPIs, charts, and AI-generated insights. Perfect for monthly or quarterly performance reviews.',
      },
      {
        q: 'How do I create a client report?',
        a: 'Go to Client Reports and click "New Report" or "Create with AI". Fill in the report title, select a client, set the reporting period, and choose platforms (Meta, Google, TikTok, etc.). You can also use AI to generate a complete report structure automatically.',
      },
      {
        q: 'How do I add data to a report?',
        a: 'In the Report Editor, click "Add Metrics" to manually enter campaign data, or use "Import from CSV" to bulk import data. You can also use "Import with AI" to extract data from text or images using OCR.',
      },
      {
        q: 'What types of blocks can I add to a report?',
        a: 'You can add Contract Summary, KPI Cards (showing spend, revenue, CTR, CVR, CPA, ROAS), Metrics Table, Performance Charts (line, bar, donut), Comparison Charts, and Text Summary blocks. Drag and drop to reorder them.',
      },
      {
        q: 'How do I share a report with my client?',
        a: 'Click the Share button on any report to generate a secure share link. Your client can view the report without logging in. The link includes view tracking and supports multiple currencies.',
      },
      {
        q: 'Can clients interact with shared reports?',
        a: 'Yes! Clients viewing shared reports can use the AI Chat Assistant to ask questions about the report data, get insights, and understand performance metrics in their preferred language.',
      },
      {
        q: 'How does AI help with reports?',
        a: 'AI can automatically generate report layouts, create professional summaries, suggest optimal block arrangements, and answer client questions about report data. Enable AI features in Settings with your OpenAI API key.',
      },
      {
        q: 'Can I customize report layouts?',
        a: 'Yes! Use drag-and-drop to reorder blocks, adjust block widths, hide/show blocks, and customize each block\'s configuration. You can also let AI generate an optimal layout based on your metrics.',
      },
      {
        q: 'Do reports support multiple currencies?',
        a: 'Yes! Reports support multi-currency viewing. Set a base currency for the report, and clients can view it in their preferred currency with live exchange rates.',
      },
    ],
  },
  {
    id: 'settings',
    title: 'Settings & Preferences',
    icon: Settings,
    color: 'from-amber-500 to-orange-500',
    questions: [
      {
        q: 'What is Privacy Mode?',
        a: 'Privacy Mode hides or blurs sensitive financial data when enabled. This is useful when sharing your screen or working in public spaces.',
      },
      {
        q: 'How do I enable notifications?',
        a: 'Go to Settings and click "Enable Notifications". You\'ll need to grant browser permission first. Notifications alert you about overdue debts, recurring expenses, and goal progress.',
      },
      {
        q: 'How do I backup my data?',
        a: 'In Settings, click "Export Data" to download a JSON backup file. You can restore this data later using "Import Data".',
      },
      {
        q: 'What is the Vodafone Cash fee?',
        a: 'This is the default fee percentage for VF Cash payments (typically 1-1.5%). You can set this in Settings, and it will be used when calculating net amounts for VF Cash transactions.',
      },
    ],
  },
];

const quickGuides = [
  {
    title: 'Setting Up Your Account',
    icon: BookOpen,
    color: 'from-indigo-500 to-cyan-500',
    steps: [
      'Set your base currency in Settings',
      'Configure your VAT/GST rate if applicable',
      'Add your OpenAI API key for AI features (optional)',
      'Enable notifications for reminders (optional)',
    ],
  },
  {
    title: 'Managing Clients',
    icon: Users,
    color: 'from-blue-500 to-indigo-500',
    steps: [
      'Add clients with their contact information',
      'View client details and transaction history',
      'Track invoices and payments per client',
      'Add notes for important client information',
    ],
  },
  {
    title: 'Tracking Income',
    icon: TrendingUp,
    color: 'from-emerald-500 to-teal-500',
    steps: [
      'Add income entries with source and amount',
      'Categorize income by type',
      'Track payment methods and dates',
      'View income trends in reports',
    ],
  },
  {
    title: 'Managing Expenses',
    icon: TrendingDown,
    color: 'from-red-500 to-pink-500',
    steps: [
      'Add expense entries with amount and category',
      'Set up recurring expenses for automation',
      'Track payment methods and dates',
      'Monitor spending patterns in reports',
    ],
  },
  {
    title: 'Creating Invoices',
    icon: Receipt,
    color: 'from-purple-500 to-pink-500',
    steps: [
      'Select a client for the invoice',
      'Add invoice items and amounts',
      'Set due date and payment terms',
      'Track invoice status (Draft, Sent, Paid)',
    ],
  },
  {
    title: 'Setting Financial Goals',
    icon: Target,
    color: 'from-amber-500 to-orange-500',
    steps: [
      'Define your goal type (income, savings, expense reduction)',
      'Set target amount and timeframe',
      'Track progress automatically',
      'Get notifications on goal milestones',
    ],
  },
  {
    title: 'Creating Client Reports',
    icon: BarChart3,
    color: 'from-violet-500 to-purple-500',
    steps: [
      'Create a new report and select your client',
      'Add campaign metrics manually or import from CSV',
      'Build your report layout with blocks (KPIs, charts, tables)',
      'Share the report link with your client',
    ],
  },
];

export default function HelpCenter() {
  const [openCategory, setOpenCategory] = useState(null);
  const [openQuestion, setOpenQuestion] = useState(null);

  const toggleCategory = (categoryId) => {
    setOpenCategory(openCategory === categoryId ? null : categoryId);
  };

  const toggleQuestion = (questionIndex) => {
    setOpenQuestion(openQuestion === questionIndex ? null : questionIndex);
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl w-full">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold gradient-text">Help Center</h1>
        <p className="text-slate-400 mt-1">Find answers and learn how to use YUR Finance</p>
      </div>

      {/* What's New Section */}
      <Card className="border-2 border-violet-500/30 bg-gradient-to-br from-violet-500/10 to-purple-500/10">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-violet-500 to-purple-500 flex items-center justify-center flex-shrink-0">
            <Sparkles size={28} className="text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-white mb-2">What's New</h2>
            <div className="space-y-2 text-sm text-slate-300">
              <p className="font-semibold text-white">✨ Client Reports - Now Available!</p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>Create professional performance reports for your clients</li>
                <li>AI-powered report generation and layout suggestions</li>
                <li>Share reports via secure links (no login required)</li>
                <li>Interactive AI chat assistant for shared reports</li>
                <li>Multi-currency support with live exchange rates</li>
                <li>Drag-and-drop report builder with customizable blocks</li>
                <li>Import data from CSV or use AI OCR for text/images</li>
              </ul>
            </div>
          </div>
        </div>
      </Card>

      {/* Support Section */}
      <Card className="border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-teal-500/10">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center flex-shrink-0">
            <Phone size={28} className="text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-white mb-1">Need Help?</h2>
            <p className="text-slate-300 mb-3">Contact our support team via WhatsApp</p>
            <a
              href="https://wa.me/201060098267"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-medium rounded-lg transition-colors"
            >
              <MessageSquare size={18} />
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </Card>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card hover className="cursor-pointer group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center">
              <BookOpen size={20} className="text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Getting Started</h3>
              <p className="text-xs text-slate-400">New user guide</p>
            </div>
          </div>
        </Card>
        <Card hover className="cursor-pointer group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-500 flex items-center justify-center">
              <BarChart3 size={20} className="text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Client Reports</h3>
              <p className="text-xs text-slate-400">New feature!</p>
            </div>
          </div>
        </Card>
        <Card hover className="cursor-pointer group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center">
              <MessageSquare size={20} className="text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-white">AI Assistant</h3>
              <p className="text-xs text-slate-400">Ask questions</p>
            </div>
          </div>
        </Card>
        <Card hover className="cursor-pointer group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center">
              <Settings size={20} className="text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Settings</h3>
              <p className="text-xs text-slate-400">Configure app</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Guides */}
      <div>
        <h2 className="text-2xl font-bold mb-4">Quick Guides</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quickGuides.map((guide, index) => (
            <Card key={index} hover>
              <div className="flex items-start gap-3 mb-3">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${guide.color} flex items-center justify-center flex-shrink-0`}>
                  <guide.icon size={20} className="text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-white mb-3">{guide.title}</h3>
                  <ol className="space-y-2">
                    {guide.steps.map((step, stepIndex) => (
                      <li key={stepIndex} className="text-sm text-slate-300 flex items-start gap-2">
                        <span className="text-indigo-400 font-semibold mt-0.5">{stepIndex + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* FAQ Categories */}
      <div>
        <h2 className="text-2xl font-bold mb-4">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {faqCategories.map((category) => (
            <Card key={category.id} className="overflow-hidden">
              <button
                onClick={() => toggleCategory(category.id)}
                className="w-full flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${category.color} flex items-center justify-center`}>
                    <category.icon size={20} className="text-white" />
                  </div>
                  <h3 className="font-semibold text-white text-left">{category.title}</h3>
                </div>
                {openCategory === category.id ? (
                  <ChevronUp size={20} className="text-slate-400" />
                ) : (
                  <ChevronDown size={20} className="text-slate-400" />
                )}
              </button>
              
              {openCategory === category.id && (
                <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-4">
                  {category.questions.map((item, qIndex) => (
                    <div key={qIndex} className="rounded-lg bg-white/5 p-4">
                      <button
                        onClick={() => toggleQuestion(`${category.id}-${qIndex}`)}
                        className="w-full flex items-start justify-between gap-3 text-left w-full"
                      >
                        <div className="flex-1">
                          <h4 className="font-medium text-white mb-2 flex items-start gap-2">
                            <HelpCircle size={18} className="text-indigo-400 mt-0.5 flex-shrink-0" />
                            {item.q}
                          </h4>
                          {openQuestion === `${category.id}-${qIndex}` && (
                            <p className="text-sm text-slate-300 mt-2 ml-6">{item.a}</p>
                          )}
                        </div>
                        {openQuestion === `${category.id}-${qIndex}` ? (
                          <ChevronUp size={18} className="text-slate-400 flex-shrink-0 mt-1" />
                        ) : (
                          <ChevronDown size={18} className="text-slate-400 flex-shrink-0 mt-1" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      </div>

      {/* Additional Resources */}
      <Card>
        <h2 className="text-xl font-bold mb-4">Additional Resources</h2>
        <div className="space-y-3">
          <a
            href="https://wa.me/201060098267"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-3 rounded-lg bg-white/5 hover:bg-emerald-500/20 transition-colors cursor-pointer border border-emerald-500/30"
          >
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center">
              <Phone size={20} className="text-white" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium text-white">WhatsApp Support</h3>
              <p className="text-sm text-slate-400">Contact us: 01060098267</p>
            </div>
            <ExternalLink size={16} className="text-emerald-400" />
          </a>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
            <BarChart3 size={20} className="text-violet-400" />
            <div className="flex-1">
              <h3 className="font-medium text-white">Client Reports</h3>
              <p className="text-sm text-slate-400">Create and share professional performance reports</p>
            </div>
            <ExternalLink size={16} className="text-slate-400" />
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
            <FileText size={20} className="text-indigo-400" />
            <div className="flex-1">
              <h3 className="font-medium text-white">Documentation</h3>
              <p className="text-sm text-slate-400">Comprehensive guides and tutorials</p>
            </div>
            <ExternalLink size={16} className="text-slate-400" />
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
            <MessageSquare size={20} className="text-cyan-400" />
            <div className="flex-1">
              <h3 className="font-medium text-white">AI Assistant</h3>
              <p className="text-sm text-slate-400">Get instant answers to your questions</p>
            </div>
            <ExternalLink size={16} className="text-slate-400" />
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
            <Sparkles size={20} className="text-pink-400" />
            <div className="flex-1">
              <h3 className="font-medium text-white">AI Features</h3>
              <p className="text-sm text-slate-400">AI-powered report generation and insights</p>
            </div>
            <ExternalLink size={16} className="text-slate-400" />
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
            <Settings size={20} className="text-amber-400" />
            <div className="flex-1">
              <h3 className="font-medium text-white">Settings & Preferences</h3>
              <p className="text-sm text-slate-400">Customize your experience</p>
            </div>
            <ExternalLink size={16} className="text-slate-400" />
          </div>
        </div>
      </Card>
    </div>
  );
}

