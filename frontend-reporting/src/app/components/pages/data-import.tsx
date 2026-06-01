import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Select } from '../ui/select';
import { Upload, FileText, CheckCircle, AlertCircle, Zap } from 'lucide-react';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8082';

export function DataImport() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileType, setFileType] = useState('auto');
  const [parsedData, setParsedData] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [configuredFileTypes, setConfiguredFileTypes] = useState<any[]>([]);
  const [validationStatus, setValidationStatus] = useState<{ valid: boolean; message?: string } | null>(null);
  /** true when the current file/type pair requires server-side parsing */
  const [isServerParsed, setIsServerParsed] = useState(false);

  React.useEffect(() => {
    loadConfiguredFileTypes();
  }, []);

  const loadConfiguredFileTypes = async () => {
    try {
      const result = await apiCall('/config/file-types');
      setConfiguredFileTypes(result.configs || []);
    } catch (error: any) {
      console.error('Load configured file types error:', error);
      setConfiguredFileTypes([]);
    }
  };

  const fileTypes = [
    { value: 'auto', label: 'Détection automatique' },
    ...configuredFileTypes.map((config: any) => ({
      value: config.name,
      label: config.name,
    })),
  ];

  // ── helpers ────────────────────────────────────────────────────────────────

  const getFileTypeConfig = (typeName: string) =>
    configuredFileTypes.find((c: any) => c.name === typeName);

  /**
   * Returns true when the file-type config declares a custom server-side parser
   * (validationRules.parser is set, e.g. "swift_mt950").
   */
  const isServerSideParsed = (typeName: string): boolean => {
    const config = getFileTypeConfig(typeName);
    return !!config?.validationRules?.parser;
  };

  const detectFileType = (filename: string): string => {
    const lower = filename.toLowerCase();
    for (const config of configuredFileTypes) {
      if (lower.includes(config.name.toLowerCase())) {
        return config.name;
      }
    }
    return 'unknown';
  };

  // ── client-side parsers (CSV / XLSX / JSON) ────────────────────────────────

  const parseFile = async (file: File): Promise<any[]> => {
    const extension = file.name.split('.').pop()?.toLowerCase();

    if (extension === 'csv') {
      return new Promise((resolve, reject) => {
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => resolve(results.data),
          error: (error) => reject(error),
        });
      });
    } else if (extension === 'xlsx' || extension === 'xls') {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      return XLSX.utils.sheet_to_json(firstSheet);
    } else if (extension === 'json') {
      const text = await file.text();
      return JSON.parse(text);
    } else if (extension === 'pdf') {
      toast.info("L'analyse PDF nécessite un traitement serveur");
      return [];
    }

    throw new Error('Format de fichier non supporté');
  };

  // ── server-side preview (SWIFT / custom parsers) ───────────────────────────

  const fetchServerPreview = async (file: File, typeName: string): Promise<any[]> => {
    const token = localStorage.getItem('access_token');
    const formData = new FormData();
    formData.append('file', file);
    if (typeName && typeName !== 'auto') {
      formData.append('fileType', typeName);
    }

    const resp = await fetch(`${API_BASE}/imports/preview`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(json.error || 'Erreur de prévisualisation serveur');
    }
    return json.data || [];
  };

  // ── drop handler ───────────────────────────────────────────────────────────

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      setSelectedFile(file);
      setImportResult(null);
      setValidationStatus(null);
      setIsServerParsed(false);
      setParsedData([]);

      const effectiveType =
        fileType !== 'auto' ? fileType : detectFileType(file.name);

      // ── server-side parser (e.g. SWIFT MT950) ───────────────────────────
      if (isServerSideParsed(effectiveType)) {
        setIsServerParsed(true);
        setPreviewing(true);
        try {
          const data = await fetchServerPreview(file, effectiveType);
          setParsedData(data);
          setValidationStatus({
            valid: true,
            message: `✓ Moteur ${getFileTypeConfig(effectiveType)?.validationRules?.parser?.toUpperCase().replace('_', ' ')} — ${data.length} transaction(s) détectée(s)`,
          });
          toast.success(`Fichier analysé: ${data.length} transactions`);
        } catch (error: any) {
          setValidationStatus({ valid: false, message: error.message });
          toast.error(`Erreur d'analyse: ${error.message}`);
        } finally {
          setPreviewing(false);
        }
        return;
      }

      // ── standard client-side parsing ─────────────────────────────────────
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (extension === 'pdf') {
        setValidationStatus({
          valid: true,
          message: `✓ Fichier PDF — traitement côté serveur`,
        });
        return;
      }

      try {
        const data = await parseFile(file);
        setParsedData(data);
        performValidation(file, data, effectiveType);
        toast.success(`Fichier analysé: ${data.length} lignes détectées`);
      } catch (error: any) {
        toast.error(`Erreur d'analyse: ${error.message}`);
        setParsedData([]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fileType, configuredFileTypes],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'application/json': ['.json'],
      'application/pdf': ['.pdf'],
    },
    multiple: false,
  });

  // ── validation helpers (standard files only) ──────────────────────────────

  const validateFileType = (
    detectedType: string,
  ): { valid: boolean; config?: any; error?: string } => {
    if (detectedType === 'unknown') {
      return {
        valid: false,
        error: 'Type de fichier non identifié. Veuillez sélectionner manuellement le type.',
      };
    }
    const config = getFileTypeConfig(detectedType);
    if (!config) {
      const available = configuredFileTypes.map((c: any) => c.name).join(', ');
      return {
        valid: false,
        error: `Type "${detectedType}" non pris en charge. Types disponibles: ${available || 'Aucun type configuré'}`,
      };
    }
    return { valid: true, config };
  };

  const validateFileFormat = (
    file: File,
    config: any,
  ): { valid: boolean; error?: string } => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension) return { valid: false, error: 'Extension de fichier manquante' };
    const allowed: string[] = config.formats || config.extensions || [];
    if (allowed.length > 0 && !allowed.includes(extension)) {
      return {
        valid: false,
        error: `Format .${extension} non autorisé. Formats acceptés: ${allowed.join(', ')}`,
      };
    }
    return { valid: true };
  };

  const validateRequiredColumns = (
    data: any[],
    config: any,
  ): { valid: boolean; error?: string } => {
    if (!data || data.length === 0)
      return { valid: false, error: 'Aucune donnée trouvée dans le fichier' };
    const required: string[] = config.requiredColumns || [];
    const fileColumns = Object.keys(data[0] || {});
    const missing = required.filter((col) => !fileColumns.includes(col));
    if (missing.length > 0) {
      return {
        valid: false,
        error: `Colonnes manquantes: ${missing.join(', ')}`,
      };
    }
    return { valid: true };
  };

  const performValidation = (file: File, data: any[], type: string) => {
    if (configuredFileTypes.length === 0) {
      setValidationStatus({
        valid: false,
        message: 'Aucun type de fichier configuré.',
      });
      return;
    }
    const typeValidation = validateFileType(type);
    if (!typeValidation.valid) {
      setValidationStatus({ valid: false, message: typeValidation.error });
      return;
    }
    const config = typeValidation.config;
    const formatValidation = validateFileFormat(file, config);
    if (!formatValidation.valid) {
      setValidationStatus({ valid: false, message: formatValidation.error });
      return;
    }
    const columnsValidation = validateRequiredColumns(data, config);
    if (!columnsValidation.valid) {
      setValidationStatus({ valid: false, message: columnsValidation.error });
      return;
    }
    setValidationStatus({ valid: true, message: `✓ Fichier conforme au type "${type}"` });
  };

  // ── import handler ─────────────────────────────────────────────────────────

  const handleImport = async () => {
    if (!selectedFile) {
      toast.error('Veuillez sélectionner un fichier');
      return;
    }

    if (configuredFileTypes.length === 0) {
      toast.error(
        "Aucun type de fichier configuré. Veuillez d'abord configurer les types dans Paramétrage.",
      );
      return;
    }

    setImporting(true);

    try {
      const extension = selectedFile.name.split('.').pop()?.toLowerCase();
      const effectiveType =
        fileType === 'auto' ? detectFileType(selectedFile.name) : fileType;

      // ── server-side parser (SWIFT, PDF, etc.) ─────────────────────────────
      if (isServerParsed || extension === 'pdf') {
        const token = localStorage.getItem('access_token');
        const formData = new FormData();
        formData.append('file', selectedFile);
        if (effectiveType && effectiveType !== 'auto' && effectiveType !== 'unknown') {
          formData.append('fileType', effectiveType);
        }

        const response = await fetch(`${API_BASE}/imports/upload`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });

        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || result.message || "Erreur lors de l'import");
        }

        setImportResult(result);
        toast.success(result.message || 'Fichier importé avec succès');
        resetForm();
        return;
      }

      // ── standard CSV / XLSX / JSON ─────────────────────────────────────────
      if (parsedData.length === 0) {
        toast.error("Veuillez analyser le fichier avant de l'importer");
        return;
      }

      const typeValidation = validateFileType(effectiveType);
      if (!typeValidation.valid) {
        toast.error(typeValidation.error);
        return;
      }
      const formatValidation = validateFileFormat(selectedFile, typeValidation.config);
      if (!formatValidation.valid) {
        toast.error(formatValidation.error);
        return;
      }
      const columnsValidation = validateRequiredColumns(parsedData, typeValidation.config);
      if (!columnsValidation.valid) {
        toast.error(columnsValidation.error);
        return;
      }

      const result = await apiCall('/imports', {
        method: 'POST',
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileType: effectiveType,
          data: parsedData,
          metadata: {
            size: selectedFile.size,
            uploadedAt: new Date().toISOString(),
          },
        }),
      });

      setImportResult(result);
      toast.success(result.message);
      resetForm();
    } catch (error: any) {
      if (error.message?.includes('Duplicate')) {
        toast.error('Données en doublon détectées. Import rejeté.');
      } else {
        toast.error(error.message || "Erreur lors de l'import");
      }
    } finally {
      setImporting(false);
    }
  };

  const resetForm = () => {
    setSelectedFile(null);
    setParsedData([]);
    setFileType('auto');
    setValidationStatus(null);
    setIsServerParsed(false);
  };

  // ── derived state ──────────────────────────────────────────────────────────

  const extension = selectedFile?.name.split('.').pop()?.toLowerCase();
  const isPdf = extension === 'pdf';
  const canImport =
    !!selectedFile &&
    !importing &&
    (validationStatus == null || validationStatus.valid) &&
    (isServerParsed || isPdf || parsedData.length > 0);

  // columns for preview table (all of them, horizontally scrollable)
  const previewColumns =
    parsedData.length > 0 ? Object.keys(parsedData[0]) : [];

  // ── render ─────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl">
      <div className="mb-6 lg:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold">Import et intégration de données</h1>
        <p className="text-muted-foreground mt-2">
          Importez vos fichiers CSV, XLSX, JSON ou PDF
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── Left: upload card ── */}
        <Card>
          <CardHeader>
            <CardTitle>Charger un fichier</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              {...getRootProps()}
              className={`
                border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
                ${isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary'}
              `}
            >
              <input {...getInputProps()} />
              <Upload className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              {isDragActive ? (
                <p>Déposez le fichier ici...</p>
              ) : (
                <div>
                  <p className="font-medium">Glissez-déposez un fichier</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    ou cliquez pour sélectionner
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    CSV, XLSX, JSON, PDF
                  </p>
                </div>
              )}
            </div>

            {selectedFile && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 bg-muted rounded-md">
                  <FileText className="w-5 h-5 text-primary" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{selectedFile.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(2)} KB
                    </p>
                  </div>
                  {isServerParsed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                      <Zap className="w-3 h-3" /> Moteur serveur
                    </span>
                  )}
                </div>

                {validationStatus && (
                  <div
                    className={`p-3 rounded-md border ${
                      validationStatus.valid
                        ? 'bg-green-50 border-green-200'
                        : 'bg-red-50 border-red-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {validationStatus.valid ? (
                        <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <p
                          className={`text-sm font-medium ${
                            validationStatus.valid ? 'text-green-900' : 'text-red-900'
                          }`}
                        >
                          {validationStatus.valid ? 'Validation réussie' : 'Validation échouée'}
                        </p>
                        <p
                          className={`text-xs mt-1 ${
                            validationStatus.valid ? 'text-green-700' : 'text-red-700'
                          }`}
                        >
                          {validationStatus.message}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <Select
              label="Type de fichier"
              options={fileTypes}
              value={fileType}
              onChange={(e) => {
                const newType = e.target.value;
                setFileType(newType);
                if (selectedFile) {
                  const effective = newType === 'auto' ? detectFileType(selectedFile.name) : newType;
                  if (isServerSideParsed(effective)) {
                    // re-run server preview with new type
                    setIsServerParsed(true);
                    setPreviewing(true);
                    setParsedData([]);
                    fetchServerPreview(selectedFile, effective)
                      .then((data) => {
                        setParsedData(data);
                        setValidationStatus({
                          valid: true,
                          message: `✓ Moteur ${getFileTypeConfig(effective)?.validationRules?.parser?.toUpperCase().replace('_', ' ')} — ${data.length} transaction(s)`,
                        });
                      })
                      .catch((err) => setValidationStatus({ valid: false, message: err.message }))
                      .finally(() => setPreviewing(false));
                  } else {
                    setIsServerParsed(false);
                    if (parsedData.length > 0) {
                      performValidation(selectedFile, parsedData, effective);
                    }
                  }
                }
              }}
            />

            <Button
              onClick={handleImport}
              disabled={!canImport}
              className="w-full"
            >
              {importing ? 'Import en cours...' : 'Importer les données'}
            </Button>
          </CardContent>
        </Card>

        {/* ── Right: preview card ── */}
        <Card>
          <CardHeader>
            <CardTitle>Aperçu des données</CardTitle>
          </CardHeader>
          <CardContent>
            {previewing ? (
              <div className="text-center py-12 text-muted-foreground">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm">Analyse en cours côté serveur…</p>
              </div>
            ) : parsedData.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-green-600" />
                    <span className="font-medium">
                      {parsedData.length} ligne{parsedData.length > 1 ? 's' : ''} —{' '}
                      {previewColumns.length} colonne{previewColumns.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  {isServerParsed && (
                    <span className="text-xs text-blue-600 font-medium">SWIFT MT950</span>
                  )}
                </div>

                <div className="overflow-auto max-h-96 border border-border rounded-md">
                  <table className="w-full text-xs whitespace-nowrap">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="px-2 py-1.5 text-left font-medium text-muted-foreground w-8">#</th>
                        {previewColumns.map((key) => (
                          <th key={key} className="px-2 py-1.5 text-left font-medium min-w-[100px]">
                            {key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parsedData.slice(0, 20).map((row, idx) => (
                        <tr key={idx} className="border-t border-border hover:bg-muted/40">
                          <td className="px-2 py-1.5 text-muted-foreground">{idx + 1}</td>
                          {previewColumns.map((key) => (
                            <td key={key} className="px-2 py-1.5 max-w-[200px] truncate">
                              {String(row[key] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {parsedData.length > 20 && (
                  <p className="text-xs text-muted-foreground text-center">
                    Affichage des 20 premières lignes sur {parsedData.length}
                  </p>
                )}
              </div>
            ) : isPdf || (isServerParsed && !validationStatus) ? (
              <div className="text-center py-12 text-muted-foreground">
                <Zap className="w-12 h-12 mx-auto mb-3 opacity-40" />
                <p>Traitement côté serveur</p>
                <p className="text-sm mt-1">
                  Les données seront analysées par le moteur{' '}
                  {isServerParsed ? 'SWIFT MT950' : 'PDF'} lors de l'import
                </p>
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>Aucune donnée à afficher</p>
                <p className="text-sm mt-1">Sélectionnez un fichier pour voir l'aperçu</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Import result ── */}
      {importResult && (
        <Card className="mt-6 border-green-200 bg-green-50">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
              <div>
                <p className="font-medium text-green-900">Import réussi</p>
                <p className="text-sm text-green-700 mt-1">{importResult.message}</p>
                {importResult.import && (
                  <p className="text-xs text-green-600 mt-2">
                    ID: {importResult.import.id}
                    {importResult.import.rowCount != null &&
                      ` · ${importResult.import.rowCount} ligne(s)`}
                    {importResult.import.fileType && ` · ${importResult.import.fileType}`}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
