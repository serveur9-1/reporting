import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import {
  FileText, Download, Send, RefreshCw, AlertCircle, CheckCircle, Eye,
  Archive, ArchiveRestore, Trash2, Search, ChevronLeft, ChevronRight, X, Calendar
} from 'lucide-react';

// ── types ──────────────────────────────────────────────────────────────────────

interface Report {
  id: string;
  templateName: string;
  generatedData?: Record<string, any>;
  format?: string;
  status?: string;
  generatedBy?: { id: string; email: string; firstName?: string; lastName?: string };
  generatedAt?: string;
  dateRangeStart?: string;
  dateRangeEnd?: string;
  archived?: boolean;
  archivedAt?: string;
}

// ── component ──────────────────────────────────────────────────────────────────

export function Reports() {

  // ── generation state ────────────────────────────────────────────────────────
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [selectedTemplatesForBatch, setSelectedTemplatesForBatch] = useState<string[]>([]);
  const [calculations, setCalculations] = useState<any[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [generatedReport, setGeneratedReport] = useState<Report | null>(null);
  const [batchGeneratedReports, setBatchGeneratedReports] = useState<Report[]>([]);
  const [generating, setGenerating] = useState(false);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; currentTemplate: string } | null>(null);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [templateDetails, setTemplateDetails] = useState<any>(null);
  const [showBatchMode, setShowBatchMode] = useState(false);

  // ── inline preview of just-generated report ─────────────────────────────────
  const [generatedPreviewHtml, setGeneratedPreviewHtml] = useState<string | null>(null);
  const [loadingGeneratedPreview, setLoadingGeneratedPreview] = useState(false);

  // ── tabs ────────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'generate' | 'reports'>('generate');

  // ── reports list state ──────────────────────────────────────────────────────
  const [reports, setReports] = useState<Report[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportsPage, setReportsPage] = useState(0);
  const [reportsTotalPages, setReportsTotalPages] = useState(0);
  const [reportsSearch, setReportsSearch] = useState('');
  const [reportsArchived, setReportsArchived] = useState(false);
  const [loadingReports, setLoadingReports] = useState(false);

  // ── preview modal ───────────────────────────────────────────────────────────
  const [previewModal, setPreviewModal] = useState<{ open: boolean; html: string; title: string }>({
    open: false, html: '', title: ''
  });
  const [loadingPreview, setLoadingPreview] = useState(false);

  // ── regenerate modal ────────────────────────────────────────────────────────
  const [regenerateModal, setRegenerateModal] = useState<{ open: boolean; report: Report | null }>({
    open: false, report: null
  });
  const [regenStartDate, setRegenStartDate] = useState('');
  const [regenEndDate, setRegenEndDate] = useState('');
  const [regenerating, setRegenerating] = useState(false);

  // ── delete confirm ──────────────────────────────────────────────────────────
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; report: Report | null }>({
    open: false, report: null
  });
  const [deleting, setDeleting] = useState(false);

  // ── submit to validation ─────────────────────────────────────────────────────
  const [submitValidationModal, setSubmitValidationModal] = useState<{ open: boolean; report: Report | null }>({
    open: false, report: null
  });
  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [submittingValidation, setSubmittingValidation] = useState(false);

  // ── initial load ────────────────────────────────────────────────────────────

  useEffect(() => {
    loadTemplates();
    loadCalculations();
    loadWorkflows();
  }, []);

  useEffect(() => {
    if (selectedTemplate) loadTemplateDetails(selectedTemplate);
  }, [selectedTemplate, calculations]);

  useEffect(() => {
    if (activeTab === 'reports') fetchReports();
  }, [activeTab, reportsPage, reportsArchived]);

  // debounce search
  useEffect(() => {
    if (activeTab !== 'reports') return;
    const t = setTimeout(() => {
      setReportsPage(0);
      fetchReports(0);
    }, 400);
    return () => clearTimeout(t);
  }, [reportsSearch]);

  // ── data loading ─────────────────────────────────────────────────────────────

  const loadTemplates = async () => {
    try {
      const result = await apiCall('/config/templates');
      setTemplates(result.templates || []);
    } catch (e: any) {
      console.error('Load templates:', e);
    }
  };

  const loadCalculations = async () => {
    try {
      const result = await apiCall('/config/calculations');
      setCalculations(result.calculations || []);
    } catch (e: any) {
      console.error('Load calculations:', e);
    }
  };

  const loadWorkflows = async () => {
    try {
      const result = await apiCall('/config/workflows');
      setWorkflows(result.workflows || []);
    } catch (e: any) {
      console.error('Load workflows:', e);
    }
  };

  const loadTemplateDetails = (templateName: string) => {
    const template = templates.find(t => t.name === templateName);
    if (!template) return;
    const templateCalcs = calculations.filter(c => c.linkedTemplate === templateName);
    const allPlaceholders = [
      ...(template.placeholders || []),
      ...(template.tables || []).map((t: any) => t.name),
    ];
    const fedPlaceholders = templateCalcs.map((c: any) => c.linkedPlaceholder);
    const unfedPlaceholders = allPlaceholders.filter((p: string) => !fedPlaceholders.includes(p));
    setTemplateDetails({
      template,
      calculations: templateCalcs,
      allPlaceholders,
      fedPlaceholders,
      unfedPlaceholders,
      completionRate: allPlaceholders.length > 0
        ? Math.round((fedPlaceholders.length / allPlaceholders.length) * 100)
        : 0,
    });
  };

  const fetchReports = async (overridePage?: number) => {
    setLoadingReports(true);
    try {
      const p = overridePage !== undefined ? overridePage : reportsPage;
      const params = new URLSearchParams({
        page: String(p),
        limit: '15',
        archived: String(reportsArchived),
        ...(reportsSearch.trim() ? { search: reportsSearch.trim() } : {}),
      });
      const result = await apiCall(`/reports?${params.toString()}`);
      setReports(result.reports || []);
      setReportsTotal(result.total || 0);
      setReportsTotalPages(result.totalPages || 0);
      setIsAdmin(result.isAdmin || false);
    } catch (e: any) {
      console.error('Load reports:', e);
    } finally {
      setLoadingReports(false);
    }
  };

  // ── generation actions ───────────────────────────────────────────────────────

  const generateReport = async () => {
    if (!selectedTemplate) { toast.error('Veuillez sélectionner un modèle de rapport'); return; }
    if (!startDate || !endDate) { toast.error('Veuillez renseigner la période'); return; }
    if (templateDetails && templateDetails.unfedPlaceholders.length > 0) {
      toast.error(`Le modèle n'est pas complètement configuré. ${templateDetails.unfedPlaceholders.length} placeholder(s) non alimenté(s).`);
      return;
    }
    setGenerating(true);
    setGeneratedPreviewHtml(null);
    try {
      const result = await apiCall('/reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          templateName: selectedTemplate,
          dateRange: { startDate, endDate },
          calculations: templateDetails?.calculations,
        }),
      });
      setGeneratedReport({ ...result.report, _startDate: startDate, _endDate: endDate } as any);
      toast.success('Rapport généré avec succès');
      loadInlinePreview(result.report.id);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setGenerating(false);
    }
  };

  const loadInlinePreview = async (reportId: string) => {
    setLoadingGeneratedPreview(true);
    try {
      const result = await apiCall(`/reports/${reportId}/preview`);
      setGeneratedPreviewHtml(result.html || null);
    } catch (_) {
      // non-critical
    } finally {
      setLoadingGeneratedPreview(false);
    }
  };

  const downloadReport = async (reportId: string, format: 'docx' | 'pdf', templateName?: string) => {
    try {
      const result = await apiCall(`/reports/${reportId}/download?format=${format}`);
      const byteCharacters = atob(result.fileData);
      const byteArray = new Uint8Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) byteArray[i] = byteCharacters.charCodeAt(i);
      const blob = new Blob([byteArray], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName || `rapport_${templateName || reportId}.${format}`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Téléchargé en ${format.toUpperCase()}`);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const submitToValidation = async () => {
    if (!generatedReport) return;
    if (workflows.length === 0) { toast.error('Aucun circuit de validation configuré'); return; }
    try {
      await apiCall('/validations', {
        method: 'POST',
        body: JSON.stringify({ reportId: generatedReport.id, workflowId: workflows[0].id }),
      });
      toast.success('Rapport soumis à validation');
      setGeneratedReport(null);
      setGeneratedPreviewHtml(null);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const generateBatchReports = async () => {
    if (selectedTemplatesForBatch.length === 0) { toast.error('Veuillez sélectionner au moins un modèle'); return; }
    if (!startDate || !endDate) { toast.error('Veuillez renseigner la période'); return; }
    setBatchGenerating(true);
    setBatchProgress({ current: 0, total: selectedTemplatesForBatch.length, currentTemplate: '' });
    const batchResults: Report[] = [];
    for (let i = 0; i < selectedTemplatesForBatch.length; i++) {
      const templateName = selectedTemplatesForBatch[i];
      const template = templates.find(t => t.name === templateName);
      if (!template) continue;
      const templateCalcs = calculations.filter(c => c.linkedTemplate === templateName);
      const allPlaceholders = [
        ...(template.placeholders || []),
        ...(template.tables || []).map((t: any) => t.name),
      ];
      const fedPlaceholders = templateCalcs.map((c: any) => c.linkedPlaceholder);
      const unfedPlaceholders = allPlaceholders.filter((p: string) => !fedPlaceholders.includes(p));
      if (unfedPlaceholders.length > 0) {
        toast.error(`Le modèle ${templateName} n'est pas complètement configuré.`);
        setBatchGenerating(false);
        return;
      }
      setBatchProgress({ current: i + 1, total: selectedTemplatesForBatch.length, currentTemplate: templateName });
      try {
        const result = await apiCall('/reports/generate', {
          method: 'POST',
          body: JSON.stringify({ templateName, dateRange: { startDate, endDate }, calculations: templateCalcs }),
        });
        batchResults.push({ ...result.report });
      } catch (error: any) {
        toast.error(`Erreur pour ${templateName}: ${error.message}`);
      }
    }
    setBatchGeneratedReports(batchResults);
    toast.success('Rapports générés avec succès');
    setBatchGenerating(false);
  };

  const submitBatchToValidation = async () => {
    if (batchGeneratedReports.length === 0) return;
    if (workflows.length === 0) { toast.error('Aucun circuit de validation configuré'); return; }
    try {
      for (const report of batchGeneratedReports) {
        await apiCall('/validations', {
          method: 'POST',
          body: JSON.stringify({ reportId: report.id, workflowId: workflows[0].id }),
        });
      }
      toast.success('Rapports soumis à validation');
      setBatchGeneratedReports([]);
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // ── reports list actions ─────────────────────────────────────────────────────

  const openPreviewModal = async (report: Report) => {
    setLoadingPreview(true);
    setPreviewModal({ open: true, html: '', title: report.templateName });
    try {
      const result = await apiCall(`/reports/${report.id}/preview`);
      setPreviewModal({ open: true, html: result.html || '', title: report.templateName });
    } catch (error: any) {
      toast.error('Erreur de prévisualisation');
      setPreviewModal({ open: false, html: '', title: '' });
    } finally {
      setLoadingPreview(false);
    }
  };

  const openRegenerateModal = (report: Report) => {
    setRegenStartDate(report.dateRangeStart || '');
    setRegenEndDate(report.dateRangeEnd || '');
    setRegenerateModal({ open: true, report });
  };

  const handleRegenerate = async () => {
    if (!regenerateModal.report) return;
    setRegenerating(true);
    try {
      await apiCall(`/reports/${regenerateModal.report.id}/regenerate`, {
        method: 'POST',
        body: JSON.stringify({ dateRange: { startDate: regenStartDate, endDate: regenEndDate } }),
      });
      toast.success('Rapport régénéré avec succès');
      setRegenerateModal({ open: false, report: null });
      fetchReports();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setRegenerating(false);
    }
  };

  const handleArchiveToggle = async (report: Report) => {
    try {
      const result = await apiCall(`/reports/${report.id}/archive`, { method: 'POST' });
      toast.success(result.message || (report.archived ? 'Rapport restauré' : 'Rapport archivé'));
      fetchReports();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm.report) return;
    setDeleting(true);
    try {
      await apiCall(`/reports/${deleteConfirm.report.id}`, { method: 'DELETE' });
      toast.success('Rapport supprimé');
      setDeleteConfirm({ open: false, report: null });
      fetchReports();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmitToValidationFromHistory = async () => {
    if (!submitValidationModal.report || !selectedWorkflowId) return;
    setSubmittingValidation(true);
    try {
      await apiCall('/validations', {
        method: 'POST',
        body: JSON.stringify({ reportId: submitValidationModal.report.id, workflowId: selectedWorkflowId }),
      });
      toast.success('Rapport soumis à validation');
      setSubmitValidationModal({ open: false, report: null });
      setSelectedWorkflowId('');
      fetchReports();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSubmittingValidation(false);
    }
  };

  // ── helpers ──────────────────────────────────────────────────────────────────

  const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('fr-FR') : '—';
  const fmtDateTime = (d?: string) => d ? new Date(d).toLocaleString('fr-FR') : '—';

  const statusBadge = (report: Report) => {
    if (report.archived) return <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Archivé</span>;
    const s = report.status;
    if (s === 'approved') return <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">Approuvé</span>;
    if (s === 'rejected') return <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700">Rejeté</span>;
    if (s === 'in_validation') return <span className="text-xs px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">En validation</span>;
    return <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">Généré</span>;
  };

  // ── render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl">

      {/* ── header ── */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold">Rapports</h1>
        <p className="text-muted-foreground mt-1">Générez et consultez vos rapports</p>
      </div>

      {/* ── tab bar ── */}
      <div className="flex gap-1 mb-6 border-b border-border">
        <button
          onClick={() => setActiveTab('generate')}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === 'generate'
              ? 'bg-background border border-b-background border-border -mb-px text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <FileText className="w-4 h-4 inline mr-2" />
          Générer un rapport
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === 'reports'
              ? 'bg-background border border-b-background border-border -mb-px text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Eye className="w-4 h-4 inline mr-2" />
          {isAdmin ? 'Tous les rapports' : 'Mes rapports'}
          {reportsTotal > 0 && (
            <span className="ml-2 text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">
              {reportsTotal}
            </span>
          )}
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
           TAB: GÉNÉRER
         ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'generate' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">

            {/* batch toggle */}
            <div className="flex justify-end">
              <Button
                variant={showBatchMode ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setShowBatchMode(!showBatchMode);
                  setSelectedTemplate('');
                  setGeneratedReport(null);
                  setGeneratedPreviewHtml(null);
                  setSelectedTemplatesForBatch([]);
                  setBatchGeneratedReports([]);
                }}
              >
                <FileText className="w-4 h-4 mr-2" />
                {showBatchMode ? 'Mode simple' : 'Génération en masse'}
              </Button>
            </div>

            {!showBatchMode ? (
              <>
                {/* ── single report generation ── */}
                <Card>
                  <CardHeader>
                    <CardTitle>Nouveau rapport</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Select
                      label="Modèle de rapport"
                      options={[
                        { value: '', label: 'Sélectionnez un modèle' },
                        ...templates.map(t => ({ value: t.name, label: t.name })),
                      ]}
                      value={selectedTemplate}
                      onChange={(e) => setSelectedTemplate(e.target.value)}
                    />

                    {templateDetails && (
                      <div className={`p-4 rounded-md border ${
                        templateDetails.completionRate === 100
                          ? 'bg-green-50 border-green-200'
                          : 'bg-orange-50 border-orange-200'
                      }`}>
                        <div className="flex items-start gap-3">
                          {templateDetails.completionRate === 100
                            ? <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
                            : <AlertCircle className="w-5 h-5 text-orange-600 mt-0.5" />
                          }
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-2">
                              <p className={`font-medium text-sm ${templateDetails.completionRate === 100 ? 'text-green-900' : 'text-orange-900'}`}>
                                {templateDetails.completionRate === 100 ? 'Modèle prêt pour génération' : 'Configuration incomplète'}
                              </p>
                              <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                                templateDetails.completionRate === 100 ? 'bg-green-200 text-green-800' : 'bg-orange-200 text-orange-800'
                              }`}>
                                {templateDetails.completionRate}%
                              </span>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                              <div
                                className={`h-2 rounded-full transition-all ${templateDetails.completionRate === 100 ? 'bg-green-500' : 'bg-orange-500'}`}
                                style={{ width: `${templateDetails.completionRate}%` }}
                              />
                            </div>
                            <p className={`text-xs ${templateDetails.completionRate === 100 ? 'text-green-700' : 'text-orange-700'}`}>
                              {templateDetails.fedPlaceholders.length}/{templateDetails.allPlaceholders.length} placeholders alimentés
                              {' • '}
                              {templateDetails.calculations.length} calcul(s) configuré(s)
                            </p>
                            {templateDetails.unfedPlaceholders.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-orange-200">
                                <p className="text-xs font-medium text-orange-800 mb-1">Placeholders non alimentés :</p>
                                <div className="flex flex-wrap gap-1">
                                  {templateDetails.unfedPlaceholders.map((ph: string) => (
                                    <span key={ph} className="text-xs px-2 py-0.5 bg-orange-100 text-orange-700 rounded">
                                      {`{{${ph}}}`}
                                    </span>
                                  ))}
                                </div>
                                <p className="text-xs text-orange-600 mt-2">
                                  Configurez les calculs manquants dans Paramétrage → Calculs
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                      <Input label="Date de début" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                      <Input label="Date de fin" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                    </div>

                    <Button
                      onClick={generateReport}
                      disabled={generating || !selectedTemplate || !templateDetails || templateDetails.completionRate !== 100}
                      className="w-full"
                    >
                      {generating ? (
                        <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Génération en cours...</>
                      ) : (
                        <><FileText className="w-4 h-4 mr-2" />Générer le rapport</>
                      )}
                    </Button>
                  </CardContent>
                </Card>

                {/* ── just-generated report panel ── */}
                {generatedReport && (
                  <Card className="border-green-200 bg-green-50">
                    <CardHeader>
                      <CardTitle className="text-green-900 flex items-center justify-between">
                        <span>Rapport généré</span>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => downloadReport(generatedReport.id, 'docx', generatedReport.templateName)}>
                            <Download className="w-4 h-4 mr-1" />DOCX
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => downloadReport(generatedReport.id, 'pdf', generatedReport.templateName)}>
                            <Download className="w-4 h-4 mr-1" />PDF
                          </Button>
                          <Button size="sm" onClick={submitToValidation}>
                            <Send className="w-4 h-4 mr-1" />Valider
                          </Button>
                        </div>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex gap-6 text-sm">
                        <p><span className="font-medium">Modèle :</span> {generatedReport.templateName}</p>
                        {(generatedReport as any)._startDate && (
                          <p><span className="font-medium">Période :</span> {(generatedReport as any)._startDate} → {(generatedReport as any)._endDate}</p>
                        )}
                        <p><span className="font-medium">Généré le :</span> {fmtDateTime(generatedReport.generatedAt)}</p>
                      </div>

                      {/* inline preview */}
                      <div className="rounded-md border border-green-200 overflow-hidden bg-white">
                        <div className="px-3 py-2 bg-green-100 border-b border-green-200 flex items-center gap-2">
                          <Eye className="w-4 h-4 text-green-700" />
                          <span className="text-sm font-medium text-green-800">Prévisualisation</span>
                          {loadingGeneratedPreview && <RefreshCw className="w-3 h-3 text-green-600 animate-spin ml-1" />}
                        </div>
                        {loadingGeneratedPreview ? (
                          <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
                            Chargement de la prévisualisation...
                          </div>
                        ) : generatedPreviewHtml ? (
                          <iframe
                            srcDoc={generatedPreviewHtml}
                            className="w-full"
                            style={{ height: '480px', border: 'none' }}
                            title="Prévisualisation rapport"
                          />
                        ) : (
                          <div className="flex items-center justify-center h-24 text-muted-foreground text-sm">
                            Prévisualisation non disponible
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            ) : (
              <>
                {/* ── batch report generation ── */}
                <Card>
                  <CardHeader><CardTitle>Génération en masse</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-3">
                        Sélectionnez les modèles ({selectedTemplatesForBatch.length} sélectionné{selectedTemplatesForBatch.length > 1 ? 's' : ''})
                      </label>
                      <div className="space-y-2 max-h-96 overflow-auto border border-border rounded-md p-3">
                        {templates.map(template => {
                          const templateCalcs = calculations.filter(c => c.linkedTemplate === template.name);
                          const allPh = [...(template.placeholders || []), ...(template.tables || []).map((t: any) => t.name)];
                          const fedPh = templateCalcs.map((c: any) => c.linkedPlaceholder);
                          const rate = allPh.length > 0 ? Math.round((fedPh.length / allPh.length) * 100) : 0;
                          const isComplete = rate === 100;
                          return (
                            <label key={template.name} className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                              selectedTemplatesForBatch.includes(template.name)
                                ? 'border-primary bg-primary/5'
                                : isComplete ? 'border-border hover:border-primary/50' : 'border-orange-200 bg-orange-50/50 opacity-60 cursor-not-allowed'
                            }`}>
                              <input
                                type="checkbox"
                                checked={selectedTemplatesForBatch.includes(template.name)}
                                disabled={!isComplete}
                                onChange={e => {
                                  if (e.target.checked) setSelectedTemplatesForBatch([...selectedTemplatesForBatch, template.name]);
                                  else setSelectedTemplatesForBatch(selectedTemplatesForBatch.filter(n => n !== template.name));
                                }}
                                className="w-5 h-5 mt-0.5"
                              />
                              <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                  <p className="font-medium text-sm">{template.name}</p>
                                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                    rate === 100 ? 'bg-green-100 text-green-700' : rate >= 50 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
                                  }`}>{rate}%</span>
                                </div>
                                <p className="text-xs text-muted-foreground">{allPh.length} placeholder(s) • {templateCalcs.length} calcul(s)</p>
                                {!isComplete && <p className="text-xs text-orange-600 mt-1">Configuration incomplète</p>}
                              </div>
                            </label>
                          );
                        })}
                        {templates.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">Aucun modèle configuré</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <Input label="Date de début" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                      <Input label="Date de fin" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                    </div>

                    {selectedTemplatesForBatch.length > 0 && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
                        <p className="text-sm text-blue-900 font-medium">
                          {selectedTemplatesForBatch.length} rapport{selectedTemplatesForBatch.length > 1 ? 's' : ''} sera{selectedTemplatesForBatch.length > 1 ? 'ont' : ''} généré{selectedTemplatesForBatch.length > 1 ? 's' : ''}
                        </p>
                        <p className="text-xs text-blue-700 mt-1">Les rapports seront générés successivement avec la même période</p>
                      </div>
                    )}

                    <Button
                      onClick={generateBatchReports}
                      disabled={batchGenerating || selectedTemplatesForBatch.length === 0 || !startDate || !endDate}
                      className="w-full"
                    >
                      {batchGenerating ? (
                        <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Génération ({batchProgress?.current}/{batchProgress?.total})...</>
                      ) : (
                        <><FileText className="w-4 h-4 mr-2" />Générer {selectedTemplatesForBatch.length} rapport{selectedTemplatesForBatch.length > 1 ? 's' : ''}</>
                      )}
                    </Button>
                  </CardContent>
                </Card>

                {batchGeneratedReports.length > 0 && (
                  <Card className="border-green-200 bg-green-50">
                    <CardHeader>
                      <CardTitle className="text-green-900">
                        {batchGeneratedReports.length} Rapport{batchGeneratedReports.length > 1 ? 's' : ''} généré{batchGeneratedReports.length > 1 ? 's' : ''}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="bg-white rounded-md p-4 space-y-2 max-h-64 overflow-auto">
                        {batchGeneratedReports.map((r, i) => (
                          <div key={r.id} className="flex justify-between text-sm py-2 border-b last:border-0">
                            <span className="font-medium">{i + 1}. {r.templateName}</span>
                            <span className="text-muted-foreground">{fmtDateTime(r.generatedAt)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => toast.info('Téléchargement ZIP en développement')}>
                          <Download className="w-4 h-4 mr-1" />Télécharger tout (ZIP)
                        </Button>
                        <Button size="sm" onClick={submitBatchToValidation} className="ml-auto">
                          <Send className="w-4 h-4 mr-1" />Soumettre tout à validation
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>

          {/* ── side panel: available templates ── */}
          <div>
            <Card>
              <CardHeader><CardTitle>Modèles disponibles</CardTitle></CardHeader>
              <CardContent>
                {templates.length > 0 ? (
                  <div className="space-y-2">
                    {templates.map(template => {
                      const templateCalcs = calculations.filter(c => c.linkedTemplate === template.name);
                      const allPh = [...(template.placeholders || []), ...(template.tables || []).map((t: any) => t.name)];
                      const fedPh = templateCalcs.map((c: any) => c.linkedPlaceholder);
                      const rate = allPh.length > 0 ? Math.round((fedPh.length / allPh.length) * 100) : 0;
                      return (
                        <button
                          key={template.name}
                          onClick={() => { setShowBatchMode(false); setSelectedTemplate(template.name); }}
                          className={`w-full text-left p-3 rounded-md border transition-colors ${
                            selectedTemplate === template.name ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <p className="font-medium text-sm">{template.name}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              rate === 100 ? 'bg-green-100 text-green-700' : rate >= 50 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
                            }`}>{rate}%</span>
                          </div>
                          <p className="text-xs text-muted-foreground">{allPh.length} placeholder(s) • {templateCalcs.length} calcul(s)</p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Aucun modèle configuré.<br />Créez un modèle dans Paramétrage.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
           TAB: MES RAPPORTS / TOUS LES RAPPORTS
         ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'reports' && (
        <div className="space-y-4">

          {/* ── filter bar ── */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Rechercher par modèle..."
                value={reportsSearch}
                onChange={e => setReportsSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="flex rounded-md border border-border overflow-hidden text-sm">
              <button
                onClick={() => { setReportsArchived(false); setReportsPage(0); }}
                className={`px-4 py-2 transition-colors ${!reportsArchived ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}
              >
                Actifs
              </button>
              <button
                onClick={() => { setReportsArchived(true); setReportsPage(0); }}
                className={`px-4 py-2 transition-colors ${reportsArchived ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}
              >
                Archivés
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={() => fetchReports()}>
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>

          {/* ── reports table ── */}
          <Card>
            <CardContent className="p-0">
              {loadingReports ? (
                <div className="flex items-center justify-center py-16 text-muted-foreground">
                  <RefreshCw className="w-5 h-5 animate-spin mr-2" />Chargement...
                </div>
              ) : reports.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                  <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Aucun rapport{reportsArchived ? ' archivé' : ''} trouvé</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="text-left px-4 py-3 font-medium text-muted-foreground">Modèle</th>
                        <th className="text-left px-4 py-3 font-medium text-muted-foreground">Période</th>
                        <th className="text-left px-4 py-3 font-medium text-muted-foreground">Généré le</th>
                        {isAdmin && <th className="text-left px-4 py-3 font-medium text-muted-foreground">Généré par</th>}
                        <th className="text-left px-4 py-3 font-medium text-muted-foreground">Statut</th>
                        <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.map((report, idx) => (
                        <tr key={report.id} className={`border-b border-border last:border-0 ${idx % 2 === 0 ? '' : 'bg-muted/20'} hover:bg-muted/40 transition-colors`}>
                          <td className="px-4 py-3 font-medium">{report.templateName}</td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {report.dateRangeStart
                              ? `${fmtDate(report.dateRangeStart)} → ${fmtDate(report.dateRangeEnd)}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">{fmtDateTime(report.generatedAt)}</td>
                          {isAdmin && (
                            <td className="px-4 py-3 text-muted-foreground text-xs">
                              {report.generatedBy?.email || '—'}
                            </td>
                          )}
                          <td className="px-4 py-3">{statusBadge(report)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1 justify-end">
                              {/* preview */}
                              <button
                                onClick={() => openPreviewModal(report)}
                                title="Prévisualiser"
                                className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {/* download DOCX */}
                              <button
                                onClick={() => downloadReport(report.id, 'docx', report.templateName)}
                                title="Télécharger DOCX"
                                className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                              {/* download PDF */}
                              <button
                                onClick={() => downloadReport(report.id, 'pdf', report.templateName)}
                                title="Télécharger PDF"
                                className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-blue-600"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              {/* submit to validation */}
                              {report.status !== 'in_validation' && report.status !== 'approved' && !report.archived && (
                                <button
                                  onClick={() => { setSubmitValidationModal({ open: true, report }); setSelectedWorkflowId(workflows[0]?.id || ''); }}
                                  title="Soumettre à validation"
                                  className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-primary"
                                >
                                  <Send className="w-4 h-4" />
                                </button>
                              )}
                              {/* regenerate */}
                              <button
                                onClick={() => openRegenerateModal(report)}
                                title="Régénérer"
                                className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-green-600"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                              {/* archive / restore */}
                              <button
                                onClick={() => handleArchiveToggle(report)}
                                title={report.archived ? 'Restaurer' : 'Archiver'}
                                className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-orange-600"
                              >
                                {report.archived
                                  ? <ArchiveRestore className="w-4 h-4" />
                                  : <Archive className="w-4 h-4" />
                                }
                              </button>
                              {/* delete */}
                              <button
                                onClick={() => setDeleteConfirm({ open: true, report })}
                                title="Supprimer"
                                className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-red-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── pagination ── */}
          {reportsTotalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{reportsTotal} rapport{reportsTotal > 1 ? 's' : ''} au total</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setReportsPage(p => Math.max(0, p - 1))}
                  disabled={reportsPage === 0}
                  className="p-1.5 rounded border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span>Page {reportsPage + 1} / {reportsTotalPages}</span>
                <button
                  onClick={() => setReportsPage(p => Math.min(reportsTotalPages - 1, p + 1))}
                  disabled={reportsPage >= reportsTotalPages - 1}
                  className="p-1.5 rounded border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
           MODAL: PREVIEW
         ══════════════════════════════════════════════════════════════════════ */}
      {previewModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-background rounded-xl shadow-2xl w-full max-w-5xl flex flex-col" style={{ height: '90vh' }}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Eye className="w-5 h-5 text-primary" />
                <h2 className="font-semibold">{previewModal.title}</h2>
                {loadingPreview && <RefreshCw className="w-4 h-4 animate-spin text-muted-foreground" />}
              </div>
              <button
                onClick={() => setPreviewModal({ open: false, html: '', title: '' })}
                className="p-1.5 rounded hover:bg-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              {loadingPreview ? (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <RefreshCw className="w-5 h-5 animate-spin mr-2" />Chargement...
                </div>
              ) : previewModal.html ? (
                <iframe
                  srcDoc={previewModal.html}
                  className="w-full h-full"
                  style={{ border: 'none' }}
                  title="Prévisualisation"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Prévisualisation non disponible
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
           MODAL: REGENERATE
         ══════════════════════════════════════════════════════════════════════ */}
      {regenerateModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-background rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-primary" />
                <h2 className="font-semibold">Régénérer le rapport</h2>
              </div>
              <button
                onClick={() => setRegenerateModal({ open: false, report: null })}
                className="p-1.5 rounded hover:bg-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-4">
              <p className="text-sm text-muted-foreground">
                Modèle : <span className="font-medium text-foreground">{regenerateModal.report?.templateName}</span>
              </p>
              <p className="text-sm text-muted-foreground">Modifiez la période si nécessaire :</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Date de début</label>
                  <input
                    type="date"
                    value={regenStartDate}
                    onChange={e => setRegenStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Date de fin</label>
                  <input
                    type="date"
                    value={regenEndDate}
                    onChange={e => setRegenEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
              <Button variant="outline" onClick={() => setRegenerateModal({ open: false, report: null })}>
                Annuler
              </Button>
              <Button onClick={handleRegenerate} disabled={regenerating || !regenStartDate || !regenEndDate}>
                {regenerating ? <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Régénération...</> : <><RefreshCw className="w-4 h-4 mr-2" />Régénérer</>}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
           MODAL: SOUMETTRE À VALIDATION
         ══════════════════════════════════════════════════════════════════════ */}
      {submitValidationModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-background rounded-xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" />
                <h2 className="font-semibold">Soumettre à validation</h2>
              </div>
              <button
                onClick={() => setSubmitValidationModal({ open: false, report: null })}
                className="p-1.5 rounded hover:bg-muted transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-4">
              <p className="text-sm text-muted-foreground">
                Rapport : <span className="font-medium text-foreground">{submitValidationModal.report?.templateName}</span>
              </p>
              {workflows.length === 0 ? (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-md text-sm text-orange-800">
                  Aucun circuit de validation configuré. Créez-en un dans Paramétrage → Circuits de validation.
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium mb-2">Circuit de validation</label>
                  <div className="space-y-2">
                    {workflows.map((wf: any) => (
                      <label
                        key={wf.id}
                        className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
                          selectedWorkflowId === wf.id
                            ? 'border-primary bg-primary/5'
                            : 'border-border hover:border-primary/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="workflow"
                          value={wf.id}
                          checked={selectedWorkflowId === wf.id}
                          onChange={() => setSelectedWorkflowId(wf.id)}
                          className="mt-0.5"
                        />
                        <div>
                          <p className="font-medium text-sm">{wf.name}</p>
                          {wf.description && <p className="text-xs text-muted-foreground mt-0.5">{wf.description}</p>}
                          {wf.steps && (
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {wf.steps.length} étape{wf.steps.length > 1 ? 's' : ''}
                            </p>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
              <Button variant="outline" onClick={() => setSubmitValidationModal({ open: false, report: null })}>
                Annuler
              </Button>
              <Button
                onClick={handleSubmitToValidationFromHistory}
                disabled={submittingValidation || !selectedWorkflowId || workflows.length === 0}
              >
                {submittingValidation
                  ? <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Envoi...</>
                  : <><Send className="w-4 h-4 mr-2" />Soumettre</>
                }
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
           MODAL: DELETE CONFIRM
         ══════════════════════════════════════════════════════════════════════ */}
      {deleteConfirm.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-background rounded-xl shadow-2xl w-full max-w-sm">
            <div className="px-5 py-4 border-b border-border">
              <h2 className="font-semibold flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                Confirmer la suppression
              </h2>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-muted-foreground">
                Êtes-vous sûr de vouloir supprimer le rapport <span className="font-medium text-foreground">{deleteConfirm.report?.templateName}</span> ?
                Cette action est irréversible.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
              <Button variant="outline" onClick={() => setDeleteConfirm({ open: false, report: null })}>
                Annuler
              </Button>
              <Button
                onClick={handleDelete}
                disabled={deleting}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {deleting ? <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Suppression...</> : <><Trash2 className="w-4 h-4 mr-2" />Supprimer</>}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
