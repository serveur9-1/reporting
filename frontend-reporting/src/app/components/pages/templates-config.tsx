// ========== TEMPLATES CONFIG ==========
import React, { useState, useEffect, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import mammoth from 'mammoth';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { FileText, Edit, Trash2, Plus, ZoomIn, ZoomOut, Eye, Download, FileIcon } from 'lucide-react';
import { DialogWrapper } from '../ui/dialog-wrapper';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import '../../../styles/document-preview.css';

export default function TemplatesConfig() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [previewingTemplate, setPreviewingTemplate] = useState<any>(null);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [detectedPlaceholders, setDetectedPlaceholders] = useState<string[]>([]);
  const [detectedTables, setDetectedTables] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'docx',
    orientation: 'portrait' as 'portrait' | 'landscape',
    fileData: '',
    placeholders: '',
    tables: [] as any[],
  });

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      const token = localStorage.getItem('access_token');
      if (!token) {
        // User not logged in, skip loading
        setTemplates([]);
        return;
      }
      
      const result = await apiCall('/config/templates');
      setTemplates(result.templates || []);
    } catch (error: any) {
      console.error('Load templates error:', error);
      // Silently fail if not authenticated yet
      setTemplates([]);
    }
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploadedFile(file);

    // Suggérer un nom basé sur le fichier
    if (!formData.name) {
      const fileName = file.name.replace(/\.(docx|html)$/i, '');
      setFormData(prev => ({ ...prev, name: fileName }));
    }

    if (file.name.endsWith('.docx')) {
      await parseDocx(file);
    } else if (file.name.endsWith('.html')) {
      await parseHtml(file);
    }
  }, [formData.name]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/html': ['.html'],
    },
    multiple: false,
  });

  const parseDocx = async (file: File) => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      
      // Options avancées pour mammoth avec préservation des styles
      const options = {
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Heading 1'] => h1:fresh",
          "p[style-name='Heading 2'] => h2:fresh",
          "p[style-name='Heading 3'] => h3:fresh",
          "p[style-name='Subtitle'] => p.subtitle:fresh",
          "p[style-name='Quote'] => blockquote:fresh",
          "r[style-name='Strong'] => strong",
          "r[style-name='Emphasis'] => em",
          "p[style-name='List Paragraph'] => li:fresh",
        ],
        includeDefaultStyleMap: true,
        convertImage: mammoth.images.imgElement((image: any) => {
          return image.read("base64").then((imageBuffer: string) => {
            return {
              src: `data:${image.contentType};base64,${imageBuffer}`
            };
          });
        })
      };
      
      const result = await mammoth.convertToHtml({ arrayBuffer }, options);
      
      // Récupérer aussi les styles embarqués
      const htmlContent = result.value;
      
      // Extraire les placeholders simples (format {{variable}})
      // Exclure les balises de tableau (#tableau, /tableau) et les colonnes (col:)
      const simplePlaceholderRegex = /\{\{(?![#\/]|table:|col:)([^}]+)\}\}/g;
      const simpleMatches = htmlContent.match(simplePlaceholderRegex);
      const simplePlaceholders = simpleMatches 
        ? [...new Set(simpleMatches.map(m => m.replace(/\{\{|\}\}/g, '').trim()))]
        : [];
      
      // Extraire les tableaux dynamiques (format {{#tableau nom}}...{{/tableau}})
      const newTableRegex = /\{\{#tableau\s+([^}]+)\}\}([\s\S]*?)\{\{\/tableau\}\}/g;
      const newTableMatches = [...htmlContent.matchAll(newTableRegex)];
      const detectedTablesList: any[] = [];
      
      // Pour chaque table détectée, trouver les colonnes
      for (const match of newTableMatches) {
        const tableName = match[1].trim();
        const tableContent = match[2];
        
        // Chercher les placeholders dans le contenu du tableau
        const columnRegex = /\{\{([^}]+)\}\}/g;
        const columnMatches = [...tableContent.matchAll(columnRegex)];
        const columns = [...new Set(columnMatches.map(m => m[1].trim()))];
        
        detectedTablesList.push({
          name: tableName,
          columns: columns,
          dataSource: '',
        });
      }
      
      // Support de l'ancien format {{table:nom_table}} pour rétrocompatibilité
      const oldTableRegex = /\{\{table:([^}]+)\}\}/g;
      const oldTableMatches = [...htmlContent.matchAll(oldTableRegex)];
      
      for (const match of oldTableMatches) {
        const tableName = match[1].trim();
        
        // Chercher les placeholders de colonnes après la balise table
        // Format: {{col:nom_colonne}}
        const tableStartIndex = match.index || 0;
        const nextTableIndex = htmlContent.indexOf('{{table:', tableStartIndex + 1);
        const tableSection = nextTableIndex > -1 
          ? htmlContent.substring(tableStartIndex, nextTableIndex)
          : htmlContent.substring(tableStartIndex);
        
        const columnRegex = /\{\{col:([^}]+)\}\}/g;
        const columnMatches = [...tableSection.matchAll(columnRegex)];
        const columns = columnMatches.map(m => m[1].trim());
        
        detectedTablesList.push({
          name: tableName,
          columns: [...new Set(columns)],
          dataSource: '',
        });
      }
      
      setDetectedPlaceholders(simplePlaceholders);
      setDetectedTables(detectedTablesList);
      
      // Améliorer le HTML pour la prévisualisation
      const enhancedHtml = enhanceHtmlForPreview(htmlContent, detectedTablesList);
      
      setPreviewHtml(enhancedHtml);
      
      setFormData(prev => ({
        ...prev,
        type: 'docx',
        fileData: enhancedHtml,
        placeholders: simplePlaceholders.join(', '),
        tables: detectedTablesList,
      }));

      // Afficher les warnings s'il y en a
      if (result.messages.length > 0) {
        console.log('Mammoth conversion warnings:', result.messages);
      }

      const totalElements = simplePlaceholders.length + detectedTablesList.length;
      toast.success(`${simplePlaceholders.length} placeholders et ${detectedTablesList.length} tableaux détectés`);
    } catch (error: any) {
      toast.error(`Erreur de lecture du fichier: ${error.message}`);
    }
  };

  const enhanceHtmlForPreview = (html: string, tables: any[]): string => {
    let enhanced = html;
    
    // Remplacer le nouveau format {{#tableau nom}}...{{/tableau}}
    enhanced = enhanced.replace(/\{\{#tableau\s+([^}]+)\}\}([\s\S]*?)\{\{\/tableau\}\}/g, (match, tableName, content) => {
      return `<div class="table-placeholder-preview" style="background: #f0e7ff; border: 2px solid #9333ea; border-radius: 8px; padding: 16px; margin: 16px 0;">
        <div style="background: #9333ea; color: white; padding: 8px 12px; border-radius: 4px; font-weight: bold; margin-bottom: 12px;">
          📊 Tableau dynamique: ${tableName}
        </div>
        <div style="background: white; padding: 12px; border-radius: 4px; border: 1px solid #d8b4fe;">
          ${content.replace(/\{\{([^}]+)\}\}/g, '<span style="background: #e9d5ff; color: #7c3aed; padding: 2px 6px; border-radius: 3px; font-family: monospace; font-size: 0.85em;">{{$1}}</span>')}
        </div>
        <div style="margin-top: 8px; padding: 8px; background: #faf5ff; border-radius: 4px; font-size: 0.75em; color: #6b21a8;">
          💡 Ce tableau sera rempli avec plusieurs lignes de données lors de la génération
        </div>
      </div>`;
    });
    
    // Remplacer l'ancien format {{table:nom_table}} pour rétrocompatibilité
    enhanced = enhanced.replace(/\{\{table:([^}]+)\}\}/g, (match, tableName) => {
      return `<div class="table-placeholder-preview" style="background: #f0e7ff; border: 2px solid #9333ea; border-radius: 8px; padding: 12px; margin: 16px 0;">
        <span style="background: #9333ea; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 0.85em;">📊 Table: ${tableName}</span>
      </div>`;
    });
    
    // Remplacer les colonnes de table par des spans stylisés
    enhanced = enhanced.replace(/\{\{col:([^}]+)\}\}/g, (match, colName) => {
      return `<span class="column-placeholder-preview" style="background: #e9d5ff; color: #7c3aed; padding: 2px 8px; border-radius: 3px; font-family: monospace; font-size: 0.85em; border: 1px solid #d8b4fe;">${match}</span>`;
    });
    
    // Remplacer les placeholders simples par des spans stylisés
    enhanced = enhanced.replace(/\{\{(?![#\/]|table:|col:)([^}]+)\}\}/g, (match, placeholder) => {
      return `<span class="placeholder-preview" style="background: #dbeafe; color: #1e40af; padding: 2px 6px; border-radius: 3px; font-family: monospace; font-size: 0.85em; border: 1px solid #93c5fd;">${match}</span>`;
    });
    
    // Nettoyer et normaliser le HTML
    enhanced = enhanced
      .replace(/<p><\/p>/g, '<p>&nbsp;</p>') // Garder les paragraphes vides
      .replace(/<br>/g, '<br/>'); // Normaliser les BR
    
    return enhanced;
  };

  const parseHtml = async (file: File) => {
    try {
      const text = await file.text();
      setPreviewHtml(text);
      
      // Extraire les placeholders
      const placeholderRegex = /\{\{([^}]+)\}\}/g;
      const matches = text.match(placeholderRegex);
      const uniquePlaceholders = matches 
        ? [...new Set(matches.map(m => m.replace(/\{\{|\}\}/g, '').trim()))]
        : [];
      
      setDetectedPlaceholders(uniquePlaceholders);
      
      setFormData(prev => ({
        ...prev,
        type: 'html',
        fileData: text,
        placeholders: uniquePlaceholders.join(', '),
      }));

      toast.success(`${uniquePlaceholders.length} placeholders détectés`);
    } catch (error: any) {
      toast.error(`Erreur de lecture du fichier: ${error.message}`);
    }
  };

  const handleSave = async () => {
    if (!formData.name) {
      toast.error('Veuillez remplir le nom du modèle');
      return;
    }
    if (!uploadedFile && !formData.fileData) {
      toast.error('Veuillez charger un fichier DOCX ou HTML');
      return;
    }

    try {
      const placeholderList = formData.placeholders.split(',').map(p => p.trim()).filter(p => p);

      if (uploadedFile) {
        // Envoi multipart : sauvegarde le binaire original sur le serveur
        const token = localStorage.getItem('access_token');
        const fd = new FormData();
        fd.append('file', uploadedFile);
        fd.append('name', formData.name);
        if (formData.description) fd.append('description', formData.description);
        fd.append('orientation', formData.orientation);
        if (previewHtml) fd.append('htmlContent', previewHtml);
        fd.append('placeholders', JSON.stringify(placeholderList));

        const res = await fetch(
          `${(await import('../../../lib/api')).API_BASE_URL}/config/templates/upload`,
          {
            method: 'POST',
            headers: { Authorization: token ? `Bearer ${token}` : '' },
            body: fd,
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Erreur lors de l\'upload');
        }
      } else {
        // Mise à jour metadata uniquement (pas de nouveau fichier)
        await apiCall('/config/templates', {
          method: 'POST',
          body: JSON.stringify({
            id: editingTemplate?.id,
            name: formData.name,
            fileData: formData.fileData,
            orientation: formData.orientation,
            placeholders: placeholderList,
            tables: formData.tables,
          }),
        });
      }

      toast.success('Modèle sauvegardé');
      setShowDialog(false);
      resetForm();
      loadTemplates();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handleEdit = (template: any) => {
    setEditingTemplate(template);
    setFormData({
      name: template.name,
      description: template.description || '',
      type: template.type || 'docx',
      orientation: template.orientation || 'portrait',
      fileData: template.fileData || '',
      placeholders: (template.placeholders || []).join(', '),
      tables: template.tables || [],
    });
    setPreviewHtml(template.fileData || '');
    setDetectedPlaceholders(template.placeholders || []);
    setDetectedTables(template.tables || []);
    setShowDialog(true);
  };

  const handleDelete = async (templateName: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce modèle ?')) return;
    
    try {
      await apiCall(`/config/templates/${templateName}`, { method: 'DELETE' });
      toast.success('Modèle supprimé');
      loadTemplates();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const handlePreview = (template: any) => {
    setPreviewingTemplate(template);
    setShowPreviewDialog(true);
  };

  const handleDownload = async (template: any) => {
    try {
      const { API_BASE_URL } = await import('../../../lib/api');
      const token = localStorage.getItem('access_token');
      const res = await fetch(
        `${API_BASE_URL}/config/templates/${encodeURIComponent(template.name)}/download`,
        { headers: { Authorization: token ? `Bearer ${token}` : '' } }
      );

      if (res.status === 404) {
        toast.error('Fichier original non disponible (le modèle a peut-être été créé avant l\'activation du stockage serveur)');
        return;
      }
      if (!res.ok) {
        toast.error(`Erreur de téléchargement (${res.status})`);
        return;
      }

      // Déduire le nom du fichier depuis le header Content-Disposition ou utiliser le nom du modèle
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName = match ? match[1] : `${template.name}.docx`;

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Modèle téléchargé');
    } catch (error: any) {
      toast.error(error.message || 'Erreur lors du téléchargement');
    }
  };

  const resetForm = () => {
    setEditingTemplate(null);
    setUploadedFile(null);
    setPreviewHtml('');
    setDetectedPlaceholders([]);
    setDetectedTables([]);
    setFormData({
      name: '',
      description: '',
      type: 'docx',
      orientation: 'portrait' as 'portrait' | 'landscape',
      fileData: '',
      placeholders: '',
      tables: [] as any[],
    });
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Modèles de rapport configurés</CardTitle>
            <Button onClick={() => { resetForm(); setShowDialog(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Ajouter un modèle
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {templates.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Orientation</TableHead>
                  <TableHead>Placeholders</TableHead>
                  <TableHead className="w-32">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((template) => (
                  <TableRow key={template.name}>
                    <TableCell className="font-medium">{template.name}</TableCell>
                    <TableCell className="text-sm">{template.description}</TableCell>
                    <TableCell>
                      <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs uppercase">
                        {template.type}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
                        template.orientation === 'landscape' 
                          ? 'bg-orange-100 text-orange-700' 
                          : 'bg-green-100 text-green-700'
                      }`}>
                        {template.orientation === 'landscape' ? '📃 Paysage' : '📄 Portrait'}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-wrap gap-1">
                        {template.placeholders?.slice(0, 3).map((p: string) => (
                          <span key={p} className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs">
                            {`{{${p}}}`}
                          </span>
                        ))}
                        {template.placeholders?.length > 3 && (
                          <span className="text-xs text-muted-foreground">
                            +{template.placeholders.length - 3}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => handlePreview(template)} title="Prévisualiser">
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDownload(template)} title="Télécharger">
                          <Download className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(template)} title="Modifier">
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(template.name)} title="Supprimer">
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-8">Aucun modèle configuré</p>
          )}
        </CardContent>
      </Card>

      <DialogWrapper 
        open={showDialog} 
        onOpenChange={setShowDialog}
        title={editingTemplate ? 'Modifier le modèle de rapport' : 'Nouveau modèle de rapport'}
        description="Uploadez un fichier DOCX ou HTML pour créer un modèle de rapport avec détection automatique des placeholders"
        maxWidth="6xl"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Colonne gauche - Formulaire et Upload */}
          <div className="space-y-4">
            <div
              {...getRootProps()}
              className={`
                border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
                ${isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}
              `}
            >
              <input {...getInputProps()} />
              <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              {isDragActive ? (
                <p>Déposez le fichier ici...</p>
              ) : (
                <div>
                  <p className="font-medium">Glissez-déposez un fichier DOCX ou HTML</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    ou cliquez pour sélectionner
                  </p>
                </div>
              )}
            </div>

            {uploadedFile && (
              <div className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-md">
                <FileText className="w-5 h-5 text-green-600" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-green-900 truncate">{uploadedFile.name}</p>
                  <p className="text-xs text-green-700">
                    {(uploadedFile.size / 1024).toFixed(2)} KB
                  </p>
                </div>
              </div>
            )}

            <Input
              label="Nom du modèle"
              placeholder="Ex: Rapport TTHU"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />

            <Input
              label="Description"
              placeholder="Description du modèle"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />

            <Select
              label="Orientation de la page"
              options={[
                { value: 'portrait', label: '📄 Portrait (Vertical)' },
                { value: 'landscape', label: '📃 Paysage (Horizontal)' },
              ]}
              value={formData.orientation}
              onChange={(e) => setFormData({ ...formData, orientation: e.target.value as 'portrait' | 'landscape' })}
            />

            {detectedPlaceholders.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
                <p className="text-sm font-medium text-blue-900 mb-2">
                  ✓ {detectedPlaceholders.length} placeholders simples détectés :
                </p>
                <div className="flex flex-wrap gap-2">
                  {detectedPlaceholders.map((placeholder) => (
                    <span
                      key={placeholder}
                      className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-mono"
                    >
                      {`{{${placeholder}}}`}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  → Ces placeholders recevront <strong>une seule valeur</strong>
                </p>
              </div>
            )}

            {detectedTables.length > 0 && (
              <div className="bg-purple-50 border border-purple-200 rounded-md p-4">
                <p className="text-sm font-medium text-purple-900 mb-3">
                  📊 {detectedTables.length} tableau(x) dynamique(s) détecté(s) :
                </p>
                {detectedTables.map((table, idx) => (
                  <div key={idx} className="bg-white border border-purple-200 rounded p-3 mb-2">
                    <p className="font-medium text-sm text-purple-900">
                      Table: <code className="bg-purple-100 px-1 rounded">{`{{table:${table.name}}}`}</code>
                    </p>
                    {table.columns.length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs text-purple-700 mb-1">Colonnes détectées:</p>
                        <div className="flex flex-wrap gap-1">
                          {table.columns.map((col: string) => (
                            <span key={col} className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded text-xs font-mono">
                              {`{{col:${col}}}`}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                <p className="text-xs text-muted-foreground mt-2">
                  → Ces tableaux seront remplis avec <strong>plusieurs lignes de données</strong>
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1.5">
                Placeholders (modifiable)
              </label>
              <textarea
                className="flex min-h-[80px] w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="titre_rapport, date_debut, date_fin, montant_total"
                value={formData.placeholders}
                onChange={(e) => setFormData({ ...formData, placeholders: e.target.value })}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Séparez les placeholders par des virgules
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-md p-4">
              <p className="text-sm font-medium text-amber-900 mb-1">💡 Format des placeholders</p>
              <div className="space-y-3 text-xs text-amber-700">
                <div>
                  <strong>Placeholders simples (une valeur) :</strong>
                  <p className="mt-1">
                    Format : <code className="bg-amber-100 px-1.5 py-0.5 rounded ml-1">{`{{nom_variable}}`}</code>
                  </p>
                  <p className="mt-1">
                    Exemples : <code className="bg-amber-100 px-1.5 py-0.5 rounded">{`{{montant_total}}`}</code>, 
                    <code className="bg-amber-100 px-1.5 py-0.5 rounded ml-1">{`{{date_rapport}}`}</code>,
                    <code className="bg-amber-100 px-1.5 py-0.5 rounded ml-1">{`{{nom_utilisateur}}`}</code>
                  </p>
                </div>
                
                <div className="border-t border-amber-300 pt-2">
                  <strong>Tableaux dynamiques (plusieurs lignes) :</strong>
                  <div className="mt-2 space-y-2">
                    <div>
                      <p className="font-medium mb-1">1️⃣ Entourer votre contenu de tableau :</p>
                      <div className="bg-amber-100 p-2 rounded font-mono text-[11px]">
                        {`{{#tableau nom_tableau}}`}<br/>
                        ... contenu avec placeholders ...<br/>
                        {`{{/tableau}}`}
                      </div>
                    </div>
                    
                    <div>
                      <p className="font-medium mb-1">2️⃣ �� l'intérieur, utilisez des placeholders normaux :</p>
                      <div className="bg-amber-100 p-2 rounded font-mono text-[11px]">
                        {`{{#tableau transactions}}`}<br/>
                        Date : {`{{date}}`}<br/>
                        Montant : {`{{montant}}`} FCFA<br/>
                        Bénéficiaire : {`{{beneficiaire}}`}<br/>
                        {`{{/tableau}}`}
                      </div>
                    </div>
                    
                    <div className="bg-amber-200/50 p-2 rounded">
                      <p className="font-medium">📌 Important :</p>
                      <ul className="list-disc ml-4 mt-1 space-y-0.5">
                        <li>Placez les balises <code className="bg-amber-100 px-1 rounded">{`{{#tableau}}`}</code> et <code className="bg-amber-100 px-1 rounded">{`{{/tableau}}`}</code> dans le document Word, PAS dans un tableau Word</li>
                        <li>Le système détectera automatiquement toutes les variables entre les balises comme colonnes du tableau</li>
                        <li>Chaque bloc sera répété pour chaque ligne de données</li>
                      </ul>
                    </div>
                  </div>
                </div>
                
                <div className="border-t border-amber-300 pt-2">
                  <strong>Exemple complet :</strong>
                  <div className="bg-white border border-amber-200 p-2 rounded mt-1 font-mono text-[11px]">
                    <span className="text-gray-600">Rapport du</span> <span className="text-blue-600">{`{{date_rapport}}`}</span><br/>
                    <span className="text-gray-600">Total :</span> <span className="text-blue-600">{`{{montant_total}}`}</span> FCFA<br/>
                    <br/>
                    <span className="text-purple-600">{`{{#tableau transactions}}`}</span><br/>
                    <span className="text-gray-600 ml-2">Réf :</span> <span className="text-purple-600">{`{{reference}}`}</span><br/>
                    <span className="text-gray-600 ml-2">Montant :</span> <span className="text-purple-600">{`{{montant}}`}</span><br/>
                    <span className="text-purple-600">{`{{/tableau}}`}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Colonne droite - Prévisualisation */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-medium">Prévisualisation du modèle</h3>
                {previewHtml && (
                  <div className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium ${
                    formData.orientation === 'landscape' 
                      ? 'bg-orange-100 text-orange-700' 
                      : 'bg-green-100 text-green-700'
                  }`}>
                    {formData.orientation === 'landscape' ? (
                      <>
                        <span className="text-base">📃</span>
                        <span>Format Paysage (Horizontal)</span>
                      </>
                    ) : (
                      <>
                        <span className="text-base">📄</span>
                        <span>Format Portrait (Vertical)</span>
                      </>
                    )}
                  </div>
                )}
              </div>
              {previewHtml ? (
                <div className="flex justify-center items-start">
                  <div 
                    className={`border-2 border-gray-300 rounded-lg overflow-auto bg-white shadow-lg ${
                      formData.orientation === 'landscape' ? 'landscape-preview' : 'portrait-preview'
                    }`} 
                    style={{ 
                      width: formData.orientation === 'landscape' ? '100%' : '70%',
                      maxWidth: formData.orientation === 'landscape' ? '900px' : '600px',
                      minHeight: formData.orientation === 'landscape' ? '400px' : '600px',
                      aspectRatio: formData.orientation === 'landscape' ? '1.414' : '0.707',
                      padding: '40px 30px',
                      maxHeight: '700px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
                    }}
                  >
                    <div 
                      className="document-preview"
                      dangerouslySetInnerHTML={{ __html: previewHtml }}
                      style={{
                        fontSize: formData.orientation === 'landscape' ? '13px' : '14px',
                        lineHeight: '1.6'
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-border rounded-md p-12 text-center text-muted-foreground">
                  <FileText className="w-16 h-16 mx-auto mb-4 opacity-50" />
                  <p>Aucun fichier chargé</p>
                  <p className="text-sm mt-1">
                    Uploadez un fichier DOCX ou HTML pour voir la prévisualisation
                  </p>
                </div>
              )}
            </div>

            {previewHtml && (
              <div className="bg-muted p-3 rounded-md">
                <p className="text-xs text-muted-foreground">
                  <strong>Note :</strong> La prévisualisation imite le rendu d'un document Word avec l'orientation sélectionnée. 
                  Les placeholders apparaissent en couleur et seront remplacés par les valeurs réelles lors de la génération.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 justify-end mt-6 pt-6 border-t">
          <Button variant="outline" onClick={() => setShowDialog(false)}>
            Annuler
          </Button>
          <Button onClick={handleSave} disabled={!formData.name || (!formData.fileData && !uploadedFile)}>
            Sauvegarder le modèle
          </Button>
        </div>
      </DialogWrapper>

      <DialogWrapper 
        open={showPreviewDialog} 
        onOpenChange={setShowPreviewDialog}
        title={previewingTemplate ? `Prévisualisation de ${previewingTemplate.name}` : 'Prévisualisation'}
        description="Voir la prévisualisation du modèle de rapport"
        maxWidth="6xl"
      >
        {previewingTemplate && (
          <div className="space-y-4">
            <div className="flex items-center justify-center">
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium ${
                previewingTemplate.orientation === 'landscape' 
                  ? 'bg-orange-100 text-orange-700' 
                  : 'bg-green-100 text-green-700'
              }`}>
                {previewingTemplate.orientation === 'landscape' ? (
                  <>
                    <span className="text-base">📃</span>
                    <span>Format Paysage (Horizontal)</span>
                  </>
                ) : (
                  <>
                    <span className="text-base">📄</span>
                    <span>Format Portrait (Vertical)</span>
                  </>
                )}
              </div>
            </div>
            <div 
              className={`border border-border rounded-lg overflow-auto bg-white p-6 shadow-sm ${
                previewingTemplate.orientation === 'landscape' ? 'landscape-preview' : 'portrait-preview'
              }`} 
              style={{ 
                maxHeight: '650px',
                aspectRatio: previewingTemplate.orientation === 'landscape' ? '297/210' : '210/297',
                maxWidth: previewingTemplate.orientation === 'landscape' ? '100%' : '75%',
                margin: '0 auto'
              }}
            >
              <div 
                className="document-preview"
                dangerouslySetInnerHTML={{ __html: previewingTemplate.fileData || '' }}
              />
            </div>
          </div>
        )}
      </DialogWrapper>
    </>
  );
}
