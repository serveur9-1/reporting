import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { Database, Plus, Edit, Trash2, CheckCircle, XCircle, RefreshCw, Workflow as WorkflowIcon, User, Users, ArrowRight, MoveUp, MoveDown, X as XIcon } from 'lucide-react';
import { DialogWrapper } from '../ui/dialog-wrapper';
import * as Dialog from '@radix-ui/react-dialog';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';

interface WorkflowStep {
  id: string;
  type: 'user' | 'group' | 'role';
  validatorId: string;
  validatorName: string;
  order: number;
  required: boolean;
}

export function WorkflowsConfig() {
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    steps: [] as WorkflowStep[],
  });
  const [newStep, setNewStep] = useState({
    type: 'user' as 'user' | 'group' | 'role',
    validatorId: '',
    required: true,
  });

  useEffect(() => {
    loadWorkflows();
    loadUsers();
    loadGroups();
    loadRoles();
  }, []);

  const loadWorkflows = async () => {
    try {
      const result = await apiCall('/config/workflows');
      setWorkflows(result.workflows || []);
    } catch (error: any) {
      console.error('Load workflows error:', error);
      setWorkflows([]);
    }
  };

  const loadUsers = async () => {
    try {
      const result = await apiCall('/users');
      setUsers(result.users || []);
    } catch (error: any) {
      console.error('Load users error:', error);
      setUsers([]);
    }
  };

  const loadGroups = async () => {
    try {
      const result = await apiCall('/security/groups');
      setGroups(result.groups || []);
    } catch {
      try {
        const result = await apiCall('/config/groups');
        setGroups(result.groups || []);
      } catch {
        setGroups([]);
      }
    }
  };

  const loadRoles = async () => {
    try {
      const result = await apiCall('/security/roles');
      setRoles(result.roles || []);
    } catch {
      // Rôles par défaut correspondant à user.getRole()
      setRoles([
        { id: 'admin', name: 'Administrateur' },
        { id: 'validator', name: 'Validateur' },
        { id: 'user', name: 'Utilisateur' },
      ]);
    }
  };

  const handleSave = async () => {
    if (!formData.name || formData.steps.length === 0) {
      toast.error('Veuillez renseigner un nom et au moins une étape de validation');
      return;
    }

    try {
      const payload = {
        ...formData,
        id: editingWorkflow?.id || `workflow_${Date.now()}`,
        isActive: true,
        // WorkflowService attend validators: [id] dans chaque étape
        steps: formData.steps.map(step => ({
          ...step,
          validators: [step.validatorId],
        })),
      };

      await apiCall('/config/workflows', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toast.success(editingWorkflow ? 'Circuit mis à jour' : 'Circuit créé');
      setShowDialog(false);
      resetForm();
      loadWorkflows();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (workflow: any) => {
    setEditingWorkflow(workflow);
    setFormData({
      name: workflow.name,
      description: workflow.description || '',
      steps: (workflow.steps || []).map((step: any, idx: number) => ({
        id: step.id || `step_${idx}`,
        type: step.type || (step.role ? 'role' : 'user'),
        // WorkflowService stocke validators:[id], l'ancien seed stocke role: "..."
        validatorId: step.validators?.[0] ?? step.validatorId ?? step.role ?? '',
        validatorName: step.validatorName ?? step.name ?? '',
        order: step.order ?? idx + 1,
        required: step.required !== false,
      })),
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce circuit de validation ?')) return;

    try {
      await apiCall(`/config/workflows/${id}`, { method: 'DELETE' });
      toast.success('Circuit supprimé');
      loadWorkflows();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const addStep = () => {
    if (!newStep.validatorId) {
      toast.error('Veuillez sélectionner un validateur');
      return;
    }

    let validatorName = '';
    if (newStep.type === 'user') {
      const user = users.find(u => u.id === newStep.validatorId);
      validatorName = user ? (user.name ? `${user.name} (${user.email})` : user.email) : '';
    } else if (newStep.type === 'group') {
      const group = groups.find(g => g.id === newStep.validatorId);
      validatorName = group?.name || '';
    } else if (newStep.type === 'role') {
      const role = roles.find(r => r.id === newStep.validatorId);
      validatorName = role?.name || '';
    }

    const step: WorkflowStep = {
      id: `step_${Date.now()}`,
      type: newStep.type,
      validatorId: newStep.validatorId,
      validatorName,
      order: formData.steps.length + 1,
      required: newStep.required,
    };

    setFormData({
      ...formData,
      steps: [...formData.steps, step],
    });

    setNewStep({
      type: 'user',
      validatorId: '',
      required: true,
    });
  };

  const removeStep = (stepId: string) => {
    setFormData({
      ...formData,
      steps: formData.steps
        .filter(s => s.id !== stepId)
        .map((s, index) => ({ ...s, order: index + 1 })),
    });
  };

  const moveStepUp = (index: number) => {
    if (index === 0) return;
    const newSteps = [...formData.steps];
    [newSteps[index - 1], newSteps[index]] = [newSteps[index], newSteps[index - 1]];
    newSteps.forEach((step, i) => step.order = i + 1);
    setFormData({ ...formData, steps: newSteps });
  };

  const moveStepDown = (index: number) => {
    if (index === formData.steps.length - 1) return;
    const newSteps = [...formData.steps];
    [newSteps[index], newSteps[index + 1]] = [newSteps[index + 1], newSteps[index]];
    newSteps.forEach((step, i) => step.order = i + 1);
    setFormData({ ...formData, steps: newSteps });
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      steps: [],
    });
    setNewStep({
      type: 'user',
      validatorId: '',
      required: true,
    });
    setEditingWorkflow(null);
  };

  const getValidatorOptions = () => {
    if (newStep.type === 'user') {
      return users.map(u => ({
        value: u.id,
        label: u.name ? `${u.name} — ${u.email}` : u.email,
      }));
    } else if (newStep.type === 'group') {
      return groups.map(g => ({ value: g.id, label: g.name }));
    } else if (newStep.type === 'role') {
      return roles.map(r => ({ value: r.id, label: r.name }));
    }
    return [];
  };

  const getStepIcon = (type: string) => {
    if (type === 'user') return <User className="w-4 h-4" />;
    if (type === 'group') return <Users className="w-4 h-4" />;
    return <WorkflowIcon className="w-4 h-4" />;
  };

  return (
    <>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Circuits de validation</h1>
          <p className="text-muted-foreground mt-2">
            Configurez les circuits de validation pour les rapports et documents
          </p>
        </div>
        <Button onClick={() => { resetForm(); setShowDialog(true); }}>
          <Plus className="w-4 h-4 mr-2" />
          Créer un circuit
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Circuits configurés</CardTitle>
        </CardHeader>
        <CardContent>
          {workflows.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Étapes</TableHead>
                  <TableHead>Validateurs</TableHead>
                  <TableHead className="w-32">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workflows.map((workflow) => (
                  <TableRow key={workflow.id}>
                    <TableCell className="font-medium">{workflow.name}</TableCell>
                    <TableCell className="text-sm">{workflow.description}</TableCell>
                    <TableCell>
                      <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs">
                        {workflow.steps?.length || 0} étape{workflow.steps?.length > 1 ? 's' : ''}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {workflow.steps?.slice(0, 3).map((step: WorkflowStep, stepIndex: number) => (
                          <span key={`${workflow.id}-step-${stepIndex}-${step.order ?? stepIndex}`} className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded text-xs flex items-center gap-1">
                            {getStepIcon(step.type)}
                            {step.validatorName ?? step.name ?? `Étape ${(step.order ?? stepIndex) + 1}`}
                          </span>
                        ))}
                        {workflow.steps?.length > 3 && (
                          <span className="text-xs text-muted-foreground">
                            +{workflow.steps.length - 3}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(workflow)} title="Modifier">
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(workflow.id)} title="Supprimer">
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
              <WorkflowIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun circuit de validation configuré</p>
              <p className="text-sm mt-2">Créez votre premier circuit pour gérer les validations</p>
            </div>
          )}
        </CardContent>
      </Card>

      <DialogWrapper
        open={showDialog}
        onOpenChange={setShowDialog}
        title={editingWorkflow ? 'Modifier le circuit' : 'Nouveau circuit de validation'}
        description="Configurez les étapes de validation pour vos documents"
        maxWidth="4xl"
      >
        <div className="space-y-6">
          {/* Informations de base */}
          <div className="space-y-4">
            <Input
              label="Nom du circuit"
              placeholder="Ex: Validation rapports mensuels"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />

            <div>
              <label className="block text-sm font-medium mb-1.5">Description</label>
              <textarea
                className="flex min-h-[80px] w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Description du circuit de validation..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
          </div>

          {/* Étapes de validation */}
          <div className="border-t pt-6">
            <h3 className="font-semibold text-lg mb-4">Étapes de validation</h3>
            
            {/* Liste des étapes existantes */}
            {formData.steps.length > 0 && (
              <div className="mb-4 space-y-2">
                {formData.steps.map((step, index) => (
                  <div key={step.id ?? `step-${index}`} className="flex items-center gap-3 p-3 bg-gray-50 border border-border rounded-md">
                    <div className="flex flex-col gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => moveStepUp(index)}
                        disabled={index === 0}
                        className="h-6 w-6 p-0"
                      >
                        <MoveUp className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => moveStepDown(index)}
                        disabled={index === formData.steps.length - 1}
                        className="h-6 w-6 p-0"
                      >
                        <MoveDown className="w-3 h-3" />
                      </Button>
                    </div>
                    
                    <div className="flex items-center gap-2 flex-1">
                      <span className="flex items-center justify-center w-8 h-8 bg-primary text-primary-foreground rounded-full text-sm font-bold">
                        {step.order}
                      </span>
                      <ArrowRight className="w-4 h-4 text-muted-foreground" />
                      <div className="flex items-center gap-2">
                        {getStepIcon(step.type)}
                        <span className="font-medium">{step.validatorName}</span>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        step.type === 'user' ? 'bg-blue-100 text-blue-700' :
                        step.type === 'group' ? 'bg-green-100 text-green-700' :
                        'bg-purple-100 text-purple-700'
                      }`}>
                        {step.type === 'user' ? 'Utilisateur' :
                         step.type === 'group' ? 'Groupe' : 'Rôle'}
                      </span>
                      {step.required && (
                        <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded">
                          Obligatoire
                        </span>
                      )}
                    </div>
                    
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeStep(step.id)}
                      className="text-destructive"
                    >
                      <XIcon className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Formulaire d'ajout d'étape */}
            <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
              <h4 className="font-medium text-sm mb-3">Ajouter une étape de validation</h4>
              <div className="grid grid-cols-3 gap-3">
                <Select
                  label="Type de validateur"
                  options={[
                    { value: 'user', label: 'Utilisateur' },
                    { value: 'group', label: 'Groupe' },
                    { value: 'role', label: 'Rôle' },
                  ]}
                  value={newStep.type}
                  onChange={(e) => setNewStep({ ...newStep, type: e.target.value as any, validatorId: '' })}
                />

                <div>
                  <Select
                    key={newStep.type}
                    label={`Validateur${newStep.type === 'user' ? ` (${users.length})` : newStep.type === 'role' ? ` (${roles.length})` : ` (${groups.length})`}`}
                    options={[
                      { value: '', label: getValidatorOptions().length === 0 ? 'Aucun disponible' : 'Sélectionnez...' },
                      ...getValidatorOptions(),
                    ]}
                    value={newStep.validatorId}
                    onChange={(e) => setNewStep({ ...newStep, validatorId: e.target.value })}
                  />
                  {getValidatorOptions().length === 0 && (
                    <p className="text-xs text-orange-600 mt-1">
                      {newStep.type === 'user' ? 'Aucun utilisateur chargé' :
                       newStep.type === 'group' ? 'Aucun groupe configuré' :
                       'Aucun rôle chargé'}
                    </p>
                  )}
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={newStep.required}
                        onChange={(e) => setNewStep({ ...newStep, required: e.target.checked })}
                        className="rounded"
                      />
                      Obligatoire
                    </label>
                  </div>
                  <Button onClick={addStep} size="sm">
                    <Plus className="w-4 h-4 mr-1" />
                    Ajouter
                  </Button>
                </div>
              </div>
            </div>

            {formData.steps.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Aucune étape configurée. Ajoutez au moins une étape de validation.
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-2 justify-end mt-6 pt-6 border-t">
          <Button variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
            Annuler
          </Button>
          <Button onClick={handleSave} disabled={!formData.name || formData.steps.length === 0}>
            {editingWorkflow ? 'Mettre à jour' : 'Créer le circuit'}
          </Button>
        </div>
      </DialogWrapper>
    </>
  );
}

export function APIConfig() {
  const [apiConfigs, setApiConfigs] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editingConfig, setEditingConfig] = useState<any>(null);
  const [testing, setTesting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    baseUrl: '',
    authType: 'none',
    apiKey: '',
    username: '',
    password: '',
    headers: '',
    description: '',
  });

  useEffect(() => {
    loadApiConfigs();
  }, []);

  const loadApiConfigs = async () => {
    try {
      const result = await apiCall('/config/apis');
      setApiConfigs(result.configs || []);
    } catch (error: any) {
      if (!error.message?.includes('non implémenté')) {
        console.error('Load API configs error:', error.message);
      }
      setApiConfigs([]);
    }
  };

  const handleSave = async () => {
    if (!formData.name || !formData.baseUrl) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }

    try {
      const method = editingConfig ? 'PUT' : 'POST';
      const url = editingConfig 
        ? `/config/apis/${editingConfig.id}` 
        : '/config/apis';

      const payload = {
        ...formData,
        headers: formData.headers ? JSON.parse(formData.headers) : {},
      };

      await apiCall(url, {
        method,
        body: JSON.stringify(payload),
      });

      toast.success(editingConfig ? 'API mise à jour' : 'API ajoutée');
      setShowDialog(false);
      resetForm();
      loadApiConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (config: any) => {
    setEditingConfig(config);
    setFormData({
      name: config.name,
      baseUrl: config.baseUrl,
      authType: config.authType || 'none',
      apiKey: config.apiKey || '',
      username: config.username || '',
      password: '',
      headers: config.headers ? JSON.stringify(config.headers, null, 2) : '',
      description: config.description || '',
    });
    setShowDialog(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette API ?')) return;

    try {
      await apiCall(`/config/apis/${id}`, { method: 'DELETE' });
      toast.success('API supprimée');
      loadApiConfigs();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const testConnection = async () => {
    if (!formData.baseUrl) {
      toast.error('Veuillez renseigner l\'URL de base');
      return;
    }

    setTesting(true);
    try {
      const result = await apiCall('/config/apis/test', {
        method: 'POST',
        body: JSON.stringify({
          baseUrl: formData.baseUrl,
          authType: formData.authType,
          apiKey: formData.apiKey,
          username: formData.username,
          password: formData.password,
        }),
      });

      if (result.success) {
        toast.success('Connexion réussie ! API accessible');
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
      baseUrl: '',
      authType: 'none',
      apiKey: '',
      username: '',
      password: '',
      headers: '',
      description: '',
    });
    setEditingConfig(null);
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">API externes</h1>
        <p className="text-muted-foreground mt-2">
          Configurez les connexions aux API externes pour importer des données
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Configuration des API</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter une API
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {apiConfigs.length > 0 ? (
            <div className="space-y-4">
              {apiConfigs.map((config) => (
                <div key={config.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start gap-3">
                      <Database className="w-5 h-5 text-primary mt-0.5" />
                      <div>
                        <h3 className="font-semibold">{config.name}</h3>
                        <p className="text-sm text-muted-foreground">{config.baseUrl}</p>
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
                      <span className="text-muted-foreground">Type d'auth:</span>
                      <p className="font-medium capitalize">{config.authType}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Statut:</span>
                      <p className="font-medium flex items-center gap-1">
                        {config.isActive ? (
                          <>
                            <CheckCircle className="w-4 h-4 text-green-600" />
                            Active
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-gray-400" />
                            Inactive
                          </>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Dernière utilisation:</span>
                      <p className="font-medium">
                        {config.lastUsed 
                          ? new Date(config.lastUsed).toLocaleString('fr-FR') 
                          : 'Jamais'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <Database className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucune API configurée</p>
              <p className="text-sm mt-2">Ajoutez votre première connexion API externe</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog.Root open={showDialog} onOpenChange={setShowDialog}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-auto z-50">
            <Dialog.Title className="text-2xl font-bold mb-4">
              {editingConfig ? 'Modifier l\'API' : 'Nouvelle API externe'}
            </Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground mb-4">
              Configurez une connexion à une API externe pour importer des données
            </Dialog.Description>

            <div className="space-y-4">
              <Input
                label="Nom de l'API"
                placeholder="Ex: API Swift BCEAO"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />

              <Input
                label="URL de base"
                placeholder="https://api.example.com/v1"
                value={formData.baseUrl}
                onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
              />

              <Input
                label="Description (optionnel)"
                placeholder="Description de l'API"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />

              <Select
                label="Type d'authentification"
                options={[
                  { value: 'none', label: 'Aucune' },
                  { value: 'api-key', label: 'API Key' },
                  { value: 'basic', label: 'Basic Auth (username/password)' },
                  { value: 'bearer', label: 'Bearer Token' },
                ]}
                value={formData.authType}
                onChange={(e) => setFormData({ ...formData, authType: e.target.value })}
              />

              {formData.authType === 'api-key' && (
                <Input
                  label="API Key"
                  type="password"
                  placeholder="Votre clé API"
                  value={formData.apiKey}
                  onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                />
              )}

              {formData.authType === 'basic' && (
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Nom d'utilisateur"
                    placeholder="username"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  />
                  <Input
                    label="Mot de passe"
                    type="password"
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  />
                </div>
              )}

              {formData.authType === 'bearer' && (
                <Input
                  label="Bearer Token"
                  type="password"
                  placeholder="Votre token"
                  value={formData.apiKey}
                  onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                />
              )}

              <div>
                <label className="block text-sm font-medium mb-2">
                  Headers personnalisés (JSON)
                </label>
                <textarea
                  value={formData.headers}
                  onChange={(e) => setFormData({ ...formData, headers: e.target.value })}
                  className="w-full min-h-[100px] p-3 border border-border rounded-md font-mono text-sm"
                  placeholder={'{\n  "Content-Type": "application/json"\n}'}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Format JSON pour les headers HTTP personnalisés
                </p>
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
