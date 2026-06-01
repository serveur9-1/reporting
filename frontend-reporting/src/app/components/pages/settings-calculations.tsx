import React, { useState, useEffect, useRef, useMemo } from 'react';
import { CalculationsByTemplate } from './calculations-by-template';
import { apiCall } from '../../../lib/api';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { toast } from 'sonner';
import {
  Plus, ArrowLeft, Play, ChevronDown, ChevronRight,
  FileText, Globe, Database, Calendar, Hash, Table2, Columns3,
  Download, Upload, FileDown,
} from 'lucide-react';
import { API_BASE_URL } from '../../../lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

interface DataSourceItem {
  name: string;       // code métier (ou fileType si pas de code) — identifiant SQL (FROM "name")
  label: string;      // nom affiché — correspond au nom du FileTypeConfig
  category: 'file' | 'api' | 'database';
  importCount: number;
  lastImport?: string;
  columns: string[];
}

interface PreviewResult {
  success: boolean;
  columns?: string[];
  rows?: Record<string, string | null>[];
  rowCount?: number;
  error?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PREDEFINED_FUNCTIONS = [
  { label: 'TODAY()',    insert: 'TODAY()',    title: 'Date du jour' },
  { label: 'TODAY(-1)', insert: 'TODAY(-1)',  title: 'Hier' },
  { label: 'TODAY(+1)', insert: 'TODAY(+1)',  title: 'Demain' },
  { label: 'TODAY(-7)', insert: 'TODAY(-7)',  title: 'Il y a 7 jours' },
  { label: 'TODAY(+7)', insert: 'TODAY(+7)',  title: 'Dans 7 jours' },
  { label: 'NOW()',     insert: 'NOW()',       title: 'Date et heure actuelles' },
];

const EXTERNAL_VARS = [
  { label: '{dateDebut}', insert: '{dateDebut}', title: "Date de début saisie par l'utilisateur" },
  { label: '{dateFin}',   insert: '{dateFin}',   title: "Date de fin saisie par l'utilisateur" },
];

const CATEGORY_META = {
  file:     { label: 'Fichiers importés', Icon: FileText,  color: 'text-blue-500' },
  api:      { label: 'Sources API',        Icon: Globe,     color: 'text-purple-500' },
  database: { label: 'Bases de données',   Icon: Database,  color: 'text-emerald-600' },
} as const;

// ─── Main page ────────────────────────────────────────────────────────────────

export function CalculationsConfigPage() {
  const [calculations, setCalculations] = useState<any[]>([]);
  const [templates, setTemplates]       = useState<any[]>([]);
  const [dataSources, setDataSources]   = useState<DataSourceItem[]>([]);

  const [showEditor, setShowEditor]   = useState(false);
  const [editingCalc, setEditingCalc] = useState<any>(null);

  const [formData, setFormData] = useState({
    name:              '',
    linkedTemplate:    '',
    linkedPlaceholder: '',
    type:              'database',
    formula:           '',
    dataSource:        '',
  });

  const [openSections, setOpenSections]     = useState<Set<string>>(new Set(['variables', 'functions']));
  const [previewResult, setPreviewResult]   = useState<PreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [testDateDebut, setTestDateDebut]   = useState('');
  const [testDateFin, setTestDateFin]       = useState('');
  const [importLoading, setImportLoading]   = useState(false);
  const textareaRef   = useRef<HTMLTextAreaElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadCalculations();
    loadTemplates();
    loadDataSources();
  }, []);

  // ── Loaders ──────────────────────────────────────────────

  const loadCalculations = async () => {
    try { setCalculations((await apiCall('/config/calculations')).calculations || []); }
    catch { setCalculations([]); }
  };

  const loadTemplates = async () => {
    try { setTemplates((await apiCall('/config/templates')).templates || []); }
    catch { setTemplates([]); }
  };

  const loadDataSources = async () => {
    try { setDataSources((await apiCall('/config/calculations/datasources')).datasources || []); }
    catch { setDataSources([]); }
  };

  // ── Form helpers ─────────────────────────────────────────

  const resetForm = () => {
    setEditingCalc(null);
    setFormData({ name: '', linkedTemplate: '', linkedPlaceholder: '', type: 'database', formula: '', dataSource: '' });
    setPreviewResult(null);
    setTestDateDebut('');
    setTestDateFin('');
  };

  const openEditorWith = (data: Partial<typeof formData>) => {
    setPreviewResult(null);
    setFormData(prev => ({ ...prev, ...data }));
    loadDataSources();
    setShowEditor(true);
  };

  const closeEditor = () => { setShowEditor(false); resetForm(); };

  const handleEdit = (calc: any) => {
    setEditingCalc(calc);
    openEditorWith({
      id:                calc.id                || undefined,
      name:              calc.name              || '',
      linkedTemplate:    calc.linkedTemplate    || '',
      linkedPlaceholder: calc.linkedPlaceholder || '',
      type:              calc.type              || 'database',
      formula:           calc.formula           || '',
      dataSource:        calc.dataSource        || '',
    });
  };

  const handleCreateForPlaceholder = (templateName: string, placeholder: string, isTable: boolean) => {
    setEditingCalc(null);
    openEditorWith({
      name:              `calc_${placeholder}`,
      linkedTemplate:    templateName,
      linkedPlaceholder: placeholder,
      type:              isTable ? 'table' : 'database',
      formula:           '',
      dataSource:        '',
    });
  };

  const handleDelete = async (calcName: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce calcul ?')) return;
    try {
      await apiCall(`/config/calculations/${calcName}`, { method: 'DELETE' });
      toast.success('Calcul supprimé');
      loadCalculations();
    } catch (err: any) { toast.error(err.message); }
  };

  const handleSave = async () => {
    if (!formData.name || !formData.linkedTemplate || !formData.linkedPlaceholder) {
      toast.error('Nom, modèle et placeholder sont requis');
      return;
    }
    try {
      if (editingCalc?.id) {
        // PUT /config/calculations/{id} — update existing
        await apiCall(`/config/calculations/${editingCalc.id}`, {
          method: 'PUT',
          body: JSON.stringify(formData),
        });
      } else {
        // POST /config/calculations — create new
        await apiCall('/config/calculations', { method: 'POST', body: JSON.stringify(formData) });
      }
      toast.success('Calcul sauvegardé');
      closeEditor();
      loadCalculations();
    } catch (err: any) { toast.error(err.message); }
  };

  // ── SQL editor helpers ───────────────────────────────────

  const insertAtCursor = (text: string) => {
    const el = textareaRef.current;
    const current = formData.dataSource || '';
    if (!el) { setFormData(p => ({ ...p, dataSource: current + text })); return; }
    const start = el.selectionStart ?? current.length;
    const end   = el.selectionEnd   ?? current.length;
    const next  = current.substring(0, start) + text + current.substring(end);
    setFormData(p => ({ ...p, dataSource: next }));
    setTimeout(() => {
      el.focus();
      el.selectionStart = start + text.length;
      el.selectionEnd   = start + text.length;
    }, 0);
  };

  const toggleSection = (key: string) =>
    setOpenSections(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; });

  const handlePreview = async () => {
    if (!formData.dataSource.trim()) { toast.error('La requête SQL est vide'); return; }
    setPreviewLoading(true);
    setPreviewResult(null);
    try {
      const result = await apiCall('/config/calculations/preview', {
        method: 'POST',
        body: JSON.stringify({ sql: formData.dataSource, dateDebut: testDateDebut, dateFin: testDateFin }),
      });
      setPreviewResult(result);
    } catch (err: any) {
      setPreviewResult({ success: false, error: err.message });
    } finally {
      setPreviewLoading(false);
    }
  };

  // ── Import / Export XLSX ─────────────────────────────────

  const downloadXlsx = async (endpoint: string, filename: string) => {
    const token = localStorage.getItem('access_token');
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      headers: { Authorization: token ? `Bearer ${token}` : '' },
    });
    if (!res.ok) { toast.error('Erreur lors du téléchargement'); return; }
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTemplate = () =>
    downloadXlsx('/config/calculations/export/template', 'modele_calculs.xlsx');

  const handleExport = () => {
    // Export all calculations (no template filter)
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    downloadXlsx(`/config/calculations/export`, `calculs_tous_${date}.xlsx`);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImportLoading(true);
    try {
      const token = localStorage.getItem('access_token');
      const form  = new FormData();
      form.append('file', file);
      const res  = await fetch(`${API_BASE_URL}/config/calculations/import`, {
        method: 'POST',
        headers: { Authorization: token ? `Bearer ${token}` : '' },
        body: form,
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Import réussi');
        if (data.errors?.length) {
          data.errors.forEach((err: string) => toast.warning(err));
        }
        loadCalculations();
      } else {
        toast.error(data.error || 'Erreur lors de l\'import');
      }
    } catch {
      toast.error('Erreur réseau lors de l\'import');
    } finally {
      setImportLoading(false);
    }
  };

  // ── Derived ──────────────────────────────────────────────

  const getPlaceholders = (templateName: string) => {
    const t = templates.find(t => t.name === templateName);
    if (!t) return [];
    return [
      ...(t.placeholders || []).map((p: string) => ({ value: p, label: `{{${p}}}`, type: 'simple' })),
      ...(t.tables       || []).map((tb: any)   => ({ value: tb.name, label: `{{table:${tb.name}}}`, type: 'table' })),
    ];
  };

  const isSqlType = formData.type === 'database' || formData.type === 'table';

  /** Grouped by category, sorted by name within each category */
  const sourcesByCategory = useMemo(() => {
    const map: Record<string, DataSourceItem[]> = { file: [], api: [], database: [] };
    dataSources.forEach(ds => { (map[ds.category] ??= []).push(ds); });
    Object.values(map).forEach(arr => arr.sort((a, b) => a.name.localeCompare(b.name)));
    return map;
  }, [dataSources]);

  // ─────────────────────────────────────────────────────────
  // EDITOR VIEW
  // Rendered as normal page content (no overlay) so the
  // sidebar remains accessible for navigation.
  // ─────────────────────────────────────────────────────────
  if (showEditor) {
    return (
      <div className="flex flex-col">

        {/* ── Sticky header ── */}
        <div className="sticky top-0 z-10 bg-white border-b px-6 py-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={closeEditor}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Calculs
            </button>
            <span className="text-muted-foreground">/</span>
            <h1 className="text-lg font-bold">
              {editingCalc ? `Modifier : ${editingCalc.name}` : 'Nouveau calcul'}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground hidden sm:block">
            Cliquez sur un élément à gauche pour l'insérer dans la requête SQL
          </p>
        </div>

        {/* ── Two-panel body ── */}
        <div className="flex min-h-[calc(100vh-8rem)]">

          {/* Left panel — sticky, scrolls independently */}
          <div
            className="w-64 shrink-0 border-r bg-gray-50"
            style={{ position: 'sticky', top: '65px', height: 'calc(100vh - 65px)', overflowY: 'auto' }}
          >
            <div className="px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-widest border-b bg-gray-100">
              Sources disponibles
            </div>

            {/* Variables externes */}
            <PanelSection
              icon={<Calendar className="w-3.5 h-3.5 text-orange-500" />}
              label="Variables externes"
              open={openSections.has('variables')}
              onToggle={() => toggleSection('variables')}
            >
              <div className="flex flex-wrap gap-1.5 mb-1">
                {EXTERNAL_VARS.map(v => (
                  <button
                    key={v.label}
                    title={v.title}
                    onClick={() => insertAtCursor(v.insert)}
                    className="px-2 py-0.5 text-xs rounded bg-orange-100 text-orange-800 hover:bg-orange-200 font-mono border border-orange-200/60"
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Valeurs saisies par l'utilisateur lors de la génération
              </p>
            </PanelSection>

            {/* Fonctions */}
            <PanelSection
              icon={<Hash className="w-3.5 h-3.5 text-indigo-500" />}
              label="Fonctions prédéfinies"
              open={openSections.has('functions')}
              onToggle={() => toggleSection('functions')}
            >
              <div className="flex flex-wrap gap-1.5 mb-1">
                {PREDEFINED_FUNCTIONS.map(fn => (
                  <button
                    key={fn.label}
                    title={fn.title}
                    onClick={() => insertAtCursor(fn.insert)}
                    className="px-2 py-0.5 text-xs rounded bg-indigo-100 text-indigo-800 hover:bg-indigo-200 font-mono border border-indigo-200/60"
                  >
                    {fn.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Argument de TODAY() en jours (TODAY(-1) = hier)
              </p>
            </PanelSection>

            {/* Sources par catégorie */}
            {(['file', 'api', 'database'] as const).map(cat => {
              const items = sourcesByCategory[cat] || [];
              if (items.length === 0) return null;
              const meta = CATEGORY_META[cat];
              return (
                <div key={cat}>
                  <div className="px-3 py-1.5 flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-widest bg-gray-100 border-t border-b">
                    <meta.Icon className={`w-3 h-3 ${meta.color}`} />
                    {meta.label}
                  </div>
                  {items.map(ds => (
                    <DatasourceNode
                      key={ds.name}
                      ds={ds}
                      open={openSections.has(`ds:${ds.name}`)}
                      onToggle={() => toggleSection(`ds:${ds.name}`)}
                      onInsertTable={() => insertAtCursor(`"${ds.name}"`)}
                      onInsertColumn={col => insertAtCursor(`"${col}"`)}
                    />
                  ))}
                </div>
              );
            })}

            {dataSources.length === 0 && (
              <p className="px-3 py-6 text-xs text-muted-foreground italic text-center">
                Aucune donnée importée.<br />
                Importez des données d'abord.
              </p>
            )}
          </div>

          {/* Right panel — form */}
          <div className="flex-1 bg-white p-6 overflow-auto">
            <div className="max-w-2xl mx-auto space-y-5">

              {/* Row: name + type */}
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Nom du calcul *"
                  placeholder="calc_montant_total"
                  value={formData.name}
                  onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                />
                <Select
                  label="Type *"
                  options={[
                    { value: 'database', label: 'Requête SQL — valeur unique' },
                    { value: 'table',    label: 'Requête SQL — tableau de données' },
                    { value: 'simple',   label: 'Valeur constante' },
                    { value: 'formula',  label: 'Formule mathématique' },
                  ]}
                  value={formData.type}
                  onChange={e => setFormData(p => ({ ...p, type: e.target.value }))}
                />
              </div>

              {/* Row: template + placeholder */}
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Modèle de rapport *"
                  options={[
                    { value: '', label: 'Sélectionnez un modèle' },
                    ...templates.map(t => ({ value: t.name, label: t.name })),
                  ]}
                  value={formData.linkedTemplate}
                  onChange={e => setFormData(p => ({ ...p, linkedTemplate: e.target.value, linkedPlaceholder: '' }))}
                />
                {formData.linkedTemplate ? (
                  <Select
                    label="Placeholder à alimenter *"
                    options={[
                      { value: '', label: 'Sélectionnez un placeholder' },
                      ...getPlaceholders(formData.linkedTemplate),
                    ]}
                    value={formData.linkedPlaceholder}
                    onChange={e => {
                      const ph = getPlaceholders(formData.linkedTemplate).find(p => p.value === e.target.value);
                      setFormData(p => ({ ...p, linkedPlaceholder: e.target.value, type: ph?.type === 'table' ? 'table' : p.type }));
                    }}
                  />
                ) : <div />}
              </div>

              {/* Simple / formula */}
              {(formData.type === 'simple' || formData.type === 'formula') && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">
                    {formData.type === 'simple' ? 'Valeur' : 'Formule'}
                  </label>
                  <textarea
                    className="flex min-h-[80px] w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary font-mono"
                    placeholder={formData.type === 'simple' ? 'Ex: 1000' : 'Ex: {montant_1} + {montant_2}'}
                    value={formData.formula}
                    onChange={e => setFormData(p => ({ ...p, formula: e.target.value }))}
                  />
                </div>
              )}

              {/* SQL editor */}
              {isSqlType && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-sm font-medium">
                        {formData.type === 'table'
                          ? 'Requête SQL — retourne plusieurs lignes'
                          : 'Requête SQL — retourne une valeur unique'}
                      </label>
                    </div>
                    <textarea
                      ref={textareaRef}
                      className="flex min-h-[180px] w-full rounded-md border border-border bg-slate-900 text-slate-100 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary font-mono leading-relaxed resize-y"
                      placeholder={
                        formData.type === 'table'
                          ? `SELECT "currency", "Bid", "Ask"\nFROM "EURX"\nWHERE "_import_date" >= {dateDebut}\n  AND "_import_date" <= {dateFin}`
                          : `SELECT AVG(CAST("Ask" AS NUMERIC))\nFROM "EURX"\nWHERE "_import_date" >= {dateDebut}`
                      }
                      value={formData.dataSource}
                      onChange={e => setFormData(p => ({ ...p, dataSource: e.target.value }))}
                      spellCheck={false}
                    />
                    <p className="text-[11px] text-muted-foreground mt-1.5">
                      Seules les requêtes <strong>SELECT</strong> sont autorisées —
                      DROP, ALTER, DELETE, UPDATE, INSERT, TRUNCATE sont bloqués.
                      Encadrez les noms de colonnes et de tables avec des guillemets doubles.
                    </p>
                  </div>

                  {/* Test section */}
                  <div className="rounded-lg border bg-gray-50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold flex items-center gap-2">
                        <Play className="w-4 h-4 text-green-600" />
                        Tester la requête
                      </span>
                      <span className="text-[11px] text-muted-foreground">Aperçu limité à 100 lignes</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: '{dateDebut}', value: testDateDebut, onChange: setTestDateDebut },
                        { label: '{dateFin}',   value: testDateFin,   onChange: setTestDateFin },
                      ].map(({ label, value, onChange }) => (
                        <div key={label}>
                          <label className="text-xs font-medium text-muted-foreground mb-1 block">
                            Valeur de <code className="bg-orange-100 text-orange-800 px-1 rounded text-[10px]">{label}</code>
                          </label>
                          <input
                            type="date"
                            className="w-full rounded-md border border-border bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                            value={value}
                            onChange={e => onChange(e.target.value)}
                          />
                        </div>
                      ))}
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handlePreview}
                      disabled={previewLoading || !formData.dataSource.trim()}
                    >
                      <Play className="w-3.5 h-3.5 mr-1.5 text-green-600" />
                      {previewLoading ? 'Exécution en cours…' : "Exécuter l'aperçu"}
                    </Button>

                    {previewResult && (
                      previewResult.success ? (
                        <div>
                          <p className="text-xs font-medium text-green-700 mb-2">
                            {previewResult.rowCount} ligne(s) retournée(s)
                          </p>
                          {(previewResult.columns?.length ?? 0) > 0 && (
                            <div className="overflow-auto max-h-64 border rounded bg-white">
                              <table className="w-full text-xs">
                                <thead className="bg-gray-100 sticky top-0">
                                  <tr>
                                    {previewResult.columns!.map(col => (
                                      <th key={col} className="px-2 py-1.5 text-left font-medium whitespace-nowrap border-b">
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {(previewResult.rows || []).map((row, i) => (
                                    <tr key={i} className={`border-b ${i % 2 ? 'bg-gray-50' : ''}`}>
                                      {previewResult.columns!.map(col => (
                                        <td key={col} className="px-2 py-1 whitespace-nowrap font-mono">
                                          {row[col] !== null && row[col] !== undefined
                                            ? String(row[col])
                                            : <span className="text-gray-400 italic">null</span>}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2.5 text-sm text-red-700">
                          <strong>Erreur :</strong> {previewResult.error}
                        </div>
                      )
                    )}
                  </div>
                </>
              )}

            </div>
          </div>
        </div>

        {/* ── Sticky footer ── */}
        <div className="sticky bottom-0 z-10 bg-white border-t px-6 py-3 flex justify-end gap-2 shadow-sm">
          <Button variant="outline" onClick={closeEditor}>
            Annuler
          </Button>
          <Button
            onClick={handleSave}
            disabled={!formData.name || !formData.linkedTemplate || !formData.linkedPlaceholder}
          >
            Sauvegarder
          </Button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────
  // LIST VIEW
  // ─────────────────────────────────────────────────────────
  return (
    <>
      {/* Input file caché pour l'import */}
      <input
        ref={importFileRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={handleImport}
      />

      <div className="mb-6 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold">Calculs</h1>
          <p className="text-muted-foreground mt-2">
            Configurez les calculs SQL pour alimenter les placeholders de vos modèles
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Télécharger le modèle vierge */}
          <Button variant="outline" size="sm" onClick={handleDownloadTemplate} title="Télécharger le modèle XLSX vierge à remplir">
            <FileDown className="w-4 h-4 mr-1.5" />
            Modèle XLSX
          </Button>
          {/* Exporter les calculs existants */}
          <Button variant="outline" size="sm" onClick={handleExport} title="Exporter les calculs au format XLSX">
            <Download className="w-4 h-4 mr-1.5" />
            Exporter
          </Button>
          {/* Importer depuis XLSX */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => importFileRef.current?.click()}
            disabled={importLoading}
            title="Importer des calculs depuis un fichier XLSX"
          >
            <Upload className="w-4 h-4 mr-1.5" />
            {importLoading ? 'Import...' : 'Importer'}
          </Button>
          {/* Ajouter un calcul */}
          <Button onClick={() => { resetForm(); loadDataSources(); setShowEditor(true); }}>
            <Plus className="w-4 h-4 mr-2" />
            Ajouter un calcul
          </Button>
        </div>
      </div>

      <CalculationsByTemplate
        templates={templates}
        calculations={calculations}
        predefinedFunctions={[]}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onCreateForPlaceholder={handleCreateForPlaceholder}
      />
    </>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PanelSection({
  icon, label, open, onToggle, children,
}: { icon: React.ReactNode; label: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="border-b">
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-gray-100 text-left transition-colors"
      >
        {icon}
        <span className="text-xs font-semibold flex-1 text-gray-700">{label}</span>
        {open
          ? <ChevronDown  className="w-3 h-3 text-muted-foreground" />
          : <ChevronRight className="w-3 h-3 text-muted-foreground" />}
      </button>
      {open && <div className="px-3 pb-3 pt-1">{children}</div>}
    </div>
  );
}

function DatasourceNode({
  ds, open, onToggle, onInsertTable, onInsertColumn,
}: {
  ds: DataSourceItem;
  open: boolean;
  onToggle: () => void;
  onInsertTable: () => void;
  onInsertColumn: (col: string) => void;
}) {
  const meta = CATEGORY_META[ds.category];
  return (
    <div className="border-b last:border-0">
      {/* Node header */}
      <div className="flex items-center gap-1 px-3 py-1.5 hover:bg-gray-100 transition-colors">
        <button onClick={onToggle} className="flex items-center gap-1.5 flex-1 min-w-0 text-left">
          {open
            ? <ChevronDown  className="w-3 h-3 text-muted-foreground shrink-0" />
            : <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />}
          <meta.Icon className={`w-3.5 h-3.5 ${meta.color} shrink-0`} />
          <span className="text-xs font-semibold truncate text-gray-800">{ds.label}</span>
          {ds.name.toLowerCase() !== ds.label.toLowerCase() && (
            <span className="text-[9px] font-mono bg-orange-50 text-orange-600 border border-orange-200 rounded px-1 shrink-0 ml-0.5">
              {ds.name}
            </span>
          )}
          <span className="text-[10px] text-muted-foreground shrink-0 ml-1">
            · {ds.importCount} import{ds.importCount > 1 ? 's' : ''}
          </span>
        </button>
        <button
          title={`Insérer dans SQL : FROM "${ds.name}"`}
          onClick={onInsertTable}
          className="p-1 rounded hover:bg-primary/10 transition-colors"
        >
          <Table2 className="w-3 h-3 text-primary" />
        </button>
      </div>

      {/* Columns */}
      {open && (
        <div className="pl-8 pr-2 pb-1.5 pt-0.5">
          {ds.columns.length === 0 ? (
            <span className="text-[10px] text-muted-foreground italic">Aucune colonne détectée</span>
          ) : (
            <div className="flex flex-col gap-0.5">
              {ds.columns.map(col => (
                <button
                  key={col}
                  onClick={() => onInsertColumn(col)}
                  title={`Insérer la colonne "${col}"`}
                  className={`text-left text-xs px-1.5 py-0.5 rounded font-mono hover:bg-primary/10 hover:text-primary flex items-center gap-1.5 transition-colors ${
                    col.startsWith('_') ? 'text-muted-foreground' : 'text-gray-700'
                  }`}
                >
                  <Columns3 className="w-2.5 h-2.5 shrink-0 opacity-40" />
                  {col}
                  {col.startsWith('_') && (
                    <span className="text-[9px] italic opacity-60">méta</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
