import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  FileText, CheckCircle, XCircle, Clock, AlertTriangle,
  Download, Eye, User, MessageSquare, PenTool, Search, Timer
} from 'lucide-react';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import * as Dialog from '@radix-ui/react-dialog';

// ─── helpers ────────────────────────────────────────────────────────────────

type TabId = 'all' | 'pending' | 'approved' | 'rejected' | 'modification_requested';

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'pending':
      return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700"><Clock className="w-3 h-3" />En attente</span>;
    case 'in_progress':
      return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700"><Clock className="w-3 h-3" />En cours</span>;
    case 'approved':
      return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700"><CheckCircle className="w-3 h-3" />Approuvé</span>;
    case 'rejected':
      return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700"><XCircle className="w-3 h-3" />Rejeté</span>;
    case 'modification_requested':
      return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-700"><AlertTriangle className="w-3 h-3" />Modifications demandées</span>;
    default:
      return <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">Brouillon</span>;
  }
}

function ActionBadge({ action }: { action: string }) {
  switch (action) {
    case 'approved':
      return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-green-100 text-green-700"><CheckCircle className="w-3 h-3" />Approuvé</span>;
    case 'rejected':
      return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-red-100 text-red-700"><XCircle className="w-3 h-3" />Rejeté</span>;
    case 'modification_requested':
      return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-orange-100 text-orange-700"><AlertTriangle className="w-3 h-3" />Modifications</span>;
    default:
      return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-600">{action}</span>;
  }
}

