import React, { useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { FileText, Edit, Trash2, Plus, ChevronDown, ChevronUp, Search, X } from 'lucide-react';

interface CalculationsByTemplateProps {
  templates: any[];
  calculations: any[];
  predefinedFunctions: any[];
  onEdit: (calc: any) => void;
  onDelete: (calcName: string) => void;
  onCreateForPlaceholder: (templateName: string, placeholder: string, isTable: boolean) => void;
}

export function CalculationsByTemplate({
  templates,
  calculations,
  predefinedFunctions,
  onEdit,
  onDelete,
  onCreateForPlaceholder,
}: CalculationsByTemplateProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTemplates, setExpandedTemplates] = useState<Set<string>>(
    new Set(templates.map((t: any) => t.name))
  );

  const toggleTemplate = (templateName: string) => {
    const newExpanded = new Set(expandedTemplates);
    if (newExpanded.has(templateName)) {
      newExpanded.delete(templateName);
    } else {
      newExpanded.add(templateName);
    }
    setExpandedTemplates(newExpanded);
  };

  const collapseAll = () => {
    setExpandedTemplates(new Set());
  };

  const expandAll = () => {
    setExpandedTemplates(new Set(templates.map((t: any) => t.name)));
  };

  // Filtrer les modèles selon la recherche
  const filteredTemplates = templates.filter((template: any) =>
    template.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  if (templates.length === 0) {
    return (
      <p className="text-center text-muted-foreground py-8">
        Aucun modèle de rapport configuré. Créez d'abord un modèle dans l'onglet "Modèles de rapport".
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barre de recherche et contrôles */}
      <div className="flex items-center gap-3 p-4 bg-muted/30 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher un modèle de rapport..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 pr-10"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={expandAll}
            className="text-xs"
          >
            <ChevronDown className="w-3 h-3 mr-1" />
            Tout déplier
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={collapseAll}
            className="text-xs"
          >
            <ChevronUp className="w-3 h-3 mr-1" />
            Tout réduire
          </Button>
        </div>
      </div>

      {/* Résultats de recherche */}
      {searchQuery && (
        <div className="text-sm text-muted-foreground px-2">
          {filteredTemplates.length} modèle{filteredTemplates.length > 1 ? 's' : ''} trouvé{filteredTemplates.length > 1 ? 's' : ''}
        </div>
      )}

      <div className="space-y-4">
        {/* Afficher tous les modèles avec leur progression */}
        {filteredTemplates.map((template: any) => {
          // Trouver les calculs pour ce modèle
          const templateCalcs = calculations.filter((calc: any) => calc.linkedTemplate === template.name);
          
          // Obtenir tous les placeholders du modèle (simples + tableaux)
          const allPlaceholders = [
            ...(template.placeholders || []),
            ...(template.tables || []).map((t: any) => t.name)
          ];
          
          // Trouver les placeholders alimentés
          const fedPlaceholders = templateCalcs.map((calc: any) => calc.linkedPlaceholder);
          const unfedPlaceholders = allPlaceholders.filter((p: string) => !fedPlaceholders.includes(p));
          
          const completionRate = allPlaceholders.length > 0 
            ? Math.round((fedPlaceholders.length / allPlaceholders.length) * 100)
            : 0;
          
          return (
            <div key={template.name} className="border rounded-lg bg-white">
              {/* En-tête avec statistiques - cliquable pour réduire/étendre */}
              <div className="p-4">
                <button
                  onClick={() => toggleTemplate(template.name)}
                  className="w-full flex items-center justify-between mb-2 hover:opacity-80 transition-opacity"
                >
                  <h3 className="font-semibold text-lg flex items-center gap-2">
                    {expandedTemplates.has(template.name) ? (
                      <ChevronDown className="w-5 h-5 text-primary" />
                    ) : (
                      <ChevronUp className="w-5 h-5 text-primary" />
                    )}
                    <FileText className="w-5 h-5 text-primary" />
                    {template.name}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-medium px-3 py-1 rounded-full ${
                      completionRate === 100 ? 'bg-green-100 text-green-700' :
                      completionRate >= 50 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {completionRate}% configuré
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {fedPlaceholders.length}/{allPlaceholders.length} placeholders
                    </span>
                  </div>
                </button>
                
                {/* Barre de progression */}
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full transition-all ${
                      completionRate === 100 ? 'bg-green-500' :
                      completionRate >= 50 ? 'bg-yellow-500' :
                      'bg-red-500'
                    }`}
                    style={{ width: `${completionRate}%` }}
                  />
                </div>
              </div>

              {/* Contenu réductible */}
              {expandedTemplates.has(template.name) && (
                <div className="px-4 pb-4">
                  {/* Placeholders non alimentés */}
                  {unfedPlaceholders.length > 0 && (
                <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-md">
                  <div className="flex items-start gap-2">
                    <span className="text-orange-600 font-medium text-sm">
                      ⚠️ {unfedPlaceholders.length} placeholder{unfedPlaceholders.length > 1 ? 's' : ''} non alimenté{unfedPlaceholders.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {unfedPlaceholders.map((placeholder: string) => {
                      const isTable = (template.tables || []).some((t: any) => t.name === placeholder);
                      return (
                        <button
                          key={placeholder}
                          onClick={() => onCreateForPlaceholder(template.name, placeholder, isTable)}
                          className="text-xs px-2 py-1 bg-white border border-orange-300 rounded hover:bg-orange-100 transition-colors flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          {`{{${placeholder}}}`}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-orange-600 mt-2">
                    Cliquez sur un placeholder pour créer un calcul
                  </p>
                </div>
              )}
              
              {/* Liste des calculs configurés */}
              {templateCalcs.length > 0 && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nom</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Destination</TableHead>
                      <TableHead>Formule</TableHead>
                      <TableHead className="w-24">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {templateCalcs.map((calc: any) => {
                      // Déterminer le type et la formule selon dataSourceType
                      let typeLabel = '';
                      let formulaDisplay = '';
                      
                      if (calc.dataSourceType === 'calculation') {
                        typeLabel = calc.operation?.toUpperCase() || 'CALCUL';
                        formulaDisplay = `${calc.operation?.toUpperCase()}(${calc.field || '...'})`;
                        if (calc.filterField) {
                          formulaDisplay += ` WHERE ${calc.filterField} ${calc.filterOperator} ${calc.filterValue}`;
                        }
                      } else if (calc.dataSourceType === 'constant') {
                        typeLabel = 'CONSTANTE';
                        formulaDisplay = `"${calc.constantValue}"`;
                      } else if (calc.dataSourceType === 'function') {
                        typeLabel = 'FONCTION';
                        const func = predefinedFunctions.find(f => f.value === calc.functionType);
                        formulaDisplay = func ? func.label : calc.functionType;
                      }

                      return (
                        <TableRow key={calc.name}>
                          <TableCell className="font-medium">{calc.name}</TableCell>
                          <TableCell>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              calc.dataSourceType === 'calculation' ? 'bg-blue-100 text-blue-700' :
                              calc.dataSourceType === 'constant' ? 'bg-green-100 text-green-700' :
                              'bg-purple-100 text-purple-700'
                            }`}>
                              {typeLabel}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm">
                            {calc.placeholderType === 'table' ? (
                              <span className="flex items-center gap-1">
                                <span className="text-xs bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded">TABLEAU</span>
                                {calc.linkedPlaceholder}
                              </span>
                            ) : (
                              <span>{`{{${calc.linkedPlaceholder}}}`}</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm font-mono max-w-xs truncate" title={formulaDisplay}>
                            {formulaDisplay}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-2">
                              <Button size="sm" variant="ghost" onClick={() => onEdit(calc)}>
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => onDelete(calc.name)}>
                                <Trash2 className="w-4 h-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
              
              {templateCalcs.length === 0 && unfedPlaceholders.length === 0 && (
                <p className="text-center text-muted-foreground py-4 text-sm">
                  Aucun placeholder dans ce modèle
                </p>
              )}
                </div>
              )}
            </div>
          );
        })}
        
        {/* Calculs sans modèle */}
        {calculations.filter((calc: any) => !calc.linkedTemplate).length > 0 && (
          <div className="border rounded-lg p-4 bg-gray-50">
            <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
              <FileText className="w-5 h-5 text-gray-400" />
              Sans modèle
              <span className="text-sm font-normal text-muted-foreground">
                ({calculations.filter((calc: any) => !calc.linkedTemplate).length} calcul{calculations.filter((calc: any) => !calc.linkedTemplate).length > 1 ? 's' : ''})
              </span>
            </h3>
            
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Formule</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calculations.filter((calc: any) => !calc.linkedTemplate).map((calc: any) => {
                  let typeLabel = '';
                  let formulaDisplay = '';
                  
                  if (calc.dataSourceType === 'calculation') {
                    typeLabel = calc.operation?.toUpperCase() || 'CALCUL';
                    formulaDisplay = `${calc.operation?.toUpperCase()}(${calc.field || '...'})`;
                  } else if (calc.dataSourceType === 'constant') {
                    typeLabel = 'CONSTANTE';
                    formulaDisplay = `"${calc.constantValue}"`;
                  } else if (calc.dataSourceType === 'function') {
                    typeLabel = 'FONCTION';
                    const func = predefinedFunctions.find(f => f.value === calc.functionType);
                    formulaDisplay = func ? func.label : calc.functionType;
                  }

                  return (
                    <TableRow key={calc.name}>
                      <TableCell className="font-medium">{calc.name}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          calc.dataSourceType === 'calculation' ? 'bg-blue-100 text-blue-700' :
                          calc.dataSourceType === 'constant' ? 'bg-green-100 text-green-700' :
                          'bg-purple-100 text-purple-700'
                        }`}>
                          {typeLabel}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm font-mono max-w-xs truncate" title={formulaDisplay}>
                        {formulaDisplay}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button size="sm" variant="ghost" onClick={() => onEdit(calc)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => onDelete(calc.name)}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
