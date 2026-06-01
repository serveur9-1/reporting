package com.example.reporting.service;

import com.example.reporting.entity.Calculation;
import com.example.reporting.entity.Template;
import com.example.reporting.repository.CalculationRepository;
import com.example.reporting.repository.TemplateRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class TemplateCompletionService {

    private final TemplateRepository templateRepository;
    private final CalculationRepository calculationRepository;
    private final TemplateService templateService;

    /**
     * Calcule le taux de complétion d'un template
     */
    public CompletionResult calculateCompletion(String templateName) {
        Template template = templateRepository.findByName(templateName)
                .orElseThrow(() -> new IllegalArgumentException("Template non trouvé"));

        // Extraire tous les placeholders du template
        List<String> allPlaceholders = templateService.extractPlaceholders(templateName);
        
        // Récupérer les calculs liés au template
        List<Calculation> calculations = calculationRepository.findByLinkedTemplate(templateName);
        
        // Créer un set des placeholders alimentés
        Set<String> filledPlaceholders = calculations.stream()
                .map(Calculation::getLinkedPlaceholder)
                .filter(Objects::nonNull)
                .filter(p -> !p.isEmpty())
                .collect(Collectors.toSet());

        // Distinguer placeholders simples et tableaux
        List<String> simplePlaceholders = new ArrayList<>();
        List<String> tablePlaceholders = new ArrayList<>();
        
        for (String placeholder : allPlaceholders) {
            if (placeholder.startsWith("table:") || placeholder.startsWith("col:")) {
                tablePlaceholders.add(placeholder);
            } else {
                simplePlaceholders.add(placeholder);
            }
        }

        // Compter les placeholders alimentés
        long filledSimple = simplePlaceholders.stream()
                .filter(filledPlaceholders::contains)
                .count();
        
        long filledTable = tablePlaceholders.stream()
                .filter(filledPlaceholders::contains)
                .count();

        // Calculer le taux de complétion
        int totalPlaceholders = allPlaceholders.size();
        int filledPlaceholdersCount = filledPlaceholders.size();
        double completionRate = totalPlaceholders > 0 
            ? (double) filledPlaceholdersCount / totalPlaceholders * 100 
            : 100.0;

        CompletionResult result = new CompletionResult();
        result.setTemplateName(templateName);
        result.setTotalPlaceholders(totalPlaceholders);
        result.setFilledPlaceholders(filledPlaceholdersCount);
        result.setCompletionRate(completionRate);
        result.setIsComplete(completionRate >= 100.0);
        result.setUnfilledPlaceholders(allPlaceholders.stream()
                .filter(p -> !filledPlaceholders.contains(p))
                .collect(Collectors.toList()));
        result.setSimplePlaceholdersCount(simplePlaceholders.size());
        result.setFilledSimplePlaceholders((int) filledSimple);
        result.setTablePlaceholdersCount(tablePlaceholders.size());
        result.setFilledTablePlaceholders((int) filledTable);

        return result;
    }

    /**
     * Vérifie si un template peut être généré (100% complété)
     */
    public boolean canGenerateReport(String templateName) {
        CompletionResult result = calculateCompletion(templateName);
        return result.isComplete();
    }

    /**
     * Classe pour les résultats de complétion
     */
    public static class CompletionResult {
        private String templateName;
        private int totalPlaceholders;
        private int filledPlaceholders;
        private double completionRate;
        private boolean isComplete;
        private List<String> unfilledPlaceholders = new ArrayList<>();
        private int simplePlaceholdersCount;
        private int filledSimplePlaceholders;
        private int tablePlaceholdersCount;
        private int filledTablePlaceholders;

        // Getters et setters
        public String getTemplateName() {
            return templateName;
        }

        public void setTemplateName(String templateName) {
            this.templateName = templateName;
        }

        public int getTotalPlaceholders() {
            return totalPlaceholders;
        }

        public void setTotalPlaceholders(int totalPlaceholders) {
            this.totalPlaceholders = totalPlaceholders;
        }

        public int getFilledPlaceholders() {
            return filledPlaceholders;
        }

        public void setFilledPlaceholders(int filledPlaceholders) {
            this.filledPlaceholders = filledPlaceholders;
        }

        public double getCompletionRate() {
            return completionRate;
        }

        public void setCompletionRate(double completionRate) {
            this.completionRate = completionRate;
        }

        public boolean isComplete() {
            return isComplete;
        }

        public void setIsComplete(boolean isComplete) {
            this.isComplete = isComplete;
        }

        public List<String> getUnfilledPlaceholders() {
            return unfilledPlaceholders;
        }

        public void setUnfilledPlaceholders(List<String> unfilledPlaceholders) {
            this.unfilledPlaceholders = unfilledPlaceholders;
        }

        public int getSimplePlaceholdersCount() {
            return simplePlaceholdersCount;
        }

        public void setSimplePlaceholdersCount(int simplePlaceholdersCount) {
            this.simplePlaceholdersCount = simplePlaceholdersCount;
        }

        public int getFilledSimplePlaceholders() {
            return filledSimplePlaceholders;
        }

        public void setFilledSimplePlaceholders(int filledSimplePlaceholders) {
            this.filledSimplePlaceholders = filledSimplePlaceholders;
        }

        public int getTablePlaceholdersCount() {
            return tablePlaceholdersCount;
        }

        public void setTablePlaceholdersCount(int tablePlaceholdersCount) {
            this.tablePlaceholdersCount = tablePlaceholdersCount;
        }

        public int getFilledTablePlaceholders() {
            return filledTablePlaceholders;
        }

        public void setFilledTablePlaceholders(int filledTablePlaceholders) {
            this.filledTablePlaceholders = filledTablePlaceholders;
        }
    }
}
