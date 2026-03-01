import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FileText, Download, Calendar, TrendingUp, TrendingDown, DollarSign } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import currencyService from '../services/currency/currencyService';

export default function MonthlyReportShare() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);

  useEffect(() => {
    const fetchReport = async () => {
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const response = await fetch(
          `${supabaseUrl}/functions/v1/monthly-report-public?token=${token}`,
          {
            headers: {
              'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
            },
          }
        );

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Failed to load report');
        }

        setReport(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchReport();
    }
  }, [token]);

  const handleGeneratePDF = () => {
    if (!report) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    let yPosition = 20;

    const primaryColor = [99, 102, 241];
    const textColor = [51, 65, 85];

    // Header
    doc.setFillColor(...primaryColor);
    doc.rect(0, 0, pageWidth, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('YUR Finance', 20, 25);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'normal');
    doc.text('Monthly Financial Report', 20, 35);

    doc.setTextColor(...textColor);
    doc.setFontSize(12);
    doc.text(`Period: ${report.period.name}`, pageWidth - 20, 25, { align: 'right' });
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - 20, 35, { align: 'right' });

    yPosition = 50;

    // Summary Section
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('Financial Summary', 20, yPosition);
    yPosition += 10;

    const summaryData = [
      ['Total Income', currencyService.formatCurrency(report.summary.totalIncome, 'USD')],
      ['Total Expenses', currencyService.formatCurrency(report.summary.totalExpenses, 'USD')],
      ['Net Profit', currencyService.formatCurrency(report.summary.netProfit, 'USD')],
    ];

    doc.autoTable({
      startY: yPosition,
      head: [['Category', 'Amount']],
      body: summaryData,
      theme: 'striped',
      headStyles: {
        fillColor: primaryColor,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      bodyStyles: {
        textColor: textColor,
      },
      styles: {
        cellPadding: 5,
        fontSize: 11,
      },
    });

    yPosition = doc.lastAutoTable.finalY + 20;

    // Expenses by Category
    if (report.expensesByCategory.length > 0) {
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('Expenses by Category', 20, yPosition);
      yPosition += 10;

      const categoryData = report.expensesByCategory.map((cat) => [
        cat.name,
        currencyService.formatCurrency(cat.value, 'USD'),
      ]);

      doc.autoTable({
        startY: yPosition,
        head: [['Category', 'Amount']],
        body: categoryData,
        theme: 'striped',
        headStyles: {
          fillColor: primaryColor,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        bodyStyles: {
          textColor: textColor,
        },
        styles: {
          cellPadding: 5,
          fontSize: 11,
        },
      });

      yPosition = doc.lastAutoTable.finalY + 20;
    }

    // Client Breakdown
    if (report.clientBreakdown.length > 0) {
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('Client Performance', 20, yPosition);
      yPosition += 10;

      const clientData = report.clientBreakdown.map((client) => [
        client.name,
        currencyService.formatCurrency(client.value, 'USD'),
      ]);

      doc.autoTable({
        startY: yPosition,
        head: [['Client', 'Income']],
        body: clientData,
        theme: 'striped',
        headStyles: {
          fillColor: primaryColor,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        bodyStyles: {
          textColor: textColor,
        },
        styles: {
          cellPadding: 5,
          fontSize: 11,
        },
      });
    }

    // Footer
    const totalPages = doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(10);
      doc.setTextColor(150, 150, 150);
      doc.text(
        `Page ${i} of ${totalPages}`,
        pageWidth / 2,
        pageHeight - 10,
        { align: 'center' }
      );
    }

    doc.save(`report-${report.period.year}-${String(report.period.month).padStart(2, '0')}.pdf`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500 mx-auto"></div>
          <p className="text-slate-400 mt-4">Loading report...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <Card className="max-w-md">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-red-400 mb-4">Error</h1>
            <p className="text-slate-300 mb-6">{error}</p>
            <Button onClick={() => navigate('/')}>Go Home</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!report) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <Card className="p-8">
          {/* Header */}
          <div className="flex items-center justify-between mb-8 pb-6 border-b border-white/10">
            <div>
              <h1 className="text-3xl font-bold gradient-text">YUR Finance</h1>
              <p className="text-slate-400 mt-1">Monthly Financial Report</p>
            </div>
            <Button onClick={handleGeneratePDF} icon={Download}>
              Download PDF
            </Button>
          </div>

          {/* Period */}
          <div className="mb-8">
            <div className="flex items-center gap-2 text-slate-300 mb-4">
              <Calendar size={20} className="text-slate-400" />
              <h2 className="text-xl font-semibold text-white">{report.period.name}</h2>
            </div>
            <p className="text-slate-400 text-sm">
              {new Date(report.period.startDate).toLocaleDateString()} - {new Date(report.period.endDate).toLocaleDateString()}
            </p>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <Card>
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-500/20 rounded-lg">
                  <TrendingUp className="text-emerald-400" size={24} />
                </div>
                <div>
                  <p className="text-sm text-slate-400">Total Income</p>
                  <p className="text-xl font-bold text-emerald-400">
                    {currencyService.formatCurrency(report.summary.totalIncome, 'USD')}
                  </p>
                </div>
              </div>
            </Card>
            <Card>
              <div className="flex items-center gap-3">
                <div className="p-3 bg-red-500/20 rounded-lg">
                  <TrendingDown className="text-red-400" size={24} />
                </div>
                <div>
                  <p className="text-sm text-slate-400">Total Expenses</p>
                  <p className="text-xl font-bold text-red-400">
                    {currencyService.formatCurrency(report.summary.totalExpenses, 'USD')}
                  </p>
                </div>
              </div>
            </Card>
            <Card>
              <div className="flex items-center gap-3">
                <div className="p-3 bg-indigo-500/20 rounded-lg">
                  <DollarSign className="text-indigo-400" size={24} />
                </div>
                <div>
                  <p className="text-sm text-slate-400">Net Profit</p>
                  <p className={`text-xl font-bold ${report.summary.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {currencyService.formatCurrency(report.summary.netProfit, 'USD')}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Expenses by Category */}
          {report.expensesByCategory.length > 0 && (
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-white mb-4">Expenses by Category</h2>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className="text-left p-3 text-sm font-semibold text-slate-400">Category</th>
                      <th className="text-right p-3 text-sm font-semibold text-slate-400">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.expensesByCategory.map((cat, index) => (
                      <tr key={index} className="border-b border-white/5">
                        <td className="p-3 text-sm text-white">{cat.name}</td>
                        <td className="p-3 text-sm font-semibold text-white text-right">
                          {currencyService.formatCurrency(cat.value, 'USD')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Client Breakdown */}
          {report.clientBreakdown.length > 0 && (
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-white mb-4">Client Performance</h2>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className="text-left p-3 text-sm font-semibold text-slate-400">Client</th>
                      <th className="text-right p-3 text-sm font-semibold text-slate-400">Income</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.clientBreakdown.map((client, index) => (
                      <tr key={index} className="border-b border-white/5">
                        <td className="p-3 text-sm text-white">{client.name}</td>
                        <td className="p-3 text-sm font-semibold text-white text-right">
                          {currencyService.formatCurrency(client.value, 'USD')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Transactions Summary */}
          <div className="pt-6 border-t border-white/10">
            <p className="text-slate-400 text-sm">
              <strong>{report.transactions.income}</strong> income transactions,{' '}
              <strong>{report.transactions.expenses}</strong> expense transactions
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
