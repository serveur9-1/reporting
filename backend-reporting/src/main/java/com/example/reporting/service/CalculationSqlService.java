package com.example.reporting.service;

import com.example.reporting.entity.FileTypeConfig;
import com.example.reporting.repository.FileTypeConfigRepository;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.*;
import java.util.*;
import java.util.regex.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class CalculationSqlService {

    private final DataSource dataSource;
    private final ImportRepository importRepository;
    private final FileTypeConfigRepository fileTypeConfigRepository;

    private static final Pattern FORBIDDEN_PATTERN = Pattern.compile(
        "\\b(DROP|ALTER|CREATE|TRUNCATE|DELETE|UPDATE|INSERT|MERGE|REPLACE|" +
        "GRANT|REVOKE|EXECUTE|EXEC|CALL|COPY|VACUUM|ANALYZE|REINDEX|CLUSTER|" +
        "CHECKPOINT|LOAD|SHUTDOWN|KILL|SLEEP|BENCHMARK|WAIT|PG_SLEEP|XP_CMDSHELL)\\b",
        Pattern.CASE_INSENSITIVE
    );

    /**
     * Returns all available datasources for calculation SQL queries.
     *
     * Sources include:
     *  - ALL FileTypeConfigs (even those without imports yet — shows 0 imports)
     *  - Raw file_type values in imports that have no matching FileTypeConfig
     *
     * The "name" field is the SQL identifier (code métier if set, otherwise config/type name).
     * The "label" is the human-readable display name.
     * Columns come from imports first, then from declared columnDefs if no imports yet.
     */
    public List<Map<String, Object>> getDataSources() {
        List<FileTypeConfig> allConfigs = fileTypeConfigRepository.findAll();

        // Actual file_type values in imports
        List<String> actualFileTypes = importRepository.findDistinctFileTypes();
        Map<String, String> nameLowerToActual = new HashMap<>();
        for (String ft : actualFileTypes) {
            nameLowerToActual.put(ft.toLowerCase(), ft);
        }

        List<Map<String, Object>> result = new ArrayList<>();
        Set<String> coveredActualFileTypes = new HashSet<>();

        // ── 1. Process all FileTypeConfigs ──
        for (FileTypeConfig ftc : allConfigs) {
            String sqlName = (ftc.getCode() != null && !ftc.getCode().isEmpty())
                ? ftc.getCode() : ftc.getName();
            String label = ftc.getName();

            // Find matching actual file_type (case-insensitive name match)
            String actualFileType = nameLowerToActual.get(ftc.getName().toLowerCase());

            long count = actualFileType != null ? importRepository.countByFileType(actualFileType) : 0;

            Map<String, Object> ds = new LinkedHashMap<>();
            ds.put("name", sqlName);
            ds.put("label", label);
            ds.put("importCount", count);

            if (actualFileType != null) {
                importRepository.findMaxImportDateByFileType(actualFileType)
                    .ifPresent(d -> ds.put("lastImport", d.toString()));
                coveredActualFileTypes.add(actualFileType);
            }

            // Columns: from imports first, then from declared columnDefs
            List<String> columns;
            if (actualFileType != null) {
                columns = new ArrayList<>(importRepository.findColumnsByFileType(actualFileType));
            } else {
                columns = new ArrayList<>(getColumnsFromConfig(ftc));
            }
            if (!columns.isEmpty()) {
                columns.add("_import_date");
                columns.add("_file_name");
            }
            ds.put("columns", columns);
            ds.put("category", "file");

            result.add(ds);
        }

        // ── 2. Add raw file_types not covered by any FileTypeConfig ──
        for (String fileType : actualFileTypes) {
            if (coveredActualFileTypes.contains(fileType)) continue;

            Map<String, Object> ds = new LinkedHashMap<>();
            ds.put("name", fileType);
            ds.put("label", fileType);

            long count = importRepository.countByFileType(fileType);
            ds.put("importCount", count);

            importRepository.findMaxImportDateByFileType(fileType)
                .ifPresent(d -> ds.put("lastImport", d.toString()));

            List<String> columns = new ArrayList<>(importRepository.findColumnsByFileType(fileType));
            if (!columns.isEmpty()) {
                columns.add("_import_date");
                columns.add("_file_name");
            }
            ds.put("columns", columns);

            String category;
            switch (fileType.toLowerCase()) {
                case "api": category = "api"; break;
                case "database": category = "database"; break;
                default: category = "file"; break;
            }
            ds.put("category", category);

            result.add(ds);
        }

        return result;
    }

    /**
     * Validates, processes and executes a SQL query with variable substitution
     * and automatic CTE generation for imported data tables.
     * Returns up to 100 rows as preview.
     */
    public Map<String, Object> executePreview(String sql, String dateDebut, String dateFin) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            // Intercept predefined date formulas — they are not SQL and must bypass validation
            String trimmedSql = sql == null ? "" : sql.trim();
            if (trimmedSql.matches("(?i)TODAY\\(\\s*[+-]?\\d*\\s*\\)")) {
                java.time.format.DateTimeFormatter fmt = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy");
                java.util.regex.Matcher m = java.util.regex.Pattern
                        .compile("(?i)TODAY\\(\\s*([+-]?\\d*)\\s*\\)").matcher(trimmedSql);
                m.matches();
                String offsetStr = m.group(1);
                int offset = (offsetStr == null || offsetStr.isEmpty()) ? 0 : Integer.parseInt(offsetStr);
                String value = java.time.LocalDate.now().plusDays(offset).format(fmt);
                result.put("success", true);
                result.put("columns", java.util.List.of("valeur"));
                result.put("rows", java.util.List.of(java.util.Map.of("valeur", value)));
                result.put("rowCount", 1);
                return result;
            }
            if (trimmedSql.matches("(?i)NOW\\(\\s*\\)")) {
                String value = java.time.LocalDateTime.now()
                        .format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"));
                result.put("success", true);
                result.put("columns", java.util.List.of("valeur"));
                result.put("rows", java.util.List.of(java.util.Map.of("valeur", value)));
                result.put("rowCount", 1);
                return result;
            }
            validateSql(sql);
            String processedSql = replaceVariables(sql, dateDebut, dateFin);
            String execSql = buildFullSql(processedSql);

            log.debug("Executing SQL preview:\n{}", execSql);

            try (Connection conn = dataSource.getConnection()) {
                conn.setAutoCommit(false);
                try {
                    try (Statement stmt = conn.createStatement()) {
                        stmt.setMaxRows(100);
                        try (ResultSet rs = stmt.executeQuery(execSql)) {
                            ResultSetMetaData meta = rs.getMetaData();
                            int colCount = meta.getColumnCount();

                            List<String> columns = new ArrayList<>();
                            for (int i = 1; i <= colCount; i++) {
                                columns.add(meta.getColumnLabel(i));
                            }

                            List<Map<String, Object>> rows = new ArrayList<>();
                            while (rs.next()) {
                                Map<String, Object> row = new LinkedHashMap<>();
                                for (int i = 1; i <= colCount; i++) {
                                    Object val = rs.getObject(i);
                                    row.put(meta.getColumnLabel(i), val != null ? val.toString() : null);
                                }
                                rows.add(row);
                            }

                            result.put("success", true);
                            result.put("columns", columns);
                            result.put("rows", rows);
                            result.put("rowCount", rows.size());
                        }
                    }
                } finally {
                    conn.rollback(); // Always rollback — read-only intent
                }
            }
        } catch (SecurityException e) {
            result.put("success", false);
            result.put("error", "Requête non autorisée: " + e.getMessage());
        } catch (Exception e) {
            log.error("SQL preview error: {}", e.getMessage());
            result.put("success", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    /**
     * Executes a saved calculation's SQL query with variables and returns results.
     * Used by CalculationService for database/table type calculations.
     */
    public List<Map<String, Object>> executeQuery(String sql, Map<String, Object> context) {
        String dateDebut = context.getOrDefault("dateDebut", "").toString();
        String dateFin = context.getOrDefault("dateFin", "").toString();
        Map<String, Object> preview = executePreview(sql, dateDebut, dateFin);
        if (Boolean.TRUE.equals(preview.get("success"))) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> rows = (List<Map<String, Object>>) preview.get("rows");
            return rows != null ? rows : Collections.emptyList();
        }
        throw new RuntimeException("Erreur d'exécution SQL: " + preview.get("error"));
    }

    /**
     * Validates that the SQL is a safe SELECT-only query.
     * Throws SecurityException if dangerous keywords are detected.
     */
    public void validateSql(String sql) {
        if (sql == null || sql.trim().isEmpty()) {
            throw new SecurityException("La requête SQL est vide");
        }
        // Remove comments
        String normalized = sql
            .replaceAll("--[^\n]*", "")
            .replaceAll("/\\*[\\s\\S]*?\\*/", "")
            .trim();

        // Must start with SELECT or WITH
        String upper = normalized.replaceAll("\\s+", " ").trim().toUpperCase();
        if (!upper.startsWith("SELECT ") && !upper.startsWith("SELECT\n")
            && !upper.startsWith("WITH ") && !upper.equals("SELECT")) {
            throw new SecurityException("Seules les requêtes SELECT (ou WITH … SELECT) sont autorisées");
        }

        // Block dangerous keywords
        Matcher m = FORBIDDEN_PATTERN.matcher(normalized);
        if (m.find()) {
            throw new SecurityException("Opération interdite détectée: " + m.group().toUpperCase());
        }
    }

    /**
     * Replaces template variables:
     *   {dateDebut}, {dateFin} → SQL date literals
     *   TODAY(N) → CURRENT_DATE ± N days
     *   TODAY()  → CURRENT_DATE
     *   NOW()    → NOW()
     */
    private String replaceVariables(String sql, String dateDebut, String dateFin) {
        String result = sql;

        result = result.replace("{dateDebut}",
            (dateDebut != null && !dateDebut.isEmpty())
                ? "'" + dateDebut.replace("'", "''") + "'"
                : "NULL");

        result = result.replace("{dateFin}",
            (dateFin != null && !dateFin.isEmpty())
                ? "'" + dateFin.replace("'", "''") + "'"
                : "NULL");

        // TODAY(+N) / TODAY(-N)
        Pattern todayPat = Pattern.compile("TODAY\\(([+-]?\\d+)\\)", Pattern.CASE_INSENSITIVE);
        Matcher m = todayPat.matcher(result);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            int days = Integer.parseInt(m.group(1));
            String replacement;
            if (days == 0) {
                replacement = "CURRENT_DATE";
            } else if (days > 0) {
                replacement = "(CURRENT_DATE + INTERVAL '" + days + " days')";
            } else {
                replacement = "(CURRENT_DATE - INTERVAL '" + Math.abs(days) + " days')";
            }
            m.appendReplacement(sb, Matcher.quoteReplacement(replacement));
        }
        m.appendTail(sb);
        result = sb.toString();

        // TODAY() with no argument
        result = result.replaceAll("(?i)TODAY\\(\\s*\\)", "CURRENT_DATE");

        return result;
    }

    /**
     * Detects table references in the user's SQL, builds PostgreSQL CTEs
     * from the corresponding imported data, and prepends them to the query.
     *
     * Resolution order for each table reference:
     *  1. FileTypeConfig.code match → use config's name to find actual imports
     *  2. Case-insensitive match against actual imports.file_type values
     *
     * When a code is recognized but has no imports yet:
     *  - Columns come from FileTypeConfig.validationRules.columnDefs (if declared)
     *  - CTE returns 0 rows — avoids "relation does not exist" error
     *
     * Each virtual table exposes all data columns plus:
     *   _import_date  (timestamp of the import record)
     *   _file_name    (original file name)
     */
    private String buildFullSql(String sql) {
        // Load all FileTypeConfigs — build lookup maps
        List<FileTypeConfig> allConfigs = fileTypeConfigRepository.findAll();
        Map<String, FileTypeConfig> codeToConfig = new HashMap<>();
        Map<String, FileTypeConfig> nameLowerToConfig = new HashMap<>();
        for (FileTypeConfig ftc : allConfigs) {
            if (ftc.getCode() != null && !ftc.getCode().isEmpty()) {
                codeToConfig.put(ftc.getCode(), ftc);
            }
            nameLowerToConfig.put(ftc.getName().toLowerCase(), ftc);
        }

        // Actual file_type values in imports — case-insensitive lookup
        List<String> actualFileTypes = importRepository.findDistinctFileTypes();
        Map<String, String> nameLowerToActual = new HashMap<>();
        for (String ft : actualFileTypes) {
            nameLowerToActual.put(ft.toLowerCase(), ft);
        }

        Set<String> tableRefs = detectTableRefs(sql);
        List<String> ctes = new ArrayList<>();

        for (String ref : tableRefs) {
            String fileTypeForWhere;
            List<String> columns = new ArrayList<>();
            FileTypeConfig resolvedConfig = null; // kept for type-cast information

            if (codeToConfig.containsKey(ref)) {
                // ref is a known code métier
                resolvedConfig = codeToConfig.get(ref);

                // Find actual stored file_type (case-insensitive name match)
                String actual = nameLowerToActual.get(resolvedConfig.getName().toLowerCase());
                fileTypeForWhere = (actual != null) ? actual : resolvedConfig.getName();

                // Columns from imports first, then from declared columnDefs
                columns = new ArrayList<>(importRepository.findColumnsByFileType(fileTypeForWhere));
                if (columns.isEmpty()) {
                    columns = getColumnsFromConfig(resolvedConfig);
                }
            } else {
                // Try case-insensitive match on actual file_type values
                String actual = nameLowerToActual.get(ref.toLowerCase());
                if (actual == null) continue; // ref not recognized at all
                fileTypeForWhere = actual;

                columns = new ArrayList<>(importRepository.findColumnsByFileType(actual));
                resolvedConfig = nameLowerToConfig.get(actual.toLowerCase());
                if (columns.isEmpty() && resolvedConfig != null) {
                    columns = getColumnsFromConfig(resolvedConfig);
                }
            }

            // Build CTE — even with no columns (returns empty rows, no "relation does not exist")
            String safeFileType = fileTypeForWhere.replace("'", "''");
            String quotedRef = "\"" + ref.replace("\"", "\"\"") + "\"";

            String cte;
            if (columns.isEmpty()) {
                // No columns known — minimal CTE without CROSS JOIN
                cte = quotedRef + " AS (\n" +
                    "  SELECT i.import_date AS \"_import_date\", i.file_name AS \"_file_name\"\n" +
                    "  FROM imports i\n" +
                    "  WHERE i.file_type = '" + safeFileType + "' AND i.status = 'completed'\n" +
                    ")";
            } else {
                // Build typed column list — applies ::numeric / ::date / ::integer casts
                // based on the column types declared in the FileTypeConfig columnDefs.
                String colBuf = buildTypedColumnBuf(columns, resolvedConfig);

                cte = quotedRef + " AS (\n" +
                    "  SELECT\n" + colBuf + "\n" +
                    "  FROM imports i\n" +
                    "  CROSS JOIN LATERAL jsonb_array_elements(i.data) AS elem\n" +
                    "  WHERE i.file_type = '" + safeFileType + "' AND i.status = 'completed'\n" +
                    ")";
            }

            ctes.add(cte);
        }

        if (ctes.isEmpty()) {
            return sql;
        }

        String ctesStr = String.join(",\n", ctes);
        String sqlTrimmed = sql.trim();

        if (sqlTrimmed.toUpperCase().startsWith("WITH ")) {
            // Merge with existing WITH clause
            return "WITH " + ctesStr + ",\n" + sqlTrimmed.substring(5);
        }
        return "WITH " + ctesStr + "\n" + sql;
    }

    /**
     * Extracts table/view names referenced after FROM and JOIN keywords.
     */
    private Set<String> detectTableRefs(String sql) {
        Set<String> refs = new LinkedHashSet<>();
        Pattern pat = Pattern.compile(
            "(?i)(?:FROM|JOIN)\\s+\"?([A-Za-z_][A-Za-z0-9_-]*)\"?",
            Pattern.CASE_INSENSITIVE
        );
        Matcher m = pat.matcher(sql);
        while (m.find()) {
            refs.add(m.group(1));
        }
        return refs;
    }

    /**
     * Extracts column names from FileTypeConfig.validationRules.columnDefs.
     * Used when no imports exist yet for a file type.
     */
    @SuppressWarnings("unchecked")
    private List<String> getColumnsFromConfig(FileTypeConfig ftc) {
        if (ftc == null || ftc.getValidationRules() == null) return Collections.emptyList();
        Object colDefs = ftc.getValidationRules().get("columnDefs");
        if (!(colDefs instanceof List)) return Collections.emptyList();
        List<Map<String, Object>> defs = (List<Map<String, Object>>) colDefs;
        return defs.stream()
            .map(d -> (String) d.get("name"))
            .filter(n -> n != null && !n.trim().isEmpty())
            .collect(Collectors.toList());
    }

    /**
     * Builds the SELECT column list for a CTE, applying PostgreSQL type casts
     * based on the declared column types in the FileTypeConfig's columnDefs.
     *
     * Supported casts:
     *   decimal  → ::numeric
     *   integer  → ::integer
     *   date     → ::date
     *   text     → no cast (raw JSONB text extraction)
     */
    @SuppressWarnings("unchecked")
    private String buildTypedColumnBuf(List<String> columns, FileTypeConfig ftc) {
        // Build column-name → declared-type lookup from columnDefs
        Map<String, String> colTypes = new HashMap<>();
        if (ftc != null && ftc.getValidationRules() != null) {
            Object colDefs = ftc.getValidationRules().get("columnDefs");
            if (colDefs instanceof List) {
                for (Map<String, Object> def : (List<Map<String, Object>>) colDefs) {
                    String name = (String) def.get("name");
                    String type = (String) def.get("type");
                    if (name != null && type != null) colTypes.put(name, type);
                }
            }
        }

        StringBuilder colBuf = new StringBuilder();
        for (String col : columns) {
            String type = colTypes.getOrDefault(col, "text");
            colBuf.append("    ").append(buildColExpression(col, type)).append(",\n");
        }
        colBuf.append("    i.import_date AS \"_import_date\",\n");
        colBuf.append("    i.file_name AS \"_file_name\"");
        return colBuf.toString();
    }

    /**
     * Builds a single JSONB column extraction expression with appropriate type cast.
     * Empty strings are converted to NULL before casting to avoid cast errors.
     */
    private String buildColExpression(String col, String type) {
        String escaped      = col.replace("'", "''");
        String quotedAlias  = "\"" + col.replace("\"", "\"\"") + "\"";
        String jsonExtract  = "elem->>'" + escaped + "'";
        switch (type) {
            case "decimal": return "NULLIF(" + jsonExtract + ", '')::numeric  AS " + quotedAlias;
            case "integer": return "NULLIF(" + jsonExtract + ", '')::integer  AS " + quotedAlias;
            case "date":    return "NULLIF(" + jsonExtract + ", '')::date     AS " + quotedAlias;
            default:        return jsonExtract + " AS " + quotedAlias;
        }
    }
}
