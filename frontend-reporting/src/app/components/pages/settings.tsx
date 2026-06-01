import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { FileType, Workflow, Calculator, Database, FileText, Edit, Trash2, Plus, Mail, Bell, Settings as SettingsIcon, Download, ChevronRight } from 'lucide-react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import TemplatesConfig from './templates-config';
import { CalculationsByTemplate } from './calculations-by-template';
import { EmailImportConfig } from './email-import-config';
import { NotificationsConfig } from './notifications-config';

export function Settings() {
  const [selectedCategory, setSelectedCategory] = useState('system');
  const [selectedSubMenu, setSelectedSubMenu] = useState('file-types');

  const categories = [
    {
      id: 'system',
      label: 'Configuration système',
      icon: SettingsIcon,
      subMenus: [
        { id: 'file-types', label: 'Types de fichiers', icon: FileType },
        { id: 'workflows', label: 'Circuits de validation', icon: Workflow },
      ]
    },
    {
      id: 'data-sources',
      label: 'Sources de données',
      icon: Database,
      subMenus: [
        { id: 'api', label: 'API externes', icon: Database },
        { id: 'email-import', label: 'Import par email', icon: Mail },
      ]
    },
    {
      id: 'reports',
      label: 'Rapports',
      icon: FileText,
      subMenus: [
        { id: 'templates', label: 'Modèles de rapport', icon: FileText },
        { id: 'calculations', label: 'Calculs', icon: Calculator },
      ]
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      subMenus: [
        { id: 'notification-settings', label: 'Paramètres de notification', icon: Bell },
      ]
    },
  ];

  const currentCategory = categories.find(cat => cat.id === selectedCategory);

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 lg:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold">Paramétrage</h1>
        <p className="text-muted-foreground mt-2">
          Configurez votre application de gestion de documents
        </p>
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* Menu latéral des catégories */}
        <div className="col-span-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Catégories</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <nav className="space-y-1">
                {categories.map((category) => {
                  const Icon = category.icon;
                  const isActive = selectedCategory === category.id;
                  
                  return (
                    <button
                      key={category.id}
                      onClick={() => {
                        setSelectedCategory(category.id);
                        setSelectedSubMenu(category.subMenus[0].id);
                      }}
                      className={`w-full flex items-center justify-between px-4 py-3 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-primary/10 text-primary border-r-2 border-primary'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{category.label}</span>
                      </div>
                      <ChevronRight className={`w-4 h-4 transition-transform ${isActive ? 'rotate-90' : ''}`} />
                    </button>
                  );
                })}
              </nav>
            </CardContent>
          </Card>
        </div>

        {/* Contenu principal avec sous-menus */}
        <div className="col-span-9">
          {currentCategory && (
            <>
              {/* Sous-menu en onglets */}
              <div className="mb-6">
                <div className="flex gap-2 border-b border-border">
                  {currentCategory.subMenus.map((subMenu) => {
                    const SubIcon = subMenu.icon;
                    const isActive = selectedSubMenu === subMenu.id;
                    
                    return (
                      <button
                        key={subMenu.id}
                        onClick={() => setSelectedSubMenu(subMenu.id)}
                        className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                          isActive
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <SubIcon className="w-4 h-4" />
                        {subMenu.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Contenu des sous-menus */}
              <div>
                {selectedSubMenu === 'file-types' && <FileTypesConfig />}
                {selectedSubMenu === 'workflows' && <WorkflowsConfig />}
                {selectedSubMenu === 'api' && <APIConfig />}
                {selectedSubMenu === 'email-import' && <EmailImportConfig />}
                {selectedSubMenu === 'templates' && <TemplatesConfig />}
                {selectedSubMenu === 'calculations' && <CalculationsConfig />}
                {selectedSubMenu === 'notification-settings' && <NotificationsConfig />}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ========== FILE TYPES CONFIG ==========
function FileTypesConfig() {
  const [configs, setConfigs] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingConfig, setEditingConfig] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    formats: 'csv,xlsx',
    requiredColumns: '',
    rejectDuplicates: true,
    ignoreEmptyLines: true,
    dataRange: 'A1:Z1000',
  });

  useEffect(() => {
    loadConfigs();
  }, []);

  const loadConfigs = async () => {
    try {
      const token = localStorage.getItem('access_token');
      if (!token) {
        setConfigs([]);
        return;
      }
      
      const result = await apiCall('/config/file-types');
      setConfigs(result.configs || []);
    } catch (error: any) {
      console.error('Load configs error:', error);
      setConfigs([]);
    }
  };

  const handleSave = async () => {
    try {
      await apiCall('/config/file-types', {
        method: 'POST',
        body: JSON.stringify({
          ...formData,
          formats: formData.formats.split(',').map(f => f.trim()),
          requiredColumns: formData.requiredColumns.split(',').map(c => c.trim()),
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

  const handleEdit = (config: any) => {
    setEditingConfig(config);
    setFormData({
      name: config.name,
      formats: config.formats.join(','),
      requiredColumns: config.requiredColumns.join(','),
      rejectDuplicates: config.rejectDuplicates,
      ignoreEmptyLines: config.ignoreEmptyLines,
      dataRange: config.dataRange || 'A1:Z1000',
    });
    setShowDialog(true);
  };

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

  const resetForm = () => {
    setFormData({
      name: '',
      formats: 'csv,xlsx',
      requiredColumns: '',
      rejectDuplicates: true,
      ignoreEmptyLines: true,
      dataRange: 'A1:Z1000',
    });
    setEditingConfig(null);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Types de fichiers</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Définissez les types de fichiers acceptés et leurs règles de validation
              </p>
            </div>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {configs.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Formats</TableHead>
                  <TableHead>Colonnes requises</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {configs.map((config) => (
                  <TableRow key={config.name}>
                    <TableCell className="font-medium">{config.name}</TableCell>
                    <TableCell>
                      <div className="flex gap-1 flex-wrap">
                        {config.formats.map((format: string) => (
                          <span key={format} className="px-2 py-1 bg-muted rounded text-xs">
                            .{format}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm max-w-xs truncate">
                      {config.requiredColumns.join(', ')}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(config)}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(config.name)}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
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

      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-4">
              {editingConfig ? 'Modifier le type de fichier' : 'Nouveau type de fichier'}
            </Dialog.Title>

            <div className="space-y-4">
              <Input
                label="Nom du type"
                placeholder="Ex: Swift, TTHU"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                disabled={!!editingConfig}
              />

              <Input
                label="Formats acceptés (séparés par des virgules)"
                placeholder="csv,xlsx,xls"
                value={formData.formats}
                onChange={(e) => setFormData({ ...formData, formats: e.target.value })}
              />

              <Input
                label="Colonnes requises (séparées par des virgules)"
                placeholder="date,montant,reference"
                value={formData.requiredColumns}
                onChange={(e) => setFormData({ ...formData, requiredColumns: e.target.value })}
              />

              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.rejectDuplicates}
                    onChange={(e) => setFormData({ ...formData, rejectDuplicates: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Rejeter les doublons</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.ignoreEmptyLines}
                    onChange={(e) => setFormData({ ...formData, ignoreEmptyLines: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Ignorer les lignes vides</span>
                </label>
              </div>

              <div className="flex gap-2 justify-end pt-4">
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

// Placeholder pour les autres composants de configuration
function WorkflowsConfig() {
  return <div>Workflows Config - À implémenter</div>;
}

function APIConfig() {
  return <div>API Config - À implémenter</div>;
}

function CalculationsConfig() {
  const [calculations, setCalculations] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);

  useEffect(() => {
    loadCalculations();
    loadTemplates();
  }, []);

  const loadCalculations = async () => {
    try {
      const result = await apiCall('/config/calculations');
      setCalculations(result.calculations || []);
    } catch (error: any) {
      console.error('Load calculations error:', error);
    }
  };

  const loadTemplates = async () => {
    try {
      const result = await apiCall('/config/templates');
      setTemplates(result.templates || []);
    } catch (error: any) {
      console.error('Load templates error:', error);
    }
  };

  return (
    <CalculationsByTemplate
      templates={templates}
      calculations={calculations}
      predefinedFunctions={[
        { value: 'current_date', label: 'Date du jour' },
        { value: 'current_user', label: 'Utilisateur actuel' },
        { value: 'random_number', label: 'Nombre aléatoire' },
      ]}
      onEdit={() => {}}
      onDelete={() => {}}
      onCreateForPlaceholder={() => {}}
    />
  );
}
