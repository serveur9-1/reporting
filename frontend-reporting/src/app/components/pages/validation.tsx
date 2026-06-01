import React, { useEffect, useRef, useState } from 'react';
import { Card, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import {
  CheckCircle, XCircle, Eye, FileText, PenLine, Upload, Trash2,
  Clock, AlertTriangle, ChevronRight, X
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

// ─── Signature Manager Modal ──────────────────────────────────────────────────

function SignatureManager({
  open,
  currentSignature,
  onSave,
  onClose,
}: {
  open: boolean;
  currentSignature: string | null;
  onSave: (data: string) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const drawingRef = useRef(false); // ref pour les listeners natifs (pas de stale closure)
  const [hasDrawn, setHasDrawn] = useState(false);
  const [uploadedImg, setUploadedImg] = useState<string | null>(null);

  // Reset when opened
  useEffect(() => {
    if (!open) return;
    setMode('draw');
    drawingRef.current = false;
    setHasDrawn(false);
    setUploadedImg(null);
  }, [open]);

  // Init canvas
  useEffect(() => {
    if (mode !== 'draw') return;
    // Petit délai pour laisser le DOM se monter
    const timer = setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#1a1a2e';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      setHasDrawn(false);
    }, 50);
    return () => clearTimeout(timer);
  }, [mode, open]);

  // Tous les events de dessin en listeners natifs (mouse + touch)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode !== 'draw') return;

    const getPos = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left) * (canvas.width / rect.width),
        y: (clientY - rect.top) * (canvas.height / rect.height),
      };
    };

    const onStart = (clientX: number, clientY: number) => {
      drawingRef.current = true;
      setHasDrawn(true);
      const ctx = canvas.getContext('2d')!;
      const pos = getPos(clientX, clientY);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };

    const onMove = (clientX: number, clientY: number) => {
      if (!drawingRef.current) return;
      const ctx = canvas.getContext('2d')!;
      const pos = getPos(clientX, clientY);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    };

    const onEnd = () => { drawingRef.current = false; };

    const onMouseDown = (e: MouseEvent) => onStart(e.clientX, e.clientY);
    const onMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const onMouseUp = () => onEnd();
    const onMouseLeave = () => onEnd();

    const onTouchStart = (e: TouchEvent) => { e.preventDefault(); onStart(e.touches[0].clientX, e.touches[0].clientY); };
    const onTouchMove = (e: TouchEvent) => { e.preventDefault(); onMove(e.touches[0].clientX, e.touches[0].clientY); };
    const onTouchEnd = () => onEnd();

    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd);

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('mouseleave', onMouseLeave);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
    };
  }, [mode, open]);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Restaurer les propriétés de dessin après fillRect
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setHasDrawn(false);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Fichier image requis (PNG, JPG)'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => setUploadedImg(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (mode === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) { toast.error('Veuillez dessiner votre signature'); return; }
      onSave(canvas.toDataURL('image/png'));
    } else {
      if (!uploadedImg) { toast.error('Veuillez sélectionner une image'); return; }
      onSave(uploadedImg);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 z-[60]" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white rounded-xl shadow-2xl p-6 w-full max-w-md z-[61]"
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          aria-describedby={undefined}
        >
        <div className="flex items-center justify-between mb-4">
          <Dialog.Title className="text-lg font-bold">Gérer ma signature</Dialog.Title>
          <Dialog.Close asChild>
            <button className="p-1 rounded hover:bg-gray-100"><X className="w-4 h-4" /></button>
          </Dialog.Close>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-4">
          {(['draw', 'upload'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex-1 py-2 rounded text-sm font-medium transition-colors ${
                mode === m ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {m === 'draw' ? <><PenLine className="w-4 h-4 inline mr-1" />Dessiner</> : <><Upload className="w-4 h-4 inline mr-1" />Importer</>}
            </button>
          ))}
        </div>

        {mode === 'draw' ? (
          <div>
            <canvas
              ref={canvasRef}
              width={360}
              height={140}
              className="border-2 border-dashed border-gray-300 rounded w-full cursor-crosshair touch-none"
              style={{ background: '#fff' }}
            />
            <p className="text-xs text-muted-foreground mt-1">Signez dans la zone ci-dessus</p>
            <button onClick={clearCanvas} className="mt-2 text-xs text-red-500 hover:underline flex items-center gap-1">
              <Trash2 className="w-3 h-3" />Effacer
            </button>
          </div>
        ) : (
          <div>
            <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-300 rounded cursor-pointer hover:bg-gray-50 transition-colors">
              {uploadedImg
                ? <img src={uploadedImg} alt="signature" className="max-h-28 object-contain" />
                : <><Upload className="w-8 h-8 text-gray-400 mb-2" /><span className="text-sm text-gray-500">Cliquez pour uploader PNG/JPG</span></>}
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
            </label>
          </div>
        )}

        {currentSignature && (
          <div className="mt-3 p-2 bg-gray-50 rounded text-xs text-muted-foreground">
            <span className="font-medium">Signature actuelle :</span>
            <img src={currentSignature} alt="sig actuelle" className="h-10 mt-1 object-contain" />
          </div>
        )}

        <div className="flex gap-2 mt-4">
          <Dialog.Close asChild>
            <Button variant="outline" className="flex-1">Annuler</Button>
          </Dialog.Close>
          <Button className="flex-1" onClick={handleSave}>
            <CheckCircle className="w-4 h-4 mr-1" />Enregistrer
          </Button>
        </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ─── Signature Position Picker ────────────────────────────────────────────────

function SignaturePositionPicker({
  previewHtml,
  signatureImg,
  sigPos,
  onPosChange,
  sigScale,
  onScaleChange,
  selectedPage,
  onPageChange,
  totalPages,
}: {
  previewHtml: string;
  signatureImg: string;
  sigPos: { x: number; y: number };
  onPosChange: (pos: { x: number; y: number }) => void;
  sigScale: number;
  onScaleChange: (scale: number) => void;
  selectedPage: number;
  onPageChange: (p: number) => void;
  totalPages: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const updatePos = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    // iText y=0 est en bas, donc inverser
    const y = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    onPosChange({ x, y });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium">Page :</label>
          <select
            value={selectedPage}
            onChange={(e) => onPageChange(Number(e.target.value))}
            className="text-sm border rounded px-2 py-1"
          >
            <option value={1}>Première page</option>
            {totalPages > 1 && <option value={totalPages}>Dernière page</option>}
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <option key={p} value={p}>Page {p}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-[160px]">
          <label className="text-sm font-medium whitespace-nowrap">Taille :</label>
          <input
            type="range"
            min={5}
            max={40}
            step={1}
            value={Math.round(sigScale * 100)}
            onChange={(e) => onScaleChange(Number(e.target.value) / 100)}
            className="flex-1 accent-blue-500"
          />
          <span className="text-xs text-muted-foreground w-8 text-right">{Math.round(sigScale * 100)}%</span>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Glissez votre signature à l'endroit souhaité :</p>
      <div
        ref={containerRef}
        className="relative border-2 border-dashed border-blue-300 rounded overflow-hidden bg-white select-none"
        style={{ height: 460, cursor: 'crosshair' }}
        onMouseMove={(e) => { if (dragging) updatePos(e.clientX, e.clientY); }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
      >
        {/* Miniature du document */}
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none"
          style={{ transform: 'scale(0.45)', transformOrigin: 'top left', width: '222%', height: '222%', opacity: 0.6 }}
          dangerouslySetInnerHTML={{ __html: previewHtml }}
        />
        {/* Signature draggable */}
        <img
          src={signatureImg}
          alt="signature"
          draggable={false}
          onMouseDown={(e) => { e.preventDefault(); setDragging(true); updatePos(e.clientX, e.clientY); }}
          style={{
            position: 'absolute',
            left: `${sigPos.x * 100}%`,
            bottom: `${sigPos.y * 100}%`,
            transform: 'translateX(-50%)',
            width: `${sigScale * 100}%`,
            cursor: 'grab',
            filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))',
            userSelect: 'none',
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground text-center">
        Position : gauche {Math.round(sigPos.x * 100)}%, bas {Math.round(sigPos.y * 100)}%
      </p>
    </div>
  );
}

// ─── Main Validation Component ────────────────────────────────────────────────

export function Validation() {
  const [mainTab, setMainTab] = useState<'pending' | 'completed'>('pending');
  const [pendingValidations, setPendingValidations] = useState<any[]>([]);
  const [completedValidations, setCompletedValidations] = useState<any[]>([]);
  const [selectedValidation, setSelectedValidation] = useState<any>(null);
  const [validationDetails, setValidationDetails] = useState<any>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingCompleted, setLoadingCompleted] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Report preview
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'preview' | 'history'>('preview');

  // Signature
  const [userSignature, setUserSignature] = useState<string | null>(null);
  const [showSigManager, setShowSigManager] = useState(false);
  const [includeSignature, setIncludeSignature] = useState(false);
  const [sigPos, setSigPos] = useState({ x: 0.65, y: 0.08 });
  const [sigScale, setSigScale] = useState(0.15);
  const [selectedPage, setSelectedPage] = useState(1);

  // Actions
  const [comment, setComment] = useState('');
  const [modificationNotes, setModificationNotes] = useState('');
  const [actionMode, setActionMode] = useState<'approve' | 'reject' | 'modification' | null>(null);

  useEffect(() => {
    loadPendingValidations();
    loadUserSignature();
  }, []);

  useEffect(() => {
    if (mainTab === 'completed' && completedValidations.length === 0) {
      loadCompletedValidations();
    }
  }, [mainTab]);

  const loadPendingValidations = async () => {
    try {
      const result = await apiCall('/validations/pending');
      setPendingValidations(result.validations || []);
    } catch (error: any) {
      console.error('Load validations error:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadCompletedValidations = async () => {
    setLoadingCompleted(true);
    try {
      const result = await apiCall('/validations/my-completed');
      setCompletedValidations(result.validations || []);
    } catch (error: any) {
      console.error('Load completed validations error:', error);
    } finally {
      setLoadingCompleted(false);
    }
  };

  const loadUserSignature = async () => {
    try {
      const profile = await apiCall('/users/me');
      if (profile.signatureData) setUserSignature(profile.signatureData);
    } catch {
      // signature non chargée
    }
  };

  const handleSaveSignature = async (sigData: string) => {
    try {
      await apiCall('/users/me', { method: 'PUT', body: JSON.stringify({ signatureData: sigData }) });
      setUserSignature(sigData);
      setShowSigManager(false);
      toast.success('Signature enregistrée');
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const viewValidation = async (validation: any) => {
    setSelectedValidation(validation);
    setActiveTab('preview');
    setActionMode(null);
    setComment('');
    setModificationNotes('');
    setIncludeSignature(false);

    try {
      // Charger les détails + historique
      const details = await apiCall(`/validations/${validation.id}`);
      setValidationDetails(details);

      // Charger le preview HTML du rapport
      const reportId = validation.report?.id || validation.reportId;
      if (reportId) {
        const prev = await apiCall(`/reports/${reportId}/preview`);
        setPreviewHtml(prev.html || '');
      }
    } catch (error: any) {
      toast.error(error.message);
    }
    setShowDialog(true);
  };

  const handleApprove = async () => {
    if (!selectedValidation) return;
    setActionLoading(true);
    try {
      await apiCall(`/validations/${selectedValidation.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          comment,
          signatureImage: includeSignature && userSignature ? userSignature : null,
          signaturePosition: includeSignature && userSignature
            ? { page: selectedPage, x: sigPos.x, y: sigPos.y, width: sigScale }
            : null,
        }),
      });
      toast.success('Étape approuvée avec succès');
      closeDialog();
      loadPendingValidations();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedValidation || !comment.trim()) {
      toast.error('Un commentaire est requis pour rejeter');
      return;
    }
    setActionLoading(true);
    try {
      await apiCall(`/validations/${selectedValidation.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ comment }),
      });
      toast.success('Validation rejetée');
      closeDialog();
      loadPendingValidations();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestModification = async () => {
    if (!selectedValidation || !modificationNotes.trim()) {
      toast.error('Veuillez préciser les modifications demandées');
      return;
    }
    setActionLoading(true);
    try {
      await apiCall(`/validations/${selectedValidation.id}/request-modifications`, {
        method: 'POST',
        body: JSON.stringify({ modificationNotes }),
      });
      toast.success('Demande de modifications envoyée');
      closeDialog();
      loadPendingValidations();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const closeDialog = () => {
    setShowDialog(false);
    setSelectedValidation(null);
    setValidationDetails(null);
    setPreviewHtml('');
    setComment('');
    setModificationNotes('');
    setActionMode(null);
    setIncludeSignature(false);
  };

  const getStepLabel = (v: any) => {
    const current = v.currentStep ?? 1;
    const total = v.workflow?.steps?.length
      ?? validationDetails?.stepDetails?.totalSteps
      ?? '?';
    return `Étape ${current}/${total}`;
  };

  const getReportId = (v: any) => v.report?.id || v.reportId;

  if (loading && mainTab === 'pending') {
    return (
      <div className="p-8 flex items-center justify-center">
        <p className="text-muted-foreground">Chargement…</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold">Espace validateur</h1>
        <p className="text-muted-foreground mt-2">Examinez, validez et consultez l'historique des rapports</p>
      </div>

      {/* Main tabs */}
      <div className="flex gap-1 mb-6 border-b overflow-x-auto">
        {([
          { id: 'pending', label: 'En attente', count: pendingValidations.length },
          { id: 'completed', label: 'Rapports traités', count: completedValidations.length },
        ] as const).map(tab => (
          <button
            key={tab.id}
            onClick={() => setMainTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              mainTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${
              mainTab === tab.id ? 'bg-primary/10 text-primary' : 'bg-gray-100 text-gray-500'
            }`}>
              {tab.id === 'pending' ? pendingValidations.length : completedValidations.length}
            </span>
          </button>
        ))}
      </div>

      {/* ── Pending tab ── */}
      {mainTab === 'pending' && (
        pendingValidations.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <CheckCircle className="w-16 h-16 mx-auto text-muted-foreground opacity-30 mb-4" />
              <p className="text-muted-foreground font-medium">Aucun rapport en attente</p>
              <p className="text-sm text-muted-foreground mt-1">Tous les rapports ont été traités</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom du rapport</TableHead>
                    <TableHead>Soumis par</TableHead>
                    <TableHead>Date et heure de soumission</TableHead>
                    <TableHead>Étape actuelle</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingValidations.map((validation) => (
                    <TableRow key={validation.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-primary" />
                          <span>{validation.reportName || validation.report?.templateName || getReportId(validation)}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {validation.submittedBy?.name || validation.submittedBy?.email || validation.submittedBy || '—'}
                      </TableCell>
                      <TableCell>
                        {validation.submittedAt
                          ? new Date(validation.submittedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm bg-orange-100 text-orange-700 px-2 py-1 rounded-full font-medium">
                          {getStepLabel(validation)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => viewValidation(validation)}>
                          <Eye className="w-4 h-4 mr-1" />Examiner
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      )}

      {/* ── Completed tab ── */}
      {mainTab === 'completed' && (
        loadingCompleted ? (
          <Card><CardContent className="py-12 text-center">
            <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
            <p className="text-sm text-muted-foreground mt-3">Chargement…</p>
          </CardContent></Card>
        ) : completedValidations.length === 0 ? (
          <Card><CardContent className="py-12 text-center">
            <CheckCircle className="w-12 h-12 mx-auto text-muted-foreground opacity-30 mb-4" />
            <p className="text-muted-foreground font-medium">Aucun rapport traité</p>
            <p className="text-sm text-muted-foreground mt-1">Les rapports sur lesquels vous avez agi apparaîtront ici</p>
          </CardContent></Card>
        ) : (
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom du rapport</TableHead>
                    <TableHead>Soumis par</TableHead>
                    <TableHead>Date et heure de soumission</TableHead>
                    <TableHead>Statut final</TableHead>
                    <TableHead>Mes actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {completedValidations.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-primary" />
                          {v.templateName || '—'}
                        </div>
                      </TableCell>
                      <TableCell>{v.submittedByName || '—'}</TableCell>
                      <TableCell>
                        {v.submittedAt
                          ? new Date(v.submittedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                          : '—'}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          switch (v.status) {
                            case 'approved': return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700"><CheckCircle className="w-3 h-3" />Approuvé</span>;
                            case 'rejected': return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700"><XCircle className="w-3 h-3" />Rejeté</span>;
                            case 'in_progress': return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700"><Clock className="w-3 h-3" />En cours</span>;
                            default: return <span className="text-xs text-muted-foreground">{v.status}</span>;
                          }
                        })()}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(v.myActions || []).map((a: any, i: number) => (
                            <span key={i} title={`Étape ${a.stepNumber} — ${a.actionDate ? new Date(a.actionDate).toLocaleString('fr-FR') : ''}`}
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                a.action === 'approved' ? 'bg-green-100 text-green-700' :
                                a.action === 'rejected' ? 'bg-red-100 text-red-700' :
                                'bg-orange-100 text-orange-700'
                              }`}>
                              N{a.stepNumber} {a.action === 'approved' ? '✓' : a.action === 'rejected' ? '✗' : '↩'}
                            </span>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      )}

      {/* ─── Signature Manager Modal ─────────────────────────────── */}
      <SignatureManager
        open={showSigManager}
        currentSignature={userSignature}
        onSave={handleSaveSignature}
        onClose={() => setShowSigManager(false)}
      />

      {/* ─── Validation Dialog ───────────────────────────────────── */}
      <Dialog.Root open={showDialog} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-auto z-50">
            <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between z-10">
              <div>
                <Dialog.Title className="text-xl font-bold">
                  Validation — {selectedValidation?.report?.templateName || 'Rapport'}
                </Dialog.Title>
                {validationDetails?.stepDetails && (
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Étape {validationDetails.stepDetails.stepNumber}/{validationDetails.stepDetails.totalSteps}
                    {validationDetails.stepDetails.isLastStep && (
                      <span className="ml-2 text-orange-600 font-medium">• Dernière étape</span>
                    )}
                  </p>
                )}
              </div>
              <button onClick={closeDialog} className="p-2 rounded hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Tabs */}
              <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
                {(['preview', 'history'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-1.5 rounded text-sm font-medium transition-colors ${
                      activeTab === tab ? 'bg-white shadow text-primary' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab === 'preview' ? 'Prévisualisation' : 'Historique'}
                  </button>
                ))}
              </div>

              {/* Preview Tab */}
              {activeTab === 'preview' && (
                <div
                  className="border rounded-lg overflow-hidden bg-white"
                  style={{ minHeight: 300, maxHeight: 400, overflowY: 'auto' }}
                >
                  {previewHtml
                    ? <div dangerouslySetInnerHTML={{ __html: previewHtml }} className="p-4 text-sm" />
                    : <div className="flex items-center justify-center h-48 text-muted-foreground">
                        <FileText className="w-8 h-8 mr-2 opacity-30" />Chargement du rapport…
                      </div>}
                </div>
              )}

              {/* History Tab */}
              {activeTab === 'history' && (
                <div className="space-y-2">
                  {(validationDetails?.history?.actions || []).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">Aucun historique</p>
                  ) : (
                    validationDetails.history.actions.map((entry: any, idx: number) => (
                      <div key={idx} className={`p-3 rounded-lg border text-sm ${
                        entry.action === 'approved' ? 'border-green-200 bg-green-50' :
                        entry.action === 'rejected' ? 'border-red-200 bg-red-50' :
                        entry.action === 'modification_requested' ? 'border-orange-200 bg-orange-50' :
                        'border-gray-200 bg-gray-50'
                      }`}>
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{entry.validatorName || 'Système'}</span>
                          <span className="text-xs text-muted-foreground">
                            {entry.actionDate ? new Date(entry.actionDate).toLocaleString('fr-FR') : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            entry.action === 'approved' ? 'bg-green-200 text-green-800' :
                            entry.action === 'rejected' ? 'bg-red-200 text-red-800' :
                            entry.action === 'modification_requested' ? 'bg-orange-200 text-orange-800' :
                            'bg-gray-200 text-gray-700'
                          }`}>
                            {entry.action === 'approved' ? 'Approuvé' :
                             entry.action === 'rejected' ? 'Rejeté' :
                             entry.action === 'modification_requested' ? 'Modifications demandées' :
                             entry.action}
                          </span>
                          {entry.hasSignature && (
                            <span className="text-xs text-blue-600 flex items-center gap-1">
                              <PenLine className="w-3 h-3" />Signé
                            </span>
                          )}
                        </div>
                        {entry.comment && (
                          <p className="mt-1.5 text-muted-foreground italic">« {entry.comment} »</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* ─── Signature Section ─────────────────────────────── */}
              <div className="border rounded-lg p-4 space-y-3 bg-gray-50">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm">Ma signature</h3>
                  <Button size="sm" variant="outline" onClick={() => setShowSigManager(true)}>
                    <PenLine className="w-4 h-4 mr-1" />
                    {userSignature ? 'Modifier' : 'Ajouter une signature'}
                  </Button>
                </div>

                {userSignature ? (
                  <>
                    <div className="flex items-center gap-3">
                      <img src={userSignature} alt="Ma signature" className="h-12 object-contain border rounded bg-white p-1" />
                      <label className="flex items-center gap-2 cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={includeSignature}
                          onChange={(e) => setIncludeSignature(e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        Apposer ma signature sur ce rapport
                      </label>
                    </div>

                    {includeSignature && previewHtml && (
                      <SignaturePositionPicker
                        previewHtml={previewHtml}
                        signatureImg={userSignature}
                        sigPos={sigPos}
                        onPosChange={setSigPos}
                        sigScale={sigScale}
                        onScaleChange={setSigScale}
                        selectedPage={selectedPage}
                        onPageChange={setSelectedPage}
                        totalPages={validationDetails?.stepDetails?.totalSteps || 1}
                      />
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Aucune signature enregistrée. Cliquez sur "Ajouter une signature" pour en créer une.
                  </p>
                )}
              </div>

              {/* ─── Action Selection ──────────────────────────────── */}
              {actionMode === null && (
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="outline"
                    className="border-orange-300 text-orange-700 hover:bg-orange-50"
                    onClick={() => setActionMode('modification')}
                  >
                    <AlertTriangle className="w-4 h-4 mr-2" />Demander des modifications
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => setActionMode('reject')}
                  >
                    <XCircle className="w-4 h-4 mr-2" />Rejeter
                  </Button>
                  <Button
                    className="ml-auto"
                    onClick={() => setActionMode('approve')}
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />Approuver
                  </Button>
                </div>
              )}

              {/* Approve form */}
              {actionMode === 'approve' && (
                <div className="border border-green-200 rounded-lg p-4 bg-green-50 space-y-3">
                  <h4 className="font-semibold text-green-800 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />Approuver cette étape
                  </h4>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Commentaire (optionnel)…"
                    rows={2}
                    className="w-full border rounded p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-green-300"
                  />
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => setActionMode(null)}>Annuler</Button>
                    <Button size="sm" onClick={handleApprove} disabled={actionLoading}>
                      {actionLoading ? 'En cours…' : <><CheckCircle className="w-4 h-4 mr-1" />Confirmer l'approbation</>}
                    </Button>
                  </div>
                </div>
              )}

              {/* Reject form */}
              {actionMode === 'reject' && (
                <div className="border border-red-200 rounded-lg p-4 bg-red-50 space-y-3">
                  <h4 className="font-semibold text-red-800 flex items-center gap-2">
                    <XCircle className="w-4 h-4" />Rejeter ce rapport
                  </h4>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Motif du rejet (obligatoire)…"
                    rows={2}
                    className="w-full border rounded p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-red-300"
                    required
                  />
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => setActionMode(null)}>Annuler</Button>
                    <Button variant="destructive" size="sm" onClick={handleReject} disabled={actionLoading}>
                      {actionLoading ? 'En cours…' : <><XCircle className="w-4 h-4 mr-1" />Confirmer le rejet</>}
                    </Button>
                  </div>
                </div>
              )}

              {/* Modification request form */}
              {actionMode === 'modification' && (
                <div className="border border-orange-200 rounded-lg p-4 bg-orange-50 space-y-3">
                  <h4 className="font-semibold text-orange-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />Demander des modifications
                  </h4>
                  <textarea
                    value={modificationNotes}
                    onChange={(e) => setModificationNotes(e.target.value)}
                    placeholder="Décrivez les modifications requises…"
                    rows={3}
                    className="w-full border rounded p-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-orange-300"
                    required
                  />
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => setActionMode(null)}>Annuler</Button>
                    <Button
                      size="sm"
                      className="bg-orange-600 hover:bg-orange-700 text-white"
                      onClick={handleRequestModification}
                      disabled={actionLoading}
                    >
                      {actionLoading ? 'En cours…' : <><ChevronRight className="w-4 h-4 mr-1" />Envoyer la demande</>}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
