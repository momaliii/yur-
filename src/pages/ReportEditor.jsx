import { useMemo, useRef, useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  GripVertical,
  ChevronUp,
  ChevronDown,
  EyeOff,
  Eye,
  FileText,
  TrendingUp,
  BarChart3,
  PieChart,
  Table,
  Upload,
  AlignLeft,
  Sparkles,
  Loader2,
  Facebook,
  RefreshCw,
} from 'lucide-react';
import { DndContext, PointerSensor, closestCenter, pointerWithin, rectIntersection, getFirstCollision, useDraggable, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input, { Select, Textarea } from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { useDataStore } from '../stores/useStore';
import { clientReportLayoutDB, clientReportMetricsDB, clientReportMetricDefinitionsDB } from '../services/db/cloudDatabase';
import ReportPreview from '../components/reports/ReportPreview';
import reportService from '../services/reports/reportService';
import { getFacebookConnections, syncFacebookData } from '../services/facebook/facebookService';
import FacebookConnection from '../components/facebook/FacebookConnection';

function SortableBlockRow({
  block,
  index,
  totalCount,
  isSelected,
  isHidden,
  onSelect,
  onMoveUp,
  onMoveDown,
  onToggleHide,
  onDelete,
  children,
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  const widthLabel = (() => {
    const widthPx = Number(block?.config?.widthPx);
    if (Number.isFinite(widthPx) && widthPx > 0) return `${widthPx}px`;
    const colSpan = Number(block?.config?.colSpan) || 12;
    const pct = Math.round((colSpan / 12) * 100);
    return `${pct}%`;
  })();

  return (
    <div ref={setNodeRef} style={style} className="rounded-lg border border-white/10 bg-white/5">
      <div className="p-3 flex items-center gap-3 cursor-pointer" onClick={onSelect}>
        <button
          type="button"
          className="text-slate-500 hover:text-slate-300"
          title="Drag to reorder"
          onClick={(e) => e.preventDefault()}
          onPointerDown={(e) => e.stopPropagation()}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={20} />
        </button>

        <div className="flex-1">
          <div className="flex items-center gap-2">
            <p className="text-white font-medium capitalize">{block.type.replaceAll('_', ' ')}</p>
            <span className="text-xs px-2 py-0.5 rounded-full border border-white/10 bg-white/5 text-slate-300">
              {widthLabel}
            </span>
            {isHidden ? (
              <span className="text-xs px-2 py-0.5 rounded-full border border-white/10 bg-white/5 text-slate-400">
                hidden
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">Click to edit</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={index === 0}
            className="p-2 rounded-lg hover:bg-white/10 text-slate-400 disabled:opacity-30"
            title="Move up"
          >
            <ChevronUp size={18} />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={index === totalCount - 1}
            className="p-2 rounded-lg hover:bg-white/10 text-slate-400 disabled:opacity-30"
            title="Move down"
          >
            <ChevronDown size={18} />
          </button>
          <button
            type="button"
            onClick={onToggleHide}
            className="p-2 rounded-lg hover:bg-white/10 text-slate-400"
            title={isHidden ? 'Show block' : 'Hide block'}
          >
            {isHidden ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-2 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
            title="Delete"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {isSelected ? <div className="px-4 pb-4">{children}</div> : null}
    </div>
  );
}

export default function ReportEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { clientReports, clients, clientContracts, updateReportLayout, addReportMetric, addReportMetrics } = useDataStore();
  
  const [report, setReport] = useState(null);
  const [layout, setLayout] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('layout'); // 'layout' or 'data'
  const [showAddMetric, setShowAddMetric] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importHeaders, setImportHeaders] = useState([]);
  const [importPreview, setImportPreview] = useState([]);
  const [importMapping, setImportMapping] = useState({});
  const [newMetric, setNewMetric] = useState({
    date: new Date().toISOString().split('T')[0],
    platform: 'meta',
    spend: '',
    impressions: '',
    clicks: '',
    conversions: '',
    revenue: '',
    dimensionService: '',
    dimensionProduct: '',
    dimensionOffer: '',
  });
  const [customMetrics, setCustomMetrics] = useState([]);
  const [showCustomMetricModal, setShowCustomMetricModal] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [isAddBlocksOpen, setIsAddBlocksOpen] = useState(true);
  const [isLayoutOpen, setIsLayoutOpen] = useState(true);
  const importFileInputRef = useRef(null);
  const previewPanelRef = useRef(null);
  const [previewWidth, setPreviewWidth] = useState(0);
  const [splitPct, setSplitPct] = useState(52); // left panel width %
  const isResizingRef = useRef(false);
  const startXRef = useRef(0);
  const startSplitRef = useRef(52);
  const [deviceMode, setDeviceMode] = useState('desktop'); // 'desktop' | 'tablet' | 'phone'
  const [previewPanelHeightPx, setPreviewPanelHeightPx] = useState(null);
  const isResizingHeightRef = useRef(false);
  const startYRef = useRef(0);
  const startHeightRef = useRef(0);
  const [newCustomMetric, setNewCustomMetric] = useState({
    metricKey: '',
    metricType: 'raw', // 'raw' or 'computed'
    labelTranslations: { en: '' },
    unit: 'number',
    formula: '',
    formatRules: { decimals: 2, prefix: '', suffix: '' },
  });
  // AI features state
  const [showAiLayoutModal, setShowAiLayoutModal] = useState(false);
  const [aiLayoutPrompt, setAiLayoutPrompt] = useState('');
  const [aiGeneratedLayout, setAiGeneratedLayout] = useState(null);
  const [aiLayoutLoading, setAiLayoutLoading] = useState(false);
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
  const [aiImportText, setAiImportText] = useState('');
  const [aiImportLoading, setAiImportLoading] = useState(false);
  // Facebook integration state
  const [facebookConnections, setFacebookConnections] = useState([]);
  const [facebookSyncLoading, setFacebookSyncLoading] = useState(false);
  const [showFacebookSync, setShowFacebookSync] = useState(false);
  const [selectedConnectionId, setSelectedConnectionId] = useState(null);
  const [syncDateRange, setSyncDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });

  useEffect(() => {
    loadReport();
  }, [id]);

  useEffect(() => {
    if (report) {
      loadFacebookConnections();
    }
  }, [report, clients]);

  const loadReport = async () => {
    try {
      const reportData = clientReports.find((r) => r.id === parseInt(id));
      if (!reportData) {
        navigate('/app/reports');
        return;
      }
      setReport(reportData);

      // Load layout
      const layoutData = await clientReportLayoutDB.getByReport(parseInt(id));
      setLayout(layoutData?.layout || []);

      // Load metrics
      const metricsData = await clientReportMetricsDB.getByReport(parseInt(id));
      setMetrics(metricsData || []);

      // Load custom metric definitions (v2)
      const customMetricsData = await clientReportMetricDefinitionsDB.getByReport(parseInt(id));
      setCustomMetrics(customMetricsData || []);

      setLoading(false);
    } catch (error) {
      console.error('Failed to load report:', error);
      setLoading(false);
    }
  };

  const loadFacebookConnections = async () => {
    try {
      if (!report) return;
      const client = clients.find((c) => c.id === report?.clientId);
      const conns = await getFacebookConnections(client?.id);
      setFacebookConnections(conns);
      if (conns.length > 0 && !selectedConnectionId) {
        setSelectedConnectionId(conns[0].id);
      }
    } catch (error) {
      console.error('Failed to load Facebook connections:', error);
    }
  };

  const handleSaveLayout = async () => {
    try {
      await updateReportLayout(parseInt(id), layout);
      alert('Layout saved!');
    } catch (error) {
      console.error('Failed to save layout:', error);
      alert('Failed to save layout');
    }
  };

  const addBlock = (type) => {
    const block = {
      id: Date.now().toString(),
      type,
      config: getDefaultConfig(type),
    };
    setLayout([...layout, block]);
  };

  const getDefaultConfig = (type) => {
    switch (type) {
      case 'contract':
        return { colSpan: 12 };
      case 'kpi':
        // v2: KPI picker (order matters)
        return {
          colSpan: 12,
          kpiItems: [
            'totalSpend',
            'totalImpressions',
            'totalClicks',
            'totalConversions',
            'ctr',
            'cvr',
            'cpa',
            'roas',
          ],
        };
      case 'metrics_table':
        return { colSpan: 12, limit: 20, sortBy: 'date', sortOrder: 'desc' };
      case 'chart':
        return { colSpan: 12, type: 'line', metric: 'spend' };
      case 'compare_chart':
        return { colSpan: 12, title: 'Spend vs Revenue', seriesA: 'spend', seriesB: 'revenue' };
      case 'donut_chart':
        return { colSpan: 6, title: 'Spend Breakdown', metric: 'spend', groupBy: 'platform' };
      case 'text':
        return { colSpan: 12, title: 'Summary', body: '' };
      case 'kpi_metric':
        return { colSpan: 3, kpiKey: 'totalSpend' }; // 4 per row on large screens
      default:
        return { colSpan: 12 };
    }
  };

  const removeBlock = (blockId) => {
    setLayout(layout.filter((b) => b.id !== blockId));
  };

  const moveBlock = (fromIndex, toIndex) => {
    const newLayout = [...layout];
    const [removed] = newLayout.splice(fromIndex, 1);
    newLayout.splice(toIndex, 0, removed);
    setLayout(newLayout);
  };

  const updateBlockConfig = (blockId, patch) => {
    setLayout((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, config: { ...(b.config || {}), ...patch } } : b))
    );
  };

  // AI handlers
  const handleAiGenerateLayout = async () => {
    if (!report || metrics.length === 0) {
      alert('Please add some metrics first before generating a layout.');
      return;
    }
    setAiLayoutLoading(true);
    try {
      const response = await reportService.aiAssistant('generateLayout', parseInt(id), aiLayoutPrompt || null);
      if (response.layout && Array.isArray(response.layout)) {
        // Ensure each block has a unique ID
        const layoutWithIds = response.layout.map((block, idx) => ({
          ...block,
          id: block.id || `${Date.now()}-${idx}-${Math.random().toString(16).slice(2)}`,
        }));
        setAiGeneratedLayout(layoutWithIds);
        setShowAiLayoutModal(true);
      } else {
        alert('Invalid layout response from AI');
      }
    } catch (error) {
      console.error('Failed to generate layout:', error);
      alert(`Failed to generate layout: ${error.message}`);
    } finally {
      setAiLayoutLoading(false);
    }
  };

  const handleAiAcceptLayout = () => {
    if (aiGeneratedLayout) {
      setLayout(aiGeneratedLayout);
      setShowAiLayoutModal(false);
      setAiGeneratedLayout(null);
      setAiLayoutPrompt('');
    }
  };

  const handleAiGenerateSummary = async (blockId) => {
    if (!report || metrics.length === 0) {
      alert('Please add some metrics first before generating a summary.');
      return;
    }
    setAiSummaryLoading(true);
    try {
      const response = await reportService.aiAssistant('generateSummary', parseInt(id), null);
      if (response.title && response.body) {
        updateBlockConfig(blockId, { title: response.title, body: response.body });
      } else {
        alert('Invalid summary response from AI');
      }
    } catch (error) {
      console.error('Failed to generate summary:', error);
      alert(`Failed to generate summary: ${error.message}`);
    } finally {
      setAiSummaryLoading(false);
    }
  };

  const handleAiImportData = async () => {
    if (!aiImportText.trim()) {
      alert('Please enter some data to import.');
      return;
    }
    setAiImportLoading(true);
    try {
      const response = await reportService.aiAssistant('parseData', parseInt(id), aiImportText);
      if (response.metrics && Array.isArray(response.metrics) && response.metrics.length > 0) {
        // Show preview and add metrics
        const metricsToAdd = response.metrics.map((m) => ({
          ...m,
          reportId: parseInt(id),
          extraMetrics: m.extraMetrics || {},
        }));
        await addReportMetrics(parseInt(id), metricsToAdd);
        setMetrics([...metrics, ...metricsToAdd]);
        setAiImportText('');
        alert(`Successfully imported ${metricsToAdd.length} metric(s)!`);
      } else {
        alert('No metrics found in the input. Please try a different format.');
      }
    } catch (error) {
      console.error('Failed to import data:', error);
      alert(`Failed to import data: ${error.message}`);
    } finally {
      setAiImportLoading(false);
    }
  };

  const handleFacebookSync = async () => {
    if (!selectedConnectionId) {
      alert('Please select a Facebook account to sync.');
      return;
    }

    setFacebookSyncLoading(true);
    try {
      const result = await syncFacebookData(
        parseInt(id),
        selectedConnectionId,
        syncDateRange
      );

      // Reload metrics
      const metricsData = await clientReportMetricsDB.getByReport(parseInt(id));
      setMetrics(metricsData || []);

      // Reload connections to update lastSyncAt
      await loadFacebookConnections();

      alert(`Successfully synced ${result.total} metrics! (${result.inserted} new, ${result.updated} updated)`);
      setShowFacebookSync(false);
    } catch (error) {
      console.error('Failed to sync Facebook data:', error);
      alert(`Failed to sync: ${error.message}`);
    } finally {
      setFacebookSyncLoading(false);
    }
  };

  useEffect(() => {
    if (!previewPanelRef.current) return;
    const el = previewPanelRef.current;
    const ro = new ResizeObserver((entries) => {
      const rect = entries?.[0]?.contentRect;
      if (rect?.width) setPreviewWidth(rect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const computeWidthForRowCount = (n) => {
    const gap = 16; // Tailwind gap-4 = 16px
    const w = previewWidth || 1200;
    const available = Math.max(300, w - gap * (n - 1));
    return Math.max(140, Math.floor(available / n));
  };

  const deviceWidth = useMemo(() => {
    if (deviceMode === 'phone') return 390;
    if (deviceMode === 'tablet') return 820;
    return 1280; // desktop
  }, [deviceMode]);

  useEffect(() => {
    const onMove = (e) => {
      if (!isResizingRef.current) return;
      const clientX = e.touches?.[0]?.clientX ?? e.clientX;
      const dx = clientX - startXRef.current;
      const container = document.getElementById('report-editor-split-root');
      const w = container?.getBoundingClientRect().width || 1200;
      const deltaPct = (dx / w) * 100;
      const next = Math.max(25, Math.min(75, startSplitRef.current + deltaPct));
      setSplitPct(next);
    };
    const onUp = () => {
      isResizingRef.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, []);

  useEffect(() => {
    // set initial preview height once
    if (previewPanelHeightPx == null) {
      const initial = Math.max(420, Math.floor(window.innerHeight - 220));
      setPreviewPanelHeightPx(initial);
    }
  }, [previewPanelHeightPx]);

  useEffect(() => {
    const onMove = (e) => {
      if (!isResizingHeightRef.current) return;
      const clientY = e.touches?.[0]?.clientY ?? e.clientY;
      const dy = clientY - startYRef.current;
      const maxH = Math.max(520, Math.floor(window.innerHeight - 120));
      const minH = 360;
      const next = Math.max(minH, Math.min(maxH, Math.floor(startHeightRef.current + dy)));
      setPreviewPanelHeightPx(next);
      if (e.cancelable) e.preventDefault();
    };
    const onUp = () => {
      isResizingHeightRef.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const layoutIds = useMemo(() => layout.map((b) => b.id), [layout]);

  const flexibleCollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args);
    const pointerOverId = getFirstCollision(pointerCollisions, 'id');
    if (pointerOverId) return pointerCollisions;

    const rectCollisions = rectIntersection(args);
    const rectOverId = getFirstCollision(rectCollisions, 'id');
    if (rectOverId) return rectCollisions;

    return closestCenter(args);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!active?.id) return;

    // Drag KPI chip -> create new KPI Metric block
    if (String(active.id).startsWith('new-kpi:')) {
      const kpiKey = String(active.id).replace('new-kpi:', '');
      const newId = `${Date.now()}-${kpiKey}-${Math.random().toString(16).slice(2)}`;
      const newBlock = { id: newId, type: 'kpi_metric', config: { kpiKey, colSpan: 3 } };
      setLayout((prev) => {
        const next = [...prev];
        const overId = over?.id ? String(over.id) : null;
        if (!overId || overId === 'preview-canvas') {
          next.push(newBlock);
          return next;
        }
        const idx = next.findIndex((b) => b.id === overId);
        if (idx >= 0) next.splice(idx, 0, newBlock);
        else next.push(newBlock);
        return next;
      });
      setSelectedBlockId(newId);
      return;
    }

    if (!over?.id || active.id === over.id) return;

    const overId = String(over.id);
    const oldIndex = layout.findIndex((b) => b.id === active.id);
    if (oldIndex === -1) return;

    // Dropped on canvas -> move to end
    if (overId === 'preview-canvas') {
      const toIndex = Math.max(0, layout.length - 1);
      setLayout((prev) => arrayMove(prev, oldIndex, toIndex));
      return;
    }

    const newIndex = layout.findIndex((b) => b.id === overId);
    if (newIndex === -1) return;
    setLayout((prev) => arrayMove(prev, oldIndex, newIndex));
  };

  function DraggableKpiChip({ kpiKey, label }) {
    const id = `new-kpi:${kpiKey}`;
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id });
    return (
      <button
        ref={setNodeRef}
        type="button"
        className={`px-3 py-1.5 rounded-full border border-white/10 bg-white/5 text-sm text-slate-200 hover:bg-white/10 whitespace-nowrap ${
          isDragging ? 'opacity-60' : ''
        }`}
        title="Drag into Live Preview to add"
        {...attributes}
        {...listeners}
        onClick={(e) => e.preventDefault()}
      >
        {label}
      </button>
    );
  }

  const handleAddMetric = async () => {
    try {
      const metricData = {
        reportId: parseInt(id),
        date: newMetric.date,
        platform: newMetric.platform,
        spend: parseFloat(newMetric.spend) || 0,
        impressions: parseInt(newMetric.impressions) || 0,
        clicks: parseInt(newMetric.clicks) || 0,
        conversions: parseInt(newMetric.conversions) || 0,
        revenue: parseFloat(newMetric.revenue) || 0,
        dimensionService: newMetric.dimensionService || null,
        dimensionProduct: newMetric.dimensionProduct || null,
        dimensionOffer: newMetric.dimensionOffer || null,
        source: 'manual',
      };
      await addReportMetric(metricData);
      setMetrics([...metrics, { ...metricData, id: Date.now() }]);
      setShowAddMetric(false);
      setNewMetric({
        date: new Date().toISOString().split('T')[0],
        platform: 'meta',
        spend: '',
        impressions: '',
        clicks: '',
        conversions: '',
        revenue: '',
        dimensionService: '',
        dimensionProduct: '',
        dimensionOffer: '',
      });
    } catch (error) {
      console.error('Failed to add metric:', error);
      alert('Failed to add metric');
    }
  };

  const stripOuterQuotes = (value) => {
    const s = String(value ?? '').trim();
    if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1);
    return s;
  };

  // Minimal RFC4180-ish CSV parser (handles quoted fields + commas + CRLF).
  const parseCsvText = (text) => {
    const input = String(text ?? '').replace(/^\uFEFF/, ''); // strip BOM
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    const pushCell = () => {
      row.push(cell);
      cell = '';
    };
    const pushRow = () => {
      // ignore completely empty trailing row
      if (row.length === 1 && row[0] === '') return;
      rows.push(row);
      row = [];
    };

    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const next = input[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
        continue;
      }

      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        pushCell();
      } else if (ch === '\n') {
        pushCell();
        pushRow();
      } else if (ch === '\r') {
        // handle CRLF or bare CR
        if (next === '\n') {
          // let the \n branch handle the row push; skip \r
          continue;
        }
        pushCell();
        pushRow();
      } else {
        cell += ch;
      }
    }
    // final cell/row
    pushCell();
    pushRow();

    if (rows.length === 0) return { headers: [], rows: [] };

    const rawHeaders = rows[0].map((h) => stripOuterQuotes(h).trim()).filter(Boolean);
    const dataRows = rows.slice(1);

    const objects = dataRows
      .filter((r) => r.some((v) => String(v ?? '').trim() !== ''))
      .map((r) => {
        const obj = {};
        rawHeaders.forEach((h, idx) => {
          obj[h] = stripOuterQuotes(r[idx] ?? '').trim();
        });
        return obj;
      });

    return { headers: rawHeaders, rows: objects };
  };

  const normalizeHeader = (h) =>
    stripOuterQuotes(h)
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  const guessHeader = (headers, patternsOrOptions) => {
    const options = Array.isArray(patternsOrOptions)
      ? { include: patternsOrOptions, exclude: [] }
      : patternsOrOptions || { include: [], exclude: [] };
    const include = (options.include || []).map((p) => String(p).toLowerCase());
    const exclude = (options.exclude || []).map((p) => String(p).toLowerCase());

    const norm = headers.map((h) => ({ raw: h, n: normalizeHeader(h) }));
    const isExcluded = (n) => exclude.some((ex) => ex && n.includes(ex));

    // Prefer patterns earlier in the list, and prefer exact matches over partial.
    for (const p of include) {
      if (!p) continue;
      const exact = norm.find((x) => !isExcluded(x.n) && x.n === p);
      if (exact) return exact.raw;
      const partial = norm.find((x) => !isExcluded(x.n) && x.n.includes(p));
      if (partial) return partial.raw;
    }
    return '';
  };

  const parseMoney = (value) => {
    if (value == null) return 0;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const s = String(value).replace(/,/g, '').replace(/[^0-9.\-]/g, '');
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
  };

  const parseIntSafe = (value) => {
    if (value == null) return 0;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
    const s = String(value).replace(/,/g, '').replace(/[^0-9\-]/g, '');
    const n = parseInt(s, 10);
    return Number.isFinite(n) ? n : 0;
  };

  const normalizeDateToISO = (value) => {
    const s = String(value ?? '').trim();
    if (!s) return '';
    // already ISO-ish
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return s; // fallback to original
    return d.toISOString().slice(0, 10);
  };

  const handleFileUpload = async (event) => {
    const inputEl = event.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    // We currently support CSV only. If the user selects an Excel file, the preview will look like
    // "PK ... [Content_Types].xml" (xlsx is a zip container). Detect and warn early.
    try {
      const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const looksLikeZip = header[0] === 0x50 && header[1] === 0x4b; // "PK"
      const looksLikeOle =
        header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0; // .xls
      const hasExcelExt = /\.(xlsx|xls)$/i.test(file.name || '');
      if (hasExcelExt || looksLikeZip || looksLikeOle) {
        alert('This looks like an Excel file (.xlsx/.xls). Please export it as CSV and import the CSV here.');
        inputEl.value = '';
        setImportFile(null);
        return;
      }
    } catch {
      // If header sniffing fails, proceed and let CSV parsing handle it.
    }

    setImportFile(file);

    // Parse CSV
    const text = await file.text();
    const { headers, rows } = parseCsvText(text);

    setImportHeaders(headers);
    setImportPreview(rows.slice(0, 5)); // Preview first 5 rows
    setImportMapping({
      date: guessHeader(headers, { include: ['day', 'date', 'reporting start', 'start date'], exclude: [] }),
      platform: guessHeader(headers, { include: ['platform', 'source', 'channel'], exclude: [] }),
      // Meta exports often include CPM/CPC; exclude those so we map to actual spend.
      spend: guessHeader(headers, {
        include: ['amount spent', 'spend', 'cost'],
        exclude: ['cpm', 'cpc', 'cost per'],
      }),
      impressions: guessHeader(headers, ['impressions', 'impression']),
      // Prefer the common Meta metric first.
      clicks: guessHeader(headers, { include: ['link clicks', 'outbound clicks', 'clicks (all)', 'clicks', 'click'], exclude: ['ctr'] }),
      // Avoid "conversion rate ranking" and other ranking fields.
      conversions: guessHeader(headers, {
        include: ['purchases', 'website purchases', 'results', 'conversions', 'conversion', 'leads'],
        exclude: ['ranking', 'rate'],
      }),
      // Revenue/value fields vary by export preset.
      revenue: guessHeader(headers, {
        include: [
          'website purchases conversion value',
          'purchase conversion value',
          'conversion value',
          'revenue',
          'sales',
          'value',
        ],
        exclude: ['cost per', 'cpm', 'cpc'],
      }),
      dimensionService: guessHeader(headers, ['service']),
      dimensionProduct: guessHeader(headers, ['product']),
      dimensionOffer: guessHeader(headers, ['offer', 'promotion']),
    });
    setShowImportModal(true);
  };

  const handleImportMetrics = async () => {
    try {
      if (!importFile) return;

      // Safety: block Excel files even if selected somehow.
      try {
        const header = new Uint8Array(await importFile.slice(0, 8).arrayBuffer());
        const looksLikeZip = header[0] === 0x50 && header[1] === 0x4b;
        const looksLikeOle =
          header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0;
        const hasExcelExt = /\.(xlsx|xls)$/i.test(importFile.name || '');
        if (hasExcelExt || looksLikeZip || looksLikeOle) {
          alert('Excel files are not supported for import yet. Please export as CSV and try again.');
          return;
        }
      } catch {
        // ignore
      }

      const text = await importFile.text();
      const { rows } = parseCsvText(text);

      const metricsToImport = rows
        .map((row) => {
          const rawDate = row[importMapping.date] || '';
          const date = normalizeDateToISO(rawDate) || new Date().toISOString().split('T')[0];
          const platform = String(row[importMapping.platform] || 'meta').toLowerCase();
          const spend = parseMoney(row[importMapping.spend]);
          const impressions = parseIntSafe(row[importMapping.impressions]);
          const clicks = parseIntSafe(row[importMapping.clicks]);
          const conversions = parseIntSafe(row[importMapping.conversions]);
          const revenue = parseMoney(row[importMapping.revenue]);

          if (!date) return null;

          return {
            reportId: parseInt(id),
            date,
            platform,
            spend,
            impressions,
            clicks,
            conversions,
            revenue,
            dimensionService: importMapping.dimensionService ? row[importMapping.dimensionService] : null,
            dimensionProduct: importMapping.dimensionProduct ? row[importMapping.dimensionProduct] : null,
            dimensionOffer: importMapping.dimensionOffer ? row[importMapping.dimensionOffer] : null,
            source: 'csv',
          };
        })
        .filter(Boolean);

      if (metricsToImport.length === 0) {
        alert('No valid metrics found in file');
        return;
      }

      await addReportMetrics(metricsToImport);
      setMetrics([...metrics, ...metricsToImport.map((m, idx) => ({ ...m, id: Date.now() + idx }))]);
      setShowImportModal(false);
      setImportFile(null);
      setImportHeaders([]);
      setImportPreview([]);
      setImportMapping({});
      alert(`Successfully imported ${metricsToImport.length} metrics!`);
    } catch (error) {
      console.error('Failed to import metrics:', error);
      alert('Failed to import metrics');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p className="text-slate-400">Loading report...</p>
        </div>
      </div>
    );
  }

  if (!report) return null;

  const client = clients.find((c) => c.id === report.clientId);
  const contract = (clientContracts || [])
    .filter((c) => c.clientId === report.clientId && c.status === 'active')
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] || null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <Link to="/app/reports">
            <Button variant="secondary" icon={ArrowLeft}>
              Back
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold gradient-text">{report.title}</h1>
            <p className="text-slate-400 mt-1">{client?.name || 'Unknown Client'}</p>
          </div>
        </div>
        <Button onClick={handleSaveLayout} icon={Save}>
          Save Layout
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10">
        <button
          onClick={() => setActiveTab('layout')}
          className={`px-4 py-2 font-medium transition-colors ${
            activeTab === 'layout'
              ? 'text-indigo-400 border-b-2 border-indigo-400'
              : 'text-slate-400 hover:text-slate-300'
          }`}
        >
          Layout Builder
        </button>
        <button
          onClick={() => setActiveTab('data')}
          className={`px-4 py-2 font-medium transition-colors ${
            activeTab === 'data'
              ? 'text-indigo-400 border-b-2 border-indigo-400'
              : 'text-slate-400 hover:text-slate-300'
          }`}
        >
          Report Data
        </button>
      </div>

      {/* Layout Builder Tab */}
      {activeTab === 'layout' && (
        <DndContext sensors={sensors} collisionDetection={flexibleCollisionDetection} onDragEnd={handleDragEnd}>
        <div id="report-editor-split-root" className="flex gap-4">
          {/* Left panel */}
          <div className="space-y-6" style={{ flex: `0 0 ${splitPct}%`, minWidth: 360 }}>
            {/* Available Blocks */}
            <Card>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-white">Add</h3>
                <button
                  type="button"
                  className="p-2 rounded-lg hover:bg-white/10 text-slate-400"
                  title={isAddBlocksOpen ? 'Collapse' : 'Expand'}
                  onClick={() => setIsAddBlocksOpen((v) => !v)}
                >
                  {isAddBlocksOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>

              {isAddBlocksOpen && (
                <div className="mt-4 space-y-4">
                  {/* AI Generate Layout */}
                  <div className="space-y-2">
                    <button
                      onClick={handleAiGenerateLayout}
                      disabled={aiLayoutLoading || metrics.length === 0}
                      className="w-full px-4 py-3 rounded-lg border-2 border-indigo-500/50 bg-indigo-500/10 hover:bg-indigo-500/20 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {aiLayoutLoading ? (
                        <>
                          <Loader2 className="animate-spin text-indigo-400" size={18} />
                          <span className="text-sm font-medium text-indigo-400">Generating Layout...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="text-indigo-400" size={18} />
                          <span className="text-sm font-medium text-indigo-400">AI Generate Layout</span>
                        </>
                      )}
                    </button>
                    <Input
                      value={aiLayoutPrompt}
                      onChange={(e) => setAiLayoutPrompt(e.target.value)}
                      placeholder="Optional: Describe what you want (e.g., 'Focus on revenue and ROI')"
                      className="text-sm"
                      disabled={aiLayoutLoading}
                    />
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                    <button
                      onClick={() => addBlock('contract')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <FileText className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">Contract</span>
                    </button>
                    <button
                      onClick={() => addBlock('kpi')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <TrendingUp className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">KPI Cards</span>
                    </button>
                    <button
                      onClick={() => addBlock('kpi_metric')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <TrendingUp className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">KPI (Single)</span>
                    </button>
                    <button
                      onClick={() => addBlock('metrics_table')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <Table className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">Table</span>
                    </button>
                    <button
                      onClick={() => addBlock('chart')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <BarChart3 className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">Chart</span>
                    </button>
                    <button
                      onClick={() => addBlock('compare_chart')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <BarChart3 className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">Compare (Line)</span>
                    </button>
                    <button
                      onClick={() => addBlock('donut_chart')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <PieChart className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">Breakdown (Donut)</span>
                    </button>
                    <button
                      onClick={() => addBlock('text')}
                      className="px-3 py-3 rounded-lg border border-white/10 hover:border-indigo-500 hover:bg-white/5 transition-colors text-left flex items-center gap-2"
                    >
                      <AlignLeft className="text-indigo-400" size={18} />
                      <span className="text-sm font-medium text-white">Text</span>
                    </button>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                    <p className="text-sm text-slate-300 mb-2">Drag KPI to Live Preview to add it</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {[
                        ['totalSpend', 'Total Spend'],
                        ['totalRevenue', 'Total Revenue'],
                        ['profit', 'Profit'],
                        ['roi', 'ROI'],
                        ['totalImpressions', 'Total Impressions'],
                        ['totalClicks', 'Total Clicks'],
                        ['totalConversions', 'Total Conversions'],
                        ['messages', 'Messages'],
                        ['leads', 'Leads'],
                        ['views', 'Views'],
                        ['pageEngagement', 'Page Engagement'],
                        ['postEngagement', 'Post Engagement'],
                        ['postComment', 'Post Comments'],
                        ['postSave', 'Post Saves'],
                        ['postShare', 'Post Shares'],
                        ['ctr', 'CTR'],
                        ['cvr', 'CVR'],
                        ['cpa', 'CPA'],
                        ['cpc', 'CPC'],
                        ['cpm', 'CPM'],
                        ['roas', 'ROAS'],
                      ].map(([k, label]) => (
                        <DraggableKpiChip key={k} kpiKey={k} label={label} />
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      Tip: you can also add a KPI Single block, then choose KPI from settings.
                    </p>
                  </div>
                </div>
              )}
            </Card>

            {/* Layout Blocks */}
            <Card>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-white">Layout</h3>
                <button
                  type="button"
                  className="p-2 rounded-lg hover:bg-white/10 text-slate-400"
                  title={isLayoutOpen ? 'Collapse' : 'Expand'}
                  onClick={() => setIsLayoutOpen((v) => !v)}
                >
                  {isLayoutOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
              </div>
              {layout.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <p>No blocks added yet. Add blocks from above to build your report layout.</p>
                </div>
              ) : (
                isLayoutOpen && (
                <div className="space-y-2 mt-4">
                    <SortableContext items={layoutIds} strategy={verticalListSortingStrategy}>
                      {layout.map((block, index) => {
                        const isSelected = selectedBlockId === block.id;
                        const isHidden = !!block?.config?.hidden;
                        return (
                          <SortableBlockRow
                            key={block.id}
                            block={block}
                            index={index}
                            totalCount={layout.length}
                            isSelected={isSelected}
                            isHidden={isHidden}
                            onSelect={() => setSelectedBlockId(isSelected ? null : block.id)}
                            onMoveUp={(e) => {
                              e.stopPropagation();
                              if (index > 0) moveBlock(index, index - 1);
                            }}
                            onMoveDown={(e) => {
                              e.stopPropagation();
                              if (index < layout.length - 1) moveBlock(index, index + 1);
                            }}
                            onToggleHide={(e) => {
                              e.stopPropagation();
                              updateBlockConfig(block.id, { hidden: !isHidden });
                            }}
                            onDelete={(e) => {
                              e.stopPropagation();
                              removeBlock(block.id);
                            }}
                          >
                            <div className="border-t border-white/10 pt-4 space-y-4">
                              {/* Common: block size */}
                              <div className="grid grid-cols-2 gap-3">
                                <Select
                                  label="Block size"
                                  value={block?.config?.colSpan ?? 12}
                                  onChange={(e) => updateBlockConfig(block.id, { colSpan: parseInt(e.target.value, 10) })}
                                >
                                  <option value={12}>100% (full width)</option>
                                  <option value={6}>50% (half)</option>
                                  <option value={4}>33% (third)</option>
                                  <option value={3}>25% (quarter)</option>
                                </Select>
                                <Input
                                  label="Custom width (px)"
                                  type="number"
                                  value={block?.config?.widthPx ?? ''}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    updateBlockConfig(block.id, { widthPx: v === '' ? null : parseInt(v, 10) });
                                  }}
                                  placeholder="e.g. 180"
                                />
                              </div>
                              <p className="text-xs text-slate-500">
                                Tip: For 5–6 KPI cards per row, set custom width to ~160–220px.
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  variant="secondary"
                                  onClick={() => updateBlockConfig(block.id, { widthPx: null })}
                                >
                                  Auto
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => updateBlockConfig(block.id, { widthPx: null, colSpan: 3 })}
                                >
                                  4 / row
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => updateBlockConfig(block.id, { widthPx: computeWidthForRowCount(5) })}
                                >
                                  5 / row
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => updateBlockConfig(block.id, { widthPx: computeWidthForRowCount(6) })}
                                >
                                  6 / row
                                </Button>
                              </div>

                              {block.type === 'kpi' && (
                                <div className="space-y-3">
                                  <p className="text-sm font-medium text-white">KPI settings</p>
                                  <p className="text-xs text-slate-400">
                                    Select KPIs to show (includes extraMetrics metrics like messages/leads).
                                  </p>
                                  <div className="flex gap-2">
                                    <Button
                                      variant="secondary"
                                      onClick={() => {
                                        const items = Array.isArray(block?.config?.kpiItems) ? block.config.kpiItems : [];
                                        if (items.length === 0) return;
                                        const idx = layout.findIndex((b) => b.id === block.id);
                                        if (idx === -1) return;
                                        const created = items.map((kpiKey) => ({
                                          id: `${Date.now()}-${kpiKey}-${Math.random().toString(16).slice(2)}`,
                                          type: 'kpi_metric',
                                          config: { kpiKey, colSpan: 3 },
                                        }));
                                        setLayout((prev) => {
                                          const next = [...prev];
                                          // replace the KPI block with many single KPI blocks
                                          next.splice(idx, 1, ...created);
                                          return next;
                                        });
                                        setSelectedBlockId(created[0]?.id || null);
                                      }}
                                    >
                                      Convert to single KPI blocks
                                    </Button>
                                  </div>
                                  {(() => {
                                    const all = [
                                      { key: 'totalSpend', label: 'Total Spend' },
                                      { key: 'totalRevenue', label: 'Total Revenue' },
                                      { key: 'profit', label: 'Profit' },
                                      { key: 'roi', label: 'ROI' },
                                      { key: 'totalImpressions', label: 'Total Impressions' },
                                      { key: 'totalClicks', label: 'Total Clicks' },
                                      { key: 'totalConversions', label: 'Total Conversions' },
                                      { key: 'messages', label: 'Messages (extraMetrics.messages)' },
                                      { key: 'leads', label: 'Leads (extraMetrics.leads)' },
                                      { key: 'views', label: 'Views (extraMetrics.views)' },
                                      { key: 'pageEngagement', label: 'Page Engagement (extraMetrics.pageEngagement)' },
                                      { key: 'postEngagement', label: 'Post Engagement (extraMetrics.postEngagement)' },
                                      { key: 'postComment', label: 'Post Comments (extraMetrics.postComment)' },
                                      { key: 'postSave', label: 'Post Saves (extraMetrics.postSave)' },
                                      { key: 'postShare', label: 'Post Shares (extraMetrics.postShare)' },
                                      { key: 'ctr', label: 'CTR' },
                                      { key: 'cvr', label: 'CVR' },
                                      { key: 'cpa', label: 'CPA' },
                                      { key: 'cpc', label: 'CPC' },
                                      { key: 'cpm', label: 'CPM' },
                                      { key: 'roas', label: 'ROAS' },
                                    ];
                                    const selected = Array.isArray(block?.config?.kpiItems)
                                      ? block.config.kpiItems
                                      : [];
                                    const toggle = (key, checked) => {
                                      const next = checked ? [...selected, key] : selected.filter((k) => k !== key);
                                      updateBlockConfig(block.id, { kpiItems: next });
                                    };
                                    return (
                                      <div className="grid grid-cols-2 gap-3 text-sm text-slate-300">
                                        {all.map((it) => (
                                          <label key={it.key} className="flex items-center gap-2 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={selected.includes(it.key)}
                                              onChange={(e) => toggle(it.key, e.target.checked)}
                                            />
                                            <span>{it.label}</span>
                                          </label>
                                        ))}
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}

                              {block.type === 'metrics_table' && (
                                <div className="space-y-2">
                                  <p className="text-sm font-medium text-white">Table settings</p>
                                  <Input
                                    label="Rows limit"
                                    type="number"
                                    value={block?.config?.limit ?? 20}
                                    onChange={(e) =>
                                      updateBlockConfig(block.id, { limit: parseInt(e.target.value || '20') })
                                    }
                                  />
                                </div>
                              )}

                              {block.type === 'chart' && (
                                <div className="space-y-2">
                                  <p className="text-sm font-medium text-white">Chart settings</p>
                                  <div className="grid grid-cols-2 gap-3">
                                    <Select
                                      label="Chart type"
                                      value={block?.config?.type || 'line'}
                                      onChange={(e) => updateBlockConfig(block.id, { type: e.target.value })}
                                    >
                                      <option value="line">Line</option>
                                      <option value="bar">Bar</option>
                                    </Select>
                                    <Select
                                      label="Metric"
                                      value={block?.config?.metric || 'spend'}
                                      onChange={(e) => updateBlockConfig(block.id, { metric: e.target.value })}
                                    >
                                      <option value="spend">Spend</option>
                                      <option value="revenue">Revenue</option>
                                      <option value="clicks">Clicks</option>
                                      <option value="impressions">Impressions</option>
                                      <option value="conversions">Conversions</option>
                                    </Select>
                                  </div>
                                </div>
                              )}

                              {block.type === 'compare_chart' && (
                                <div className="space-y-3">
                                  <p className="text-sm font-medium text-white">Compare chart</p>
                                  <Input
                                    label="Title"
                                    value={block?.config?.title || ''}
                                    onChange={(e) => updateBlockConfig(block.id, { title: e.target.value })}
                                    placeholder="Spend vs Revenue"
                                  />
                                  <div className="grid grid-cols-2 gap-3">
                                    <Select
                                      label="Series A"
                                      value={block?.config?.seriesA || 'spend'}
                                      onChange={(e) => updateBlockConfig(block.id, { seriesA: e.target.value })}
                                    >
                                      <option value="spend">Spend</option>
                                      <option value="revenue">Revenue</option>
                                      <option value="clicks">Clicks</option>
                                      <option value="impressions">Impressions</option>
                                      <option value="conversions">Conversions</option>
                                    </Select>
                                    <Select
                                      label="Series B"
                                      value={block?.config?.seriesB || 'revenue'}
                                      onChange={(e) => updateBlockConfig(block.id, { seriesB: e.target.value })}
                                    >
                                      <option value="revenue">Revenue</option>
                                      <option value="spend">Spend</option>
                                      <option value="clicks">Clicks</option>
                                      <option value="impressions">Impressions</option>
                                      <option value="conversions">Conversions</option>
                                    </Select>
                                  </div>
                                </div>
                              )}

                              {block.type === 'donut_chart' && (
                                <div className="space-y-3">
                                  <p className="text-sm font-medium text-white">Donut breakdown</p>
                                  <Input
                                    label="Title"
                                    value={block?.config?.title || ''}
                                    onChange={(e) => updateBlockConfig(block.id, { title: e.target.value })}
                                    placeholder="Spend Breakdown"
                                  />
                                  <div className="grid grid-cols-2 gap-3">
                                    <Select
                                      label="Metric"
                                      value={block?.config?.metric || 'spend'}
                                      onChange={(e) => updateBlockConfig(block.id, { metric: e.target.value })}
                                    >
                                      <option value="spend">Spend</option>
                                      <option value="revenue">Revenue</option>
                                      <option value="clicks">Clicks</option>
                                      <option value="impressions">Impressions</option>
                                      <option value="conversions">Conversions</option>
                                    </Select>
                                    <Select
                                      label="Group by"
                                      value={block?.config?.groupBy || 'platform'}
                                      onChange={(e) => updateBlockConfig(block.id, { groupBy: e.target.value })}
                                    >
                                      <option value="platform">Platform</option>
                                      <option value="dimensionService">Service</option>
                                      <option value="dimensionProduct">Product</option>
                                      <option value="dimensionOffer">Offer</option>
                                    </Select>
                                  </div>
                                </div>
                              )}

                              {block.type === 'text' && (
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <p className="text-sm font-medium text-white">Text / Summary</p>
                                    <button
                                      onClick={() => handleAiGenerateSummary(block.id)}
                                      disabled={aiSummaryLoading || metrics.length === 0}
                                      className="px-3 py-1.5 rounded-lg border border-indigo-500/50 bg-indigo-500/10 hover:bg-indigo-500/20 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      {aiSummaryLoading ? (
                                        <>
                                          <Loader2 className="animate-spin text-indigo-400" size={14} />
                                          <span className="text-xs text-indigo-400">Generating...</span>
                                        </>
                                      ) : (
                                        <>
                                          <Sparkles className="text-indigo-400" size={14} />
                                          <span className="text-xs text-indigo-400">Generate Summary</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <Input
                                    label="Title"
                                    value={block?.config?.title || ''}
                                    onChange={(e) => updateBlockConfig(block.id, { title: e.target.value })}
                                    placeholder="Summary"
                                  />
                                  <Textarea
                                    label="Text"
                                    value={block?.config?.body || ''}
                                    onChange={(e) => updateBlockConfig(block.id, { body: e.target.value })}
                                    placeholder="Write your summary here..."
                                  />
                                </div>
                              )}

                              {block.type === 'kpi_metric' && (
                                <div className="space-y-2">
                                  <p className="text-sm font-medium text-white">KPI Metric (Single)</p>
                                  <Select
                                    label="Choose KPI"
                                    value={block?.config?.kpiKey || 'totalSpend'}
                                    onChange={(e) => updateBlockConfig(block.id, { kpiKey: e.target.value })}
                                  >
                                    <option value="totalSpend">Total Spend</option>
                                    <option value="totalRevenue">Total Revenue</option>
                                    <option value="profit">Profit</option>
                                    <option value="roi">ROI</option>
                                    <option value="totalImpressions">Total Impressions</option>
                                    <option value="totalClicks">Total Clicks</option>
                                    <option value="totalConversions">Total Conversions</option>
                                    <option value="messages">Messages (extraMetrics.messages)</option>
                                    <option value="leads">Leads (extraMetrics.leads)</option>
                                    <option value="views">Views (extraMetrics.views)</option>
                                    <option value="pageEngagement">Page Engagement (extraMetrics.pageEngagement)</option>
                                    <option value="postEngagement">Post Engagement (extraMetrics.postEngagement)</option>
                                    <option value="postComment">Post Comments (extraMetrics.postComment)</option>
                                    <option value="postSave">Post Saves (extraMetrics.postSave)</option>
                                    <option value="postShare">Post Shares (extraMetrics.postShare)</option>
                                    <option value="ctr">CTR</option>
                                    <option value="cvr">CVR</option>
                                    <option value="cpa">CPA</option>
                                    <option value="cpc">CPC</option>
                                    <option value="cpm">CPM</option>
                                    <option value="roas">ROAS</option>
                                  </Select>
                                  <p className="text-xs text-slate-400">
                                    Add multiple “KPI Metric” blocks and drag each one anywhere.
                                  </p>
                                </div>
                              )}
                            </div>
                          </SortableBlockRow>
                        );
                      })}
                    </SortableContext>
                </div>
                )
              )}
            </Card>
          </div>

          {/* Divider (drag to resize) */}
          <div
            className="hidden lg:block w-2 cursor-col-resize rounded-full bg-white/5 hover:bg-white/10"
            title="Drag to resize preview"
            onMouseDown={(e) => {
              isResizingRef.current = true;
              startXRef.current = e.clientX;
              startSplitRef.current = splitPct;
            }}
            onTouchStart={(e) => {
              isResizingRef.current = true;
              startXRef.current = e.touches[0].clientX;
              startSplitRef.current = splitPct;
            }}
          />

          {/* Live Preview */}
          <Card
            className="overflow-y-auto flex-1 relative"
            style={previewPanelHeightPx ? { height: previewPanelHeightPx } : undefined}
          >
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <h3 className="text-lg font-semibold text-white">Live Preview</h3>
              <div className="flex gap-2">
                <Button
                  variant={deviceMode === 'desktop' ? 'primary' : 'secondary'}
                  onClick={() => setDeviceMode('desktop')}
                >
                  Desktop
                </Button>
                <Button
                  variant={deviceMode === 'tablet' ? 'primary' : 'secondary'}
                  onClick={() => setDeviceMode('tablet')}
                >
                  Tablet
                </Button>
                <Button
                  variant={deviceMode === 'phone' ? 'primary' : 'secondary'}
                  onClick={() => setDeviceMode('phone')}
                >
                  Phone
                </Button>
              </div>
            </div>

            <div ref={previewPanelRef} className="w-full">
              <div
                className="mx-auto rounded-2xl border border-white/10 bg-black/10 p-3"
                style={{ width: Math.min(deviceWidth, previewWidth || deviceWidth) }}
              >
                <ReportPreview
                  report={report}
                  client={client}
                  contract={contract}
                  layout={layout}
                  metrics={metrics}
                  locale={report?.defaultLocale || 'en'}
                  currency={report?.defaultCurrencyView || report?.baseCurrency || 'USD'}
                  draggable
                  dragHandleOnly={false}
                  onLayoutChange={(next) => setLayout(next)}
                  selectedBlockId={selectedBlockId}
                  onSelectBlock={(blockId) => setSelectedBlockId(blockId)}
                  enableQuickActions
                />
              </div>
              <p className="text-xs text-slate-500 mt-3 text-center">
                Preview width: {Math.min(deviceWidth, previewWidth || deviceWidth)}px ({deviceMode})
              </p>
            </div>

            {/* Drag handle to resize height */}
            <div
              className="hidden lg:block absolute left-0 right-0 bottom-0 h-2 cursor-row-resize bg-white/5 hover:bg-white/10"
              title="Drag to resize height"
              onMouseDown={(e) => {
                isResizingHeightRef.current = true;
                startYRef.current = e.clientY;
                startHeightRef.current = previewPanelHeightPx || 600;
              }}
              onTouchStart={(e) => {
                isResizingHeightRef.current = true;
                startYRef.current = e.touches[0].clientY;
                startHeightRef.current = previewPanelHeightPx || 600;
              }}
            />
          </Card>
        </div>
        </DndContext>
      )}

      {/* Data Tab */}
      {activeTab === 'data' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">Metrics Data</h3>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setShowCustomMetricModal(true)}>
                Custom Metrics
              </Button>
              <input
                ref={importFileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                variant="secondary"
                icon={Upload}
                type="button"
                onClick={() => importFileInputRef.current?.click()}
              >
                Import CSV
              </Button>
              <Button onClick={() => setShowAddMetric(true)} icon={Plus}>
                Add Metric
              </Button>
            </div>
          </div>

          {/* Facebook Sync Section */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Facebook className="text-blue-500" size={18} />
                <h3 className="text-lg font-semibold text-white">Facebook (Meta) Sync</h3>
              </div>
              <Button
                variant="secondary"
                onClick={() => setShowFacebookSync(!showFacebookSync)}
                icon={Facebook}
              >
                {showFacebookSync ? 'Hide' : 'Sync from Facebook'}
              </Button>
            </div>

            {showFacebookSync && (
              <div className="space-y-4 mt-4">
                <FacebookConnection 
                  clientId={report?.clientId} 
                  onConnectionChange={loadFacebookConnections}
                />

                {facebookConnections.length > 0 && (
                  <div className="space-y-3 p-4 rounded-lg border border-white/10 bg-white/5">
                    <h4 className="text-sm font-medium text-white">Sync Data</h4>
                    <Select
                      label="Select Facebook Account"
                      value={selectedConnectionId || ''}
                      onChange={(e) => setSelectedConnectionId(parseInt(e.target.value))}
                    >
                      <option value="">Choose an account...</option>
                      {facebookConnections.map((conn) => (
                        <option key={conn.id} value={conn.id}>
                          {conn.accountName} ({conn.accountId})
                        </option>
                      ))}
                    </Select>

                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="Start Date"
                        type="date"
                        value={syncDateRange.startDate}
                        onChange={(e) =>
                          setSyncDateRange({ ...syncDateRange, startDate: e.target.value })
                        }
                      />
                      <Input
                        label="End Date"
                        type="date"
                        value={syncDateRange.endDate}
                        onChange={(e) =>
                          setSyncDateRange({ ...syncDateRange, endDate: e.target.value })
                        }
                      />
                    </div>

                    <Button
                      onClick={handleFacebookSync}
                      disabled={facebookSyncLoading || !selectedConnectionId}
                      icon={facebookSyncLoading ? Loader2 : RefreshCw}
                      className={facebookSyncLoading ? 'animate-spin' : ''}
                    >
                      {facebookSyncLoading ? 'Syncing...' : 'Sync Data'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* AI Import Section */}
          <Card>
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="text-indigo-400" size={18} />
              <h3 className="text-lg font-semibold text-white">AI Import</h3>
            </div>
            <p className="text-sm text-slate-400 mb-3">
              Describe your metrics in natural language. For example: "I spent $500 on Meta ads yesterday, got 100 clicks and 5 conversions"
            </p>
            <div className="flex gap-2">
              <Textarea
                value={aiImportText}
                onChange={(e) => setAiImportText(e.target.value)}
                placeholder="e.g., Spent $500 on Meta ads on 2024-01-15, got 100 clicks, 5 conversions, $200 revenue"
                className="flex-1"
                rows={3}
              />
              <Button
                onClick={handleAiImportData}
                disabled={aiImportLoading || !aiImportText.trim()}
                icon={aiImportLoading ? Loader2 : Sparkles}
                className={aiImportLoading ? 'animate-spin' : ''}
              >
                {aiImportLoading ? 'Importing...' : 'Import'}
              </Button>
            </div>
          </Card>

          {/* Metrics Table */}
          <Card>
            {metrics.length === 0 ? (
              <div className="text-center py-12 text-slate-500">
                <p>No metrics added yet. Add metrics to populate the report.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="text-left p-3 text-sm font-medium text-slate-400">Date</th>
                      <th className="text-left p-3 text-sm font-medium text-slate-400">Platform</th>
                      {metrics.some(m => m.dimensionService) && (
                        <th className="text-left p-3 text-sm font-medium text-slate-400">Service</th>
                      )}
                      {metrics.some(m => m.dimensionProduct) && (
                        <th className="text-left p-3 text-sm font-medium text-slate-400">Product</th>
                      )}
                      {metrics.some(m => m.dimensionOffer) && (
                        <th className="text-left p-3 text-sm font-medium text-slate-400">Offer</th>
                      )}
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Spend</th>
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Impressions</th>
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Clicks</th>
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Conversions</th>
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {metrics.map((metric, idx) => (
                      <tr key={metric.id || idx} className="hover:bg-white/5">
                        <td className="p-3 text-sm text-slate-300">{new Date(metric.date).toLocaleDateString()}</td>
                        <td className="p-3 text-sm text-white capitalize">{metric.platform}</td>
                        {metrics.some(m => m.dimensionService) && (
                          <td className="p-3 text-sm text-slate-300">{metric.dimensionService || '-'}</td>
                        )}
                        {metrics.some(m => m.dimensionProduct) && (
                          <td className="p-3 text-sm text-slate-300">{metric.dimensionProduct || '-'}</td>
                        )}
                        {metrics.some(m => m.dimensionOffer) && (
                          <td className="p-3 text-sm text-slate-300">{metric.dimensionOffer || '-'}</td>
                        )}
                        <td className="p-3 text-sm text-right text-red-400">${(metric.spend || 0).toFixed(2)}</td>
                        <td className="p-3 text-sm text-right text-slate-300">{(metric.impressions || 0).toLocaleString()}</td>
                        <td className="p-3 text-sm text-right text-slate-300">{(metric.clicks || 0).toLocaleString()}</td>
                        <td className="p-3 text-sm text-right text-green-400">{(metric.conversions || 0).toLocaleString()}</td>
                        <td className="p-3 text-sm text-right text-emerald-400">${(metric.revenue || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-white mb-4">Import Metrics from CSV</h3>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-slate-400 mb-2">Map CSV columns to metric fields:</p>
                <div className="grid grid-cols-2 gap-4">
                  <Select
                    label="Date Column"
                    value={importMapping.date}
                    onChange={(e) => setImportMapping({ ...importMapping, date: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Platform Column"
                    value={importMapping.platform}
                    onChange={(e) => setImportMapping({ ...importMapping, platform: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Spend Column"
                    value={importMapping.spend}
                    onChange={(e) => setImportMapping({ ...importMapping, spend: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Impressions Column"
                    value={importMapping.impressions}
                    onChange={(e) => setImportMapping({ ...importMapping, impressions: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Clicks Column"
                    value={importMapping.clicks}
                    onChange={(e) => setImportMapping({ ...importMapping, clicks: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Conversions Column"
                    value={importMapping.conversions}
                    onChange={(e) => setImportMapping({ ...importMapping, conversions: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Revenue Column"
                    value={importMapping.revenue}
                    onChange={(e) => setImportMapping({ ...importMapping, revenue: e.target.value })}
                  >
                    <option value="">Select column</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Service Column (Optional)"
                    value={importMapping.dimensionService}
                    onChange={(e) => setImportMapping({ ...importMapping, dimensionService: e.target.value })}
                  >
                    <option value="">Select column (optional)</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Product Column (Optional)"
                    value={importMapping.dimensionProduct}
                    onChange={(e) => setImportMapping({ ...importMapping, dimensionProduct: e.target.value })}
                  >
                    <option value="">Select column (optional)</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                  <Select
                    label="Offer Column (Optional)"
                    value={importMapping.dimensionOffer}
                    onChange={(e) => setImportMapping({ ...importMapping, dimensionOffer: e.target.value })}
                  >
                    <option value="">Select column (optional)</option>
                    {importHeaders.map((key) => (
                        <option key={key} value={key}>
                          {key}
                        </option>
                      ))}
                  </Select>
                </div>
              </div>

              {importPreview.length > 0 && (
                <div>
                  <p className="text-sm text-slate-400 mb-2">Preview (first 5 rows):</p>
                  <div className="max-h-64 overflow-auto rounded-xl border border-white/10">
                    <table className="min-w-max w-full text-xs">
                      <thead className="bg-white/5 sticky top-0 z-10">
                        <tr>
                          {importHeaders.map((key) => (
                            <th
                              key={key}
                              className="p-2 text-left text-slate-300 font-medium whitespace-nowrap"
                              title={key}
                            >
                              {key}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {importPreview.map((row, idx) => (
                          <tr key={idx}>
                            {importHeaders.map((key) => (
                              <td key={key} className="p-2 text-slate-200 whitespace-nowrap">
                                {row?.[key] ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => setShowImportModal(false)}>
                  Cancel
                </Button>
                <Button onClick={handleImportMetrics} disabled={!importMapping.date}>
                  Import Metrics
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Add Metric Modal */}
      {showAddMetric && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="max-w-md w-full">
            <h3 className="text-lg font-semibold text-white mb-4">Add Metric</h3>
            <div className="space-y-4">
              <Input
                label="Date"
                type="date"
                value={newMetric.date}
                onChange={(e) => setNewMetric({ ...newMetric, date: e.target.value })}
              />
              <Select
                label="Platform"
                value={newMetric.platform}
                onChange={(e) => setNewMetric({ ...newMetric, platform: e.target.value })}
              >
                <option value="meta">Meta (Facebook/Instagram)</option>
                <option value="google">Google Ads</option>
                <option value="tiktok">TikTok</option>
                <option value="snapchat">Snapchat</option>
                <option value="pinterest">Pinterest</option>
              </Select>
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Spend"
                  type="number"
                  step="0.01"
                  value={newMetric.spend}
                  onChange={(e) => setNewMetric({ ...newMetric, spend: e.target.value })}
                  placeholder="0.00"
                />
                <Input
                  label="Impressions"
                  type="number"
                  value={newMetric.impressions}
                  onChange={(e) => setNewMetric({ ...newMetric, impressions: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Clicks"
                  type="number"
                  value={newMetric.clicks}
                  onChange={(e) => setNewMetric({ ...newMetric, clicks: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Conversions"
                  type="number"
                  value={newMetric.conversions}
                  onChange={(e) => setNewMetric({ ...newMetric, conversions: e.target.value })}
                  placeholder="0"
                />
              </div>
              <Input
                label="Revenue"
                type="number"
                step="0.01"
                value={newMetric.revenue}
                onChange={(e) => setNewMetric({ ...newMetric, revenue: e.target.value })}
                placeholder="0.00"
              />
              <div className="border-t border-white/10 pt-4">
                <h4 className="text-sm font-medium text-white mb-3">Dimensions (Optional)</h4>
                <div className="grid grid-cols-3 gap-4">
                  <Input
                    label="Service"
                    value={newMetric.dimensionService}
                    onChange={(e) => setNewMetric({ ...newMetric, dimensionService: e.target.value })}
                    placeholder="Service name"
                  />
                  <Input
                    label="Product"
                    value={newMetric.dimensionProduct}
                    onChange={(e) => setNewMetric({ ...newMetric, dimensionProduct: e.target.value })}
                    placeholder="Product name"
                  />
                  <Input
                    label="Offer"
                    value={newMetric.dimensionOffer}
                    onChange={(e) => setNewMetric({ ...newMetric, dimensionOffer: e.target.value })}
                    placeholder="Offer/Promotion"
                  />
                </div>
              </div>
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => setShowAddMetric(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddMetric}>Add Metric</Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Custom Metrics Modal */}
      {showCustomMetricModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-white mb-4">Custom Metrics</h3>
            <div className="space-y-4">
              <div className="flex justify-end mb-4">
                <Button onClick={() => {
                  setNewCustomMetric({
                    metricKey: '',
                    metricType: 'raw',
                    labelTranslations: { en: '' },
                    unit: 'number',
                    formula: '',
                    formatRules: { decimals: 2, prefix: '', suffix: '' },
                  });
                  setShowCustomMetricModal(true);
                }} icon={Plus}>
                  Add Custom Metric
                </Button>
              </div>
              {customMetrics.length > 0 && (
                <div className="space-y-2">
                  {customMetrics.map((cm) => (
                    <div key={cm.id} className="p-3 rounded-lg border border-white/10 bg-white/5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-white font-medium">{cm.metricKey}</p>
                          <p className="text-sm text-slate-400">
                            {cm.metricType === 'computed' ? `Formula: ${cm.formula}` : `Label: ${cm.labelTranslations?.en || 'N/A'}`}
                          </p>
                        </div>
                        <button
                          onClick={async () => {
                            if (confirm('Delete this custom metric?')) {
                              await clientReportMetricDefinitionsDB.delete(cm.id);
                              setCustomMetrics(customMetrics.filter((m) => m.id !== cm.id));
                            }
                          }}
                          className="p-2 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-400"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-3 justify-end">
                <Button variant="secondary" onClick={() => setShowCustomMetricModal(false)}>
                  Close
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* AI Layout Preview Modal */}
      <Modal isOpen={showAiLayoutModal} onClose={() => setShowAiLayoutModal(false)} title="AI Generated Layout" size="xl">
        <div className="space-y-4">
          <p className="text-slate-400 text-sm">
            Review the AI-generated layout below. You can accept it to replace your current layout, or close to keep your existing layout.
          </p>
          {aiGeneratedLayout && aiGeneratedLayout.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {aiGeneratedLayout.map((block, idx) => (
                <div key={block.id || idx} className="p-3 rounded-lg border border-white/10 bg-white/5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2 py-1 rounded-full border border-white/10 bg-white/5 text-slate-300">
                      {idx + 1}
                    </span>
                    <span className="text-white font-medium capitalize">{block.type.replaceAll('_', ' ')}</span>
                    {block.config?.title && (
                      <span className="text-sm text-slate-400">- {block.config.title}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400 text-sm">No layout generated.</p>
          )}
          <div className="flex gap-3 justify-end pt-4 border-t border-white/10">
            <Button variant="secondary" onClick={() => setShowAiLayoutModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleAiAcceptLayout} disabled={!aiGeneratedLayout || aiGeneratedLayout.length === 0}>
              Accept Layout
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
