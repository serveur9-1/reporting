package com.example.reporting.controller;

import com.example.reporting.entity.Report;
import com.example.reporting.entity.User;
import com.example.reporting.entity.Validation;
import com.example.reporting.entity.ValidationAction;
import com.example.reporting.repository.ReportRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.repository.ValidationActionRepository;
import com.example.reporting.repository.ValidationRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.SignedPdfService;
import com.example.reporting.service.WorkflowService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/validations")
@RequiredArgsConstructor
@Tag(name = "Validations", description = "Gestion des validations de rapports")
@SecurityRequirement(name = "bearerAuth")
public class ValidationController {

    private final ValidationRepository validationRepository;
    private final ValidationActionRepository validationActionRepository;
    private final WorkflowService workflowService;
    private final ReportRepository reportRepository;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final SignedPdfService signedPdfService;

    @Operation(
            summary = "Validations en attente",
            description = "Récupère la liste des validations en attente pour l'utilisateur connecté"
    )
    @GetMapping("/pending")
    public ResponseEntity<Map<String, Object>> getPendingValidations(HttpServletRequest request) {
        try {
            User user = getCurrentUser(request);
            List<Validation> validations = workflowService.getPendingValidationsForUser(user);

            List<Map<String, Object>> simplified = validations.stream().map(v -> {
                Map<String, Object> m = new HashMap<>();
                m.put("id", v.getId());
                m.put("status", v.getStatus());
                m.put("currentStep", v.getCurrentStep());
                m.put("submittedAt", v.getSubmittedAt());
                m.put("reportId", v.getReport() != null ? v.getReport().getId() : null);
                m.put("reportName", v.getReport() != null ? v.getReport().getTemplateName() : null);
                m.put("workflowId", v.getWorkflow() != null ? v.getWorkflow().getId() : null);
                m.put("workflowName", v.getWorkflow() != null ? v.getWorkflow().getName() : null);
                m.put("submittedBy", v.getSubmittedBy() != null ? v.getSubmittedBy().getName() : null);
                return m;
            }).toList();

            Map<String, Object> response = new HashMap<>();
            response.put("validations", simplified);
            response.put("total", simplified.size());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", "Erreur lors du chargement: " + e.getMessage()));
        }
    }

