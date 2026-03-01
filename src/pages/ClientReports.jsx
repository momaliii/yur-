import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  Plus,
  Edit2,
  Trash2,
  FileText,
  Share2,
  Copy,
  Calendar,
  Users,
  TrendingUp,
  ArrowLeft,
  Save,
  X,
  GripVertical,
  Sparkles,
  Loader2,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input, { Select, Textarea } from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { useDataStore } from '../stores/useStore';
import reportService from '../services/reports/reportService';

const BLOCK_TYPES = [
  { id: 'contract', label: 'Contract Summary', icon: FileText },
  { id: 'kpi', label: 'KPI Cards', icon: TrendingUp },
  { id: 'metrics_table', label: 'Metrics Table', icon: FileText },
  { id: 'chart', label: 'Performance Chart', icon: TrendingUp },
];

export default function ClientReports() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { clients, clientReports, addClientReport, updateClientReport, deleteClientReport, updateReportLayout, createReportShare } = useDataStore();
  
  const [reports, setReports] = useState([]);
  const [selectedClient, setSelectedClient] = useState(id ? parseInt(id) : null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingReport, setEditingReport] = useState(null);
  const [formData, setFormData] = useState({
    title: '',
    clientId: selectedClient || '',
    periodStart: '',
    periodEnd: '',
    platforms: [],
  });
  const [shareToken, setShareToken] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showAiCreateModal, setShowAiCreateModal] = useState(false);
  const [aiCreatePrompt, setAiCreatePrompt] = useState('');
  const [aiCreateLoading, setAiCreateLoading] = useState(false);
  const [aiCreateResult, setAiCreateResult] = useState(null);

  useEffect(() => {
    if (selectedClient) {
      const filtered = clientReports.filter((r) => r.clientId === selectedClient);
      setReports(filtered);
    } else {
      setReports(clientReports);
    }
  }, [clientReports, selectedClient]);

  const handleCreateReport = async () => {
    try {
      const reportData = {
        ...formData,
        clientId: parseInt(formData.clientId),
        platforms: formData.platforms.filter(Boolean),
        status: 'draft',
      };
      const reportId = await addClientReport(reportData);
      setShowCreateModal(false);
      navigate(`/reports/${reportId}/edit`);
    } catch (error) {
      console.error('Failed to create report:', error);
    }
  };

  const handleDeleteReport = async (reportId) => {
    if (!confirm('Are you sure you want to delete this report?')) return;
    try {
      await deleteClientReport(reportId);
    } catch (error) {
      console.error('Failed to delete report:', error);
    }
  };

  const handleShareReport = async (reportId) => {
    try {
      const token = await createReportShare(reportId);
      setShareToken(token);
      setShowShareModal(true);
    } catch (error) {
      console.error('Failed to create share link:', error);
    }
  };

  const shareUrl = shareToken ? `${window.location.origin}/share/${shareToken}` : '';

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareUrl);
    alert('Share link copied to clipboard!');
  };

  const handleAiCreateReport = async () => {
    if (!aiCreatePrompt.trim()) {
      alert('Please describe the report you want to create.');
      return;
    }
    setAiCreateLoading(true);
    try {
      const context = {
        clientId: formData.clientId ? parseInt(formData.clientId) : null,
        existingReports: reports.slice(0, 5).map(r => ({ title: r.title, periodStart: r.periodStart, periodEnd: r.periodEnd })),
      };
      const response = await reportService.aiAssistant('createReport', null, aiCreatePrompt, context);
      setAiCreateResult(response);
    } catch (error) {
      console.error('Failed to create report with AI:', error);
      alert(`Failed to create report: ${error.message}`);
      setAiCreateLoading(false);
    }
  };

  const handleAcceptAiReport = async () => {
    if (!aiCreateResult || !formData.clientId) {
      alert('Please select a client first.');
      return;
    }
    try {
      const reportData = {
        title: aiCreateResult.title || formData.title,
        clientId: parseInt(formData.clientId),
        periodStart: aiCreateResult.periodStart || formData.periodStart,
        periodEnd: aiCreateResult.periodEnd || formData.periodEnd,
        platforms: aiCreateResult.platforms || formData.platforms,
        status: 'draft',
      };
      const reportId = await addClientReport(reportData);
      
      // Apply suggested layout if available
      if (aiCreateResult.suggestedLayout && Array.isArray(aiCreateResult.suggestedLayout)) {
        await updateReportLayout(reportId, aiCreateResult.suggestedLayout);
      }
      
      setShowAiCreateModal(false);
      setAiCreateResult(null);
      setAiCreatePrompt('');
      navigate(`/app/reports/${reportId}/edit`);
    } catch (error) {
      console.error('Failed to create report:', error);
      alert('Failed to create report');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Client Reports</h1>
          <p className="text-slate-400 mt-1">Create and manage client performance reports</p>
        </div>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => setShowAiCreateModal(true)} icon={Sparkles}>
            Create with AI
          </Button>
          <Button onClick={() => setShowCreateModal(true)} icon={Plus}>
            New Report
          </Button>
        </div>
      </div>

      {/* Client Filter */}
      <Card>
        <div className="flex items-center gap-4">
          <Select
            value={selectedClient || ''}
            onChange={(e) => setSelectedClient(e.target.value ? parseInt(e.target.value) : null)}
            className="flex-1"
          >
            <option value="">All Clients</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </Select>
          {selectedClient && (
            <Link to={`/clients/${selectedClient}`}>
              <Button variant="secondary">View Client</Button>
            </Link>
          )}
        </div>
      </Card>

      {/* Reports List */}
      {reports.length === 0 ? (
        <Card className="text-center py-12">
          <FileText size={48} className="mx-auto mb-4 text-slate-500" />
          <h3 className="text-lg font-medium text-slate-400 mb-2">No Reports Yet</h3>
          <p className="text-slate-500 mb-4">Create your first client report to get started</p>
          <Button onClick={() => setShowCreateModal(true)} icon={Plus}>
            Create Report
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reports.map((report) => {
            const client = clients.find((c) => c.id === report.clientId);
            return (
              <Card key={report.id} hover>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-white mb-1">{report.title}</h3>
                    <p className="text-sm text-slate-400">{client?.name || 'Unknown Client'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleShareReport(report.id)}
                      className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-indigo-400 transition-colors"
                      title="Share"
                    >
                      <Share2 size={18} />
                    </button>
                    <Link to={`/reports/${report.id}/edit`}>
                      <button
                        className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-indigo-400 transition-colors"
                        title="Edit"
                      >
                        <Edit2 size={18} />
                      </button>
                    </Link>
                    <button
                      onClick={() => handleDeleteReport(report.id)}
                      className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-red-400 transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
                <div className="space-y-2 text-sm text-slate-400">
                  <div className="flex items-center gap-2">
                    <Calendar size={14} />
                    <span>
                      {report.periodStart && report.periodEnd
                        ? `${new Date(report.periodStart).toLocaleDateString()} - ${new Date(report.periodEnd).toLocaleDateString()}`
                        : 'No period set'}
                    </span>
                  </div>
                  {report.platforms && report.platforms.length > 0 && (
                    <div className="flex items-center gap-2">
                      <TrendingUp size={14} />
                      <span className="capitalize">{report.platforms.join(', ')}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      report.status === 'published' ? 'bg-green-500/20 text-green-400' :
                      report.status === 'draft' ? 'bg-amber-500/20 text-amber-400' :
                      'bg-slate-500/20 text-slate-400'
                    }`}>
                      {report.status || 'draft'}
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Report Modal */}
      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create New Report">
        <div className="space-y-4">
          <Input
            label="Report Title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g., Monthly Performance Report - January 2024"
          />
          <Select
            label="Client"
            value={formData.clientId}
            onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
          >
            <option value="">Select a client</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Period Start"
              type="date"
              value={formData.periodStart}
              onChange={(e) => setFormData({ ...formData, periodStart: e.target.value })}
            />
            <Input
              label="Period End"
              type="date"
              value={formData.periodEnd}
              onChange={(e) => setFormData({ ...formData, periodEnd: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Platforms</label>
            <div className="space-y-2">
              {['meta', 'google', 'tiktok', 'snapchat', 'pinterest'].map((platform) => (
                <label key={platform} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.platforms.includes(platform)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setFormData({ ...formData, platforms: [...formData.platforms, platform] });
                      } else {
                        setFormData({ ...formData, platforms: formData.platforms.filter((p) => p !== platform) });
                      }
                    }}
                    className="rounded"
                  />
                  <span className="text-slate-300 capitalize">{platform}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateReport} disabled={!formData.title || !formData.clientId}>
              Create Report
            </Button>
          </div>
        </div>
      </Modal>

      {/* Share Modal */}
      <Modal isOpen={showShareModal} onClose={() => setShowShareModal(false)} title="Share Report">
        <div className="space-y-4">
          <p className="text-slate-400">Share this link with your client. They can view the report without logging in.</p>
          <div className="flex gap-2">
            <Input
              value={shareUrl}
              readOnly
              className="flex-1"
            />
            <Button onClick={copyShareLink} icon={Copy}>
              Copy
            </Button>
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setShowShareModal(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* AI Create Report Modal */}
      <Modal isOpen={showAiCreateModal} onClose={() => { setShowAiCreateModal(false); setAiCreateResult(null); setAiCreatePrompt(''); }} title="Create Report with AI" size="lg">
        <div className="space-y-4">
          {!aiCreateResult ? (
            <>
              <p className="text-slate-400 text-sm">
                Describe the report you want to create. For example: "Create a monthly report for Client X covering January 2024"
              </p>
              <Select
                label="Client"
                value={formData.clientId}
                onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
              >
                <option value="">Select a client (optional)</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </Select>
              <Textarea
                label="Describe your report"
                value={aiCreatePrompt}
                onChange={(e) => setAiCreatePrompt(e.target.value)}
                placeholder="e.g., Create a monthly performance report for January 2024 covering Meta and Google ads campaigns"
                rows={4}
              />
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => { setShowAiCreateModal(false); setAiCreatePrompt(''); }}>
                  Cancel
                </Button>
                <Button
                  onClick={handleAiCreateReport}
                  disabled={aiCreateLoading || !aiCreatePrompt.trim()}
                  icon={aiCreateLoading ? Loader2 : Sparkles}
                  className={aiCreateLoading ? 'animate-spin' : ''}
                >
                  {aiCreateLoading ? 'Generating...' : 'Generate Report'}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-slate-400 text-sm">Review the AI-generated report structure:</p>
              <div className="space-y-3 p-4 rounded-lg border border-white/10 bg-white/5">
                <div>
                  <p className="text-sm text-slate-400">Title</p>
                  <p className="text-white font-medium">{aiCreateResult.title || 'N/A'}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-sm text-slate-400">Period Start</p>
                    <p className="text-white">{aiCreateResult.periodStart || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-400">Period End</p>
                    <p className="text-white">{aiCreateResult.periodEnd || 'N/A'}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm text-slate-400">Platforms</p>
                  <p className="text-white">{aiCreateResult.platforms?.join(', ') || 'N/A'}</p>
                </div>
                {aiCreateResult.suggestedLayout && (
                  <div>
                    <p className="text-sm text-slate-400">Suggested Layout</p>
                    <p className="text-white text-sm">{aiCreateResult.suggestedLayout.length} blocks</p>
                  </div>
                )}
              </div>
              {!formData.clientId && (
                <div className="p-3 rounded-lg border border-amber-500/50 bg-amber-500/10">
                  <p className="text-sm text-amber-400">Please select a client before creating the report.</p>
                </div>
              )}
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => { setAiCreateResult(null); setAiCreatePrompt(''); }}>
                  Back
                </Button>
                <Button
                  onClick={handleAcceptAiReport}
                  disabled={!formData.clientId}
                  icon={Plus}
                >
                  Create Report
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