function downloadBlob(base64: string, fileName: string, mimeType: string) {
  const bytes = atob(base64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  const blob = new Blob([arr], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}

/** Formate une durée en minutes en texte lisible */
function formatDuration(minutes: number): string {
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h < 24) return m > 0 ? `${h}h ${m}min` : `${h}h`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return rh > 0 ? `${d}j ${rh}h` : `${d}j`;
}

/** Retourne les durées entre chaque étape d'un rapport */
function computeStepDurations(report: any): { label: string; minutes: number }[] {
  const durations: { label: string; minutes: number }[] = [];
  const actions: any[] = report.actions || [];
  if (actions.length === 0) return durations;

  // Soumission → 1ère action
  if (report.submittedAt) {
    const sub = new Date(report.submittedAt).getTime();
    const first = new Date(actions[0].actionDate).getTime();
    const mins = (first - sub) / 60000;
    if (mins > 0) durations.push({ label: 'Soumission → Étape 1', minutes: mins });
  }

  // Action N → Action N+1
  for (let i = 0; i < actions.length - 1; i++) {
    const t1 = new Date(actions[i].actionDate).getTime();
    const t2 = new Date(actions[i + 1].actionDate).getTime();
    const mins = (t2 - t1) / 60000;
    if (mins > 0) durations.push({ label: `Étape ${actions[i].stepNumber} → Étape ${actions[i + 1].stepNumber}`, minutes: mins });
  }

  // Dernière action → completedAt
  if (report.completedAt && actions.length > 0) {
    const last = new Date(actions[actions.length - 1].actionDate).getTime();
    const comp = new Date(report.completedAt).getTime();
    const mins = (comp - last) / 60000;
    if (mins > 0) durations.push({ label: 'Finalisation', minutes: mins });
  }

  return durations;
}

/** Durée totale de traitement */
function totalDuration(report: any): string | null {
  if (!report.submittedAt) return null;
  const end = report.completedAt ? new Date(report.completedAt) : new Date();
  const mins = (end.getTime() - new Date(report.submittedAt).getTime()) / 60000;
  return formatDuration(mins);
}

const TABS: { id: TabId; label: string; color: string }[] = [
  { id: 'all',                   label: 'Tous',                 color: 'text-gray-700' },
  { id: 'pending',               label: 'En attente',           color: 'text-yellow-700' },
  { id: 'approved',              label: 'Approuvés',            color: 'text-green-700' },
  { id: 'rejected',              label: 'Rejetés',              color: 'text-red-700' },
  { id: 'modification_requested', label: 'Modifications',       color: 'text-orange-700' },
];

// ─── main component ──────────────────────────────────────────────────────────

export function ValidationTracking() {
  const [myReports, setMyReports] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('all');

  useEffect(() => { loadMyReports(); }, []);

  const loadMyReports = async () => {
    setLoading(true);
    try {
      const result = await apiCall('/reports/my-submissions');
      setMyReports(result.reports || []);
    } catch (error: any) {
      console.error('Load my reports error:', error.message);
      setMyReports([]);
    } finally {
      setLoading(false);
    }
  };

  // ── filtrage ──────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = myReports;
    // Filtre par onglet
    if (activeTab !== 'all') {
      list = list.filter(r => {
        if (activeTab === 'pending') return r.validationStatus === 'pending' || r.validationStatus === 'in_progress';
        return r.validationStatus === activeTab;
      });
    }
    // Recherche
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(r =>
        (r.templateName || '').toLowerCase().includes(q) ||
        (r.workflowName || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [myReports, activeTab, search]);

  // ── compteurs par onglet ──────────────────────────────────────────────────
  const counts = useMemo(() => ({
    all:                    myReports.length,
    pending:                myReports.filter(r => r.validationStatus === 'pending' || r.validationStatus === 'in_progress').length,
    approved:               myReports.filter(r => r.validationStatus === 'approved').length,
    rejected:               myReports.filter(r => r.validationStatus === 'rejected').length,
    modification_requested: myReports.filter(r => r.validationStatus === 'modification_requested').length,
  }), [myReports]);

  const handleViewDetails = (report: any) => { setSelectedReport(report); setShowDetailsDialog(true); };

  const handleDownloadSigned = async (report: any) => {
    if (!report.validationId) { toast.error('ID de validation introuvable'); return; }
    setDownloadingId(report.validationId);
    try {
      const result = await apiCall(`/validations/${report.validationId}/download`);
      downloadBlob(result.fileData, result.fileName, result.mimeType || 'application/pdf');
      toast.success('PDF signé téléchargé');
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors du téléchargement');
    } finally {
      setDownloadingId(null);
    }
  };

  const getLastComment = (report: any): { type: string; text: string } | null => {
    if (!report.actions?.length) return null;
    const last = [...report.actions].reverse().find(
      (a: any) => a.action === 'rejected' || a.action === 'modification_requested'
    );
    if (!last) return null;
    const text = last.action === 'modification_requested' ? last.modificationNotes || last.comment : last.comment;
    return text ? { type: last.action, text } : null;
  };

  const getProgressInfo = (report: any) => {
    const current = report.currentStep ?? 0;
    const total = report.totalSteps ?? 0;
    if (total === 0) return { pct: 0, label: '' };
    if (report.validationStatus === 'approved') return { pct: 100, label: `${total}/${total} étapes` };
    return { pct: Math.round((Math.max(0, current - 1) / total) * 100), label: `${Math.max(0, current - 1)}/${total} étapes` };
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold">Suivi de validation</h1>
        <p className="text-muted-foreground mt-2">Suivez l'état de validation de tous les rapports que vous avez soumis</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <CardTitle>Mes rapports soumis</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Rechercher un rapport…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="pl-8 w-56 h-8 text-sm"
                />
              </div>
              <Button variant="outline" size="sm" onClick={loadMyReports}>Actualiser</Button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mt-3 border-b overflow-x-auto">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
                <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                  activeTab === tab.id ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-500'
                }`}>
                  {counts[tab.id]}
                </span>
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="text-center py-12">
              <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
              <p className="text-sm text-muted-foreground mt-4">Chargement…</p>
            </div>
          ) : filtered.length > 0 ? (
            <div className="space-y-4">
              {filtered.map((report) => {
                const progress = getProgressInfo(report);
                const lastComment = getLastComment(report);
                const isApproved = report.validationStatus === 'approved';
                const isRejected = report.validationStatus === 'rejected';
                const isMod = report.validationStatus === 'modification_requested';
                const duration = totalDuration(report);

                return (
                  <div
                    key={report.validationId || report.id}
                    className={`border rounded-lg p-4 transition-colors ${
                      isApproved ? 'border-green-200 hover:border-green-300' :
                      isRejected ? 'border-red-200 hover:border-red-300' :
                      isMod      ? 'border-orange-200 hover:border-orange-300' :
                                   'hover:border-primary/50'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-start gap-3">
                        <FileText className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                        <div>
                          <h3 className="font-semibold">{report.templateName}</h3>
                          <p className="text-sm text-muted-foreground">
                            {report.workflowName && <span className="mr-2">{report.workflowName} ·</span>}
                            Soumis le {new Date(report.submittedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                            {report.format && <span className="ml-2 uppercase text-xs text-muted-foreground/60">[{report.format}]</span>}
                          </p>
                          <div className="flex items-center gap-3 mt-0.5">
                            {isApproved && report.completedAt && (
                              <p className="text-xs text-green-700">
                                Validé le {new Date(report.completedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                              </p>
                            )}
                            {duration && (
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                <Timer className="w-3 h-3" />
                                {isApproved ? `Traité en ${duration}` : `En cours depuis ${duration}`}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex-shrink-0 ml-4">
                        <StatusBadge status={report.validationStatus} />
                      </div>
                    </div>

                    {/* Progress bar */}
                    {(report.totalSteps ?? 0) > 0 && (
                      <div className="mb-3">
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                          <span>Progression</span>
                          <span>{progress.label}</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-all ${
                              isApproved ? 'bg-green-500' :
                              isRejected ? 'bg-red-500' :
                              isMod ? 'bg-orange-400' : 'bg-blue-500'
                            }`}
                            style={{ width: `${progress.pct}%` }}
                          />
                        </div>
                        {/* Step indicators */}
                        <div className="flex gap-1 mt-2">
                          {Array.from({ length: report.totalSteps }).map((_, idx) => {
                            const stepNum = idx + 1;
                            const stepAction = report.actions?.find((a: any) => a.stepNumber === stepNum);
                            const done    = stepAction?.action === 'approved';
                            const rej     = stepAction?.action === 'rejected';
                            const modR    = stepAction?.action === 'modification_requested';
                            const active  = !stepAction && stepNum === (report.currentStep ?? 1);
                            // Durée de cette étape
                            const stepDurations = computeStepDurations(report);
                            const stepDur = stepDurations.find(d => d.label.startsWith(`Étape ${stepNum}`));
                            return (
                              <div
                                key={idx}
                                title={stepAction
                                  ? `${stepAction.validatorName} — ${stepAction.action}${stepAction.actionDate ? ' — ' + new Date(stepAction.actionDate).toLocaleString('fr-FR') : ''}`
                                  : `Étape ${stepNum}`}
                                className={`flex-1 text-center py-1 rounded text-xs font-medium ${
                                  done   ? 'bg-green-100 text-green-700' :
                                  rej    ? 'bg-red-100 text-red-700' :
                                  modR   ? 'bg-orange-100 text-orange-700' :
                                  active ? 'bg-blue-100 text-blue-700' :
                                           'bg-gray-100 text-gray-400'
                                }`}
                              >
                                {done   && <CheckCircle className="w-3 h-3 inline mr-0.5" />}
                                {rej    && <XCircle className="w-3 h-3 inline mr-0.5" />}
                                {modR   && <AlertTriangle className="w-3 h-3 inline mr-0.5" />}
                                {active && <Clock className="w-3 h-3 inline mr-0.5" />}
                                N{stepNum}
                                {stepDur && <span className="block text-[10px] opacity-75">{formatDuration(stepDur.minutes)}</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Last comment */}
                    {lastComment && (
                      <div className={`mb-3 p-3 rounded-md border text-sm ${
                        lastComment.type === 'rejected'
                          ? 'bg-red-50 border-red-200 text-red-800'
                          : 'bg-orange-50 border-orange-200 text-orange-800'
                      }`}>
                        <p className="font-medium text-xs mb-1 flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          {lastComment.type === 'rejected' ? 'Motif du rejet :' : 'Modifications demandées :'}
                        </p>
                        <p>{lastComment.text}</p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-2 justify-end">
                      <Button size="sm" variant="outline" onClick={() => handleViewDetails(report)}>
                        <Eye className="w-4 h-4 mr-1" />Détails
                      </Button>
                      {isApproved && (
                        <Button
                          size="sm"
                          onClick={() => handleDownloadSigned(report)}
                          disabled={downloadingId === report.validationId}
                          className="bg-green-600 hover:bg-green-700 text-white"
                        >
                          {downloadingId === report.validationId
                            ? <><div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-1" />Téléchargement…</>
                            : <><Download className="w-4 h-4 mr-1" />Télécharger PDF signé</>}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>{search ? 'Aucun rapport ne correspond à votre recherche' : 'Aucun rapport dans cette catégorie'}</p>
              {search && (
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => setSearch('')}>
                  Effacer la recherche
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Details dialog ─────────────────────────────────────────────────── */}
      <Dialog.Root open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto z-50 shadow-xl">
            {selectedReport && (
              <>
                <Dialog.Title className="text-xl font-bold mb-4">
                  Détails — {selectedReport.templateName}
                </Dialog.Title>

                {/* Summary */}
                <div className="grid grid-cols-2 gap-3 text-sm mb-5 p-4 bg-gray-50 rounded-lg">
                  <div>
                    <span className="text-muted-foreground text-xs">Statut</span>
                    <div className="mt-1"><StatusBadge status={selectedReport.validationStatus} /></div>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs">Circuit</span>
                    <p className="font-medium">{selectedReport.workflowName || '—'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs">Soumis le</span>
                    <p className="font-medium">{selectedReport.submittedAt ? new Date(selectedReport.submittedAt).toLocaleString('fr-FR') : '—'}</p>
                  </div>
                  {selectedReport.completedAt && (
                    <div>
                      <span className="text-muted-foreground text-xs">Complété le</span>
                      <p className="font-medium">{new Date(selectedReport.completedAt).toLocaleString('fr-FR')}</p>
                    </div>
                  )}
                  <div>
                    <span className="text-muted-foreground text-xs">Étape courante</span>
                    <p className="font-medium">{selectedReport.currentStep ?? '—'} / {selectedReport.totalSteps ?? '—'}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs">Durée totale</span>
                    <p className="font-medium flex items-center gap-1">
                      <Timer className="w-3.5 h-3.5 text-muted-foreground" />
                      {totalDuration(selectedReport) || '—'}
                    </p>
                  </div>
                </div>

                {/* Step durations summary */}
                {(() => {
                  const durations = computeStepDurations(selectedReport);
                  return durations.length > 0 ? (
                    <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
                      <p className="text-xs font-semibold text-blue-800 mb-2 flex items-center gap-1">
                        <Timer className="w-3.5 h-3.5" />Temps passé par étape
                      </p>
                      <div className="space-y-1">
                        {durations.map((d, i) => (
                          <div key={i} className="flex items-center justify-between text-xs text-blue-700">
                            <span>{d.label}</span>
                            <span className="font-medium">{formatDuration(d.minutes)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null;
                })()}

                {/* Action timeline */}
                <h3 className="font-semibold mb-3">Historique des actions</h3>
                {selectedReport.actions?.length > 0 ? (
                  <div className="space-y-3">
                    {selectedReport.actions.map((action: any, idx: number) => {
                      // Durée entre l'action précédente (ou soumission) et celle-ci
                      const prevTime = idx === 0
                        ? (selectedReport.submittedAt ? new Date(selectedReport.submittedAt).getTime() : null)
                        : new Date(selectedReport.actions[idx - 1].actionDate).getTime();
                      const thisTime = action.actionDate ? new Date(action.actionDate).getTime() : null;
                      const waitMins = prevTime && thisTime ? (thisTime - prevTime) / 60000 : null;

                      return (
                        <div
                          key={idx}
                          className={`p-4 rounded-lg border ${
                            action.action === 'approved'              ? 'border-green-200 bg-green-50' :
                            action.action === 'rejected'              ? 'border-red-200 bg-red-50' :
                            action.action === 'modification_requested'? 'border-orange-200 bg-orange-50' :
                                                                        'border-gray-200 bg-gray-50'
                          }`}
                        >
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-white border flex items-center justify-center text-xs font-bold text-gray-600">
                                N{action.stepNumber}
                              </div>
                              <div>
                                <p className="font-medium text-sm flex items-center gap-1.5">
                                  <User className="w-3.5 h-3.5" />{action.validatorName || 'Validateur'}
                                </p>
                                {action.actionDate && (
                                  <p className="text-xs text-muted-foreground">
                                    {new Date(action.actionDate).toLocaleString('fr-FR')}
                                    {waitMins !== null && waitMins > 0 && (
                                      <span className="ml-2 text-blue-600 flex items-center gap-0.5 inline-flex">
                                        <Timer className="w-3 h-3" />après {formatDuration(waitMins)}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {action.hasSignature && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-purple-100 text-purple-700">
                                  <PenTool className="w-3 h-3" />Signé
                                </span>
                              )}
                              <ActionBadge action={action.action} />
                            </div>
                          </div>
                          {action.comment && (
                            <div className="mt-2 p-2 bg-white rounded text-sm border">
                              <p className="text-xs text-muted-foreground mb-0.5">Commentaire :</p>
                              <p>{action.comment}</p>
                            </div>
                          )}
                          {action.modificationNotes && (
                            <div className="mt-2 p-2 bg-orange-50 rounded text-sm border border-orange-100">
                              <p className="text-xs text-orange-700 mb-0.5">Notes de modification :</p>
                              <p className="text-orange-900">{action.modificationNotes}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground py-4 text-center">Aucune action enregistrée</p>
                )}

                {/* Pending steps */}
                {(selectedReport.totalSteps ?? 0) > (selectedReport.actions?.length ?? 0) &&
                  selectedReport.validationStatus !== 'approved' &&
                  selectedReport.validationStatus !== 'rejected' && (
                  <div className="mt-3">
                    {Array.from({ length: (selectedReport.totalSteps ?? 0) - (selectedReport.actions?.length ?? 0) }).map((_, idx) => {
                      const stepNum = (selectedReport.actions?.length ?? 0) + idx + 1;
                      return (
                        <div key={idx} className="p-4 rounded-lg border border-dashed border-gray-300 bg-gray-50 mb-2">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-white border flex items-center justify-center text-xs font-bold text-gray-400">N{stepNum}</div>
                            <p className="text-sm text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />En attente de validation
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-between items-center mt-5 pt-4 border-t">
                  {selectedReport.validationStatus === 'approved' && (
                    <Button
                      onClick={() => handleDownloadSigned(selectedReport)}
                      disabled={downloadingId === selectedReport.validationId}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      {downloadingId === selectedReport.validationId
                        ? <><div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />Téléchargement…</>
                        : <><Download className="w-4 h-4 mr-2" />Télécharger PDF signé</>}
                    </Button>
                  )}
                  <div className="ml-auto">
                    <Button variant="outline" onClick={() => setShowDetailsDialog(false)}>Fermer</Button>
                  </div>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