    @Operation(
            summary = "Soumettre un rapport à validation",
            description = "Soumet un rapport à validation avec un workflow spécifié"
    )
    @PostMapping
    public ResponseEntity<Map<String, Object>> submitValidation(
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {

        try {
            User user = getCurrentUser(request);
            UUID reportId = UUID.fromString(requestBody.get("reportId").toString());
            String workflowId = requestBody.get("workflowId").toString();

            Report report = reportRepository.findById(reportId)
                    .orElseThrow(() -> new IllegalArgumentException("Rapport non trouvé"));

            Validation validation = workflowService.submitForValidation(report, workflowId, user);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("validationId", validation.getId());
            response.put("status", validation.getStatus());
            response.put("message", "Rapport soumis à validation avec succès");
            return ResponseEntity.status(201).body(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(409).body(Map.of("success", false, "error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("success", false, "error", "Erreur lors de la soumission: " + e.getMessage()));
        }
    }

    @Operation(
            summary = "Approuver une validation",
            description = "Approuve une validation et passe à l'étape suivante du workflow"
    )
    @PostMapping("/{id}/approve")
    public ResponseEntity<Map<String, Object>> approveValidation(
            @Parameter(description = "ID de la validation") @PathVariable UUID id,
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {

        try {
            User user = getCurrentUser(request);
            String comment = requestBody.getOrDefault("comment", "").toString();
            String signatureIdStr = (String) requestBody.get("signatureId");
            String signatureImage = (String) requestBody.get("signatureImage");
            UUID signatureId = signatureIdStr != null ? UUID.fromString(signatureIdStr) : null;
            @SuppressWarnings("unchecked")
            Map<String, Object> signaturePosition = (Map<String, Object>) requestBody.get("signaturePosition");

            Validation validation = workflowService.approveStep(
                    id, user, comment, signatureId, signatureImage, signaturePosition);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("validationId", validation.getId());
            response.put("status", validation.getStatus());
            response.put("currentStep", validation.getCurrentStep());

            if ("approved".equals(validation.getStatus())) {
                response.put("message", "Validation complétée. Toutes les étapes ont été approuvées.");
            } else {
                response.put("message", "Étape approuvée. Passage à l'étape suivante.");
            }

            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        }
    }

    @Operation(
            summary = "Rejeter une validation",
            description = "Rejette une validation et renvoie le rapport au créateur"
    )
    @PostMapping("/{id}/reject")
    public ResponseEntity<Map<String, Object>> rejectValidation(
            @Parameter(description = "ID de la validation") @PathVariable UUID id,
            @RequestBody Map<String, String> requestBody,
            HttpServletRequest request) {

        try {
            User user = getCurrentUser(request);
            String comment = requestBody.getOrDefault("comment", "Validation rejetée");

            Validation validation = workflowService.rejectStep(id, user, comment);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("validationId", validation.getId());
            response.put("status", validation.getStatus());
            response.put("message", "Validation rejetée. Le rapport a été renvoyé au créateur.");
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        }
    }

    @Operation(
            summary = "Demander des modifications",
            description = "Demande des modifications pour un rapport en validation"
    )
    @PostMapping("/{id}/request-modifications")
    public ResponseEntity<Map<String, Object>> requestModifications(
            @Parameter(description = "ID de la validation") @PathVariable UUID id,
            @RequestBody Map<String, String> requestBody,
            HttpServletRequest request) {

        try {
            User user = getCurrentUser(request);
            String modificationNotes = requestBody.getOrDefault("modificationNotes", "");

            if (modificationNotes.isEmpty()) {
                return ResponseEntity.badRequest().body(
                        Map.of("success", false, "error", "Les notes de modification sont obligatoires"));
            }

            Validation validation = workflowService.requestModifications(id, user, modificationNotes);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("validationId", validation.getId());
            response.put("status", validation.getStatus());
            response.put("message", "Demande de modifications envoyée au créateur du rapport.");
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
        }
    }

    @Operation(
            summary = "Télécharger le rapport validé avec signatures",
            description = "Génère le PDF final avec les signatures apposées (disponible uniquement après validation complète)"
    )
    @GetMapping("/{id}/download")
    public ResponseEntity<Map<String, Object>> downloadSignedReport(
            @Parameter(description = "ID de la validation") @PathVariable UUID id,
            HttpServletRequest request) {

        return validationRepository.findById(id)
                .map(validation -> {
                    // Vérifier que la validation est complète
                    if (!"approved".equals(validation.getStatus())) {
                        return ResponseEntity.badRequest().<Map<String, Object>>body(
                                Map.of("success", false, "error",
                                        "Le rapport n'est pas encore entièrement validé (statut: " + validation.getStatus() + ")"));
                    }

                    // Vérifier les droits : soumetteur ou admin
                    try {
                        User currentUser = getCurrentUser(request);
                        boolean isSubmitter = validation.getSubmittedBy() != null
                                && validation.getSubmittedBy().getId().equals(currentUser.getId());
                        boolean isAdmin = "admin".equalsIgnoreCase(currentUser.getRole());
                        if (!isSubmitter && !isAdmin) {
                            return ResponseEntity.status(403).<Map<String, Object>>body(
                                    Map.of("success", false, "error", "Accès non autorisé"));
                        }
                    } catch (Exception e) {
                        return ResponseEntity.status(401).<Map<String, Object>>body(
                                Map.of("success", false, "error", "Authentification requise"));
                    }

                    try {
                        String signedPdfBase64 = signedPdfService.generateSignedPdf(validation);
                        String fileName = "Rapport_" + validation.getReport().getTemplateName()
                                .replaceAll("[^a-zA-Z0-9_\\-]", "_") + "_signé.pdf";

                        Map<String, Object> response = new HashMap<>();
                        response.put("fileData", signedPdfBase64);
                        response.put("fileName", fileName);
                        response.put("mimeType", "application/pdf");
                        response.put("validationId", validation.getId());
                        return ResponseEntity.ok(response);
                    } catch (Exception e) {
                        return ResponseEntity.status(500).<Map<String, Object>>body(
                                Map.of("success", false, "error", e.getMessage()));
                    }
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @Operation(
            summary = "Détails d'une validation",
            description = "Récupère les détails d'une validation avec les informations de l'étape courante"
    )
    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getValidationDetails(
            @Parameter(description = "ID de la validation") @PathVariable UUID id) {

        return validationRepository.findById(id)
                .map(validation -> {
                    Map<String, Object> response = new HashMap<>();
                    response.put("validation", validation);
                    response.put("stepDetails", workflowService.getStepDetails(validation));
                    response.put("history", workflowService.getValidationHistory(validation));
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @Operation(
            summary = "Exporter l'historique de validation",
            description = "Exporte l'historique complet d'une validation au format JSON"
    )
    @GetMapping("/{id}/history/export")
    public ResponseEntity<Map<String, Object>> exportValidationHistory(
            @Parameter(description = "ID de la validation") @PathVariable UUID id) {

        return validationRepository.findById(id)
                .map(validation -> {
                    Map<String, Object> history = workflowService.getValidationHistory(validation);
                    Map<String, Object> response = new HashMap<>();
                    response.put("validationId", id);
                    response.put("reportId", validation.getReport().getId());
                    response.put("workflowId", validation.getWorkflow() != null ? validation.getWorkflow().getId() : null);
                    response.put("status", validation.getStatus());
                    response.put("history", history);
                    response.put("exportDate", java.time.LocalDateTime.now());
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // ── GET /validations/all ──────────────────────────────────────────────────
    @Operation(summary = "Toutes les validations", description = "Admin/validateur : toutes. Utilisateur : les siennes.")
    @GetMapping("/all")
    public ResponseEntity<Map<String, Object>> getAllValidations(HttpServletRequest request) {
        try {
            User user = getCurrentUser(request);
            List<Validation> validations;
            boolean isPrivileged = "admin".equalsIgnoreCase(user.getRole())
                    || "validator".equalsIgnoreCase(user.getRole());
            validations = isPrivileged
                    ? validationRepository.findAll()
                    : validationRepository.findBySubmittedBy(user);

            List<Map<String, Object>> result = validations.stream().map(v -> {
                Map<String, Object> m = new HashMap<>();
                m.put("id", v.getId());
                m.put("status", v.getStatus());
                m.put("currentStep", v.getCurrentStep());
                m.put("submittedAt", v.getSubmittedAt());
                m.put("completedAt", v.getCompletedAt());
                m.put("templateName", v.getReport() != null ? v.getReport().getTemplateName() : null);
                m.put("format", v.getReport() != null ? v.getReport().getFormat() : null);
                m.put("workflowName", v.getWorkflow() != null ? v.getWorkflow().getName() : null);
                m.put("totalSteps", v.getWorkflow() != null ? v.getWorkflow().getSteps().size() : 0);
                m.put("submittedByName", v.getSubmittedBy() != null ? v.getSubmittedBy().getName() : null);
                m.put("submittedByEmail", v.getSubmittedBy() != null ? v.getSubmittedBy().getEmail() : null);
                List<ValidationAction> actions = validationActionRepository.findByValidationOrderByActionDateAsc(v);
                m.put("actions", actions.stream().map(a -> Map.of(
                        "stepNumber", a.getStepNumber(),
                        "action", a.getAction(),
                        "validatorName", a.getValidatorName() != null ? a.getValidatorName() : "",
                        "comment", a.getComment() != null ? a.getComment() : "",
                        "actionDate", a.getActionDate() != null ? a.getActionDate().toString() : ""
                )).toList());
                return m;
            }).toList();

            return ResponseEntity.ok(Map.of("validations", result, "total", result.size()));
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    // ── GET /validations/my-completed ─────────────────────────────────────────
    @Operation(summary = "Validations traitées par l'utilisateur courant",
               description = "Retourne les validations sur lesquelles le validateur a agi")
    @GetMapping("/my-completed")
    public ResponseEntity<Map<String, Object>> getMyCompletedValidations(HttpServletRequest request) {
        try {
            User user = getCurrentUser(request);
            List<ValidationAction> myActions = validationActionRepository.findByValidatorId(user.getId());

            // Dédupliquer par validation
            List<Validation> seen = new java.util.ArrayList<>();
            for (ValidationAction a : myActions) {
                if (a.getValidation() != null && seen.stream().noneMatch(v -> v.getId().equals(a.getValidation().getId()))) {
                    seen.add(a.getValidation());
                }
            }

            List<Map<String, Object>> result = seen.stream().map(v -> {
                Map<String, Object> m = new HashMap<>();
                m.put("id", v.getId());
                m.put("status", v.getStatus());
                m.put("currentStep", v.getCurrentStep());
                m.put("submittedAt", v.getSubmittedAt());
                m.put("completedAt", v.getCompletedAt());
                m.put("templateName", v.getReport() != null ? v.getReport().getTemplateName() : null);
                m.put("workflowName", v.getWorkflow() != null ? v.getWorkflow().getName() : null);
                m.put("totalSteps", v.getWorkflow() != null ? v.getWorkflow().getSteps().size() : 0);
                m.put("submittedByName", v.getSubmittedBy() != null ? v.getSubmittedBy().getName() : null);
                // Actions de cet utilisateur uniquement
                List<ValidationAction> myActionsOnV = myActions.stream()
                        .filter(a -> a.getValidation() != null && a.getValidation().getId().equals(v.getId()))
                        .toList();
                m.put("myActions", myActionsOnV.stream().map(a -> Map.of(
                        "stepNumber", a.getStepNumber(),
                        "action", a.getAction(),
                        "comment", a.getComment() != null ? a.getComment() : "",
                        "actionDate", a.getActionDate() != null ? a.getActionDate().toString() : "",
                        "hasSignature", a.getSignatureImage() != null
                )).toList());
                return m;
            }).toList();

            return ResponseEntity.ok(Map.of("validations", result, "total", result.size()));
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    // ── GET /validations/stats ────────────────────────────────────────────────
    @Operation(summary = "Statistiques du circuit de validation")
    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getValidationStats() {
        try {
            List<Validation> all = validationRepository.findAll();
            long total     = all.size();
            long approved  = all.stream().filter(v -> "approved".equals(v.getStatus())).count();
            long rejected  = all.stream().filter(v -> "rejected".equals(v.getStatus())).count();
            long pending   = all.stream().filter(v -> "pending".equals(v.getStatus()) || "in_progress".equals(v.getStatus())).count();
            long modReq    = all.stream().filter(v -> "modification_requested".equals(v.getStatus())).count();

            // Temps moyen de traitement (submittedAt → completedAt) en heures ; ignorer les paires invalides (completedAt < submittedAt)
            double avgHours = all.stream()
                    .filter(v -> v.getSubmittedAt() != null && v.getCompletedAt() != null
                            && !v.getCompletedAt().isBefore(v.getSubmittedAt()))
                    .mapToLong(v -> java.time.Duration.between(v.getSubmittedAt(), v.getCompletedAt()).toMinutes())
                    .average().orElse(0) / 60.0;
            avgHours = Math.max(0, avgHours);

            // Taux d'approbation
            double approvalRate = total > 0 ? (approved * 100.0 / total) : 0;
            double rejectionRate = total > 0 ? (rejected * 100.0 / total) : 0;

            // Actions récentes (15 dernières)
            List<ValidationAction> recentActions = validationActionRepository.findAll().stream()
                    .filter(a -> a.getActionDate() != null)
                    .sorted((a, b) -> b.getActionDate().compareTo(a.getActionDate()))
                    .limit(15)
                    .toList();

            List<Map<String, Object>> recentList = recentActions.stream().map(a -> {
                Map<String, Object> m = new HashMap<>();
                m.put("validatorName", a.getValidatorName() != null ? a.getValidatorName() : "");
                m.put("action", a.getAction());
                m.put("actionDate", a.getActionDate().toString());
                m.put("templateName", a.getValidation() != null && a.getValidation().getReport() != null
                        ? a.getValidation().getReport().getTemplateName() : "");
                return m;
            }).toList();

            // Statistiques par workflow
            Map<String, Long> byWorkflow = all.stream()
                    .filter(v -> v.getWorkflow() != null)
                    .collect(java.util.stream.Collectors.groupingBy(
                            v -> v.getWorkflow().getName(), java.util.stream.Collectors.counting()));

            Map<String, Object> response = new HashMap<>();
            response.put("total", total);
            response.put("approved", approved);
            response.put("rejected", rejected);
            response.put("pending", pending);
            response.put("modificationRequested", modReq);
            response.put("approvalRate", Math.round(approvalRate * 10) / 10.0);
            response.put("rejectionRate", Math.round(rejectionRate * 10) / 10.0);
            response.put("avgProcessingHours", Math.round(avgHours * 10) / 10.0);
            response.put("recentActions", recentList);
            response.put("byWorkflow", byWorkflow);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    private User getCurrentUser(HttpServletRequest request) {
        String token = extractToken(request);
        String email = jwtService.extractUsername(token);
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Utilisateur non trouvé"));
    }

    private String extractToken(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            return authHeader.substring(7);
        }
        throw new RuntimeException("Token d'authentification manquant");
    }
}
