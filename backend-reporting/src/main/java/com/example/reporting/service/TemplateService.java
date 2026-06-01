package com.example.reporting.service;

import com.example.reporting.entity.Template;
import com.example.reporting.repository.TemplateRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class TemplateService {

    private final TemplateRepository templateRepository;

    /**
     * Remplit un template avec les données fournies
     */
    public String fillTemplate(String templateName, Map<String, Object> data) {
        Template template = templateRepository.findByName(templateName)
                .orElseThrow(() -> new IllegalArgumentException("Template non trouvé: " + templateName));

        String templateContent = template.getFileData();
        if (templateContent == null || templateContent.isEmpty()) {
            throw new IllegalStateException("Le template est vide");
        }

        // Remplacer les placeholders avec double accolades {{variable}}
        templateContent = replaceDoubleBracePlaceholders(templateContent, data);
        
        // Remplacer les placeholders simples {placeholder} (rétrocompatibilité)
        templateContent = replacePlaceholders(templateContent, data);

        // Remplir les tables si définies
        if (template.getTables() != null && !template.getTables().isEmpty()) {
            templateContent = fillTables(templateContent, template.getTables(), data);
        }

        return templateContent;
    }

    /**
     * Remplace les placeholders dans le contenu
     */
    private String replacePlaceholders(String content, Map<String, Object> data) {
        Pattern pattern = Pattern.compile("\\{([^}]+)\\}");
        Matcher matcher = pattern.matcher(content);
        StringBuffer result = new StringBuffer();

        while (matcher.find()) {
            String placeholder = matcher.group(1);
            String replacement = getPlaceholderValue(placeholder, data);
            matcher.appendReplacement(result, Matcher.quoteReplacement(replacement));
        }
        matcher.appendTail(result);

        return result.toString();
    }

    /**
     * Récupère la valeur d'un placeholder
     */
    private String getPlaceholderValue(String placeholder, Map<String, Object> data) {
        // Try the full key first (handles keys that contain dots, e.g. "EQUIV.CFA_NAT")
        if (data.containsKey(placeholder)) {
            Object direct = data.get(placeholder);
            return direct != null ? String.valueOf(direct) : "";
        }

        // Fall back to nested path resolution (ex: user.name → data["user"]["name"])
        String[] parts = placeholder.split("\\.");
        Object value = data;

        for (String part : parts) {
            if (value instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> mapValue = (Map<String, Object>) value;
                value = mapValue.get(part);
            } else {
                return "";
            }
        }

        return value != null ? String.valueOf(value) : "";
    }

    /**
     * Remplit les tables dans le template
     */
    private String fillTables(String content, List<Map<String, Object>> tableConfigs, Map<String, Object> data) {
        for (Map<String, Object> tableConfig : tableConfigs) {
            String tableName = (String) tableConfig.get("name");
            String dataKey = (String) tableConfig.get("dataKey");
            
            if (tableName == null || dataKey == null) {
                continue;
            }

            // Récupérer les données de la table
            Object tableData = data.get(dataKey);
            if (tableData instanceof List) {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> tableList = (List<Map<String, Object>>) tableData;
                content = fillTableRows(content, tableName, tableList, tableConfig);
            }
        }

        return content;
    }

    /**
     * Remplit les lignes d'une table
     */
    private String fillTableRows(String content, String tableName, List<Map<String, Object>> rows, Map<String, Object> config) {
        // Chercher le pattern de table dans le template
        Pattern tablePattern = Pattern.compile(
            "<!--\\s*TABLE_START:" + Pattern.quote(tableName) + "\\s*-->([\\s\\S]*?)<!--\\s*TABLE_END:" + Pattern.quote(tableName) + "\\s*-->"
        );
        
        Matcher matcher = tablePattern.matcher(content);
        if (!matcher.find()) {
            return content;
        }

        String rowTemplate = matcher.group(1);
        StringBuilder tableContent = new StringBuilder();

        // Générer les lignes
        for (Map<String, Object> row : rows) {
            String rowContent = rowTemplate;
            Pattern cellPattern = Pattern.compile("\\{([^}]+)\\}");
            Matcher cellMatcher = cellPattern.matcher(rowContent);
            StringBuffer rowBuffer = new StringBuffer();

            while (cellMatcher.find()) {
                String cellPlaceholder = cellMatcher.group(1);
                String cellValue = getPlaceholderValue(cellPlaceholder, row);
                cellMatcher.appendReplacement(rowBuffer, Matcher.quoteReplacement(cellValue));
            }
            cellMatcher.appendTail(rowBuffer);
            tableContent.append(rowBuffer.toString());
        }

        // Remplacer la table dans le contenu
        return matcher.replaceFirst(tableContent.toString());
    }

    /**
     * Remplace les placeholders avec double accolades {{variable}}
     */
    private String replaceDoubleBracePlaceholders(String content, Map<String, Object> data) {
        Pattern pattern = Pattern.compile("\\{\\{([^}]+)\\}\\}");
        Matcher matcher = pattern.matcher(content);
        StringBuffer result = new StringBuffer();

        while (matcher.find()) {
            String placeholder = matcher.group(1).trim();
            String replacement = getPlaceholderValue(placeholder, data);
            matcher.appendReplacement(result, Matcher.quoteReplacement(replacement));
        }
        matcher.appendTail(result);

        return result.toString();
    }

    /**
     * Extrait les placeholders d'un template (support {{variable}} et {variable})
     */
    public List<String> extractPlaceholders(String templateName) {
        Template template = templateRepository.findByName(templateName)
                .orElseThrow(() -> new IllegalArgumentException("Template non trouvé: " + templateName));

        String content = template.getFileData();
        if (content == null) {
            return new ArrayList<>();
        }

        return extractPlaceholdersFromContent(content);
    }

    /**
     * Extrait les placeholders directement depuis un contenu (pour upload)
     */
    public List<String> extractPlaceholdersFromContent(String content) {
        if (content == null || content.isEmpty()) {
            return new ArrayList<>();
        }

        Set<String> placeholders = new HashSet<>();
        
        // Support pour {{variable}} (double accolades) - syntaxe principale
        Pattern doubleBracePattern = Pattern.compile("\\{\\{([^}]+)\\}\\}");
        Matcher doubleMatcher = doubleBracePattern.matcher(content);
        while (doubleMatcher.find()) {
            String placeholder = doubleMatcher.group(1).trim();
            // Support pour col:nom_colonne, table:nom_table, et placeholders simples
            placeholders.add(placeholder);
        }
        
        // Support pour {variable} (simple accolades) - rétrocompatibilité
        Pattern singleBracePattern = Pattern.compile("\\{([^}]+)\\}");
        Matcher singleMatcher = singleBracePattern.matcher(content);
        while (singleMatcher.find()) {
            String placeholder = singleMatcher.group(1).trim();
            // Ignorer si déjà trouvé avec {{}}
            if (!placeholder.startsWith("{")) {
                placeholders.add(placeholder);
            }
        }

        return new ArrayList<>(placeholders);
    }
}
