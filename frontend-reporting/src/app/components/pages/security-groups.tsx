import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Users, Plus, Edit, Trash2, User } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';

export function SecurityGroups() {
  const [groups, setGroups] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingGroup, setEditingGroup] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });

  useEffect(() => {
    loadGroups();
  }, []);

  const loadGroups = async () => {
    try {
      const result = await apiCall('/security/groups');
      setGroups(result.groups || []);
    } catch (error: any) {
      if (!error.message?.includes('non implémenté') && 
          !error.message?.includes('connexion au serveur')) {
        console.error('Load groups error:', error.message);
      }
      setGroups([]);
    }
  };

  const handleSave = async () => {
    if (!formData.name) {
      toast.error('Veuillez renseigner le nom du groupe');
      return;
    }

    try {
      const method = editingGroup ? 'PUT' : 'POST';
      const url = editingGroup ? `/security/groups/${editingGroup.id}` : '/security/groups';

      await apiCall(url, {
        method,
        body: JSON.stringify(formData),
      });

      toast.success(editingGroup ? 'Groupe mis à jour' : 'Groupe créé');
      setShowDialog(false);
      resetForm();
      loadGroups();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (group: any) => {
    setEditingGroup(group);
    setFormData({
      name: group.name,
      description: group.description || '',
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce groupe ?')) return;

    try {
      await apiCall(`/security/groups/${id}`, { method: 'DELETE' });
      toast.success('Groupe supprimé');
      loadGroups();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
    });
    setEditingGroup(null);
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Gestion des groupes</h1>
        <p className="text-muted-foreground mt-2">
          Organisez vos utilisateurs en groupes pour faciliter la gestion
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Groupes d'utilisateurs</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Créer un groupe
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {groups.length > 0 ? (
            <div className="space-y-4">
              {groups.map((group) => (
                <div key={group.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start gap-3">
                      <Users className="w-5 h-5 text-primary mt-0.5" />
                      <div>
                        <h3 className="font-semibold">{group.name}</h3>
                        {group.description && (
                          <p className="text-sm text-muted-foreground mt-1">{group.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => handleEdit(group)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(group.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-muted-foreground" />
                      <span className="text-muted-foreground">
                        {group.memberCount || 0} membre{(group.memberCount || 0) > 1 ? 's' : ''}
                      </span>
                    </div>
                    <div className="text-muted-foreground">
                      Créé le {new Date(group.createdAt).toLocaleDateString('fr-FR')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun groupe</p>
              <p className="text-sm mt-2">Créez votre premier groupe d'utilisateurs</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-4">
              {editingGroup ? 'Modifier le groupe' : 'Nouveau groupe'}
            </Dialog.Title>

            <div className="space-y-4">
              <Input
                label="Nom du groupe"
                placeholder="Ex: Équipe Finance"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />

              <div>
                <label className="block text-sm font-medium mb-2">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full min-h-[100px] p-3 border border-border rounded-md resize-y"
                  placeholder="Description du groupe et de son rôle"
                />
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
                <p className="text-xs text-blue-800">
                  <strong>Note :</strong> Les utilisateurs peuvent être ajoutés au groupe lors de leur création ou modification.
                </p>
              </div>

              <div className="flex gap-2 justify-end pt-4">
                <Button variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                  Annuler
                </Button>
                <Button onClick={handleSave}>
                  {editingGroup ? 'Mettre à jour' : 'Créer'}
                </Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
