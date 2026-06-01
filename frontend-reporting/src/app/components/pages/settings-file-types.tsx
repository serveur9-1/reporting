import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { FileType, Edit, Trash2, Plus, X, Key, Lock } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';

// ─── Types ───────────────────────────────────────────────────────────────────

type ColumnType = 'text' | 'integer' | 'decimal' | 'date' | 'boolean' | 'email' | 'regex';

interface ColumnDef {
  name: string;
  required: boolean;
  type: ColumnType;
  format?: string;   // date (DD/MM/YYYY…) | boolean (1/0…) | decimal (dot/comma)
  pattern?: string;  // regex personnalisé
  description?: string;
}

// ─── Constantes ──────────────────────────────────────────────────────────────

const COLUMN_TYPES: { value: ColumnType; label: string }[] = [
  { value: 'text',    label: 'Texte' },
  { value: 'integer', label: 'Entier' },
  { value: 'decimal', label: 'Décimal' },
  { value: 'date',    label: 'Date' },
  { value: 'boolean', label: 'Booléen' },
  { value: 'email',   label: 'E-mail' },
  { value: 'regex',   label: 'Expression régulière' },
];

const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD-MM-YYYY', 'YYYYMMDD', 'DD/MM/YY'];
const BOOLEAN_FORMATS = ['true/false', '1/0', 'oui/non', 'O/N'];
const DECIMAL_FORMATS = [
  { value: 'dot',   label: 'Séparateur point  (1234.56)' },
  { value: 'comma', label: 'Séparateur virgule (1234,56)' },
];

// ─── Composant ───────────────────────────────────────────────────────────────

