import React, { useEffect, useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { apiCall } from '../../../lib/api';
import {
  Search, Database, Eye, Trash2, FileText, Download, Calendar,
  Globe, User, Layers, ChevronRight, ArrowLeft, BarChart3,
} from 'lucide-react';
import { toast } from 'sonner';
import * as Dialog from '@radix-ui/react-dialog';

type TabType = 'all' | 'files' | 'sources' | 'bytype';

// ── Helpers ──────────────────────────────────────────────────────────────────

const isExternalSource = (imp: any) =>
  imp.fileType === 'database' || imp.fileType === 'api';

const sourceLabel = (fileType: string): string => {
  if (fileType === 'database') return 'Base de données';
  if (fileType === 'api')      return 'API externe';
  return fileType ?? '—';
};

const SourceIcon = ({ fileType, className }: { fileType: string; className?: string }) => {
  if (fileType === 'database') return <Database className={className} />;
  if (fileType === 'api')      return <Globe className={className} />;
  return <FileText className={className} />;
};

const formatDate = (raw?: string | null, withTime = false): string => {
  if (!raw) return '—';
  try {
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    return withTime ? d.toLocaleString('fr-FR') : d.toLocaleDateString('fr-FR');
  } catch { return raw; }
};

const userLabel = (importedBy: any): string => {
  if (!importedBy) return 'Système';
  if (typeof importedBy === 'string') return importedBy;
  return importedBy.email ?? importedBy.id ?? 'Système';
};

const exportRowsToCSV = (rows: any[], filename: string) => {
  if (!rows.length) { toast.error('Aucune donnée à exporter'); return; }
  const cols = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
  const csv = [
    cols.join(','),
    ...rows.map(r =>
      cols.map(c => {
        const v = r[c] ?? '';
        const s = String(v);
        return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(',')
    ),
  ].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = filename;
  a.click();
  toast.success('Export CSV terminé');
};

// ── Composant principal ───────────────────────────────────────────────────────

export function DataVisualization() {
  const [allImports, setAllImports]       = useState<any[]>([]);
  const [fileTypeConfigs, setFileTypeConfigs] = useState<any[]>([]);
  const [activeTab, setActiveTab]         = useState<TabType>('all');
  const [searchTerm, setSearchTerm]       = useState('');
  const [selectedType, setSelectedType]   = useState<string | null>(null);
  const [previewImport, setPreviewImport] = useState<any>(null);
  const [showPreview, setShowPreview]     = useState(false);
  const [deleteTarget, setDeleteTarget]   = useState<any>(null);
  const [showDelete, setShowDelete]       = useState(false);
  const [loading, setLoading]             = useState(true);

  useEffect(() => {
    loadImports();
    loadFileTypeConfigs();
  }, []);

  const loadImports = async () => {
    setLoading(true);
    try {
      const r = await apiCall('/imports');
      setAllImports(r.imports ?? []);
    } catch (e: any) {
      console.error(e);
      setAllImports([]);
    } finally {
      setLoading(false);
    }
  };

  const loadFileTypeConfigs = async () => {
    try {
      const r = await apiCall('/config/file-types');
      setFileTypeConfigs(r.configs ?? []);
    } catch {}
  };

  // ── Computed ─────────────────────────────────────────────────────────────

  // Imports filtrés pour les onglets Tous / Fichiers / Sources
  const displayImports = useMemo(() => {
    let list = allImports;
    if (activeTab === 'files')   list = list.filter(i => !isExternalSource(i));
    if (activeTab === 'sources') list = list.filter(i => isExternalSource(i));
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(i =>
        (i.fileName ?? '').toLowerCase().includes(q) ||
        (i.fileType ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [allImports, activeTab, searchTerm]);

  // Regroupement par fileType pour l'onglet "Par type"
  const importsByType = useMemo(() => {
    const map: Record<string, any[]> = {};
    allImports.forEach(imp => {
      const t = imp.fileType ?? 'inconnu';
      (map[t] ??= []).push(imp);
    });
    return map;
  }, [allImports]);

  // Groupes triés par nombre de lignes décroissant
  const typeGroups = useMemo(() =>
    Object.entries(importsByType)
      .map(([fileType, imports]) => ({
        fileType,
        imports,
        totalRows: imports.reduce((s, i) => s + (i.rowCount ?? 0), 0),
        lastDate: imports
          .map(i => i.importDate)
          .filter(Boolean)
          .sort()
          .pop() ?? null,
      }))
      .sort((a, b) => b.totalRows - a.totalRows),
    [importsByType]
  );

  // Données consolidées pour le type sélectionné
  // Chaque ligne conserve ses colonnes d'origine + 3 colonnes de traçabilité
  const consolidatedData = useMemo(() => {
    if (!selectedType) return [];
    const rows: any[] = [];
    (importsByType[selectedType] ?? []).forEach(imp => {
      (imp.data ?? []).forEach((row: any) => {
        rows.push({
          ...row,
          '_Fichier source': imp.fileName,
          '_Date intégration': formatDate(imp.importDate),
          '_Intégré par': userLabel(imp.importedBy),
        });
      });
    });
    return rows;
  }, [selectedType, importsByType]);

  // Ensemble des colonnes du tableau consolidé (union de toutes les lignes)
  const consolidatedColumns = useMemo(() => {
    const cols = new Set<string>();
    consolidatedData.slice(0, 200).forEach(r => Object.keys(r).forEach(k => cols.add(k)));
    return Array.from(cols);
  }, [consolidatedData]);

  // Compteurs pour les badges des onglets
  const countAll     = allImports.length;
  const countFiles   = allImports.filter(i => !isExternalSource(i)).length;
  const countSources = allImports.filter(i => isExternalSource(i)).length;

  const tabs: { id: TabType; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'all',     label: 'Tous',              count: countAll,           icon: <Layers className="w-4 h-4" /> },
    { id: 'files',   label: 'Fichiers importés', count: countFiles,         icon: <FileText className="w-4 h-4" /> },
    { id: 'sources', label: 'Sources de données',count: countSources,       icon: <Database className="w-4 h-4" /> },
    { id: 'bytype',  label: 'Par type',           count: typeGroups.length,  icon: <BarChart3 className="w-4 h-4" /> },
  ];

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await apiCall(`/imports/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(`"${deleteTarget.fileName}" supprimé`);
      setShowDelete(false);
      setDeleteTarget(null);
      loadImports();
    } catch (e: any) {
      toast.error(`Erreur : ${e.message}`);
    }
  };

  // ── Rendu ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <p className="text-muted-foreground">Chargement…</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* Entête */}
      <div className="mb-6 lg:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold">Visualisation des données</h1>
        <p className="text-muted-foreground mt-2">
          Consultez, consolidez et exportez les données intégrées
        </p>
      </div>

      {/* Onglets */}
      <div className="flex gap-1 mb-6 border-b border-border overflow-x-auto">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); setSelectedType(null); }}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 text-sm font-medium rounded-t-md transition-colors border-b-2 -mb-px shrink-0 whitespace-nowrap
              ${activeTab === tab.id
                ? 'border-primary text-primary bg-primary/5'
                : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold
              ${activeTab === tab.id ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* ── Onglet "Par type" ────────────────────────────────────────────── */}
      {activeTab === 'bytype' && (
        <div className="space-y-6">
          {allImports.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Aucune donnée intégrée
              </CardContent>
            </Card>
          ) : selectedType ? (
            /* ── Vue consolidée d'un type ────────────────────────────────── */
            <div className="space-y-4">
              {/* Entête vue consolidée */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Button variant="outline" size="sm" onClick={() => setSelectedType(null)}>
                    <ArrowLeft className="w-4 h-4 mr-1" />
                    Retour
                  </Button>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold truncate">Vue consolidée — {selectedType}</h2>
                    <p className="text-sm text-muted-foreground">
                      {(importsByType[selectedType] ?? []).length} fichier(s) •{' '}
                      {consolidatedData.length.toLocaleString('fr-FR')} lignes
                    </p>
                  </div>
                </div>
                <Button
                  className="self-start sm:self-auto"
                  onClick={() => exportRowsToCSV(
                    consolidatedData,
                    `consolidé_${selectedType}_${new Date().toISOString().slice(0,10)}.csv`
                  )}
                >
                  <Download className="w-4 h-4 mr-2" />
                  <span className="hidden sm:inline">Exporter tout ({consolidatedData.length.toLocaleString('fr-FR')} lignes)</span>
                  <span className="sm:hidden">Exporter CSV</span>
                </Button>
              </div>

              {/* Sources incluses */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Fichiers sources inclus</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="space-y-2">
                    {(importsByType[selectedType] ?? []).map(imp => (
                      <div key={imp.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-2 bg-muted/50 rounded-md text-sm gap-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <SourceIcon fileType={imp.fileType} className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                          <span className="font-medium truncate">{imp.fileName}</span>
                        </div>
                        <div className="flex items-center gap-2 sm:gap-4 text-muted-foreground flex-wrap">
                          <span className="whitespace-nowrap">{(imp.rowCount ?? 0).toLocaleString('fr-FR')} lignes</span>
                          <span className="whitespace-nowrap">{formatDate(imp.importDate)}</span>
                          <span className="truncate max-w-[120px]">{userLabel(imp.importedBy)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Tableau de données consolidées */}
              {consolidatedData.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-muted-foreground">
                    Aucune donnée dans ces imports
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">
                        Données consolidées
                        {consolidatedData.length > 200 && (
                          <span className="ml-2 text-sm font-normal text-muted-foreground">
                            (affichage des 200 premières lignes sur {consolidatedData.length.toLocaleString('fr-FR')})
                          </span>
                        )}
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="border border-border rounded-md overflow-auto max-h-[500px]">
                      <Table>
                        <TableHeader className="sticky top-0 bg-white z-10">
                          <TableRow>
                            <TableHead className="w-12 bg-muted text-center">#</TableHead>
                            {consolidatedColumns.map(col => (
                              <TableHead
                                key={col}
                                className={`bg-muted font-semibold whitespace-nowrap
                                  ${col.startsWith('_') ? 'text-blue-700 italic' : ''}`}
                              >
                                {col}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {consolidatedData.slice(0, 200).map((row, idx) => (
                            <TableRow key={idx} className={`hover:bg-muted/50 ${idx % 2 === 0 ? '' : 'bg-muted/20'}`}>
                              <TableCell className="text-center text-xs text-muted-foreground">{idx + 1}</TableCell>
                              {consolidatedColumns.map(col => (
                                <TableCell key={col} className="text-sm whitespace-nowrap max-w-[200px] truncate">
                                  {String(row[col] ?? '').substring(0, 80)}
                                  {String(row[col] ?? '').length > 80 && '…'}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : (
            /* ── Grille des types disponibles ────────────────────────────── */
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Sélectionnez un type de fichier pour voir l'ensemble des données importées dans une vue unifiée.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {typeGroups.map(group => {
                  const external = group.fileType === 'database' || group.fileType === 'api';
                  return (
                    <button
                      key={group.fileType}
                      onClick={() => setSelectedType(group.fileType)}
                      className="text-left"
                    >
                      <Card className="hover:shadow-md hover:border-primary/50 transition-all cursor-pointer h-full">
                        <CardContent className="py-5">
                          <div className="flex items-start justify-between mb-3">
                            <div className={`p-3 rounded-lg ${external ? 'bg-blue-100' : 'bg-primary/10'}`}>
                              <SourceIcon
                                fileType={group.fileType}
                                className={`w-6 h-6 ${external ? 'text-blue-600' : 'text-primary'}`}
                              />
                            </div>
                            <ChevronRight className="w-5 h-5 text-muted-foreground mt-1" />
                          </div>

                          <h3 className="font-bold text-lg">{group.fileType}</h3>
                          <p className="text-sm text-muted-foreground">{sourceLabel(group.fileType)}</p>

                          <div className="mt-4 grid grid-cols-2 gap-3">
                            <div className="bg-muted/50 rounded-md p-2 text-center">
                              <p className="text-xl font-bold text-primary">{group.imports.length}</p>
                              <p className="text-xs text-muted-foreground">fichier(s)</p>
                            </div>
                            <div className="bg-muted/50 rounded-md p-2 text-center">
                              <p className="text-xl font-bold text-primary">
                                {group.totalRows.toLocaleString('fr-FR')}
                              </p>
                              <p className="text-xs text-muted-foreground">lignes</p>
                            </div>
                          </div>

                          {group.lastDate && (
                            <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Dernière intégration : {formatDate(group.lastDate)}
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Onglets Tous / Fichiers / Sources ───────────────────────────── */}
      {activeTab !== 'bytype' && (
        <>
          {allImports.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Database className="w-16 h-16 mx-auto text-muted-foreground opacity-50 mb-4" />
                <p className="text-muted-foreground">Aucune donnée intégrée</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Importez des fichiers ou connectez une source depuis le module d'import
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {/* Barre de recherche */}
              <Card>
                <CardContent className="py-4">
                  <div className="relative">
                    <Input
                      placeholder="Rechercher par nom ou type…"
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                    />
                    <Search className="absolute right-3 top-3 w-4 h-4 text-muted-foreground" />
                  </div>
                </CardContent>
              </Card>

              {displayImports.length === 0 && (
                <Card>
                  <CardContent className="py-10 text-center text-muted-foreground">
                    Aucun enregistrement trouvé
                  </CardContent>
                </Card>
              )}

              {/* Liste des imports */}
              <div className="grid grid-cols-1 gap-4">
                {displayImports.map(imp => {
                  const external = isExternalSource(imp);
                  return (
                    <Card key={imp.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="py-4">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <div className={`p-2 sm:p-3 rounded-lg flex-shrink-0 ${external ? 'bg-blue-100' : 'bg-primary/10'}`}>
                              <SourceIcon
                                fileType={imp.fileType}
                                className={`w-5 h-5 sm:w-6 sm:h-6 ${external ? 'text-blue-600' : 'text-primary'}`}
                              />
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-semibold text-base sm:text-lg truncate">{imp.fileName}</h3>
                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0
                                  ${external ? 'bg-blue-100 text-blue-700' : 'bg-muted text-muted-foreground'}`}>
                                  {sourceLabel(imp.fileType)}
                                </span>
                                {imp.status && imp.status !== 'completed' && (
                                  <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium flex-shrink-0">
                                    {imp.status}
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
                                <div>
                                  <span className="text-muted-foreground">Lignes :</span>
                                  <span className="ml-1 font-medium">
                                    {imp.rowCount?.toLocaleString('fr-FR') ?? '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Colonnes :</span>
                                  <span className="ml-1 font-medium">
                                    {imp.columnCount ?? (imp.data?.[0] ? Object.keys(imp.data[0]).length : '—')}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                                  <span className="text-muted-foreground truncate">
                                    {formatDate(imp.importDate)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <User className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                                  <span
                                    className="text-muted-foreground truncate"
                                    title={userLabel(imp.importedBy)}
                                  >
                                    {userLabel(imp.importedBy)}
                                  </span>
                                </div>
                              </div>

                              {imp.errorMessage && (
                                <p className="mt-2 text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded">
                                  {imp.errorMessage}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex gap-2 flex-shrink-0 self-end sm:self-start">
                            <Button size="sm" variant="outline" onClick={() => { setPreviewImport(imp); setShowPreview(true); }} title="Prévisualiser">
                              <Eye className="w-4 h-4" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => exportRowsToCSV(imp.data ?? [], `${imp.fileName}_export.csv`)} title="Exporter en CSV">
                              <Download className="w-4 h-4" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => { setDeleteTarget(imp); setShowDelete(true); }} className="text-destructive hover:text-destructive" title="Supprimer">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Statistiques */}
              <Card className="bg-gradient-to-br from-primary/5 to-primary/10">
                <CardContent className="py-4">
                  <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center">
                    <div>
                      <p className="text-xl sm:text-3xl font-bold text-primary">{displayImports.length}</p>
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        {activeTab === 'all'     && 'Intégrations totales'}
                        {activeTab === 'files'   && 'Fichiers importés'}
                        {activeTab === 'sources' && 'Sources connectées'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xl sm:text-3xl font-bold text-primary">
                        {displayImports.reduce((s, i) => s + (i.rowCount ?? 0), 0).toLocaleString('fr-FR')}
                      </p>
                      <p className="text-xs sm:text-sm text-muted-foreground">Lignes totales</p>
                    </div>
                    <div>
                      <p className="text-xl sm:text-3xl font-bold text-primary">
                        {new Set(displayImports.map(i => i.fileType)).size}
                      </p>
                      <p className="text-xs sm:text-sm text-muted-foreground">Types distincts</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* ── Dialog prévisualisation ──────────────────────────────────────── */}
      <Dialog.Root open={showPreview} onOpenChange={setShowPreview}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-6xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-1">
              Prévisualisation : {previewImport?.fileName}
            </Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground mb-4">
              {previewImport?.rowCount?.toLocaleString('fr-FR')} lignes •{' '}
              Intégré le {formatDate(previewImport?.importDate, true)} •{' '}
              Par {userLabel(previewImport?.importedBy)}
            </Dialog.Description>

            {previewImport?.data?.length > 0 ? (
              <>
                <div className="grid grid-cols-4 gap-3 mb-4">
                  <div className="bg-blue-50 p-3 rounded-md">
                    <p className="text-xs text-blue-600 font-medium">Lignes</p>
                    <p className="text-lg font-bold text-blue-900">
                      {previewImport.data.length.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div className="bg-green-50 p-3 rounded-md">
                    <p className="text-xs text-green-600 font-medium">Colonnes</p>
                    <p className="text-lg font-bold text-green-900">
                      {Object.keys(previewImport.data[0]).length}
                    </p>
                  </div>
                  <div className="bg-purple-50 p-3 rounded-md">
                    <p className="text-xs text-purple-600 font-medium">Source</p>
                    <p className="text-lg font-bold text-purple-900">{sourceLabel(previewImport.fileType)}</p>
                  </div>
                  <div className="bg-orange-50 p-3 rounded-md">
                    <p className="text-xs text-orange-600 font-medium">ID</p>
                    <p className="text-sm font-mono text-orange-900 truncate" title={previewImport.id}>
                      {String(previewImport.id).substring(0, 8)}…
                    </p>
                  </div>
                </div>

                <div className="mb-4 p-3 bg-muted rounded-md">
                  <p className="text-sm font-medium mb-2">Colonnes :</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.keys(previewImport.data[0]).map(col => (
                      <span key={col} className="bg-white px-2 py-1 rounded text-xs font-mono border">{col}</span>
                    ))}
                  </div>
                </div>

                <div className="border border-border rounded-md overflow-auto max-h-[400px]">
                  <Table>
                    <TableHeader className="sticky top-0 bg-white z-10">
                      <TableRow>
                        <TableHead className="w-12 bg-muted">#</TableHead>
                        {Object.keys(previewImport.data[0]).map(k => (
                          <TableHead key={k} className="bg-muted font-semibold">{k}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {previewImport.data.slice(0, 100).map((row: any, idx: number) => (
                        <TableRow key={idx} className="hover:bg-muted/50">
                          <TableCell className="font-medium text-muted-foreground text-xs">{idx + 1}</TableCell>
                          {Object.values(row).map((val: any, i) => (
                            <TableCell key={i} className="text-sm">
                              {String(val ?? '').substring(0, 50)}
                              {String(val ?? '').length > 50 && '…'}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {previewImport.data.length > 100 && (
                  <p className="text-xs text-muted-foreground mt-2 text-center">
                    100 premières lignes sur {previewImport.data.length.toLocaleString('fr-FR')}
                  </p>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-muted-foreground">Aucune donnée à afficher</div>
            )}

            <div className="flex gap-2 justify-end mt-6 pt-4 border-t">
              <Button variant="outline" onClick={() => exportRowsToCSV(previewImport?.data ?? [], `${previewImport?.fileName}_export.csv`)}>
                <Download className="w-4 h-4 mr-2" />Exporter en CSV
              </Button>
              <Button onClick={() => setShowPreview(false)}>Fermer</Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ── Dialog suppression ───────────────────────────────────────────── */}
      <Dialog.Root open={showDelete} onOpenChange={setShowDelete}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-md z-50">
            <Dialog.Title className="text-xl font-bold mb-2 text-destructive">
              Confirmer la suppression
            </Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground mb-4">
              Cette action est irréversible
            </Dialog.Description>
            {deleteTarget && (
              <div className="bg-destructive/10 border border-destructive/20 rounded-md p-4 mb-4">
                <p className="font-semibold">{deleteTarget.fileName}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {deleteTarget.rowCount?.toLocaleString('fr-FR')} lignes •{' '}
                  Intégré le {formatDate(deleteTarget.importDate)}
                </p>
              </div>
            )}
            <div className="bg-amber-50 border border-amber-200 rounded-md p-3 mb-4">
              <p className="text-xs text-amber-800">
                <strong>Attention :</strong> La suppression peut affecter les calculs et rapports utilisant ces données.
              </p>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowDelete(false)}>Annuler</Button>
              <Button variant="destructive" onClick={handleDeleteConfirm}>
                <Trash2 className="w-4 h-4 mr-2" />Supprimer définitivement
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
