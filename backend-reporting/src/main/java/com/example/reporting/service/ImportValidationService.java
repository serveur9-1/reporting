package com.example.reporting.service;

import com.example.reporting.entity.FileTypeConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.security.MessageDigest;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ImportValidationService {

    private final ImportRepository importRepository;

    /**
     * Valide les colonnes requises ET les formats de valeur selon la configuration.
     * 1) Vérifie que toutes les colonnes requises sont présentes dans le fichier.
     * 2) Pour chaque colonne avec un type défini, vérifie le format des valeurs.
     */
    @SuppressWarnings("unchecked")
    public ValidationResult validateColumns(List<Map<String, Object>> data, FileTypeConfig config) {
        ValidationResult result = new ValidationResult();

        if (config == null || config.getValidationRules() == null) {
            result.setValid(true);
            return result;
        }

        if (data.isEmpty()) {
            result.addError("Le fichier est vide");
            return result;
        }

        Map<String, Object> rules = config.getValidationRules();
        Set<String> availableColumns = data.get(0).keySet();

        // ── 1. Vérification des colonnes requises ──────────────────────────
        List<String> requiredColumns = (List<String>) rules.get("requiredColumns");
        if (requiredColumns != null && !requiredColumns.isEmpty()) {
            List<String> missing = requiredColumns.stream()
                    .filter(col -> !availableColumns.contains(col))
                    .collect(Collectors.toList());
            if (!missing.isEmpty()) {
                result.addError("Colonnes manquantes : " + String.join(", ", missing));
            }
        }

        // ── 2. Validation des formats par colonne (columnDefs) ─────────────
        List<Map<String, Object>> columnDefs = (List<Map<String, Object>>) rules.get("columnDefs");
        if (columnDefs != null && !columnDefs.isEmpty()) {
            int limit = Math.min(data.size(), 200); // limiter à 200 lignes vérifiées
            for (Map<String, Object> colDef : columnDefs) {
                String colName   = (String) colDef.get("name");
                String colType   = (String) colDef.getOrDefault("type", "text");
                String colFormat = (String) colDef.get("format");
                String colPattern= (String) colDef.get("pattern");

                if (colName == null || colName.isBlank()) continue;
                if (!availableColumns.contains(colName)) continue; // déjà signalé ci-dessus

                String regex = buildValidationPattern(colType, colFormat, colPattern);
                if (regex == null) continue; // type sans contrainte (text, email simple)

                int errorCount = 0;
                for (int i = 0; i < limit; i++) {
                    Object raw = data.get(i).get(colName);
                    if (raw == null) continue;
                    String value = raw.toString().trim();
                    if (value.isEmpty()) continue;
                    if (!value.matches(regex)) {
                        String formatLabel = colFormat != null ? colType + " " + colFormat : colType;
                        result.addError(String.format(
                                "Colonne '%s' ligne %d : valeur '%s' ne correspond pas au format attendu (%s)",
                                colName, i + 2, value, formatLabel));
                        if (++errorCount >= 3) break; // max 3 erreurs par colonne
                    }
                }
            }
        }

        if (result.getErrors().isEmpty()) {
            result.setValid(true);
        }
        return result;
    }

    /**
     * Construit le pattern de validation Java selon le type et le format déclarés.
     * Retourne null si aucune contrainte de format n'est applicable.
     */
    private String buildValidationPattern(String type, String format, String pattern) {
        if (type == null) return null;
        switch (type) {
            case "integer":
                return "^-?\\d+$";
            case "decimal":
                return "comma".equals(format) ? "^-?\\d+(,\\d+)?$" : "^-?\\d+(\\.\\d+)?$";
            case "email":
                return "^[\\w._%+\\-]+@[\\w.\\-]+\\.[a-zA-Z]{2,}$";
            case "regex":
                return (pattern != null && !pattern.isBlank()) ? pattern : null;
            case "boolean":
                if (format == null || "true/false".equals(format)) return "^(?i)(true|false)$";
                if ("1/0".equals(format))      return "^(1|0)$";
                if ("oui/non".equals(format))  return "^(?i)(oui|non)$";
                if ("O/N".equals(format))      return "^(O|N)$";
                return null;
            case "date":
                if (format == null || "DD/MM/YYYY".equals(format) || "MM/DD/YYYY".equals(format))
                    return "^\\d{2}/\\d{2}/\\d{4}$";
                if ("YYYY-MM-DD".equals(format)) return "^\\d{4}-\\d{2}-\\d{2}$";
                if ("DD-MM-YYYY".equals(format)) return "^\\d{2}-\\d{2}-\\d{4}$";
                if ("YYYYMMDD".equals(format))   return "^\\d{8}$";
                if ("DD/MM/YY".equals(format))   return "^\\d{2}/\\d{2}/\\d{2}$";
                return null;
            default:
                return null; // text : aucune contrainte
        }
    }

    /**
     * Détecte les doublons via hash sur clés uniques
     */
    public DuplicateDetectionResult detectDuplicates(
            List<Map<String, Object>> newData, 
            FileTypeConfig config,
            String fileType) {
        
        DuplicateDetectionResult result = new DuplicateDetectionResult();
        
        if (config == null || config.getValidationRules() == null) {
            return result;
        }

        @SuppressWarnings("unchecked")
        List<String> uniqueKeys = (List<String>) config.getValidationRules().get("uniqueKeys");
        
        if (uniqueKeys == null || uniqueKeys.isEmpty()) {
            return result;
        }

        // Récupérer les imports existants du même type
        List<Import> existingImports = importRepository.findAll().stream()
                .filter(imp -> fileType.equals(imp.getFileType()))
                .collect(Collectors.toList());

        // Créer un set des hashs existants
        Set<String> existingHashes = new HashSet<>();
        for (Import existingImport : existingImports) {
            if (existingImport.getData() != null) {
                for (Map<String, Object> row : existingImport.getData()) {
                    String hash = generateRowHash(row, uniqueKeys);
                    if (hash != null) {
                        existingHashes.add(hash);
                    }
                }
            }
        }

        // Vérifier les nouvelles données
        List<Map<String, Object>> duplicates = new ArrayList<>();
        List<Map<String, Object>> unique = new ArrayList<>();
        
        for (Map<String, Object> row : newData) {
            String hash = generateRowHash(row, uniqueKeys);
            if (hash != null && existingHashes.contains(hash)) {
                duplicates.add(row);
            } else {
                unique.add(row);
                if (hash != null) {
                    existingHashes.add(hash);
                }
            }
        }

        result.setDuplicateCount(duplicates.size());
        result.setUniqueCount(unique.size());
        result.setDuplicates(duplicates);
        result.setUniqueData(unique);

        return result;
    }

    /**
     * Génère un hash pour une ligne basé sur les clés uniques
     */
    private String generateRowHash(Map<String, Object> row, List<String> uniqueKeys) {
        try {
            StringBuilder keyBuilder = new StringBuilder();
            for (String key : uniqueKeys) {
                Object value = row.get(key);
                if (value != null) {
                    keyBuilder.append(key).append(":").append(value.toString()).append("|");
                }
            }
            
            if (keyBuilder.length() == 0) {
                return null;
            }

            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = md.digest(keyBuilder.toString().getBytes());
            return Base64.getEncoder().encodeToString(hashBytes);
        } catch (Exception e) {
            log.error("Erreur lors de la génération du hash: {}", e.getMessage());
            return null;
        }
    }

    /**
     * Génère un rapport d'import détaillé
     */
    public Map<String, Object> generateImportReport(
            Import importEntity,
            ValidationResult validationResult,
            DuplicateDetectionResult duplicateResult) {
        
        Map<String, Object> report = new HashMap<>();
        report.put("importId", importEntity.getId());
        report.put("fileName", importEntity.getFileName());
        report.put("fileType", importEntity.getFileType());
        report.put("importDate", importEntity.getImportDate());
        report.put("importedBy", importEntity.getImportedBy() != null ? 
                importEntity.getImportedBy().getEmail() : "N/A");
        
        // Statistiques
        Map<String, Object> stats = new HashMap<>();
        stats.put("totalRows", importEntity.getRowCount());
        stats.put("totalColumns", importEntity.getColumnCount());
        stats.put("rowsAdded", duplicateResult != null ? duplicateResult.getUniqueCount() : importEntity.getRowCount());
        stats.put("duplicateRows", duplicateResult != null ? duplicateResult.getDuplicateCount() : 0);
        stats.put("validationErrors", validationResult != null ? validationResult.getErrors().size() : 0);
        report.put("statistics", stats);
        
        // Validation
        if (validationResult != null) {
            report.put("validation", Map.of(
                    "valid", validationResult.isValid(),
                    "errors", validationResult.getErrors()
            ));
        }
        
        // Doublons
        if (duplicateResult != null && duplicateResult.getDuplicateCount() > 0) {
            report.put("duplicates", Map.of(
                    "count", duplicateResult.getDuplicateCount(),
                    "samples", duplicateResult.getDuplicates().stream()
                            .limit(5)
                            .collect(Collectors.toList())
            ));
        }
        
        report.put("status", importEntity.getStatus());
        if (importEntity.getErrorMessage() != null) {
            report.put("errorMessage", importEntity.getErrorMessage());
        }
        
        return report;
    }

    /**
     * Classe pour les résultats de validation
     */
    public static class ValidationResult {
        private boolean valid = true;
        private List<String> errors = new ArrayList<>();

        public boolean isValid() {
            return valid;
        }

        public void setValid(boolean valid) {
            this.valid = valid;
        }

        public List<String> getErrors() {
            return errors;
        }

        public void addError(String error) {
            this.errors.add(error);
            this.valid = false;
        }
    }

    /**
     * Classe pour les résultats de détection de doublons
     */
    public static class DuplicateDetectionResult {
        private int duplicateCount = 0;
        private int uniqueCount = 0;
        private List<Map<String, Object>> duplicates = new ArrayList<>();
        private List<Map<String, Object>> uniqueData = new ArrayList<>();

        public int getDuplicateCount() {
            return duplicateCount;
        }

        public void setDuplicateCount(int duplicateCount) {
            this.duplicateCount = duplicateCount;
        }

        public int getUniqueCount() {
            return uniqueCount;
        }

        public void setUniqueCount(int uniqueCount) {
            this.uniqueCount = uniqueCount;
        }

        public List<Map<String, Object>> getDuplicates() {
            return duplicates;
        }

        public void setDuplicates(List<Map<String, Object>> duplicates) {
            this.duplicates = duplicates;
        }

        public List<Map<String, Object>> getUniqueData() {
            return uniqueData;
        }

        public void setUniqueData(List<Map<String, Object>> uniqueData) {
            this.uniqueData = uniqueData;
        }
    }
}