export function FileTypesConfig() {
  const [configs, setConfigs] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingConfig, setEditingConfig] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    formats: 'csv,xlsx',
    columnDefs: [] as ColumnDef[],
    uniqueKey: [] as string[],
    rejectDuplicates: true,
    ignoreEmptyLines: true,
    dataRange: 'A1:Z1000',
  });

  useEffect(() => { loadConfigs(); }, []);

  // ── Chargement ─────────────────────────────────────────────────────────────

  const loadConfigs = async () => {
    try {
      const result = await apiCall('/config/file-types');
      setConfigs(
        Array.isArray(result?.configs) ? result.configs :
        Array.isArray(result?.fileTypes) ? result.fileTypes : []
      );
    } catch {
      setConfigs([]);
    }
  };

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!formData.name.trim()) {
      toast.error('Veuillez renseigner le nom du type');
      return;
    }
    try {
      const requiredColumns = formData.columnDefs
        .filter(c => c.required && c.name.trim())
        .map(c => c.name.trim());

      await apiCall('/config/file-types', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          code: formData.code.trim() || undefined,
          formats: formData.formats.split(',').map(f => f.trim()).filter(Boolean),
          requiredColumns,
          columnDefs: formData.columnDefs.filter(c => c.name.trim()),
          uniqueKey: formData.uniqueKey,
          rejectDuplicates: formData.rejectDuplicates,
          ignoreEmptyLines: formData.ignoreEmptyLines,
          dataRange: formData.dataRange,
        }),
      });

      toast.success('Configuration sauvegardée');
      setShowDialog(false);
      resetForm();
      loadConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // ── Édition ───────────────────────────────────────────────────────────────

  const handleEdit = (config: any) => {
    setEditingConfig(config);
    const formats = Array.isArray(config.formats) ? config.formats :
                    Array.isArray(config.extensions) ? config.extensions : [];
    const vr = config.validationRules || {};

    // Rétrocompatibilité : si columnDefs absent, reconstruire depuis requiredColumns
    let columnDefs: ColumnDef[] = [];
    if (Array.isArray(vr.columnDefs) && vr.columnDefs.length > 0) {
      columnDefs = vr.columnDefs;
    } else if (Array.isArray(vr.requiredColumns)) {
      columnDefs = vr.requiredColumns.map((name: string) => ({
        name, required: true, type: 'text' as ColumnType,
      }));
    }

    const uniqueKey: string[] =
      Array.isArray(vr.uniqueKey) ? vr.uniqueKey :
      Array.isArray(vr.uniqueKeys) ? vr.uniqueKeys : [];

    setFormData({
      name: config.name,
      code: config.code || '',
      formats: formats.join(','),
      columnDefs,
      uniqueKey,
      rejectDuplicates: vr.rejectDuplicates ?? true,
      ignoreEmptyLines: vr.ignoreEmptyLines ?? true,
      dataRange: vr.dataRange || 'A1:Z1000',
    });
    setShowDialog(true);
  };

  // ── Suppression ───────────────────────────────────────────────────────────

  const handleDelete = async (name: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette configuration ?')) return;
    try {
      await apiCall(`/config/file-types/${name}`, { method: 'DELETE' });
      toast.success('Configuration supprimée');
      loadConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // ── Helpers formulaire ────────────────────────────────────────────────────

  const resetForm = () => {
    setEditingConfig(null);
    setFormData({
      name: '', code: '', formats: 'csv,xlsx',
      columnDefs: [], uniqueKey: [],
      rejectDuplicates: true, ignoreEmptyLines: true, dataRange: 'A1:Z1000',
    });
  };

  const addColumn = () =>
    setFormData(prev => ({
      ...prev,
      columnDefs: [...prev.columnDefs, { name: '', required: true, type: 'text' }],
    }));

  const removeColumn = (index: number) =>
    setFormData(prev => {
      const removed = prev.columnDefs[index]?.name;
      return {
        ...prev,
        columnDefs: prev.columnDefs.filter((_, i) => i !== index),
        uniqueKey: prev.uniqueKey.filter(k => k !== removed),
      };
    });

  const updateColumn = (index: number, field: keyof ColumnDef, value: any) =>
    setFormData(prev => {
      const defs = [...prev.columnDefs];
      const oldName = defs[index]?.name;
      defs[index] = { ...defs[index], [field]: value };
      const uniqueKey =
        field === 'name' && oldName && prev.uniqueKey.includes(oldName)
          ? prev.uniqueKey.map(k => (k === oldName ? value : k))
          : prev.uniqueKey;
      return { ...prev, columnDefs: defs, uniqueKey };
    });

  const toggleUniqueKey = (colName: string) => {
    if (!colName) return;
    setFormData(prev => ({
      ...prev,
      uniqueKey: prev.uniqueKey.includes(colName)
        ? prev.uniqueKey.filter(k => k !== colName)
        : [...prev.uniqueKey, colName],
    }));
  };

  const namedColumns = formData.columnDefs.filter(c => c.name.trim());

  // ─── Rendu ─────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Types de fichiers</h1>
        <p className="text-muted-foreground mt-2">
          Définissez les types de fichiers acceptés, leurs colonnes et leurs règles de validation
        </p>
      </div>

      {/* ── Table de liste ────────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Configuration des types</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter un type
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {configs.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Code SQL</TableHead>
                  <TableHead>Formats</TableHead>
                  <TableHead>Colonnes déclarées</TableHead>
                  <TableHead>Clé d'unicité</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {configs.map(config => {
                  const formats = Array.isArray(config.formats) ? config.formats :
                                  Array.isArray(config.extensions) ? config.extensions : [];
                  const vr = config.validationRules || {};
                  const colDefs: any[] = Array.isArray(vr.columnDefs) ? vr.columnDefs : [];
                  const colNames: string[] = colDefs.length > 0
                    ? colDefs.map((c: any) => c.name)
                    : (Array.isArray(vr.requiredColumns) ? vr.requiredColumns : []);
                  const uniqueKey: string[] =
                    Array.isArray(vr.uniqueKey) ? vr.uniqueKey :
                    Array.isArray(vr.uniqueKeys) ? vr.uniqueKeys : [];

                  const isProtected = config.protected || config.isProtected || false;

                  return (
                    <TableRow key={config.id ?? config.name}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {config.name}
                          {isProtected && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-xs font-normal" title="Configuration protégée — non supprimable">
                              <Lock className="w-2.5 h-2.5" />
                              Protégé
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {config.code ? (
                          <span className="px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded font-mono text-xs font-semibold">
                            {config.code}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {formats.map((f: string) => (
                            <span key={f} className="px-2 py-0.5 bg-muted rounded text-xs">
                              .{f.replace(/^\./, '')}
                            </span>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {colNames.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {colNames.slice(0, 4).map(n => (
                              <span key={n} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-xs">{n}</span>
                            ))}
                            {colNames.length > 4 && (
                              <span className="text-xs text-muted-foreground">+{colNames.length - 4}</span>
                            )}
                          </div>
                        ) : <span className="text-muted-foreground text-xs">—</span>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {uniqueKey.length > 0 ? (
                          <div className="flex items-center gap-1">
                            <Key className="w-3 h-3 text-amber-600 shrink-0" />
                            <span className="text-xs text-amber-700 font-medium">{uniqueKey.join(' + ')}</span>
                          </div>
                        ) : <span className="text-muted-foreground text-xs">—</span>}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button size="sm" variant="ghost" onClick={() => handleEdit(config)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                          {!isProtected && (
                            <Button size="sm" variant="ghost" onClick={() => handleDelete(config.name)}>
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <FileType className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun type de fichier configuré</p>
              <p className="text-sm mt-2">Ajoutez votre premier type de fichier</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Dialog ────────────────────────────────────────────────────────── */}
      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-4xl max-h-[92vh] overflow-auto z-50 shadow-2xl">
            <Dialog.Title className="text-xl font-bold mb-6">
              {editingConfig ? 'Modifier le type de fichier' : 'Nouveau type de fichier'}
            </Dialog.Title>

            <div className="space-y-8">

              {/* ── 1. Identification ── */}
              <section>
                <SectionTitle>Identification</SectionTitle>
                <div className="grid grid-cols-3 gap-4 mt-3">
                  <Input
                    label="Nom du type *"
                    placeholder="Ex : Swift, TTHU, Transactions"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    disabled={!!editingConfig}
                  />
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Code SQL <span className="text-muted-foreground font-normal">(référence unique dans les requêtes)</span>
                    </label>
                    <input
                      type="text"
                      className="w-full border border-border rounded px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-1 focus:ring-primary"
                      placeholder="Ex : EURX, SWIFT_CI, TTHU"
                      value={formData.code}
                      onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Utilisé dans SQL : <code className="font-mono">FROM "{formData.code || 'CODE'}"</code>
                    </p>
                  </div>
                  <Input
                    label="Formats acceptés (séparés par virgule)"
                    placeholder="csv,xlsx,xls"
                    value={formData.formats}
                    onChange={e => setFormData({ ...formData, formats: e.target.value })}
                  />
                </div>
              </section>

              {/* ── 2. Définition des colonnes ── */}
              <section>
                <div className="flex items-end justify-between border-b pb-2">
                  <div>
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Définition des colonnes
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Déclarez chaque colonne : nom, caractère obligatoire, type de donnée et format attendu
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={addColumn}>
                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                    Ajouter une colonne
                  </Button>
                </div>

                {formData.columnDefs.length === 0 ? (
                  <div className="mt-3 text-center py-8 border-2 border-dashed border-border rounded-lg text-muted-foreground">
                    <p className="text-sm">Aucune colonne déclarée</p>
                    <p className="text-xs mt-1">Cliquez sur « Ajouter une colonne » pour commencer</p>
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto rounded-md border border-border">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="bg-muted/60 text-xs text-muted-foreground">
                          <th className="text-left px-3 py-2 font-medium w-44">Nom colonne</th>
                          <th className="text-center px-3 py-2 font-medium w-24">Obligatoire</th>
                          <th className="text-left px-3 py-2 font-medium w-36">Type</th>
                          <th className="text-left px-3 py-2 font-medium w-52">Format / Motif</th>
                          <th className="text-left px-3 py-2 font-medium">Description (optionnel)</th>
                          <th className="w-8 px-2"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {formData.columnDefs.map((col, idx) => (
                          <tr key={idx} className="hover:bg-muted/20">
                            {/* Nom */}
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                className="w-full border border-border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                                placeholder="nom_colonne"
                                value={col.name}
                                onChange={e => updateColumn(idx, 'name', e.target.value)}
                              />
                            </td>
                            {/* Obligatoire */}
                            <td className="px-2 py-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={col.required}
                                onChange={e => updateColumn(idx, 'required', e.target.checked)}
                                className="w-4 h-4 accent-primary"
                              />
                            </td>
                            {/* Type */}
                            <td className="px-2 py-1.5">
                              <select
                                className="w-full border border-border rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                                value={col.type}
                                onChange={e => updateColumn(idx, 'type', e.target.value)}
                              >
                                {COLUMN_TYPES.map(t => (
                                  <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                              </select>
                            </td>
                            {/* Format / motif */}
                            <td className="px-2 py-1.5">
                              {col.type === 'date' && (
                                <select
                                  className="w-full border border-border rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                                  value={col.format || 'DD/MM/YYYY'}
                                  onChange={e => updateColumn(idx, 'format', e.target.value)}
                                >
                                  {DATE_FORMATS.map(f => <option key={f} value={f}>{f}</option>)}
                                </select>
                              )}
                              {col.type === 'boolean' && (
                                <select
                                  className="w-full border border-border rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                                  value={col.format || 'true/false'}
                                  onChange={e => updateColumn(idx, 'format', e.target.value)}
                                >
                                  {BOOLEAN_FORMATS.map(f => <option key={f} value={f}>{f}</option>)}
                                </select>
                              )}
                              {col.type === 'decimal' && (
                                <select
                                  className="w-full border border-border rounded px-2 py-1 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                                  value={col.format || 'dot'}
                                  onChange={e => updateColumn(idx, 'format', e.target.value)}
                                >
                                  {DECIMAL_FORMATS.map(f => (
                                    <option key={f.value} value={f.value}>{f.label}</option>
                                  ))}
                                </select>
                              )}
                              {col.type === 'regex' && (
                                <input
                                  type="text"
                                  className="w-full border border-border rounded px-2 py-1 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                                  placeholder="^[A-Z]{3}\d{6}$"
                                  value={col.pattern || ''}
                                  onChange={e => updateColumn(idx, 'pattern', e.target.value)}
                                />
                              )}
                              {['text', 'integer', 'email'].includes(col.type) && (
                                <span className="text-xs text-muted-foreground px-2">—</span>
                              )}
                            </td>
                            {/* Description */}
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                className="w-full border border-border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                                placeholder="Ex : Date de la transaction"
                                value={col.description || ''}
                                onChange={e => updateColumn(idx, 'description', e.target.value)}
                              />
                            </td>
                            {/* Supprimer */}
                            <td className="px-2 py-1.5">
                              <button
                                onClick={() => removeColumn(idx)}
                                className="text-muted-foreground hover:text-destructive p-0.5 rounded transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Légende rapide */}
                {formData.columnDefs.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <span>• <strong>Date / Booléen / Décimal</strong> : le format est vérifié ligne par ligne à l'import</span>
                    <span>• <strong>Regex</strong> : motif personnalisé appliqué à chaque valeur</span>
                    <span>• <strong>Texte / Entier / E-mail</strong> : validation de type standard</span>
                  </div>
                )}
              </section>

              {/* ── 3. Clé d'unicité ── */}
              <section>
                <div className="border-b pb-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-amber-600" />
                    Clé d'unicité
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Colonnes formant la clé composite unique d'une ligne — utilisée pour détecter les doublons lors de l'import.
                  </p>
                </div>

                {namedColumns.length === 0 ? (
                  <div className="mt-3 bg-amber-50 border border-amber-200 rounded-md px-4 py-3 text-sm text-amber-700">
                    Déclarez d'abord des colonnes ci-dessus pour pouvoir définir la clé d'unicité.
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {namedColumns.map(col => {
                        const active = formData.uniqueKey.includes(col.name);
                        const typeLabel = COLUMN_TYPES.find(t => t.value === col.type)?.label ?? col.type;
                        return (
                          <label
                            key={col.name}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full border cursor-pointer text-sm select-none transition-colors ${
                              active
                                ? 'bg-amber-100 border-amber-400 text-amber-800 font-medium'
                                : 'bg-muted/40 border-border text-muted-foreground hover:border-amber-300 hover:text-foreground'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={active}
                              onChange={() => toggleUniqueKey(col.name)}
                            />
                            {active && <Key className="w-3 h-3 shrink-0" />}
                            <span>{col.name}</span>
                            <span className="text-xs opacity-60">({typeLabel})</span>
                          </label>
                        );
                      })}
                    </div>

                    {formData.uniqueKey.length > 0 ? (
                      <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 text-xs text-amber-800">
                        <Key className="w-3.5 h-3.5 shrink-0" />
                        <span>Clé composite : <strong>{formData.uniqueKey.join(' + ')}</strong></span>
                        <span className="ml-auto text-amber-600">
                          {formData.uniqueKey.length === 1 ? 'Unicité simple' : 'Unicité composite'}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        Aucune colonne sélectionnée — les doublons ne seront pas détectés par clé composite.
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* ── 4. Options de validation ── */}
              <section>
                <SectionTitle>Options de validation</SectionTitle>
                <div className="mt-3 grid grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.rejectDuplicates}
                        onChange={e => setFormData({ ...formData, rejectDuplicates: e.target.checked })}
                        className="w-4 h-4 accent-primary"
                      />
                      <span className="text-sm">Rejeter les doublons</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.ignoreEmptyLines}
                        onChange={e => setFormData({ ...formData, ignoreEmptyLines: e.target.checked })}
                        className="w-4 h-4 accent-primary"
                      />
                      <span className="text-sm">Ignorer les lignes vides</span>
                    </label>
                  </div>
                  <Input
                    label="Plage de données"
                    placeholder="A1:Z1000"
                    value={formData.dataRange}
                    onChange={e => setFormData({ ...formData, dataRange: e.target.value })}
                  />
                </div>
              </section>

            </div>

            {/* ── Boutons ── */}
            <div className="flex gap-3 justify-end pt-6 mt-6 border-t">
              <Button variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                Annuler
              </Button>
              <Button onClick={handleSave} disabled={!formData.name.trim()}>
                {editingConfig ? 'Mettre à jour' : 'Créer le type'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

// ─── Sous-composant titre de section ─────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b pb-2">
      {children}
    </h3>
  );
}
