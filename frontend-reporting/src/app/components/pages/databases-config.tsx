import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import {
  Database, Plus, Edit, Trash2, CheckCircle, XCircle,
  RefreshCw, Lock, Table2, ChevronDown, ChevronRight,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

interface TableRow { table_schema: string; table_name: string; table_type: string; }

// ── Helpers ───────────────────────────────────────────────────────────────────

const getDefaultPort = (type: string) => {
  if (type === 'mysql')     return '3306';
  if (type === 'sqlserver') return '1433';
  return '5432';
};

const DB_LABELS: Record<string, string> = {
  postgresql: 'PostgreSQL',
  mysql:      'MySQL',
  sqlserver:  'SQL Server',
};

const DB_COLORS: Record<string, string> = {
  postgresql: 'bg-blue-100 text-blue-700',
  mysql:      'bg-orange-100 text-orange-700',
  sqlserver:  'bg-red-100 text-red-700',
};

// Reconstruit un Set<"schema.table"> depuis le tableau selectedTables de la config
const toSelectionSet = (arr: any[]): Set<string> =>
  new Set((arr ?? []).map((t: any) => `${t.schema}.${t.table}`));

// Convertit le Set en tableau pour le payload
const toSelectionArray = (set: Set<string>) =>
  Array.from(set).map(key => {
    const dot = key.indexOf('.');
    return { schema: key.slice(0, dot), table: key.slice(dot + 1) };
  });

// ── Composant principal ───────────────────────────────────────────────────────

export function DatabasesConfig() {
  const [dbConfigs,      setDbConfigs]      = useState<any[]>([]);
  const [showDialog,     setShowDialog]     = useState(false);
  const [editingConfig,  setEditingConfig]  = useState<any>(null);
  const [testing,        setTesting]        = useState(false);
  const [loadingTables,  setLoadingTables]  = useState(false);
  const [availableTables,setAvailableTables]= useState<TableRow[]>([]);
  const [selectedTables, setSelectedTables] = useState<Set<string>>(new Set());
  // Pour l'accordéon : schémas ouverts
  const [openSchemas,    setOpenSchemas]    = useState<Set<string>>(new Set());

  const [formData, setFormData] = useState({
    name:              '',
    type:              'postgresql',
    host:              '',
    port:              '5432',
    database:          '',
    username:          '',
    passwordEncrypted: '',
    ssl:               true,
    connectionTimeout: '30',
    description:       '',
  });

  useEffect(() => { loadDbConfigs(); }, []);

  const loadDbConfigs = async () => {
    try {
      const result = await apiCall('/config/databases');
      setDbConfigs(result.configs || []);
    } catch (error: any) {
      if (!error.message?.includes('non implémenté')) {
        console.error('Load database configs error:', error.message);
      }
      setDbConfigs([]);
    }
  };

  // ── Tables groupées par schéma ──────────────────────────────────────────────

  const tablesBySchema = useMemo(() => {
    const map: Record<string, TableRow[]> = {};
    availableTables.forEach(t => {
      (map[t.table_schema] ??= []).push(t);
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [availableTables]);

  // ── Actions sur les tables ──────────────────────────────────────────────────

  const toggleTable = (schema: string, table: string) => {
    const key = `${schema}.${table}`;
    setSelectedTables(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const toggleSchema = (schema: string, tables: TableRow[]) => {
    const keys = tables.map(t => `${t.table_schema}.${t.table_name}`);
    const allSelected = keys.every(k => selectedTables.has(k));
    setSelectedTables(prev => {
      const next = new Set(prev);
      allSelected ? keys.forEach(k => next.delete(k)) : keys.forEach(k => next.add(k));
      return next;
    });
  };

  const toggleSchemaOpen = (schema: string) => {
    setOpenSchemas(prev => {
      const next = new Set(prev);
      next.has(schema) ? next.delete(schema) : next.add(schema);
      return next;
    });
  };

  // ── Chargement des tables (ad-hoc, avant sauvegarde) ───────────────────────

  const browseTables = async () => {
    if (!formData.host || !formData.database || !formData.username) {
      toast.error('Renseignez hôte, base de données et utilisateur avant de charger les tables');
      return;
    }
    setLoadingTables(true);
    try {
      const result = await apiCall('/config/databases/tables', {
        method: 'POST',
        body: JSON.stringify({
          type:     formData.type,
          host:     formData.host,
          port:     parseInt(formData.port),
          database: formData.database,
          username: formData.username,
          password: formData.passwordEncrypted,
          ssl:      formData.ssl,
        }),
      });
      if (result.success) {
        setAvailableTables(result.tables ?? []);
        // Ouvrir tous les schémas par défaut
        const schemas = new Set<string>((result.tables ?? []).map((t: TableRow) => t.table_schema));
        setOpenSchemas(schemas);
        toast.success(`${result.tables?.length ?? 0} table(s) disponible(s)`);
      } else {
        toast.error('Chargement des tables échoué : ' + result.error);
      }
    } catch (error: any) {
      toast.error('Erreur : ' + error.message);
    } finally {
      setLoadingTables(false);
    }
  };

  // ── Test de connexion ───────────────────────────────────────────────────────

  const testConnection = async () => {
    if (!formData.host || !formData.database || !formData.username) {
      toast.error('Veuillez renseigner les informations de connexion');
      return;
    }
    setTesting(true);
    try {
      const result = await apiCall('/config/databases/test', {
        method: 'POST',
        body: JSON.stringify({
          type:     formData.type,
          host:     formData.host,
          port:     parseInt(formData.port),
          database: formData.database,
          username: formData.username,
          password: formData.passwordEncrypted,
          ssl:      formData.ssl,
        }),
      });
      if (result.success) {
        toast.success(`Connexion réussie ! ${result.version ? '— ' + result.version.substring(0, 60) : ''}`);
      } else {
        toast.error('Échec de la connexion : ' + result.error);
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setTesting(false);
    }
  };

  // ── Sauvegarde ─────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!formData.name || !formData.host || !formData.database || !formData.username) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }
    try {
      const method = editingConfig ? 'PUT' : 'POST';
      const url    = editingConfig
        ? `/config/databases/${editingConfig.id}`
        : '/config/databases';

      const payload = {
        ...formData,
        port:              parseInt(formData.port),
        connectionTimeout: parseInt(formData.connectionTimeout),
        selectedTables:    toSelectionArray(selectedTables),
      };

      await apiCall(url, { method, body: JSON.stringify(payload) });
      toast.success(editingConfig ? 'Base de données mise à jour' : 'Base de données ajoutée');
      setShowDialog(false);
      resetForm();
      loadDbConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  // ── Édition ────────────────────────────────────────────────────────────────

  const handleEdit = (config: any) => {
    setEditingConfig(config);
    setFormData({
      name:              config.name,
      type:              config.type,
      host:              config.host,
      port:              config.port?.toString() || getDefaultPort(config.type),
      database:          config.database,
      username:          config.username,
      passwordEncrypted: '',
      ssl:               config.ssl !== false,
      connectionTimeout: config.connectionTimeout?.toString() || '30',
      description:       config.description || '',
    });
    // Restaurer les tables sélectionnées
    setSelectedTables(toSelectionSet(config.selectedTables || []));
    setAvailableTables([]);
    setOpenSchemas(new Set());
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette connexion ?')) return;
    try {
      await apiCall(`/config/databases/${id}`, { method: 'DELETE' });
      toast.success('Connexion supprimée');
      loadDbConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '', type: 'postgresql', host: '', port: '5432',
      database: '', username: '', passwordEncrypted: '',
      ssl: true, connectionTimeout: '30', description: '',
    });
    setEditingConfig(null);
    setAvailableTables([]);
    setSelectedTables(new Set());
    setOpenSchemas(new Set());
  };

  const handleTypeChange = (type: string) => {
    setFormData({ ...formData, type, port: getDefaultPort(type) });
    setAvailableTables([]);
    setSelectedTables(new Set());
  };

  // ── Rendu ──────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Bases de données</h1>
        <p className="text-muted-foreground mt-2">
          Configurez les connexions aux bases de données et sélectionnez les tables sources
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Configuration des bases de données</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter une base de données
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {dbConfigs.length > 0 ? (
            <div className="space-y-4">
              {dbConfigs.map((config) => (
                <div key={config.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start gap-3">
                      <Database className="w-5 h-5 text-primary mt-0.5" />
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold">{config.name}</h3>
                          <span className={`px-2 py-1 rounded text-xs font-medium
                            ${DB_COLORS[config.type] || 'bg-gray-100 text-gray-700'}`}>
                            {DB_LABELS[config.type] || config.type}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {config.host}:{config.port} / {config.database}
                        </p>
                        {config.description && (
                          <p className="text-xs text-muted-foreground mt-1">{config.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => handleEdit(config)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(config.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Utilisateur :</span>
                      <p className="font-medium">{config.username}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">SSL :</span>
                      <p className="font-medium flex items-center gap-1">
                        {config.ssl !== false ? (
                          <><Lock className="w-3 h-3 text-green-600" />Activé</>
                        ) : (
                          <><XCircle className="w-3 h-3 text-gray-400" />Désactivé</>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Statut :</span>
                      <p className="font-medium flex items-center gap-1">
                        {config.isActive ? (
                          <><CheckCircle className="w-4 h-4 text-green-600" />Active</>
                        ) : (
                          <><XCircle className="w-4 h-4 text-gray-400" />Inactive</>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Tables sélectionnées */}
                  {config.selectedTables && config.selectedTables.length > 0 && (
                    <div className="mt-3 pt-3 border-t">
                      <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
                        <Table2 className="w-3 h-3" />
                        {config.selectedTables.length} table(s) source(s) sélectionnée(s)
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {config.selectedTables.slice(0, 6).map((t: any) => (
                          <span
                            key={`${t.schema}.${t.table}`}
                            className="bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded font-mono"
                          >
                            {t.schema}.{t.table}
                          </span>
                        ))}
                        {config.selectedTables.length > 6 && (
                          <span className="text-xs text-muted-foreground italic">
                            +{config.selectedTables.length - 6} autre(s)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Database className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucune base de données configurée</p>
              <p className="text-sm mt-2">Ajoutez votre première connexion</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Dialog ajout / édition ─────────────────────────────────────────── */}
      <Dialog.Root open={showDialog} onOpenChange={(open) => { if (!open) { setShowDialog(false); resetForm(); } else setShowDialog(true); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-1">
              {editingConfig ? 'Modifier la base de données' : 'Nouvelle base de données'}
            </Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground mb-4">
              Configurez la connexion puis sélectionnez les tables à utiliser comme sources de données
            </Dialog.Description>

            <div className="space-y-4">
              {/* ── Informations de base ──────────────────────────────────── */}
              <Input
                label="Nom de la connexion *"
                placeholder="Ex: BDD Production BCEAO"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />

              <Select
                label="Type de base de données *"
                options={[
                  { value: 'postgresql', label: 'PostgreSQL' },
                  { value: 'mysql',      label: 'MySQL' },
                  { value: 'sqlserver',  label: 'SQL Server' },
                ]}
                value={formData.type}
                onChange={(e) => handleTypeChange(e.target.value)}
              />

              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <Input
                    label="Hôte / Serveur *"
                    placeholder="localhost ou 192.168.1.100"
                    value={formData.host}
                    onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                  />
                </div>
                <Input
                  label="Port *"
                  type="number"
                  value={formData.port}
                  onChange={(e) => setFormData({ ...formData, port: e.target.value })}
                />
              </div>

              <Input
                label="Nom de la base de données *"
                placeholder="Ex: bceao_reporting"
                value={formData.database}
                onChange={(e) => setFormData({ ...formData, database: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Nom d'utilisateur *"
                  placeholder="username"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                />
                <Input
                  label="Mot de passe"
                  type="password"
                  placeholder="••••••••"
                  value={formData.passwordEncrypted}
                  onChange={(e) => setFormData({ ...formData, passwordEncrypted: e.target.value })}
                />
              </div>

              <Input
                label="Description (optionnel)"
                placeholder="Description de la connexion"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />

              {/* ── Options avancées ──────────────────────────────────────── */}
              <div className="border rounded-md p-4 space-y-4">
                <h3 className="font-medium">Options avancées</h3>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.ssl}
                    onChange={(e) => setFormData({ ...formData, ssl: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <Lock className="w-4 h-4 text-primary" />
                  <span className="text-sm">Activer SSL/TLS</span>
                </label>
                <Input
                  label="Timeout de connexion (secondes)"
                  type="number"
                  min="5"
                  max="300"
                  value={formData.connectionTimeout}
                  onChange={(e) => setFormData({ ...formData, connectionTimeout: e.target.value })}
                />
              </div>

              {/* ── Boutons test + chargement tables ─────────────────────── */}
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={testConnection} disabled={testing} className="w-full">
                  {testing ? (
                    <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Test en cours…</>
                  ) : (
                    <><CheckCircle className="w-4 h-4 mr-2" />Tester la connexion</>
                  )}
                </Button>
                <Button variant="outline" onClick={browseTables} disabled={loadingTables} className="w-full">
                  {loadingTables ? (
                    <><RefreshCw className="w-4 h-4 mr-2 animate-spin" />Chargement…</>
                  ) : (
                    <><Table2 className="w-4 h-4 mr-2" />Charger les tables</>
                  )}
                </Button>
              </div>

              {/* ── Browser de tables ─────────────────────────────────────── */}
              <div className="border rounded-md overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-muted/50 border-b">
                  <h3 className="font-medium flex items-center gap-2 text-sm">
                    <Table2 className="w-4 h-4" />
                    Tables sources
                    {selectedTables.size > 0 && (
                      <span className="bg-primary text-white text-xs px-2 py-0.5 rounded-full font-semibold">
                        {selectedTables.size} sélectionnée(s)
                      </span>
                    )}
                  </h3>
                  {availableTables.length > 0 && (
                    <div className="flex gap-2">
                      <button
                        className="text-xs text-primary hover:underline"
                        onClick={() => {
                          const all = new Set(availableTables.map(t => `${t.table_schema}.${t.table_name}`));
                          setSelectedTables(all);
                        }}
                      >
                        Tout sélectionner
                      </button>
                      <span className="text-muted-foreground text-xs">·</span>
                      <button
                        className="text-xs text-muted-foreground hover:underline"
                        onClick={() => setSelectedTables(new Set())}
                      >
                        Tout désélectionner
                      </button>
                    </div>
                  )}
                </div>

                {availableTables.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {loadingTables
                      ? 'Chargement des tables…'
                      : 'Cliquez sur "Charger les tables" pour parcourir les schémas et tables disponibles.'}
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y">
                    {tablesBySchema.map(([schema, tables]) => {
                      const keys = tables.map(t => `${t.table_schema}.${t.table_name}`);
                      const allSel  = keys.every(k => selectedTables.has(k));
                      const someSel = keys.some(k => selectedTables.has(k));
                      const isOpen  = openSchemas.has(schema);

                      return (
                        <div key={schema}>
                          {/* En-tête du schéma */}
                          <div className="flex items-center gap-2 px-3 py-2 bg-muted/30 hover:bg-muted/60 cursor-pointer select-none">
                            {/* Checkbox schéma */}
                            <input
                              type="checkbox"
                              checked={allSel}
                              ref={el => { if (el) el.indeterminate = !allSel && someSel; }}
                              onChange={() => toggleSchema(schema, tables)}
                              onClick={e => e.stopPropagation()}
                              className="w-4 h-4 cursor-pointer"
                            />
                            {/* Accordéon toggle */}
                            <div
                              className="flex items-center gap-1 flex-1"
                              onClick={() => toggleSchemaOpen(schema)}
                            >
                              {isOpen
                                ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
                                : <ChevronRight className="w-4 h-4 text-muted-foreground" />
                              }
                              <span className="font-semibold text-sm">{schema}</span>
                              <span className="text-xs text-muted-foreground ml-1">
                                ({tables.length} table{tables.length > 1 ? 's' : ''})
                              </span>
                              {someSel && (
                                <span className="ml-auto text-xs text-primary font-medium">
                                  {keys.filter(k => selectedTables.has(k)).length} sél.
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Liste des tables du schéma */}
                          {isOpen && (
                            <div className="divide-y divide-muted/30">
                              {tables.map(t => {
                                const key   = `${t.table_schema}.${t.table_name}`;
                                const isView = t.table_type?.toUpperCase().includes('VIEW');
                                return (
                                  <label
                                    key={t.table_name}
                                    className="flex items-center gap-3 px-6 py-2 hover:bg-muted/40 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selectedTables.has(key)}
                                      onChange={() => toggleTable(t.table_schema, t.table_name)}
                                      className="w-4 h-4 cursor-pointer"
                                    />
                                    <span className="text-sm flex-1">{t.table_name}</span>
                                    <span className={`text-xs px-2 py-0.5 rounded font-medium
                                      ${isView
                                        ? 'bg-purple-50 text-purple-600'
                                        : 'bg-green-50 text-green-600'}`}>
                                      {isView ? 'Vue' : 'Table'}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Note sécurité ─────────────────────────────────────────── */}
              <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
                <p className="text-xs text-yellow-800">
                  <strong>Sécurité :</strong> Les mots de passe sont chiffrés avant stockage.
                  Assurez-vous que votre base de données autorise les connexions depuis ce serveur.
                </p>
              </div>

              {/* ── Actions ───────────────────────────────────────────────── */}
              <div className="flex gap-2 justify-end pt-2">
                <Button variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                  Annuler
                </Button>
                <Button onClick={handleSave}>
                  {editingConfig ? 'Mettre à jour' : 'Créer'}
                </Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
