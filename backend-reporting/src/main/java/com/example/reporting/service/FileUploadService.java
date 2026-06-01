package com.example.reporting.service;

import com.example.reporting.entity.FileTypeConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.FileTypeConfigRepository;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.time.LocalDateTime;
import java.util.*;
import java.util.Scanner;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class FileUploadService {

    private final ImportRepository importRepository;
    private final FileTypeConfigRepository fileTypeConfigRepository;
    private final ImportValidationService validationService;
    private final SwiftMt950ParserService swiftMt950ParserService;

    /**
     * Parse a file and return the structured data without saving anything.
     * Used by the /imports/preview endpoint to let the frontend show a preview.
     *
     * @param file         the uploaded file
     * @param fileTypeName explicit file-type name (e.g. "Relevé SWIFT"); null = auto-detect
     */
    public List<Map<String, Object>> parseFileForPreview(MultipartFile file, String fileTypeName) throws Exception {
        String fileName = file.getOriginalFilename();
        if (fileName == null || fileName.isEmpty()) {
            throw new IllegalArgumentException("Le nom du fichier est requis");
        }
        String fileExtension = getFileExtension(fileName);

        FileTypeConfig config;
        if (fileTypeName != null && !fileTypeName.isBlank()) {
            config = fileTypeConfigRepository.findByName(fileTypeName).orElse(null);
            if (config == null) {
                config = findFileTypeConfig(fileExtension, fileName);
            }
        } else {
            config = findFileTypeConfig(fileExtension, fileName);
        }

        return parseFile(file, fileExtension, config);
    }

    /** Convenience overload – auto-detects file type from filename/extension. */
    public Import processFileUpload(MultipartFile file, User user) throws Exception {
        return processFileUpload(file, null, user);
    }

    public Import processFileUpload(MultipartFile file, String fileTypeName, User user) throws Exception {
        String fileName = file.getOriginalFilename();
        if (fileName == null || fileName.isEmpty()) {
            throw new IllegalArgumentException("Le nom du fichier est requis");
        }

        String fileExtension = getFileExtension(fileName);
        FileTypeConfig config;
        if (fileTypeName != null && !fileTypeName.isBlank()) {
            config = fileTypeConfigRepository.findByName(fileTypeName).orElse(null);
            if (config == null) {
                config = findFileTypeConfig(fileExtension, fileName);
            }
        } else {
            config = findFileTypeConfig(fileExtension, fileName);
        }

        // Valider le fichier selon la configuration
        validateFile(file, config);

        // Parser le fichier selon son type
        List<Map<String, Object>> data = parseFile(file, fileExtension, config);

        // Valider les colonnes requises et les formats
        // Les parseurs personnalisés (parser != null) produisent eux-mêmes des données
        // structurées et validées — inutile de les revalider avec les contraintes de type.
        boolean hasCustomParser = config != null
                && config.getValidationRules() != null
                && config.getValidationRules().containsKey("parser");

        ImportValidationService.ValidationResult validationResult =
            hasCustomParser
                ? new ImportValidationService.ValidationResult()   // résultat vide = valide
                : validationService.validateColumns(data, config);

        if (!validationResult.isValid()) {
            Import failedImport = new Import();
            failedImport.setFileName(fileName);
            failedImport.setFileType(fileExtension);
            failedImport.setData(new ArrayList<>());
            failedImport.setRowCount(0);
            failedImport.setColumnCount(0);
            failedImport.setImportedBy(user);
            failedImport.setImportDate(LocalDateTime.now());
            failedImport.setStatus("failed");
            failedImport.setErrorMessage(String.join("; ", validationResult.getErrors()));
            return importRepository.save(failedImport);
        }

        // Détecter les doublons
        ImportValidationService.DuplicateDetectionResult duplicateResult = 
            validationService.detectDuplicates(data, config, fileExtension);
        
        // Utiliser les données uniques si des doublons sont détectés
        List<Map<String, Object>> dataToSave = duplicateResult.getUniqueCount() > 0 
            ? duplicateResult.getUniqueData() 
            : data;

        // Vérifier la configuration de rejet automatique des doublons
        boolean autoRejectDuplicates = false;
        if (config != null && config.getValidationRules() != null) {
            Object autoReject = config.getValidationRules().get("autoRejectDuplicates");
            if (autoReject instanceof Boolean) {
                autoRejectDuplicates = (Boolean) autoReject;
            }
        }

        if (autoRejectDuplicates && duplicateResult.getDuplicateCount() > 0) {
            Import failedImport = new Import();
            failedImport.setFileName(fileName);
            failedImport.setFileType(fileExtension);
            failedImport.setData(new ArrayList<>());
            failedImport.setRowCount(0);
            failedImport.setColumnCount(0);
            failedImport.setImportedBy(user);
            failedImport.setImportDate(LocalDateTime.now());
            failedImport.setStatus("failed");
            failedImport.setErrorMessage("Doublons détectés: " + duplicateResult.getDuplicateCount() + " ligne(s)");
            return importRepository.save(failedImport);
        }

        // Créer et sauvegarder l'import
        Import importEntity = new Import();
        importEntity.setFileName(fileName);
        // Stocker le nom de la config (ex: "EURX", "CSV") plutôt que l'extension brute
        importEntity.setFileType(config != null ? config.getName() : fileExtension.toUpperCase());
        importEntity.setData(dataToSave);
        importEntity.setRowCount(dataToSave.size());
        importEntity.setColumnCount(dataToSave.isEmpty() ? 0 : dataToSave.get(0).size());
        importEntity.setImportedBy(user);
        importEntity.setImportDate(LocalDateTime.now());
        importEntity.setStatus("completed");
        
        if (duplicateResult.getDuplicateCount() > 0) {
            importEntity.setErrorMessage("Attention: " + duplicateResult.getDuplicateCount() + 
                " doublon(s) détecté(s) et ignoré(s)");
        }

        return importRepository.save(importEntity);
    }

    private String getFileExtension(String fileName) {
        int lastDot = fileName.lastIndexOf('.');
        if (lastDot > 0 && lastDot < fileName.length() - 1) {
            return fileName.substring(lastDot + 1).toLowerCase();
        }
        return "";
    }

    /**
     * Recherche la configuration correspondant à l'extension, en favorisant le matching
     * par nom de config dans le nom de fichier (ex: "EURX=06 02 2026.pdf" → config EURX).
     * Quand plusieurs configs partagent la même extension, on préfère celle dont le nom
     * apparaît dans le nom de fichier, puis celle ayant des règles de validation.
     */
    private FileTypeConfig findFileTypeConfig(String extension, String fileName) {
        List<FileTypeConfig> matching = fileTypeConfigRepository.findAll().stream()
                .filter(c -> c.getExtensions() != null &&
                        c.getExtensions().contains(extension))
                .collect(java.util.stream.Collectors.toList());

        if (matching.isEmpty()) return null;
        if (matching.size() == 1) return matching.get(0);

        // 1. Préférer la config dont le nom apparaît dans le nom de fichier
        String fileNameUpper = fileName != null ? fileName.toUpperCase() : "";
        for (FileTypeConfig c : matching) {
            if (fileNameUpper.contains(c.getName().toUpperCase())) {
                return c;
            }
        }

        // 2. Préférer la config avec des règles de validation (plus spécifique)
        return matching.stream()
                .filter(c -> c.getValidationRules() != null && !c.getValidationRules().isEmpty())
                .findFirst()
                .orElse(matching.get(0));
    }

    private void validateFile(MultipartFile file, FileTypeConfig config) throws Exception {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Le fichier est vide");
        }

        // Vérifier la taille du fichier (max 10MB par défaut)
        long maxSize = 10 * 1024 * 1024; // 10MB
        if (config != null && config.getValidationRules() != null) {
            Object maxSizeObj = config.getValidationRules().get("maxSize");
            if (maxSizeObj instanceof Number) {
                maxSize = ((Number) maxSizeObj).longValue();
            }
        }

        if (file.getSize() > maxSize) {
            throw new IllegalArgumentException("Le fichier dépasse la taille maximale autorisée: " + (maxSize / 1024 / 1024) + "MB");
        }

        // Autres validations selon la configuration
        if (config != null && config.getValidationRules() != null) {
            // Ajouter d'autres validations si nécessaire
            // Exemple: validation de colonnes requises, formats de données, etc.
        }
    }

    private List<Map<String, Object>> parseFile(MultipartFile file, String extension, FileTypeConfig config) throws Exception {
        // Check for custom parser engine before the default switch
        if (config != null && config.getValidationRules() != null) {
            Object parser = config.getValidationRules().get("parser");
            if ("swift_mt950".equals(parser)) {
                return swiftMt950ParserService.parse(file);
            }
        }

        switch (extension.toLowerCase()) {
            case "xlsx":
            case "xls":
                return parseExcel(file, config);
            case "csv":
                return parseCsv(file);
            case "json":
                return parseJson(file);
            case "pdf":
                return parsePdf(file, file.getOriginalFilename(), config);
            default:
                throw new UnsupportedOperationException("Type de fichier non supporté: " + extension);
        }
    }

    private List<Map<String, Object>> parseJson(MultipartFile file) throws Exception {
        List<Map<String, Object>> data = new ArrayList<>();
        
        try (InputStream inputStream = file.getInputStream();
             Scanner scanner = new Scanner(inputStream, "UTF-8")) {
            
            StringBuilder jsonContent = new StringBuilder();
            while (scanner.hasNextLine()) {
                jsonContent.append(scanner.nextLine());
            }
            
            com.fasterxml.jackson.databind.ObjectMapper objectMapper = 
                new com.fasterxml.jackson.databind.ObjectMapper();
            
            // Essayer de parser comme un tableau
            try {
                List<?> array = objectMapper.readValue(jsonContent.toString(), List.class);
                for (Object item : array) {
                    if (item instanceof Map) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> map = (Map<String, Object>) item;
                        data.add(map);
                    }
                }
            } catch (Exception e) {
                // Si ce n'est pas un tableau, essayer comme un objet unique
                @SuppressWarnings("unchecked")
                Map<String, Object> singleObject = objectMapper.readValue(jsonContent.toString(), Map.class);
                data.add(singleObject);
            }
        }
        
        return data;
    }

    private List<Map<String, Object>> parseExcel(MultipartFile file) throws Exception {
        return parseExcel(file, null);
    }

    private List<Map<String, Object>> parseExcel(MultipartFile file, FileTypeConfig config) throws Exception {
        List<Map<String, Object>> data = new ArrayList<>();
        
        try (InputStream inputStream = file.getInputStream()) {
            Workbook workbook;
            
            if (file.getOriginalFilename() != null && file.getOriginalFilename().endsWith(".xlsx")) {
                workbook = new XSSFWorkbook(inputStream);
            } else {
                workbook = new HSSFWorkbook(inputStream);
            }
            
            Sheet sheet = workbook.getSheetAt(0);
            
            // Support zone de données (EP-006) - ex: A1:Z5
            String dataRange = null;
            int headerRowIndex = 0;
            int startRowIndex = 1;
            int startColIndex = 0;
            int endColIndex = -1;
            
            if (config != null && config.getValidationRules() != null) {
                @SuppressWarnings("unchecked")
                Map<String, Object> rules = config.getValidationRules();
                dataRange = (String) rules.get("dataRange"); // Format: "A1:Z5" ou "A1:Z5" avec headerRow
                Object headerRowObj = rules.get("headerRow");
                if (headerRowObj instanceof Number) {
                    headerRowIndex = ((Number) headerRowObj).intValue() - 1; // Convert to 0-based
                }
            }
            
            // Parser la zone de données si spécifiée
            if (dataRange != null && !dataRange.isEmpty()) {
                CellRangeAddress range = parseCellRange(dataRange);
                if (range != null) {
                    headerRowIndex = range.getFirstRow();
                    startRowIndex = range.getFirstRow() + 1; // Data starts after header
                    startColIndex = range.getFirstColumn();
                    endColIndex = range.getLastColumn();
                }
            }
            
            // Lire les en-têtes depuis la ligne spécifiée
            List<String> headers = new ArrayList<>();
            Row headerRow = sheet.getRow(headerRowIndex);
            if (headerRow != null) {
                int colStart = startColIndex;
                int colEnd = endColIndex >= 0 ? endColIndex : headerRow.getLastCellNum();
                for (int i = colStart; i < colEnd; i++) {
                    Cell cell = headerRow.getCell(i);
                    headers.add(getCellValueAsString(cell));
                }
            }
            
            // Lire les données depuis la ligne de départ
            int lastRowNum = endColIndex >= 0 && dataRange != null ? 
                parseCellRange(dataRange).getLastRow() : sheet.getLastRowNum();
            
            for (int rowIndex = startRowIndex; rowIndex <= lastRowNum; rowIndex++) {
                Row row = sheet.getRow(rowIndex);
                if (row == null) {
                    continue;
                }
                
                Map<String, Object> rowData = new HashMap<>();
                boolean hasData = false;
                
                int colEnd = endColIndex >= 0 ? endColIndex : Math.max(row.getLastCellNum(), headers.size());
                for (int i = startColIndex; i < colEnd && i - startColIndex < headers.size(); i++) {
                    Cell cell = row.getCell(i);
                    String header = headers.get(i - startColIndex);
                    Object value = getCellValue(cell);
                    rowData.put(header, value);
                    if (value != null && !value.toString().trim().isEmpty()) {
                        hasData = true;
                    }
                }
                
                // Ignorer les lignes vides si configuré
                boolean ignoreEmptyRows = true;
                if (config != null && config.getValidationRules() != null) {
                    Object ignoreEmpty = config.getValidationRules().get("ignoreEmptyRows");
                    if (ignoreEmpty instanceof Boolean) {
                        ignoreEmptyRows = (Boolean) ignoreEmpty;
                    }
                }
                
                if (hasData || !ignoreEmptyRows) {
                    data.add(rowData);
                }
            }
            
            workbook.close();
        }
        
        return data;
    }

    /**
     * Parse une plage de cellules Excel (ex: "A1:Z5")
     */
    private CellRangeAddress parseCellRange(String range) {
        try {
            // Format attendu: "A1:Z5" ou "Sheet1!A1:Z5"
            String cleanRange = range.contains("!") ? range.substring(range.indexOf("!") + 1) : range;
            return CellRangeAddress.valueOf(cleanRange);
        } catch (Exception e) {
            log.warn("Impossible de parser la plage de cellules: {}", range);
            return null;
        }
    }

    private List<Map<String, Object>> parseCsv(MultipartFile file) throws Exception {
        List<Map<String, Object>> data = new ArrayList<>();
        
        try (Scanner scanner = new Scanner(file.getInputStream(), "UTF-8")) {
            if (!scanner.hasNextLine()) {
                return data;
            }
            
            // Lire les en-têtes
            String headerLine = scanner.nextLine();
            String[] headers = parseCsvLine(headerLine);
            
            // Lire les données
            while (scanner.hasNextLine()) {
                String line = scanner.nextLine();
                if (line.trim().isEmpty()) {
                    continue;
                }
                
                String[] values = parseCsvLine(line);
                Map<String, Object> rowData = new HashMap<>();
                
                for (int i = 0; i < headers.length && i < values.length; i++) {
                    rowData.put(headers[i], values[i]);
                }
                
                data.add(rowData);
            }
        }
        
        return data;
    }

    private String[] parseCsvLine(String line) {
        List<String> values = new ArrayList<>();
        boolean inQuotes = false;
        StringBuilder currentValue = new StringBuilder();
        
        for (char c : line.toCharArray()) {
            if (c == '"') {
                inQuotes = !inQuotes;
            } else if (c == ',' && !inQuotes) {
                values.add(currentValue.toString().trim());
                currentValue = new StringBuilder();
            } else {
                currentValue.append(c);
            }
        }
        values.add(currentValue.toString().trim());
        
        return values.toArray(new String[0]);
    }

    /**
     * Parse un fichier PDF tabulaire (format EURX — mise en page 2 colonnes LSEG).
     * <p>
     * Chaque ligne physique du PDF contient jusqu'à 2 enregistrements côte à côte.
     * Un enregistrement suit la structure : RIC  Bid  [Ask]  [Srce]  HH:MM
     * <ul>
     *   <li>RIC  : code Reuters, contient toujours "=" (ex: EUR=, EURAED=R)</li>
     *   <li>Bid  : nombre décimal obligatoire</li>
     *   <li>Ask  : nombre décimal optionnel (absent si Srce manquant et source unique)</li>
     *   <li>Srce : source optionnelle, lettres majuscules (ex: BCFX)</li>
     *   <li>Time : heure au format H:MM ou HH:MM</li>
     * </ul>
     * La date est extraite du nom de fichier (EURX=DD MM YYYY.pdf).
     */
    private List<Map<String, Object>> parsePdf(MultipartFile file, String fileName, FileTypeConfig config) throws Exception {
        List<Map<String, Object>> data = new ArrayList<>();

        String date = extractDateFromFilename(fileName);

        // Regex pour un enregistrement EURX :
        //  groupe 1 : RIC  (ex: EUR=, EURAED=R, EURCLF=R)
        //  groupe 2 : Bid  (décimal obligatoire)
        //  groupe 3 : Ask  (décimal optionnel — le lookahead (?!:\d) évite de capturer
        //                   un horaire de type "4:40" comme valeur numérique)
        //  groupe 4 : Srce (lettres majuscules, optionnel)
        //  groupe 5 : Time (format H:MM ou HH:MM)
        Pattern recordPat = Pattern.compile(
            "([A-Z][A-Z0-9]+=[A-Z0-9]*)" +          // RIC
            "\\s+([\\d.,]+)" +                        // Bid
            "(?:\\s+([\\d.,]+)(?!:\\d))?" +           // Ask (optionnel, pas suivi de :chiffre)
            "(?:\\s+([A-Z]{2,}))?" +                  // Srce (optionnel)
            "\\s+(\\d+:\\d+)"                         // Time
        );

        byte[] pdfBytes = file.getBytes();
        try (PDDocument doc = Loader.loadPDF(pdfBytes)) {

            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            String text = stripper.getText(doc);

            Matcher m = recordPat.matcher(text);
            while (m.find()) {
                String ric  = m.group(1);
                String bid  = m.group(2);
                String ask  = m.group(3) != null ? m.group(3) : "";
                String srce = m.group(4) != null ? m.group(4) : "";
                String time = m.group(5);

                Map<String, Object> row = new LinkedHashMap<>();
                row.put("RIC",  ric);
                row.put("Bid",  bid);
                row.put("Ask",  ask);
                row.put("Srce", srce);
                row.put("Time", time);
                if (date != null) row.put("date", date);
                data.add(row);
            }
        }

        log.info("PDF '{}' parsé: {} enregistrements extraits, date='{}'", fileName, data.size(), date);
        return data;
    }

    /**
     * Extrait la date du nom de fichier au format "EURX=DD MM YYYY.pdf".
     * Retourne la date au format ISO "YYYY-MM-DD", ou null si le pattern ne correspond pas.
     */
    private String extractDateFromFilename(String fileName) {
        if (fileName == null) return null;
        Pattern p = Pattern.compile("EURX=(\\d{2})\\s+(\\d{2})\\s+(\\d{4})");
        Matcher m = p.matcher(fileName);
        if (m.find()) {
            return m.group(3) + "-" + m.group(2) + "-" + m.group(1); // YYYY-MM-DD
        }
        return null;
    }

    private String getCellValueAsString(Cell cell) {
        if (cell == null) {
            return "";
        }
        
        switch (cell.getCellType()) {
            case STRING:
                return cell.getStringCellValue();
            case NUMERIC:
                if (DateUtil.isCellDateFormatted(cell)) {
                    return cell.getDateCellValue().toString();
                } else {
                    // Éviter la notation scientifique pour les grands nombres
                    double numericValue = cell.getNumericCellValue();
                    if (numericValue == Math.floor(numericValue)) {
                        return String.valueOf((long) numericValue);
                    } else {
                        return String.valueOf(numericValue);
                    }
                }
            case BOOLEAN:
                return String.valueOf(cell.getBooleanCellValue());
            case FORMULA:
                return cell.getCellFormula();
            default:
                return "";
        }
    }

    private Object getCellValue(Cell cell) {
        if (cell == null) {
            return null;
        }
        
        switch (cell.getCellType()) {
            case STRING:
                return cell.getStringCellValue();
            case NUMERIC:
                if (DateUtil.isCellDateFormatted(cell)) {
                    return cell.getDateCellValue();
                } else {
                    double numericValue = cell.getNumericCellValue();
                    if (numericValue == Math.floor(numericValue)) {
                        return (long) numericValue;
                    } else {
                        return numericValue;
                    }
                }
            case BOOLEAN:
                return cell.getBooleanCellValue();
            case FORMULA:
                try {
                    return cell.getNumericCellValue();
                } catch (Exception e) {
                    return cell.getStringCellValue();
                }
            default:
                return null;
        }
    }
}
