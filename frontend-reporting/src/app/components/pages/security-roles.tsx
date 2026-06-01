import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Shield, Plus, Edit, Trash2 } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';

// Labels des actions pour l'affichage
const ACTION_LABELS: Record<string, string> = {
  view:     'Voir',
  create:   'Créer',
  edit:     'Modifier',
  delete:   'Supprimer',
  execute:  'Exécuter',
  export:   'Exporter',
  generate: 'Générer',
  submit:   'Soumettre',
  approve:  'Approuver',
  reject:   'Rejeter',
};

// Toutes les colonnes possibles pour les menus applicatifs (dans cet ordre)
const UI_COLUMNS = ['view', 'create', 'edit', 'delete', 'execute', 'export', 'generate', 'submit', 'approve', 'reject'];

// Groupes de permissions
// type 'ui'  → permissions de navigation/fonctionnalités frontend (actions libres)
// type 'api' → permissions API backend (lecture / écriture / suppression)
const PERMISSION_GROUPS = [
  {
    section: 'Menus applicatifs',
    type: 'ui' as const,
    items: [
      { key: 'dashboard',  label: 'Tableau de bord',    actions: ['view'] },
      { key: 'import',     label: 'Import de données',  actions: ['view', 'create', 'execute'] },
      { key: 'data',       label: 'Visualisation',      actions: ['view', 'export'] },
      { key: 'reports',    label: 'Rapports',           actions: ['view', 'create', 'edit', 'delete', 'generate', 'submit'] },
      { key: 'validation', label: 'Validation',         actions: ['view', 'approve', 'reject'] },
      { key: 'history',    label: 'Historique',         actions: ['view'] },
      { key: 'tracking',   label: 'Suivi validation',   actions: ['view'] },
    ]
  },
  {
    section: 'Sécurité (API)',
    type: 'api' as const,
    items: [
      { key: 'security:users',  label: 'Utilisateurs' },
      { key: 'security:roles',  label: 'Rôles' },
      { key: 'security:groups', label: 'Groupes' },
    ]
  },
  {
    section: 'Paramétrage (API)',
    type: 'api' as const,
    items: [
      { key: 'config',               label: 'Configuration générale (imports email, notifications)' },
      { key: 'config:databases',     label: 'Bases de données' },
      { key: 'config:file-types',    label: 'Types de fichiers' },
      { key: 'config:templates',     label: 'Templates' },
      { key: 'config:workflows',     label: 'Workflows' },
      { key: 'config:calculations',  label: 'Calculs' },
      { key: 'config:notifications', label: 'Notifications' },
      { key: 'config:roles',         label: 'Rôles (configuration)' },
      { key: 'config:groups',        label: 'Groupes (configuration)' },
    ]
  }
];

