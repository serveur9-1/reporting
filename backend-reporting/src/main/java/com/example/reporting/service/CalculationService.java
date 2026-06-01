package com.example.reporting.service;

import com.example.reporting.entity.Calculation;
import com.example.reporting.entity.Import;
import com.example.reporting.repository.CalculationRepository;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class CalculationService {

    private final CalculationRepository calculationRepository;
    private final ImportRepository importRepository;
    private final CalculationSqlService calculationSqlService;

    // Patterns for predefined date formulas usable in the SQL field
    private static final Pattern TODAY_PATTERN =
            Pattern.compile("^TODAY\\(\\s*([+-]?\\d*)\\s*\\)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOW_PATTERN =
            Pattern.compile("^NOW\\(\\s*\\)$", Pattern.CASE_INSENSITIVE);

    /**
     * Exécute un calcul et retourne le résultat
     */
    public Object executeCalculation(String calculationName, Map<String, Object> context) {
        Calculation calculation = calculationRepository.findByName(calculationName)
                .orElseThrow(() -> new IllegalArgumentException("Calcul non trouvé: " + calculationName));

        // Vérifier le type de calcul
        String type = calculation.getType();
        if (type == null || type.isEmpty()) {
            type = "formula"; // Par défaut
        }

        switch (type.toLowerCase()) {
            case "constant":
            case "simple":
                return calculation.getFormula();
            case "function":
                return executePredefinedFunction(calculation.getFormula(), context);
            case "database": {
                // Requête SQL → valeur unique : premier résultat de la première colonne
                String sql = calculation.getDataSource();
                if (sql == null || sql.trim().isEmpty()) {
                    throw new IllegalStateException("Aucune requête SQL définie pour le calcul: " + calculation.getName());
                }
                // Intercept predefined date formulas before executing as SQL
                Object dateResult = resolvePredefinedDateFormula(sql.trim());
                if (dateResult != null) return dateResult;
                List<Map<String, Object>> rows = calculationSqlService.executeQuery(sql, context);
                if (rows.isEmpty()) return "";
                Object firstValue = rows.get(0).values().iterator().next();
                return firstValue != null ? firstValue : "";
            }
            case "table": {
                // Requête SQL → tableau : liste de lignes pour remplir un tableau DOCX
                String sql = calculation.getDataSource();
                if (sql == null || sql.trim().isEmpty()) {
                    throw new IllegalStateException("Aucune requête SQL définie pour le calcul: " + calculation.getName());
                }
                return calculationSqlService.executeQuery(sql, context);
            }
            case "formula":
            default:
                if (calculation.getFormula() == null || calculation.getFormula().isEmpty()) {
                    throw new IllegalStateException("Le calcul n'a pas de formule définie");
                }
                return evaluateFormula(calculation.getFormula(), context, calculation.getDataSource());
        }
    }

    /**
     * Exécute une fonction prédéfinie (EP-049)
     */
    private Object executePredefinedFunction(String functionName, Map<String, Object> context) {
        if (functionName == null || functionName.isEmpty()) {
            throw new IllegalArgumentException("Nom de fonction requis");
        }

        switch (functionName.toUpperCase()) {
            case "TODAY":
            case "CURRENT_DATE":
            case "DATE_DU_JOUR":
                return LocalDate.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
            case "CURRENT_TIME":
            case "HEURE_ACTUELLE":
                return java.time.LocalTime.now().toString();
            case "CURRENT_YEAR":
            case "ANNEE_COURANTE":
                return java.time.LocalDate.now().getYear();
            case "USER_NAME":
            case "NOM_UTILISATEUR":
                return context.getOrDefault("userName", "Utilisateur");
            case "USER_EMAIL":
            case "EMAIL_UTILISATEUR":
                return context.getOrDefault("userEmail", "");
            case "RANDOM":
            case "NOMBRE_ALEATOIRE":
                return Math.random();
            case "UUID":
                return UUID.randomUUID().toString();
            case "DOCUMENT_ID":
            case "ID_DOCUMENT":
                return context.getOrDefault("documentId", UUID.randomUUID().toString());
            default:
                throw new IllegalArgumentException("Fonction prédéfinie non supportée: " + functionName);
        }
    }

    /**
     * Résout les formules de date prédéfinies (TODAY(), TODAY(N), TODAY(±N), NOW()).
     * Retourne null si la chaîne n'est pas une formule reconnue.
     */
    private Object resolvePredefinedDateFormula(String formula) {
        DateTimeFormatter dateFmt = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        DateTimeFormatter datetimeFmt = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

        // NOW()
        if (NOW_PATTERN.matcher(formula).matches()) {
            return LocalDateTime.now().format(datetimeFmt);
        }

        // TODAY(), TODAY(N), TODAY(+N), TODAY(-N)
        Matcher todayMatcher = TODAY_PATTERN.matcher(formula);
        if (todayMatcher.matches()) {
            String offsetStr = todayMatcher.group(1);
            int offset = (offsetStr == null || offsetStr.isEmpty()) ? 0 : Integer.parseInt(offsetStr);
            return LocalDate.now().plusDays(offset).format(dateFmt);
        }

        return null;
    }

    /**
     * Exécute tous les calculs liés à un template
     */
    public Map<String, Object> executeTemplateCalculations(String templateName, Map<String, Object> context) {
        List<Calculation> calculations = calculationRepository.findByLinkedTemplate(templateName);
        Map<String, Object> results = new HashMap<>();

        for (Calculation calculation : calculations) {
            try {
                Object result = executeCalculation(calculation.getName(), context);
                
                // Formater le résultat selon le format de sortie (EP-046)
                result = formatOutput(result, calculation);
                
                String placeholder = calculation.getLinkedPlaceholder();
                if (placeholder != null && !placeholder.isEmpty()) {
                    results.put(placeholder, result);
                } else {
                    results.put(calculation.getName(), result);
                }
            } catch (Exception e) {
                log.error("Erreur lors de l'exécution du calcul {}: {}", calculation.getName(), e.getMessage());
                // Use linkedPlaceholder as key so the placeholder gets replaced even on error
                String errorKey = (calculation.getLinkedPlaceholder() != null && !calculation.getLinkedPlaceholder().trim().isEmpty())
                        ? calculation.getLinkedPlaceholder().trim()
                        : calculation.getName();
                results.put(errorKey, "");
            }
        }

        return results;
    }

    /**
     * Formate la sortie selon le format configuré (EP-046)
     */
    private Object formatOutput(Object result, Calculation calculation) {
        // Récupérer le format depuis dataSource ou validationRules
        // Pour l'instant, formatage basique
        if (result instanceof Number) {
            double numValue = ((Number) result).doubleValue();
            
            // Format nombre avec décimales
            if (numValue == Math.floor(numValue)) {
                return (long) numValue;
            } else {
                // 2 décimales par défaut
                return Math.round(numValue * 100.0) / 100.0;
            }
        }
        
        return result;
    }

    /**
     * Évalue une formule avec le contexte fourni
     */
    private Object evaluateFormula(String formula, Map<String, Object> context, String dataSource) {
        // Remplacer les variables dans la formule
        String processedFormula = replaceVariables(formula, context, dataSource);

        try {
            // Évaluer les expressions mathématiques simples
            return evaluateMathExpression(processedFormula);
        } catch (Exception e) {
            // Si la formule après substitution n'est pas une expression mathématique
            // (ex: {startDate} → "2025-01-01"), retourner la valeur telle quelle
            if (!processedFormula.matches(".*[+\\-*/()].*")) {
                return processedFormula;
            }
            log.error("Erreur lors de l'évaluation de la formule: {}", e.getMessage());
            throw new RuntimeException("Erreur lors de l'évaluation de la formule: " + e.getMessage());
        }
    }

    /**
     * Remplace les variables dans la formule
     */
    private String replaceVariables(String formula, Map<String, Object> context, String dataSource) {
        String result = formula;

        // Remplacer les références aux données importées
        if (dataSource != null && !dataSource.isEmpty()) {
            result = replaceDataSourceReferences(result, dataSource);
        }

        // Remplacer les variables du contexte
        for (Map.Entry<String, Object> entry : context.entrySet()) {
            String placeholder = "{" + entry.getKey() + "}";
            result = result.replace(placeholder, String.valueOf(entry.getValue()));
        }

        // Remplacer les références aux colonnes (ex: {data.columnName})
        Pattern pattern = Pattern.compile("\\{data\\.([^}]+)\\}");
        Matcher matcher = pattern.matcher(result);
        while (matcher.find()) {
            String columnName = matcher.group(1);
            Object value = context.getOrDefault(columnName, 0);
            result = result.replace(matcher.group(0), String.valueOf(value));
        }

        return result;
    }

    /**
     * Remplace les références aux sources de données
     */
    private String replaceDataSourceReferences(String formula, String dataSource) {
        // Format attendu: import:importId ou import:importId.columnName
        Pattern pattern = Pattern.compile("import:([^\\s\\+\\-\\*/\\)\\(]+)");
        Matcher matcher = pattern.matcher(formula);
        
        while (matcher.find()) {
            String reference = matcher.group(1);
            String[] parts = reference.split("\\.");
            
            if (parts.length > 0) {
                try {
                    UUID importId = UUID.fromString(parts[0]);
                    Import importData = importRepository.findById(importId)
                            .orElseThrow(() -> new IllegalArgumentException("Import non trouvé: " + importId));
                    
                    if (parts.length > 1) {
                        // Référence à une colonne spécifique
                        String columnName = parts[1];
                        Object value = extractColumnValue(importData, columnName);
                        formula = formula.replace("import:" + reference, String.valueOf(value));
                    } else {
                        // Référence à toutes les données - utiliser la somme ou le count
                        formula = formula.replace("import:" + reference, String.valueOf(importData.getRowCount()));
                    }
                } catch (IllegalArgumentException e) {
                    log.warn("Référence d'import invalide: {}", reference);
                }
            }
        }
        
        return formula;
    }

    /**
     * Extrait une valeur de colonne depuis un import
     */
    private Object extractColumnValue(Import importData, String columnName) {
        if (importData.getData() == null || importData.getData().isEmpty()) {
            return 0;
        }

        // Si c'est une fonction d'agrégation
        if (columnName.startsWith("SUM(") || columnName.startsWith("AVG(") || 
            columnName.startsWith("COUNT(") || columnName.startsWith("MAX(") || 
            columnName.startsWith("MIN(")) {
            return executeAggregation(importData, columnName);
        }

        // Sinon, prendre la première valeur de la colonne
        Map<String, Object> firstRow = importData.getData().get(0);
        return firstRow.getOrDefault(columnName, 0);
    }

    /**
     * Exécute une fonction d'agrégation
     */
    private Object executeAggregation(Import importData, String function) {
        Pattern pattern = Pattern.compile("(SUM|AVG|COUNT|MAX|MIN)\\(([^)]+)\\)");
        Matcher matcher = pattern.matcher(function);
        
        if (!matcher.find()) {
            return 0;
        }

        String operation = matcher.group(1);
        String columnName = matcher.group(2);

        List<Object> values = importData.getData().stream()
                .map(row -> row.get(columnName))
                .filter(Objects::nonNull)
                .collect(Collectors.toList());

        if (values.isEmpty()) {
            return 0;
        }

        switch (operation) {
            case "SUM":
                return values.stream()
                        .mapToDouble(v -> parseDouble(v))
                        .sum();
            case "AVG":
                return values.stream()
                        .mapToDouble(v -> parseDouble(v))
                        .average()
                        .orElse(0.0);
            case "COUNT":
                return values.size();
            case "MAX":
                return values.stream()
                        .mapToDouble(v -> parseDouble(v))
                        .max()
                        .orElse(0.0);
            case "MIN":
                return values.stream()
                        .mapToDouble(v -> parseDouble(v))
                        .min()
                        .orElse(0.0);
            case "DISTINCT":
                return values.stream().distinct().count();
            default:
                return 0;
        }
    }

    /**
     * Applique des filtres sur les données (EP-045)
     */
    private List<Object> applyFilters(List<Object> values, String filterExpression, 
                                     List<Map<String, Object>> data, String columnName) {
        // Parser le filtre (format: "==value", ">10", "contains:text", etc.)
        Pattern filterPattern = Pattern.compile("(==|!=|>|<|>=|<=|contains|startsWith|endsWith)\\s*(.+)");
        Matcher filterMatcher = filterPattern.matcher(filterExpression);
        
        if (!filterMatcher.find()) {
            return values; // Filtre invalide, retourner toutes les valeurs
        }

        String operator = filterMatcher.group(1);
        String filterValue = filterMatcher.group(2).trim().replaceAll("^[\"']|[\"']$", "");

        return data.stream()
                .filter(row -> {
                    Object cellValue = row.get(columnName);
                    if (cellValue == null) {
                        return false;
                    }
                    return evaluateFilter(cellValue, operator, filterValue);
                })
                .map(row -> row.get(columnName))
                .collect(Collectors.toList());
    }

    /**
     * Évalue un filtre sur une valeur
     */
    private boolean evaluateFilter(Object value, String operator, String filterValue) {
        String valueStr = String.valueOf(value);
        
        switch (operator) {
            case "==":
                return valueStr.equals(filterValue);
            case "!=":
                return !valueStr.equals(filterValue);
            case ">":
                return parseDouble(value) > parseDouble(filterValue);
            case "<":
                return parseDouble(value) < parseDouble(filterValue);
            case ">=":
                return parseDouble(value) >= parseDouble(filterValue);
            case "<=":
                return parseDouble(value) <= parseDouble(filterValue);
            case "contains":
                return valueStr.toLowerCase().contains(filterValue.toLowerCase());
            case "startsWith":
                return valueStr.toLowerCase().startsWith(filterValue.toLowerCase());
            case "endsWith":
                return valueStr.toLowerCase().endsWith(filterValue.toLowerCase());
            default:
                return true;
        }
    }

    private double parseDouble(Object value) {
        if (value instanceof Number) {
            return ((Number) value).doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }

    /**
     * Évalue une expression mathématique simple
     */
    private Object evaluateMathExpression(String expression) {
        try {
            // Nettoyer l'expression
            expression = expression.trim().replaceAll("\\s+", "");

            // Évaluer les opérations de base
            return evaluateExpression(expression);
        } catch (Exception e) {
            throw new RuntimeException("Expression invalide: " + expression, e);
        }
    }

    private double evaluateExpression(String expr) {
        // Évaluer les parenthèses d'abord
        while (expr.contains("(")) {
            Pattern pattern = Pattern.compile("\\(([^()]+)\\)");
            Matcher matcher = pattern.matcher(expr);
            if (matcher.find()) {
                String subExpr = matcher.group(1);
                double result = evaluateSimpleExpression(subExpr);
                expr = expr.replace(matcher.group(0), String.valueOf(result));
            } else {
                break;
            }
        }

        return evaluateSimpleExpression(expr);
    }

    private double evaluateSimpleExpression(String expr) {
        // Gérer les opérations dans l'ordre de priorité
        // Multiplication et division
        expr = processOperations(expr, "*", "/");
        // Addition et soustraction
        expr = processOperations(expr, "+", "-");

        return Double.parseDouble(expr);
    }

    private String processOperations(String expr, String op1, String op2) {
        Pattern pattern = Pattern.compile("(-?\\d+\\.?\\d*)\\s*([\\" + op1 + op2 + "])\\s*(-?\\d+\\.?\\d*)");
        Matcher matcher = pattern.matcher(expr);

        while (matcher.find()) {
            double left = Double.parseDouble(matcher.group(1));
            String operator = matcher.group(2);
            double right = Double.parseDouble(matcher.group(3));

            double result;
            if (operator.equals("*")) {
                result = left * right;
            } else if (operator.equals("/")) {
                if (right == 0) throw new ArithmeticException("Division par zéro");
                result = left / right;
            } else if (operator.equals("+")) {
                result = left + right;
            } else if (operator.equals("-")) {
                result = left - right;
            } else {
                result = left;
            }

            expr = expr.replace(matcher.group(0), String.valueOf(result));
            matcher = pattern.matcher(expr);
        }

        return expr;
    }
}
