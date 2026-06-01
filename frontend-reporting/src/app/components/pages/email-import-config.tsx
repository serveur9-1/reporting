import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { Mail, Plus, Edit, Trash2, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';

export function EmailImportConfig() {
  const [emailConfigs, setEmailConfigs] = useState<any[]>([]);
  const [fileTypes, setFileTypes] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingConfig, setEditingConfig] = useState<any>(null);
  const [testing, setTesting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    emailAddress: '',
    emailPassword: '',
    imapServer: '',
    imapPort: '993',
    fileTypeMapping: '',
    autoImport: true,
    importFrequency: '15', // minutes
    subjectFilter: '',
    senderFilter: '',
  });

  useEffect(() => {
    loadEmailConfigs();
    loadFileTypes();
  }, []);

  const loadEmailConfigs = async () => {
    try {
      const result = await apiCall('/config/email-imports');
      setEmailConfigs(result.configs || []);
    } catch (error: any) {
      // Ne pas afficher de toast pour les endpoints non implémentés
      if (!error.message?.includes('non implémenté')) {
        console.error('Load email configs error:', error.message);
      }
      setEmailConfigs([]);
    }
  };

  const loadFileTypes = async () => {
    try {
      const result = await apiCall('/config/file-types');
      setFileTypes(result.configs || []);
    } catch (error: any) {
      console.error('Load file types error:', error);
      setFileTypes([]);
    }
  };

  const handleSave = async () => {
    if (!formData.name || !formData.emailAddress || !formData.emailPassword || !formData.imapServer || !formData.fileTypeMapping) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }

    try {
      const method = editingConfig ? 'PUT' : 'POST';
      const url = editingConfig 
        ? `/config/email-imports/${editingConfig.id}` 
        : '/config/email-imports';

      await apiCall(url, {
        method,
        body: JSON.stringify({
          ...formData,
          importFrequency: parseInt(formData.importFrequency),
        }),
      });

      toast.success(editingConfig ? 'Configuration mise à jour' : 'Configuration ajoutée');
      setShowDialog(false);
      resetForm();
      loadEmailConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (config: any) => {
    setEditingConfig(config);
    setFormData({
      name: config.name,
      emailAddress: config.emailAddress,
      emailPassword: config.emailPassword || '',
      imapServer: config.imapServer,
      imapPort: config.imapPort?.toString() || '993',
      fileTypeMapping: config.fileTypeMapping,
      autoImport: config.autoImport,
      importFrequency: config.importFrequency?.toString() || '15',
      subjectFilter: config.subjectFilter || '',
      senderFilter: config.senderFilter || '',
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette configuration ?')) return;

    try {
      await apiCall(`/config/email-imports/${id}`, { method: 'DELETE' });
      toast.success('Configuration supprimée');
      loadEmailConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const testConnection = async () => {
    if (!formData.emailAddress || !formData.emailPassword || !formData.imapServer) {
      toast.error('Veuillez remplir les informations de connexion');
      return;
    }

    setTesting(true);
    try {
      const result = await apiCall('/config/email-imports/test', {
        method: 'POST',
        body: JSON.stringify({
          emailAddress: formData.emailAddress,
          emailPassword: formData.emailPassword,
          imapServer: formData.imapServer,
          imapPort: parseInt(formData.imapPort),
        }),
      });

      if (result.success) {
        toast.success('Connexion réussie ! ' + (result.unreadCount || 0) + ' message(s) non lu(s)');
      } else {
        toast.error('Échec de la connexion : ' + result.error);
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setTesting(false);
    }
  };

  const manualSync = async (configId: string) => {
    try {
      const result = await apiCall(`/config/email-imports/${configId}/sync`, {
        method: 'POST',
      });

      toast.success(`Synchronisation effectuée : ${result.imported || 0} fichier(s) importé(s)`);
      loadEmailConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      emailAddress: '',
      emailPassword: '',
      imapServer: '',
      imapPort: '993',
      fileTypeMapping: '',
      autoImport: true,
      importFrequency: '15',
      subjectFilter: '',
      senderFilter: '',
    });
    setEditingConfig(null);
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Import par email</h1>
        <p className="text-muted-foreground mt-2">
          Configurez des comptes email pour importer automatiquement les fichiers joints
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Configuration de l'import par email</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter une configuration
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {emailConfigs.length > 0 ? (
            <div className="space-y-4">
              {emailConfigs.map((config) => (
                <div key={config.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start gap-3">
                      <Mail className="w-5 h-5 text-primary mt-0.5" />
                      <div>
                        <h3 className="font-semibold">{config.name}</h3>
                        <p className="text-sm text-muted-foreground">{config.emailAddress}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => manualSync(config.id)}>
                        <RefreshCw className="w-4 h-4 mr-1" />
                        Synchroniser
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleEdit(config)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(config.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Serveur IMAP:</span>
                      <p className="font-medium">{config.imapServer}:{config.imapPort}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Type de fichier:</span>
                      <p className="font-medium">{config.fileTypeMapping}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Import automatique:</span>
                      <p className="font-medium flex items-center gap-1">
                        {config.autoImport ? (
                          <>
                            <CheckCircle className="w-4 h-4 text-green-600" />
                            Activé (toutes les {config.importFrequency} min)
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4 text-orange-600" />
                            Manuel
                          </>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Dernière synchro:</span>
                      <p className="font-medium">
                        {config.lastSync 
                          ? new Date(config.lastSync).toLocaleString('fr-FR') 
                          : 'Jamais'}
                      </p>
                    </div>
                  </div>

                  {(config.subjectFilter || config.senderFilter) && (
                    <div className="mt-3 pt-3 border-t">
                      <p className="text-xs text-muted-foreground">Filtres:</p>
                      {config.subjectFilter && (
                        <p className="text-xs">Sujet contient: <span className="font-mono">{config.subjectFilter}</span></p>
                      )}
                      {config.senderFilter && (
                        <p className="text-xs">Expéditeur: <span className="font-mono">{config.senderFilter}</span></p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Mail className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucune configuration d'import par email</p>
              <p className="text-sm mt-2">Ajoutez une configuration pour importer des fichiers automatiquement par email</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-4">
              {editingConfig ? 'Modifier la configuration email' : 'Nouvelle configuration email'}
            </Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground mb-4">
              Configurez un compte email pour récupérer automatiquement les fichiers joints
            </Dialog.Description>

            <div className="space-y-4">
              <Input
                label="Nom de la configuration"
                placeholder="Ex: Import Swift quotidien"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />

              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Adresse email"
                  type="email"
                  placeholder="imports@example.com"
                  value={formData.emailAddress}
                  onChange={(e) => setFormData({ ...formData, emailAddress: e.target.value })}
                />
                <Input
                  label="Mot de passe"
                  type="password"
                  placeholder="••••••••"
                  value={formData.emailPassword}
                  onChange={(e) => setFormData({ ...formData, emailPassword: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-2">
                  <Input
                    label="Serveur IMAP"
                    placeholder="imap.gmail.com"
                    value={formData.imapServer}
                    onChange={(e) => setFormData({ ...formData, imapServer: e.target.value })}
                  />
                </div>
                <Input
                  label="Port"
                  type="number"
                  placeholder="993"
                  value={formData.imapPort}
                  onChange={(e) => setFormData({ ...formData, imapPort: e.target.value })}
                />
              </div>

              <Button 
                variant="outline" 
                onClick={testConnection}
                disabled={testing}
                className="w-full"
              >
                {testing ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Test de connexion...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Tester la connexion
                  </>
                )}
              </Button>

              <Select
                label="Type de fichier attendu"
                options={[
                  { value: '', label: 'Sélectionnez un type' },
                  ...fileTypes.map(ft => ({ value: ft.name, label: ft.name }))
                ]}
                value={formData.fileTypeMapping}
                onChange={(e) => setFormData({ ...formData, fileTypeMapping: e.target.value })}
              />

              <div className="border rounded-md p-4 space-y-4">
                <h3 className="font-medium">Import automatique</h3>
                
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.autoImport}
                    onChange={(e) => setFormData({ ...formData, autoImport: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Activer l'import automatique</span>
                </label>

                {formData.autoImport && (
                  <Input
                    label="Fréquence de vérification (minutes)"
                    type="number"
                    min="5"
                    max="1440"
                    placeholder="15"
                    value={formData.importFrequency}
                    onChange={(e) => setFormData({ ...formData, importFrequency: e.target.value })}
                  />
                )}
              </div>

              <div className="border rounded-md p-4 space-y-4">
                <h3 className="font-medium">Filtres (optionnel)</h3>
                
                <Input
                  label="Filtre sur l'objet du message"
                  placeholder="Ex: Rapport quotidien"
                  value={formData.subjectFilter}
                  onChange={(e) => setFormData({ ...formData, subjectFilter: e.target.value })}
                />

                <Input
                  label="Filtre sur l'expéditeur"
                  placeholder="Ex: rapports@bceao.int"
                  value={formData.senderFilter}
                  onChange={(e) => setFormData({ ...formData, senderFilter: e.target.value })}
                />

                <p className="text-xs text-muted-foreground">
                  Les filtres permettent de ne récupérer que les emails correspondant aux critères
                </p>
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
