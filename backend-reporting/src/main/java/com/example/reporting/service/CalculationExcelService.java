package com.example.reporting.service;

import com.example.reporting.entity.Calculation;
import com.example.reporting.repository.CalculationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddressList;
import org.apache.poi.xssf.usermodel.*;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class CalculationExcelService {

    private final CalculationRepository calculationRepository;

    // Colonnes du fichier XLSX (ordre fixe)
    private static final String[] HEADERS = {
        "nom_calcul", "template_lie", "placeholder", "type", "valeur_formule", "requete_sql_source"
    };
    private static final String[] HEADER_LABELS = {
        "Nom du calcul *", "Template lié *", "Placeholder *",
        "Type *", "Valeur / Formule", "Requête SQL / Source"
    };
    private static final int[] COL_WIDTHS = { 7000, 7000, 7000, 5000, 10000, 18000 };
    private static final String[] ALLOWED_TYPES = {
        "database", "table", "simple", "formula", "function"
    };

    // ── Export : calculs existants d'un template ──────────────────────────────

    public byte[] exportByTemplate(String templateName) throws IOException {
        List<Calculation> calculations = templateName == null || templateName.isBlank()
                ? calculationRepository.findAll()
                : calculationRepository.findByLinkedTemplate(templateName);

        try (XSSFWorkbook wb = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            XSSFSheet sheet = wb.createSheet("Calculs");
            applyHeaderRow(wb, sheet);
            applyGuideSheet(wb);

            int rowIdx = 1;
            for (Calculation c : calculations) {
                XSSFRow row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(nullSafe(c.getName()));
                row.createCell(1).setCellValue(nullSafe(c.getLinkedTemplate()));
                row.createCell(2).setCellValue(nullSafe(c.getLinkedPlaceholder()));
                row.createCell(3).setCellValue(nullSafe(c.getType()));
                row.createCell(4).setCellValue(nullSafe(c.getFormula()));
                row.createCell(5).setCellValue(nullSafe(c.getDataSource()));
            }

            applyTypeValidation(sheet, rowIdx > 1 ? rowIdx : 100);
            wb.write(out);
            return out.toByteArray();
        }
    }

    // ── Export : template vierge avec exemples ────────────────────────────────

    public byte[] buildBlankTemplate() throws IOException {
        try (XSSFWorkbook wb = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            XSSFSheet sheet = wb.createSheet("Calculs");
            applyHeaderRow(wb, sheet);
            applyGuideSheet(wb);

            // Exemples illustratifs (lignes grisées)
            CellStyle exampleStyle = wb.createCellStyle();
            exampleStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            exampleStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            Font exFont = wb.createFont();
            exFont.setItalic(true);
            exampleStyle.setFont(exFont);

            Object[][] examples = {
                { "calc_date_rapport",   "rapport_mensuel", "JJ/MM/AAAA",   "database", "",                          "TODAY()" },
                { "calc_date_debut",     "rapport_mensuel", "DATE_DEBUT",   "database", "",                          "{dateDebut}" },
                { "calc_titre",          "rapport_mensuel", "TITRE",        "simple",   "Rapport Mensuel BACI",      "" },
                { "calc_annee",          "rapport_mensuel", "ANNEE",        "function", "CURRENT_YEAR",              "" },
                { "calc_montant_total",  "rapport_mensuel", "MONTANT_TOTAL","database", "",
                  "SELECT SUM(CAST(\"montant\" AS NUMERIC))\nFROM \"fichier_import\"\nWHERE \"_import_date\" >= {dateDebut}" },
            };

            int rowIdx = 1;
            for (Object[] ex : examples) {
                XSSFRow row = sheet.createRow(rowIdx++);
                for (int i = 0; i < ex.length; i++) {
                    XSSFCell cell = row.createCell(i);
                    cell.setCellValue(ex[i] != null ? ex[i].toString() : "");
                    cell.setCellStyle(exampleStyle);
                }
            }

            applyTypeValidation(sheet, 200);
            wb.write(out);
            return out.toByteArray();
        }
    }

    // ── Import ────────────────────────────────────────────────────────────────

    public Map<String, Object> importFromExcel(MultipartFile file) throws IOException {
        int created = 0, updated = 0, skipped = 0;
        List<String> errors = new ArrayList<>();

        try (XSSFWorkbook wb = new XSSFWorkbook(file.getInputStream())) {
            Sheet sheet = wb.getSheet("Calculs");
            if (sheet == null) {
                sheet = wb.getSheetAt(0);
            }
            if (sheet == null) {
                throw new IllegalArgumentException("Aucune feuille 'Calculs' trouvée dans le fichier");
            }

            // Determine column indices from header row
            Row headerRow = sheet.getRow(0);
            if (headerRow == null) {
                throw new IllegalArgumentException("La première ligne doit contenir les en-têtes");
            }
            Map<String, Integer> colIndex = resolveColumnIndices(headerRow);

            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;

                String name = getCellString(row, colIndex, "nom_calcul");
                if (name == null || name.isBlank()) {
                    skipped++;
                    continue;
                }

                String linkedTemplate    = getCellString(row, colIndex, "template_lie");
                String linkedPlaceholder = getCellString(row, colIndex, "placeholder");
                String type              = getCellString(row, colIndex, "type");
                String formula           = getCellString(row, colIndex, "valeur_formule");
                String dataSource        = getCellString(row, colIndex, "requete_sql_source");

                // Basic validation
                if (type == null || type.isBlank()) {
                    errors.add("Ligne " + (i + 1) + " — type manquant pour '" + name + "'");
                    skipped++;
                    continue;
                }
                if (!Arrays.asList(ALLOWED_TYPES).contains(type.toLowerCase())) {
                    errors.add("Ligne " + (i + 1) + " — type inconnu '" + type + "' pour '" + name + "'");
                    skipped++;
                    continue;
                }

                try {
                    Optional<Calculation> existing = calculationRepository.findByName(name);
                    if (existing.isPresent()) {
                        Calculation c = existing.get();
                        c.setLinkedTemplate(linkedTemplate);
                        c.setLinkedPlaceholder(linkedPlaceholder);
                        c.setType(type.toLowerCase());
                        c.setFormula(formula);
                        c.setDataSource(dataSource);
                        calculationRepository.save(c);
                        updated++;
                    } else {
                        Calculation c = new Calculation();
                        c.setName(name);
                        c.setLinkedTemplate(linkedTemplate);
                        c.setLinkedPlaceholder(linkedPlaceholder);
                        c.setType(type.toLowerCase());
                        c.setFormula(formula);
                        c.setDataSource(dataSource);
                        calculationRepository.save(c);
                        created++;
                    }
                } catch (Exception e) {
                    errors.add("Ligne " + (i + 1) + " — erreur : " + e.getMessage());
                    skipped++;
                }
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("created", created);
        result.put("updated", updated);
        result.put("skipped", skipped);
        result.put("errors", errors);
        result.put("message", created + " créé(s), " + updated + " mis à jour, " + skipped + " ignoré(s)");
        return result;
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    private void applyHeaderRow(XSSFWorkbook wb, XSSFSheet sheet) {
        // Styles
        CellStyle headerStyle = wb.createCellStyle();
        headerStyle.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
        headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        headerStyle.setAlignment(HorizontalAlignment.CENTER);
        headerStyle.setBorderBottom(BorderStyle.MEDIUM);
        Font headerFont = wb.createFont();
        headerFont.setColor(IndexedColors.WHITE.getIndex());
        headerFont.setBold(true);
        headerFont.setFontHeightInPoints((short) 11);
        headerStyle.setFont(headerFont);

        XSSFRow header = sheet.createRow(0);
        for (int i = 0; i < HEADER_LABELS.length; i++) {
            XSSFCell cell = header.createCell(i);
            cell.setCellValue(HEADER_LABELS[i]);
            cell.setCellStyle(headerStyle);
            sheet.setColumnWidth(i, COL_WIDTHS[i]);
        }
        sheet.createFreezePane(0, 1); // freeze header row
    }

    private void applyGuideSheet(XSSFWorkbook wb) {
        XSSFSheet guide = wb.createSheet("Guide");
        CellStyle titleStyle = wb.createCellStyle();
        Font titleFont = wb.createFont();
        titleFont.setBold(true);
        titleFont.setFontHeightInPoints((short) 13);
        titleStyle.setFont(titleFont);

        String[][] lines = {
            { "GUIDE D'IMPORT DES CALCULS PLACEHOLDERS", null },
            { null, null },
            { "Colonnes obligatoires (*)", null },
            { "nom_calcul", "Identifiant unique du calcul (ex: calc_date_rapport)" },
            { "template_lie", "Nom exact du template de rapport (ex: rapport_mensuel)" },
            { "placeholder", "Nom du placeholder sans accolades (ex: JJ/MM/AAAA)" },
            { "type", "Type de calcul — voir valeurs autorisées ci-dessous" },
            { null, null },
            { "Colonnes optionnelles", null },
            { "valeur_formule", "Pour types simple/formula/function : valeur ou nom de fonction" },
            { "requete_sql_source", "Pour types database/table : requête SQL ou formule prédéfinie" },
            { null, null },
            { "Types autorisés", null },
            { "database", "Requête SQL — retourne une valeur unique (1ère colonne, 1ère ligne)" },
            { "table", "Requête SQL — retourne plusieurs lignes (tableau)" },
            { "simple", "Valeur constante (texte, nombre)" },
            { "formula", "Formule mathématique avec variables {nom}" },
            { "function", "Fonction prédéfinie : TODAY, CURRENT_DATE, CURRENT_YEAR, NOW, UUID..." },
            { null, null },
            { "Fonctions prédéfinies dans requete_sql_source", null },
            { "TODAY()", "Date du jour au format dd/MM/yyyy" },
            { "TODAY(-N) / TODAY(+N)", "Date ± N jours au format dd/MM/yyyy" },
            { "NOW()", "Date et heure actuelles au format dd/MM/yyyy HH:mm" },
            { null, null },
            { "Règles d'import", null },
            { "Upsert", "Si un calcul avec le même nom existe, il est mis à jour" },
            { "Lignes vides", "Les lignes sans nom_calcul sont ignorées" },
            { "Les lignes d'exemple grisées dans l'onglet Calculs ne seront pas importées si elles n'ont pas de valeur nom_calcul réelle", null },
        };

        int r = 0;
        for (String[] line : lines) {
            Row row = guide.createRow(r++);
            if (line[0] != null) {
                Cell c0 = row.createCell(0);
                c0.setCellValue(line[0]);
                if (r == 1) c0.setCellStyle(titleStyle);
            }
            if (line[1] != null) {
                row.createCell(1).setCellValue(line[1]);
            }
        }
        guide.setColumnWidth(0, 10000);
        guide.setColumnWidth(1, 20000);
    }

    private void applyTypeValidation(XSSFSheet sheet, int lastRow) {
        DataValidationHelper dvHelper = sheet.getDataValidationHelper();
        DataValidationConstraint constraint = dvHelper.createExplicitListConstraint(ALLOWED_TYPES);
        CellRangeAddressList addressList = new CellRangeAddressList(1, lastRow, 3, 3);
        DataValidation validation = dvHelper.createValidation(constraint, addressList);
        validation.setShowErrorBox(true);
        validation.createErrorBox("Type invalide", "Valeurs autorisées : " + String.join(", ", ALLOWED_TYPES));
        sheet.addValidationData(validation);
    }

    private Map<String, Integer> resolveColumnIndices(Row headerRow) {
        Map<String, Integer> map = new HashMap<>();
        for (int i = 0; i < headerRow.getLastCellNum(); i++) {
            Cell cell = headerRow.getCell(i);
            if (cell == null) continue;
            String val = cell.getStringCellValue().trim().toLowerCase()
                    .replace("*", "").replace(" ", "_").replace("/", "_");
            // Map display labels to canonical names
            switch (val) {
                case "nom_du_calcul":         map.put("nom_calcul", i); break;
                case "template_lié":
                case "template_lie":          map.put("template_lie", i); break;
                case "placeholder":           map.put("placeholder", i); break;
                case "type":                  map.put("type", i); break;
                case "valeur___formule":
                case "valeur_formule":        map.put("valeur_formule", i); break;
                case "requête_sql___source":
                case "requete_sql_source":    map.put("requete_sql_source", i); break;
                default:
                    // Try exact match with canonical headers
                    for (String h : HEADERS) {
                        if (val.equals(h)) { map.put(h, i); break; }
                    }
            }
        }
        // Fallback: assume fixed column order if headers not recognized
        for (int i = 0; i < HEADERS.length; i++) {
            map.putIfAbsent(HEADERS[i], i);
        }
        return map;
    }

    private String getCellString(Row row, Map<String, Integer> colIndex, String colName) {
        Integer idx = colIndex.get(colName);
        if (idx == null) return null;
        Cell cell = row.getCell(idx);
        if (cell == null) return null;
        return switch (cell.getCellType()) {
            case STRING  -> cell.getStringCellValue().trim();
            case NUMERIC -> String.valueOf((long) cell.getNumericCellValue());
            case BOOLEAN -> String.valueOf(cell.getBooleanCellValue());
            case FORMULA -> cell.getCachedFormulaResultType() == CellType.STRING
                    ? cell.getRichStringCellValue().getString().trim()
                    : String.valueOf((long) cell.getNumericCellValue());
            default      -> null;
        };
    }

    private String nullSafe(String s) { return s != null ? s : ""; }
}
