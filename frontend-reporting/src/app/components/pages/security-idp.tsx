import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { Key, Plus, Edit, Trash2, CheckCircle, XCircle, RefreshCw } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';

export function SecurityIdP() {
  const [idpConfigs, setIdpConfigs] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingIdp, setEditingIdp] = useState<any>(null);
  const [testing, setTesting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    type: 'keycloak',
    enabled: true,
    // Keycloak / OIDC
    serverUrl: '',
    realm: '',
    clientId: '',
    clientSecret: '',
    // Active Directory / LDAP
    ldapUrl: '',
    baseDn: '',
    bindDn: '',
    bindPassword: '',
    userSearchBase: '',
    userSearchFilter: '',
    // Mapping des attributs
    attributeMapping: {
      email: 'email',
      name: 'name',
      groups: 'groups'
    },
    // Options avancées
    autoCreateUsers: true,
    defaultRole: '',
  });

  useEffect(() => {
    loadIdpConfigs();
  }, []);

  const loadIdpConfigs = async () => {
    try {
      const result = await apiCall('/security/idp');
      setIdpConfigs(result.configs || []);
    } catch (error: any) {
      if (!error.message?.includes('non implémenté') && 
          !error.message?.includes('connexion au serveur')) {
        console.error('Load IDP configs error:', error.message);
      }
      setIdpConfigs([]);
    }
  };

  const handleSave = async () => {
    if (!formData.name) {
      toast.error('Veuillez renseigner le nom de la configuration');
      return;
    }

    // Validation selon le type
    if (formData.type === 'keycloak' || formData.type === 'oidc') {
      if (!formData.serverUrl || !formData.clientId) {
        toast.error('Veuillez renseigner l\'URL du serveur et le client ID');
        return;
      }
    } else if (formData.type === 'ldap' || formData.type === 'active-directory') {
      if (!formData.ldapUrl || !formData.baseDn) {
        toast.error('Veuillez renseigner l\'URL LDAP et le Base DN');
        return;
      }
    }

    try {
      const method = editingIdp ? 'PUT' : 'POST';
      const url = editingIdp ? `/security/idp/${editingIdp.id}` : '/security/idp';

      await apiCall(url, {
        method,
        body: JSON.stringify(formData),
      });

      toast.success(editingIdp ? 'Configuration mise à jour' : 'Configuration ajoutée');
      setShowDialog(false);
      resetForm();
      loadIdpConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (idp: any) => {
    setEditingIdp(idp);
    setFormData({
      name: idp.name,
      type: idp.type,
      enabled: idp.enabled !== false,
      serverUrl: idp.serverUrl || '',
      realm: idp.realm || '',
      clientId: idp.clientId || '',
      clientSecret: '',
      ldapUrl: idp.ldapUrl || '',
      baseDn: idp.baseDn || '',
      bindDn: idp.bindDn || '',
      bindPassword: '',
      userSearchBase: idp.userSearchBase || '',
      userSearchFilter: idp.userSearchFilter || '(uid={0})',
      attributeMapping: idp.attributeMapping || {
        email: 'email',
        name: 'name',
        groups: 'groups'
      },
      autoCreateUsers: idp.autoCreateUsers !== false,
      defaultRole: idp.defaultRole || '',
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette configuration ?')) return;

    try {
      await apiCall(`/security/idp/${id}`, { method: 'DELETE' });
      toast.success('Configuration supprimée');
      loadIdpConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      const result = await apiCall('/security/idp/test', {
        method: 'POST',
        body: JSON.stringify(formData),
      });

      if (result.success) {
        toast.success('Connexion réussie ! Identity Provider accessible');
      } else {
        toast.error('Échec de la connexion : ' + result.error);
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setTesting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      type: 'keycloak',
      enabled: true,
      serverUrl: '',
      realm: '',
      clientId: '',
      clientSecret: '',
      ldapUrl: '',
      baseDn: '',
      bindDn: '',
      bindPassword: '',
      userSearchBase: '',
      userSearchFilter: '(uid={0})',
      attributeMapping: {
        email: 'email',
        name: 'name',
        groups: 'groups'
      },
      autoCreateUsers: true,
      defaultRole: '',
    });
    setEditingIdp(null);
  };

  const getIdpTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      keycloak: 'Keycloak',
      oidc: 'OpenID Connect',
      ldap: 'LDAP',
      'active-directory': 'Active Directory',
    };
    return labels[type] || type;
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Identity Provider</h1>
        <p className="text-muted-foreground mt-2">
          Configurez l'authentification via Keycloak, Active Directory ou LDAP
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Fournisseurs d'identité</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter un fournisseur
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {idpConfigs.length > 0 ? (
            <div className="space-y-4">
              {idpConfigs.map((idp) => (
                <div key={idp.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start gap-3">
                      <Key className="w-5 h-5 text-primary mt-0.5" />
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold">{idp.name}</h3>
                          <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                            {getIdpTypeLabel(idp.type)}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {idp.serverUrl || idp.ldapUrl}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => handleEdit(idp)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(idp.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Statut:</span>
                      <p className="font-medium flex items-center gap-1">
                        {idp.enabled ? (
                          <>
                            <CheckCircle className="w-4 h-4 text-green-600" />
                            Activé
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-gray-400" />
                            Désactivé
                          </>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Création auto:</span>
                      <p className="font-medium">{idp.autoCreateUsers ? 'Oui' : 'Non'}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Dernière synchro:</span>
                      <p className="font-medium">
                        {idp.lastSync 
                          ? new Date(idp.lastSync).toLocaleString('fr-FR') 
                          : 'Jamais'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Key className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun fournisseur d'identité configuré</p>
              <p className="text-sm mt-2">Configurez Keycloak, Active Directory ou LDAP</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-3xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-4">
              {editingIdp ? 'Modifier le fournisseur' : 'Nouveau fournisseur d\'identité'}
            </Dialog.Title>

            <div className="space-y-4">
              <Input
                label="Nom de la configuration"
                placeholder="Ex: Keycloak Production"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />

              <Select
                label="Type de fournisseur"
                options={[
                  { value: 'keycloak', label: 'Keycloak' },
                  { value: 'oidc', label: 'OpenID Connect (générique)' },
                  { value: 'ldap', label: 'LDAP' },
                  { value: 'active-directory', label: 'Active Directory' },
                ]}
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              />

              {(formData.type === 'keycloak' || formData.type === 'oidc') && (
                <>
                  <Input
                    label="URL du serveur"
                    placeholder="https://keycloak.example.com"
                    value={formData.serverUrl}
                    onChange={(e) => setFormData({ ...formData, serverUrl: e.target.value })}
                  />

                  {formData.type === 'keycloak' && (
                    <Input
                      label="Realm"
                      placeholder="bceao"
                      value={formData.realm}
                      onChange={(e) => setFormData({ ...formData, realm: e.target.value })}
                    />
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="Client ID"
                      placeholder="bceao-reporting"
                      value={formData.clientId}
                      onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                    />
                    <Input
                      label="Client Secret"
                      type="password"
                      placeholder="••••••••"
                      value={formData.clientSecret}
                      onChange={(e) => setFormData({ ...formData, clientSecret: e.target.value })}
                    />
                  </div>
                </>
              )}

              {(formData.type === 'ldap' || formData.type === 'active-directory') && (
                <>
                  <Input
                    label="URL LDAP"
                    placeholder="ldap://ldap.example.com:389"
                    value={formData.ldapUrl}
                    onChange={(e) => setFormData({ ...formData, ldapUrl: e.target.value })}
                  />

                  <Input
                    label="Base DN"
                    placeholder="dc=example,dc=com"
                    value={formData.baseDn}
                    onChange={(e) => setFormData({ ...formData, baseDn: e.target.value })}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="Bind DN"
                      placeholder="cn=admin,dc=example,dc=com"
                      value={formData.bindDn}
                      onChange={(e) => setFormData({ ...formData, bindDn: e.target.value })}
                    />
                    <Input
                      label="Bind Password"
                      type="password"
                      placeholder="••••••••"
                      value={formData.bindPassword}
                      onChange={(e) => setFormData({ ...formData, bindPassword: e.target.value })}
                    />
                  </div>

                  <Input
                    label="User Search Base"
                    placeholder="ou=users,dc=example,dc=com"
                    value={formData.userSearchBase}
                    onChange={(e) => setFormData({ ...formData, userSearchBase: e.target.value })}
                  />

                  <Input
                    label="User Search Filter"
                    placeholder="(uid={0})"
                    value={formData.userSearchFilter}
                    onChange={(e) => setFormData({ ...formData, userSearchFilter: e.target.value })}
                  />
                </>
              )}

              <div className="border rounded-md p-4 space-y-3">
                <h3 className="font-medium">Mapping des attributs</h3>
                <div className="grid grid-cols-3 gap-3">
                  <Input
                    label="Email"
                    placeholder="email"
                    value={formData.attributeMapping.email}
                    onChange={(e) => setFormData({
                      ...formData,
                      attributeMapping: { ...formData.attributeMapping, email: e.target.value }
                    })}
                  />
                  <Input
                    label="Nom"
                    placeholder="name"
                    value={formData.attributeMapping.name}
                    onChange={(e) => setFormData({
                      ...formData,
                      attributeMapping: { ...formData.attributeMapping, name: e.target.value }
                    })}
                  />
                  <Input
                    label="Groupes"
                    placeholder="groups"
                    value={formData.attributeMapping.groups}
                    onChange={(e) => setFormData({
                      ...formData,
                      attributeMapping: { ...formData.attributeMapping, groups: e.target.value }
                    })}
                  />
                </div>
              </div>

              <div className="border rounded-md p-4 space-y-3">
                <h3 className="font-medium">Options</h3>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.enabled}
                    onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Activer ce fournisseur</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.autoCreateUsers}
                    onChange={(e) => setFormData({ ...formData, autoCreateUsers: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Créer automatiquement les utilisateurs</span>
                </label>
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

              <div className="flex gap-2 justify-end pt-4">
                <Button variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                  Annuler
                </Button>
                <Button onClick={handleSave}>
                  {editingIdp ? 'Mettre à jour' : 'Créer'}
                </Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