export function SecurityRoles() {
  const [roles, setRoles] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    permissions: [] as string[]
  });

  useEffect(() => {
    loadRoles();
  }, []);

  const loadRoles = async () => {
    try {
      const result = await apiCall('/security/roles');
      setRoles(result.roles || []);
    } catch (error: any) {
      if (!error.message?.includes('non implémenté') &&
          !error.message?.includes('connexion au serveur')) {
        console.error('Load roles error:', error.message);
      }
      setRoles([]);
    }
  };

  const handleSave = async () => {
    if (!formData.name) {
      toast.error('Veuillez renseigner le nom du rôle');
      return;
    }
    try {
      const method = editingRole ? 'PUT' : 'POST';
      const url = editingRole ? `/security/roles/${editingRole.id}` : '/security/roles';
      await apiCall(url, {
        method,
        body: JSON.stringify(formData),
      });
      toast.success(editingRole ? 'Rôle mis à jour' : 'Rôle créé');
      setShowDialog(false);
      resetForm();
      loadRoles();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (role: any) => {
    setEditingRole(role);
    setFormData({
      name: role.name,
      description: role.description || '',
      // Les permissions sont déjà une liste plate en base : ["config:databases:read", "reports:delete", ...]
      permissions: Array.isArray(role.permissions) ? role.permissions : []
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce rôle ?')) return;
    try {
      await apiCall(`/security/roles/${id}`, { method: 'DELETE' });
      toast.success('Rôle supprimé');
      loadRoles();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const hasPermission = (key: string, action: string): boolean =>
    formData.permissions.includes(`${key}:${action}`);

  const togglePermission = (key: string, action: string) => {
    const perm = `${key}:${action}`;
    const next = formData.permissions.includes(perm)
      ? formData.permissions.filter(p => p !== perm)
      : [...formData.permissions, perm];
    setFormData({ ...formData, permissions: next });
  };

  // Toutes les permissions d'une section (pour sélectionner/désélectionner tout)
  const getSectionPerms = (group: typeof PERMISSION_GROUPS[number]): string[] => {
    if (group.type === 'api') {
      return group.items.flatMap(i => [`${i.key}:read`, `${i.key}:write`, `${i.key}:delete`]);
    }
    return (group.items as Array<{ key: string; actions: string[] }>)
      .flatMap(i => i.actions.map(a => `${i.key}:${a}`));
  };

  const isSectionFullySelected = (group: typeof PERMISSION_GROUPS[number]): boolean => {
    const perms = getSectionPerms(group);
    return perms.every(p => formData.permissions.includes(p));
  };

  const toggleSection = (group: typeof PERMISSION_GROUPS[number], select: boolean) => {
    const sectionPerms = getSectionPerms(group);
    const otherPerms = formData.permissions.filter(p => !sectionPerms.includes(p));
    setFormData({
      ...formData,
      permissions: select ? [...otherPerms, ...sectionPerms] : otherPerms
    });
  };

  const resetForm = () => {
    setFormData({ name: '', description: '', permissions: [] });
    setEditingRole(null);
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Rôles et permissions</h1>
        <p className="text-muted-foreground mt-2">
          Gérez les rôles et définissez les permissions d'accès aux fonctionnalités
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Gestion des rôles</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Créer un rôle
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {roles.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rôle</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((role) => (
                  <TableRow key={role.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-primary" />
                        {role.name}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{role.description}</TableCell>
                    <TableCell>
                      <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                        {Array.isArray(role.permissions) ? role.permissions.length : 0} permission(s)
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(role)}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(role.id)}>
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
              <Shield className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun rôle configuré</p>
              <p className="text-sm mt-2">Créez votre premier rôle avec des permissions personnalisées</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-5xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-4">
              {editingRole ? 'Modifier le rôle' : 'Nouveau rôle'}
            </Dialog.Title>

            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Nom du rôle"
                  placeholder="Ex: Gestionnaire de rapports"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
                <Input
                  label="Description"
                  placeholder="Description du rôle"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="border rounded-lg p-4">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="font-semibold">Permissions</h3>
                  <span className="text-sm text-muted-foreground">
                    {formData.permissions.length} permission(s) sélectionnée(s)
                  </span>
                </div>

                <div className="space-y-7">
                  {PERMISSION_GROUPS.map((group) => {
                    const allSelected = isSectionFullySelected(group);
                    return (
                      <div key={group.section}>
                        {/* En-tête de section */}
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {group.section}
                          </h4>
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline"
                            onClick={() => toggleSection(group, !allSelected)}
                          >
                            {allSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
                          </button>
                        </div>

                        {/* Table des permissions — menus applicatifs */}
                        {group.type === 'ui' && (
                          <div className="border rounded-md overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead className="bg-gray-50 border-b">
                                <tr>
                                  <th className="text-left px-4 py-2 font-medium text-gray-600 min-w-[160px]">
                                    Fonctionnalité
                                  </th>
                                  {UI_COLUMNS.map(col => (
                                    <th key={col} className="text-center px-2 py-2 font-medium text-gray-600 w-[86px] text-xs">
                                      {ACTION_LABELS[col]}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {(group.items as Array<{ key: string; label: string; actions: string[] }>).map((item) => (
                                  <tr key={item.key} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="px-4 py-2 text-gray-700 font-medium">{item.label}</td>
                                    {UI_COLUMNS.map(col => (
                                      <td key={col} className="text-center px-2 py-2">
                                        {item.actions.includes(col) ? (
                                          <input
                                            type="checkbox"
                                            checked={hasPermission(item.key, col)}
                                            onChange={() => togglePermission(item.key, col)}
                                            className="w-4 h-4 cursor-pointer accent-primary"
                                          />
                                        ) : (
                                          <span className="block w-4 h-4 mx-auto rounded bg-gray-100" title="Non applicable" />
                                        )}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {/* Table des permissions — API (lecture / écriture / suppression) */}
                        {group.type === 'api' && (
                          <div className="border rounded-md overflow-hidden">
                            <table className="w-full text-sm">
                              <thead className="bg-gray-50 border-b">
                                <tr>
                                  <th className="text-left px-4 py-2 font-medium text-gray-600">Ressource</th>
                                  <th className="text-center px-4 py-2 font-medium text-gray-600 w-28">Lecture</th>
                                  <th className="text-center px-4 py-2 font-medium text-gray-600 w-28">Écriture</th>
                                  <th className="text-center px-4 py-2 font-medium text-gray-600 w-28">Suppression</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {group.items.map((item) => (
                                  <tr key={item.key} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="px-4 py-2 text-gray-700">{item.label}</td>
                                    <td className="text-center px-4 py-2">
                                      <input
                                        type="checkbox"
                                        checked={hasPermission(item.key, 'read')}
                                        onChange={() => togglePermission(item.key, 'read')}
                                        className="w-4 h-4 cursor-pointer accent-primary"
                                      />
                                    </td>
                                    <td className="text-center px-4 py-2">
                                      <input
                                        type="checkbox"
                                        checked={hasPermission(item.key, 'write')}
                                        onChange={() => togglePermission(item.key, 'write')}
                                        className="w-4 h-4 cursor-pointer accent-primary"
                                      />
                                    </td>
                                    <td className="text-center px-4 py-2">
                                      <input
                                        type="checkbox"
                                        checked={hasPermission(item.key, 'delete')}
                                        onChange={() => togglePermission(item.key, 'delete')}
                                        className="w-4 h-4 cursor-pointer accent-primary"
                                      />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <Button variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                  Annuler
                </Button>
                <Button onClick={handleSave}>
                  {editingRole ? 'Mettre à jour' : 'Créer'}
                </Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
