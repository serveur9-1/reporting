package com.example.reporting.service;

import com.example.reporting.entity.*;
import com.example.reporting.repository.ValidationRepository;
import com.example.reporting.repository.ValidationActionRepository;
import com.example.reporting.repository.WorkflowRepository;
import com.example.reporting.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkflowService {

    private final WorkflowRepository workflowRepository;
    private final ValidationRepository validationRepository;
    private final ValidationActionRepository validationActionRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    /**
     * Soumet un rapport à validation avec un workflow
     */
    @Transactional
    public Validation submitForValidation(Report report, String workflowId, User submittedBy) {
        Workflow workflow = workflowRepository.findById(workflowId)
                .orElseThrow(() -> new IllegalArgumentException("Workflow non trouvé: " + workflowId));

        if (workflow.getIsActive() == null || !workflow.getIsActive()) {
            throw new IllegalStateException("Le workflow n'est pas actif");
        }

        if (workflow.getSteps() == null || workflow.getSteps().isEmpty()) {
            throw new IllegalStateException("Le workflow ne contient aucune étape");
        }

        Validation validation = new Validation();
        validation.setReport(report);
        validation.setWorkflow(workflow);
        validation.setCurrentStep(1);
        validation.setStatus("pending");
        validation.setSubmittedBy(submittedBy);
        validation.setSubmittedAt(LocalDateTime.now());
        validation.setValidationHistory(new ArrayList<>());

        // Enregistrer l'action initiale
        addValidationHistory(validation, "submitted", "Soumis pour validation", submittedBy);

        Validation saved = validationRepository.save(validation);
        
        // Notifier le validateur de la première étape
        notifyStepValidators(saved, 1);
        
        return saved;
    }

    /**
     * Approuve une étape de validation et passe à l'étape suivante
     */
    @Transactional
    public Validation approveStep(UUID validationId, User validator, String comment, UUID signatureId, String signatureImage, Map<String, Object> signaturePosition) {
        Validation validation = validationRepository.findById(validationId)
                .orElseThrow(() -> new IllegalArgumentException("Validation non trouvée"));

        if (!"pending".equals(validation.getStatus())) {
            throw new IllegalStateException("La validation n'est plus en attente");
        }

        Workflow workflow = validation.getWorkflow();
        List<Map<String, Object>> steps = workflow.getSteps();
        int currentStep = validation.getCurrentStep();

        // Vérifier que l'utilisateur peut valider cette étape
        validateStepPermission(validation, validator, currentStep);

        // Enregistrer l'action d'approbation
        ValidationAction action = new ValidationAction();
        action.setValidation(validation);
        action.setStepNumber(currentStep);
        action.setAction("approved");
        action.setComment(comment);
        action.setValidator(validator);
        action.setValidatorName(validator.getName() != null ? validator.getName() : validator.getEmail());
        action.setSignatureId(signatureId);
        action.setSignatureImage(signatureImage);
        action.setSignaturePosition(signaturePosition);
        action.setActionDate(LocalDateTime.now());
        validationActionRepository.save(action);

        addValidationHistory(validation, "approved", comment != null ? comment : "Approuvé", validator);

        // Passer à l'étape suivante ou finaliser
        if (currentStep < steps.size()) {
            validation.setCurrentStep(currentStep + 1);
            validation.setStatus("pending");
            
            // Notifier le validateur de l'étape suivante
            notifyStepValidators(validation, validation.getCurrentStep());
        } else {
            // Toutes les étapes sont complétées
            validation.setStatus("approved");
            validation.setCompletedAt(LocalDateTime.now());
            addValidationHistory(validation, "completed", "Toutes les étapes ont été approuvées", validator);
            
            // Notifier le créateur du rapport
            if (validation.getSubmittedBy() != null) {
                notificationService.sendValidationNotification(validation, "approved", validation.getSubmittedBy());
            }
        }

        return validationRepository.save(validation);
    }

    /**
     * Demande des modifications (EF-043)
     */
    @Transactional
    public Validation requestModifications(UUID validationId, User validator, String modificationNotes) {
        Validation validation = validationRepository.findById(validationId)
                .orElseThrow(() -> new IllegalArgumentException("Validation non trouvée"));

        if (!"pending".equals(validation.getStatus())) {
            throw new IllegalStateException("La validation n'est plus en attente");
        }

        // Vérifier que l'utilisateur peut valider cette étape
        validateStepPermission(validation, validator, validation.getCurrentStep());

        // Enregistrer l'action de demande de modifications
        ValidationAction action = new ValidationAction();
        action.setValidation(validation);
        action.setStepNumber(validation.getCurrentStep());
        action.setAction("modification_requested");
        action.setComment(modificationNotes);
        action.setValidator(validator);
        action.setValidatorName(validator.getName() != null ? validator.getName() : validator.getEmail());
        action.setRequestModifications(true);
        action.setModificationNotes(modificationNotes);
        action.setActionDate(LocalDateTime.now());
        validationActionRepository.save(action);

        // Marquer la validation comme nécessitant des modifications
        validation.setStatus("modification_requested");
        addValidationHistory(validation, "modification_requested", modificationNotes, validator);

        Validation saved = validationRepository.save(validation);
        
        // Notifier le créateur du rapport
        if (validation.getSubmittedBy() != null) {
            notificationService.sendValidationNotification(saved, "modification_requested", validation.getSubmittedBy());
        }
        
        return saved;
    }

    /**
     * Rejette une validation
     */
    @Transactional
    public Validation rejectStep(UUID validationId, User validator, String comment) {
        Validation validation = validationRepository.findById(validationId)
                .orElseThrow(() -> new IllegalArgumentException("Validation non trouvée"));

        if (!"pending".equals(validation.getStatus())) {
            throw new IllegalStateException("La validation n'est plus en attente");
        }

        // Vérifier que l'utilisateur peut valider cette étape
        validateStepPermission(validation, validator, validation.getCurrentStep());

        // Enregistrer l'action de rejet
        ValidationAction action = new ValidationAction();
        action.setValidation(validation);
        action.setStepNumber(validation.getCurrentStep());
        action.setAction("rejected");
        action.setComment(comment);
        action.setValidator(validator);
        action.setValidatorName(validator.getName() != null ? validator.getName() : validator.getEmail());
        action.setActionDate(LocalDateTime.now());
        validationActionRepository.save(action);

        // Marquer la validation comme rejetée
        validation.setStatus("rejected");
        validation.setCompletedAt(LocalDateTime.now());
        addValidationHistory(validation, "rejected", comment != null ? comment : "Rejeté", validator);

        Validation saved = validationRepository.save(validation);
        
        // Notifier le créateur du rapport
        if (validation.getSubmittedBy() != null) {
            notificationService.sendValidationNotification(saved, "rejected", validation.getSubmittedBy());
        }
        
        return saved;
    }

    /**
     * Vérifie si un utilisateur peut valider une étape donnée
     */
    private void validateStepPermission(Validation validation, User user, int stepNumber) {
        Workflow workflow = validation.getWorkflow();
        List<Map<String, Object>> steps = workflow.getSteps();

        if (stepNumber < 1 || stepNumber > steps.size()) {
            throw new IllegalArgumentException("Étape invalide: " + stepNumber);
        }

        Map<String, Object> step = steps.get(stepNumber - 1);
        
        // Vérifier les validateurs autorisés pour cette étape
        @SuppressWarnings("unchecked")
        List<String> allowedValidators = (List<String>) step.get("validators");
        
        if (allowedValidators != null && !allowedValidators.isEmpty()) {
            // Vérifier par email ou par rôle
            boolean canValidate = allowedValidators.stream().anyMatch(validator -> {
                // Peut être un email ou un rôle
                if (validator.equals(user.getEmail())) {
                    return true;
                }
                if (validator.equals(user.getRole())) {
                    return true;
                }
                // Peut être un ID utilisateur
                try {
                    UUID validatorId = UUID.fromString(validator);
                    return validatorId.equals(user.getId());
                } catch (IllegalArgumentException e) {
                    return false;
                }
            });

            if (!canValidate) {
                throw new IllegalStateException(
                    "L'utilisateur " + user.getEmail() + " n'est pas autorisé à valider l'étape " + stepNumber
                );
            }
        }
    }

    /**
     * Récupère les validations en attente pour un utilisateur
     */
    public List<Validation> getPendingValidationsForUser(User user) {
        List<Validation> allPending = validationRepository.findByStatus("pending");
        List<Validation> userValidations = new ArrayList<>();

        for (Validation validation : allPending) {
            Workflow workflow = validation.getWorkflow();
            if (workflow == null || workflow.getSteps() == null) {
                continue;
            }

            int currentStep = validation.getCurrentStep();
            if (currentStep < 1 || currentStep > workflow.getSteps().size()) {
                continue;
            }

            Map<String, Object> step = workflow.getSteps().get(currentStep - 1);
            @SuppressWarnings("unchecked")
            List<String> validators = (List<String>) step.get("validators");

            if (validators != null && !validators.isEmpty()) {
                boolean canValidate = validators.stream().anyMatch(validator -> {
                    if (validator.equals(user.getEmail()) || validator.equals(user.getRole())) {
                        return true;
                    }
                    try {
                        UUID validatorId = UUID.fromString(validator);
                        return validatorId.equals(user.getId());
                    } catch (IllegalArgumentException e) {
                        return false;
                    }
                });

                if (canValidate) {
                    userValidations.add(validation);
                }
            }
        }

        return userValidations;
    }

    /**
     * Récupère les détails d'une étape de workflow
     */
    public Map<String, Object> getStepDetails(Validation validation) {
        Workflow workflow = validation.getWorkflow();
        if (workflow == null || workflow.getSteps() == null) {
            return Map.of();
        }

        int currentStep = validation.getCurrentStep();
        if (currentStep < 1 || currentStep > workflow.getSteps().size()) {
            return Map.of();
        }

        Map<String, Object> step = workflow.getSteps().get(currentStep - 1);
        Map<String, Object> details = new HashMap<>(step);
        
        // Ajouter des informations supplémentaires
        details.put("stepNumber", currentStep);
        details.put("totalSteps", workflow.getSteps().size());
        details.put("isLastStep", currentStep == workflow.getSteps().size());

        return details;
    }

    /**
     * Récupère l'historique complet d'une validation
     */
    public Map<String, Object> getValidationHistory(Validation validation) {
        Map<String, Object> history = new HashMap<>();
        
        // Historique depuis validation_actions
        List<ValidationAction> actions = validationActionRepository.findByValidationOrderByActionDateAsc(validation);
        List<Map<String, Object>> actionHistory = new ArrayList<>();
        
        for (ValidationAction action : actions) {
            Map<String, Object> actionMap = new HashMap<>();
            actionMap.put("id", action.getId());
            actionMap.put("stepNumber", action.getStepNumber());
            actionMap.put("action", action.getAction());
            actionMap.put("comment", action.getComment());
            actionMap.put("validatorId", action.getValidator() != null ? action.getValidator().getId() : null);
            actionMap.put("validatorName", action.getValidatorName());
            actionMap.put("signatureId", action.getSignatureId());
            actionMap.put("hasSignature", action.getSignatureImage() != null);
            actionMap.put("requestModifications", action.getRequestModifications());
            actionMap.put("modificationNotes", action.getModificationNotes());
            actionMap.put("actionDate", action.getActionDate());
            actionHistory.add(actionMap);
        }
        
        history.put("actions", actionHistory);
        history.put("totalActions", actionHistory.size());
        history.put("validationHistory", validation.getValidationHistory());
        
        return history;
    }

    /**
     * Ajoute une entrée à l'historique de validation
     */
    private void addValidationHistory(Validation validation, String action, String comment, User user) {
        if (validation.getValidationHistory() == null) {
            validation.setValidationHistory(new ArrayList<>());
        }

        Map<String, Object> historyEntry = new HashMap<>();
        historyEntry.put("action", action);
        historyEntry.put("comment", comment);
        historyEntry.put("validator", user.getEmail());
        historyEntry.put("validatorName", user.getName());
        historyEntry.put("timestamp", LocalDateTime.now());
        historyEntry.put("step", validation.getCurrentStep());

        validation.getValidationHistory().add(historyEntry);
    }

    /**
     * Notifie les validateurs d'une étape
     */
    private void notifyStepValidators(Validation validation, int stepNumber) {
        Workflow workflow = validation.getWorkflow();
        if (workflow == null || workflow.getSteps() == null) {
            return;
        }

        if (stepNumber < 1 || stepNumber > workflow.getSteps().size()) {
            return;
        }

        Map<String, Object> step = workflow.getSteps().get(stepNumber - 1);
        @SuppressWarnings("unchecked")
        List<String> validators = (List<String>) step.get("validators");

        if (validators != null && !validators.isEmpty()) {
            for (String validatorRef : validators) {
                try {
                    User validator = findValidator(validatorRef);
                    if (validator != null) {
                        notificationService.sendValidationNotification(validation, "pending", validator);
                    }
                } catch (Exception e) {
                    log.warn("Impossible de notifier le validateur {}: {}", validatorRef, e.getMessage());
                }
            }
        }
    }

    /**
     * Trouve un utilisateur validateur depuis une référence (email, rôle, ou ID)
     */
    private User findValidator(String validatorRef) {
        // Essayer par email
        Optional<User> byEmail = userRepository.findByEmail(validatorRef);
        if (byEmail.isPresent()) {
            return byEmail.get();
        }

        // Essayer par ID
        try {
            UUID validatorId = UUID.fromString(validatorRef);
            return userRepository.findById(validatorId).orElse(null);
        } catch (IllegalArgumentException e) {
            // Ce n'est pas un UUID, continuer
        }

        // Si c'est un rôle, trouver le premier utilisateur avec ce rôle
        // Note: Dans une vraie implémentation, on pourrait vouloir notifier tous les utilisateurs du rôle
        return null;
    }

    /**
     * Évalue les conditions de validation pour déterminer l'étape initiale (EP-011)
     */
    private int evaluateValidationConditions(Report report, Workflow workflow) {
        if (workflow.getSteps() == null || workflow.getSteps().isEmpty()) {
            return 1;
        }

        // Parcourir les étapes pour trouver la première qui correspond aux conditions
        for (int i = 0; i < workflow.getSteps().size(); i++) {
            Map<String, Object> step = workflow.getSteps().get(i);
            @SuppressWarnings("unchecked")
            Map<String, Object> conditions = (Map<String, Object>) step.get("conditions");
            
            if (conditions == null || conditions.isEmpty()) {
                // Pas de conditions, cette étape est accessible
                return i + 1;
            }

            // Évaluer les conditions
            boolean conditionsMet = evaluateStepConditions(conditions, report);
            if (conditionsMet) {
                return i + 1;
            }
        }

        // Par défaut, commencer à l'étape 1
        return 1;
    }

    /**
     * Évalue les conditions d'une étape (EP-011)
     */
    private boolean evaluateStepConditions(Map<String, Object> conditions, Report report) {
        for (Map.Entry<String, Object> entry : conditions.entrySet()) {
            String conditionKey = entry.getKey();
            Object conditionValue = entry.getValue();

            // Exemple: "amount > 10000" -> nécessite validation DG
            if (conditionKey.startsWith("amount") || conditionKey.startsWith("montant")) {
                Object reportAmount = extractValueFromReport(report, conditionKey);
                if (reportAmount != null) {
                    double amount = parseDouble(reportAmount);
                    String operator = extractOperator(conditionValue.toString());
                    double threshold = extractThreshold(conditionValue.toString());
                    
                    if (!evaluateNumericCondition(amount, operator, threshold)) {
                        return false;
                    }
                }
            }
            // Ajouter d'autres types de conditions si nécessaire
        }

        return true; // Toutes les conditions sont remplies
    }

    /**
     * Extrait une valeur depuis le rapport
     */
    private Object extractValueFromReport(Report report, String key) {
        if (report.getGeneratedData() != null) {
            return report.getGeneratedData().get(key);
        }
        return null;
    }

    /**
     * Extrait l'opérateur depuis une condition
     */
    private String extractOperator(String condition) {
        if (condition.contains(">=")) return ">=";
        if (condition.contains("<=")) return "<=";
        if (condition.contains(">")) return ">";
        if (condition.contains("<")) return "<";
        if (condition.contains("==")) return "==";
        return "==";
    }

    /**
     * Extrait le seuil depuis une condition
     */
    private double extractThreshold(String condition) {
        String numberStr = condition.replaceAll("[^0-9.]", "");
        try {
            return Double.parseDouble(numberStr);
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }

    /**
     * Évalue une condition numérique
     */
    private boolean evaluateNumericCondition(double value, String operator, double threshold) {
        switch (operator) {
            case ">": return value > threshold;
            case ">=": return value >= threshold;
            case "<": return value < threshold;
            case "<=": return value <= threshold;
            case "==": return value == threshold;
            default: return true;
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
}
