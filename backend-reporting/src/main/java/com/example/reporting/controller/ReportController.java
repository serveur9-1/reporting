package com.example.reporting.controller;

import com.example.reporting.entity.Report;
import com.example.reporting.entity.Template;
import com.example.reporting.entity.User;
import com.example.reporting.entity.Validation;
import com.example.reporting.entity.ValidationAction;
import com.example.reporting.repository.ReportRepository;
import com.example.reporting.repository.TemplateRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.repository.ValidationActionRepository;
import com.example.reporting.repository.ValidationRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.BatchExportService;
import com.example.reporting.service.CalculationService;
import com.example.reporting.service.ReportGenerationService;
import com.example.reporting.service.TemplateCompletionService;
import com.example.reporting.service.TemplateService;
import com.example.reporting.service.WorkflowService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/reports")
@RequiredArgsConstructor
@Tag(name = "Rapports", description = "Gestion des rapports générés")
@SecurityRequirement(name = "bearerAuth")
public class ReportController {

    private final ReportRepository repository;
    private final ValidationRepository validationRepository;
    private final ValidationActionRepository validationActionRepository;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final ReportGenerationService reportGenerationService;
    private final BatchExportService batchExportService;
    private final WorkflowService workflowService;
    private final TemplateRepository templateRepository;
    private final TemplateCompletionService templateCompletionService;
    private final TemplateService templateService;
    private final CalculationService calculationService;

    // ─── helpers ──────────────────────────────────────────────────────────────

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
        return "";
    }

    /** True when the current JWT principal holds any admin-level authority. */
    private boolean isCurrentUserAdmin() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return false;
        return auth.getAuthorities().stream().anyMatch(a -> {
            String authority = a.getAuthority();
            return authority.equals("ROLE_ADMIN")
                    || authority.startsWith("security:")
                    || authority.equals("config:templates:write")
                    || authority.equals("config:calculations:write");
        });
    }

    // ─── GET /reports ─────────────────────────────────────────────────────────

    @Operation(summary = "Liste des rapports",
               description = "Admin : tous les rapports. Utilisateur : ses propres rapports.")
    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllReports(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "false") boolean archived,
            HttpServletRequest request) {

        Pageable pageable = PageRequest.of(page, limit);
        boolean admin = isCurrentUserAdmin();
        Page<Report> reportPage;

        if (admin) {
            if (search != null && !search.isBlank()) {
                reportPage = repository.searchAll(archived, search.trim(), pageable);
            } else {
                reportPage = repository.findByArchivedOrderByGeneratedAtDesc(archived, pageable);
            }
        } else {
            User user = getCurrentUser(request);
            if (search != null && !search.isBlank()) {
                reportPage = repository.searchByUser(user, archived, search.trim(), pageable);
            } else {
                reportPage = repository.findByGeneratedByAndArchivedOrderByGeneratedAtDesc(user, archived, pageable);
            }
        }

        Map<String, Object> response = new HashMap<>();
        response.put("reports", reportPage.getContent());
        response.put("total", reportPage.getTotalElements());
        response.put("page", page);
        response.put("limit", limit);
        response.put("totalPages", reportPage.getTotalPages());
        response.put("isAdmin", admin);
        return ResponseEntity.ok(response);
    }

    // ─── POST /reports/generate ───────────────────────────────────────────────

    @Operation(summary = "Générer un nouveau rapport")
    @PostMapping("/generate")
    public ResponseEntity<Map<String, Object>> generateReport(
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {

        try {
            User user = getCurrentUser(request);
            String templateName = (String) requestBody.get("templateName");
            String format = (String) requestBody.getOrDefault("format", "docx");
            @SuppressWarnings("unchecked")
            Map<String, Object> data = new HashMap<>(
                requestBody.containsKey("data")
                    ? (Map<String, Object>) requestBody.get("data")
                    : new HashMap<>()
            );

            @SuppressWarnings("unchecked")
            Map<String, Object> dateRange = (Map<String, Object>) requestBody.get("dateRange");
            if (dateRange != null) {
                data.put("dateDebut", dateRange.getOrDefault("startDate", ""));
                data.put("dateFin",   dateRange.getOrDefault("endDate",   ""));
                data.put("startDate", dateRange.getOrDefault("startDate", ""));
                data.put("endDate",   dateRange.getOrDefault("endDate",   ""));
            }

            if (templateName == null || templateName.isEmpty()) {
                return ResponseEntity.badRequest().body(
                    Map.of("success", false, "error", "templateName est requis"));
            }

            Report report = reportGenerationService.generateReport(templateName, data, format, user);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("report", report);
            response.put("message", "Rapport généré avec succès");
            return ResponseEntity.status(201).body(response);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()
            ));
        }
    }

    // ─── GET /reports/{id}/preview ────────────────────────────────────────────

    @Operation(summary = "Prévisualisation HTML d'un rapport")
    @GetMapping("/{id}/preview")
    public ResponseEntity<Map<String, Object>> previewReport(
            @PathVariable UUID id,
            HttpServletRequest request) {

        Report report = repository.findById(id).orElse(null);
        if (report == null) return ResponseEntity.status(404).<Map<String, Object>>body(null);
        try {
            if (!isCurrentUserAdmin()) {
                User user = getCurrentUser(request);
                if (!report.getGeneratedBy().getId().equals(user.getId())) {
                    return ResponseEntity.status(403).<Map<String, Object>>body(null);
                }
            }
            Map<String, Object> data = report.getGeneratedData() != null
                    ? report.getGeneratedData() : new HashMap<>();
            String html = templateService.fillTemplate(report.getTemplateName(), data);

            // ── Server-side cleanup of template-editor markup ──────────────────
            // 1. Strip placeholder-preview spans (keep only their text content)
            //    Inline style attributes override CSS !important, so we must remove
            //    the span tags server-side. Values are always plain text.
            html = html.replaceAll(
                "<span[^>]*\\bclass=[\"']placeholder-preview[\"'][^>]*>([^<]*)</span>",
                "$1");

            // 2. Strip table-placeholder-preview wrapper divs but keep inner content.
            //    Pattern: the wrapper div, its decorative first-child (purple header),
            //    the real content div, and the last-child hint.
            html = html.replaceAll(
                "(?s)<div[^>]*class=[\"'][^\"']*table-placeholder-preview[^\"']*[\"'][^>]*>"
                + "\\s*<div[^>]*>.*?</div>"   // first child (purple header)
                + "\\s*(<div[^>]*>.*?</div>)" // actual content ← capture
                + "\\s*<div[^>]*>.*?</div>"   // last child (hint note)
                + "\\s*</div>",
                "$1");

            // 3. Strip any residual inline style on content divs from table wrappers
            html = html.replaceAll(
                "<div style=\"background: white;[^\"]*\">", "<div>");

            // ───────────────────────────────────────────────────────────────────

            String wrappedHtml = "<!DOCTYPE html><html><head>"
                    + "<meta charset='UTF-8'>"
                    + "<style>"
                    + "body{font-family:Arial,sans-serif;padding:24px;font-size:13px;line-height:1.6;color:#1a1a1a}"
                    + "table{border-collapse:collapse;width:100%;margin:12px 0}"
                    + "td,th{border:1px solid #ccc;padding:6px 10px;text-align:left}"
                    + "th{background:#f5f5f5;font-weight:600}"
                    + "h1,h2,h3{color:#1a1a2e;margin-top:20px}"
                    + "p{margin:4px 0}"
                    + "</style>"
                    + "</head><body>" + html + "</body></html>";
            Map<String, Object> response = new HashMap<>();
            response.put("html", wrappedHtml);
            response.put("templateName", report.getTemplateName());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> err = new HashMap<>();
            err.put("success", false);
            err.put("error", e.getMessage() != null ? e.getMessage() : "Erreur interne");
            return ResponseEntity.status(500).body(err);
        }
    }

    // ─── GET /reports/{id}/download ───────────────────────────────────────────

    @Operation(summary = "Télécharger un rapport (PDF ou DOCX)")
    @GetMapping("/{id}/download")
    public ResponseEntity<Map<String, Object>> downloadReport(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "pdf") String format) {

        Report report = repository.findById(id).orElse(null);
        if (report == null) return ResponseEntity.status(404).<Map<String, Object>>body(null);
        try {
            String storedFormat    = report.getFormat() != null ? report.getFormat() : "docx";
            String requestedFormat = format.toLowerCase();
            String fileData;
            String mimeType;
            if ("pdf".equals(requestedFormat) && "docx".equals(storedFormat)) {
                fileData = reportGenerationService.convertDocxToPdf(report.getFileData());
                mimeType = "application/pdf";
            } else if ("docx".equals(requestedFormat) && "pdf".equals(storedFormat)) {
                fileData = report.getFileData();
                mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            } else {
                fileData = report.getFileData();
                mimeType = "pdf".equals(storedFormat)
                        ? "application/pdf"
                        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            }
            Map<String, Object> response = new HashMap<>();
            response.put("fileData", fileData);
            response.put("fileName", "Rapport_" + report.getId() + "." + requestedFormat);
            response.put("mimeType", mimeType);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> err = new HashMap<>();
            err.put("success", false);
            err.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
            return ResponseEntity.status(500).body(err);
        }
    }

    // ─── DELETE /reports/{id} ─────────────────────────────────────────────────

    @Operation(summary = "Supprimer un rapport")
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteReport(
            @PathVariable UUID id,
            HttpServletRequest request) {

        Report report = repository.findById(id).orElse(null);
        if (report == null) return ResponseEntity.status(404).<Map<String, Object>>body(null);
        if (!isCurrentUserAdmin()) {
            User user = getCurrentUser(request);
            if (!report.getGeneratedBy().getId().equals(user.getId())) {
                return ResponseEntity.status(403).<Map<String, Object>>body(null);
            }
        }
        repository.delete(report);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Rapport supprimé");
        return ResponseEntity.ok(response);
    }

    // ─── POST /reports/{id}/archive ───────────────────────────────────────────

    @Operation(summary = "Archiver ou désarchiver un rapport")
    @PostMapping("/{id}/archive")
    public ResponseEntity<Map<String, Object>> archiveReport(
            @PathVariable UUID id,
            HttpServletRequest request) {

        Report report = repository.findById(id).orElse(null);
        if (report == null) return ResponseEntity.status(404).<Map<String, Object>>body(null);
        if (!isCurrentUserAdmin()) {
            User user = getCurrentUser(request);
            if (!report.getGeneratedBy().getId().equals(user.getId())) {
                return ResponseEntity.status(403).<Map<String, Object>>body(null);
            }
        }
        boolean nowArchived = !report.isArchived();
        report.setArchived(nowArchived);
        report.setArchivedAt(nowArchived ? LocalDateTime.now() : null);
        Report saved = repository.save(report);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("archived", saved.isArchived());
        response.put("message", saved.isArchived() ? "Rapport archivé" : "Rapport restauré");
        return ResponseEntity.ok(response);
    }

    // ─── POST /reports/{id}/regenerate ────────────────────────────────────────

    @Operation(summary = "Régénérer un rapport avec de nouveaux paramètres")
    @PostMapping("/{id}/regenerate")
    public ResponseEntity<Map<String, Object>> regenerateExistingReport(
            @PathVariable UUID id,
            @RequestBody(required = false) Map<String, Object> requestBody,
            HttpServletRequest request) {

        try {
            Report report = repository.findById(id)
                    .orElseThrow(() -> new IllegalArgumentException("Rapport non trouvé: " + id));

            if (!isCurrentUserAdmin()) {
                User user = getCurrentUser(request);
                if (!report.getGeneratedBy().getId().equals(user.getId())) {
                    return ResponseEntity.status(403).body(Map.of("error", "Accès refusé"));
                }
            }

            // Start from existing data, then overlay new date range if provided
            Map<String, Object> updatedData = new HashMap<>();
            if (report.getGeneratedData() != null) updatedData.putAll(report.getGeneratedData());

            if (requestBody != null) {
                @SuppressWarnings("unchecked")
                Map<String, Object> dateRange = (Map<String, Object>) requestBody.get("dateRange");
                if (dateRange != null) {
                    updatedData.put("startDate", dateRange.getOrDefault("startDate", ""));
                    updatedData.put("endDate",   dateRange.getOrDefault("endDate",   ""));
                    updatedData.put("dateDebut", dateRange.getOrDefault("startDate", ""));
                    updatedData.put("dateFin",   dateRange.getOrDefault("endDate",   ""));
                }
            }

            // Re-run calculations with new dates
            Map<String, Object> calcResults =
                    calculationService.executeTemplateCalculations(report.getTemplateName(), updatedData);
            updatedData.putAll(calcResults);

            Report regenerated = reportGenerationService.regenerateReport(id, updatedData);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("report", regenerated);
            response.put("message", "Rapport régénéré avec succès");
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()
            ));
        }
    }

    // ─── GET /reports/batch/download ──────────────────────────────────────────

    @Operation(summary = "Télécharger plusieurs rapports en ZIP")
    @GetMapping("/batch/download")
    public ResponseEntity<Map<String, Object>> downloadBatchReports(
            @RequestParam(defaultValue = "pdf") String format,
            @RequestParam(required = false) List<UUID> reportIds) {

        try {
            String zipData = batchExportService.exportReportsAsZip(reportIds, format);
            Map<String, Object> response = new HashMap<>();
            response.put("fileData", zipData);
            response.put("fileName", batchExportService.generateBatchFileName());
            response.put("mimeType", "application/zip");
            response.put("reportCount", reportIds != null ? reportIds.size() : repository.count());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.internalServerError()
                    .body(Map.of("success", false, "error", e.getMessage()));
        }
    }

    // ─── GET /reports/my-submissions ──────────────────────────────────────────

    @GetMapping("/my-submissions")
    public ResponseEntity<Map<String, Object>> getMySubmissions(HttpServletRequest request) {
        String email = jwtService.extractUsername(extractToken(request));
        return userRepository.findByEmail(email)
                .map(user -> {
                    List<Validation> validations = validationRepository.findBySubmittedBy(user);
                    List<Map<String, Object>> reports = validations.stream()
                            .map(v -> {
                                Map<String, Object> m = new HashMap<>();
                                m.put("id", v.getReport().getId());
                                m.put("validationId", v.getId());
                                m.put("templateName", v.getReport().getTemplateName());
                                m.put("format", v.getReport().getFormat());
                                m.put("validationStatus", v.getStatus());
                                m.put("submittedAt", v.getSubmittedAt());
                                m.put("completedAt", v.getCompletedAt());
                                m.put("currentStep", v.getCurrentStep());
                                m.put("totalSteps", v.getWorkflow() != null
                                        ? v.getWorkflow().getSteps().size() : 0);
                                m.put("workflowName", v.getWorkflow() != null
                                        ? v.getWorkflow().getName() : null);
                                // Historique des actions pour la timeline
                                List<ValidationAction> actions =
                                        validationActionRepository.findByValidationOrderByActionDateAsc(v);
                                List<Map<String, Object>> actionList = actions.stream()
                                        .map(a -> {
                                            Map<String, Object> am = new HashMap<>();
                                            am.put("stepNumber", a.getStepNumber());
                                            am.put("action", a.getAction());
                                            am.put("validatorName", a.getValidatorName() != null ? a.getValidatorName() : "");
                                            am.put("comment", a.getComment() != null ? a.getComment() : "");
                                            am.put("modificationNotes", a.getModificationNotes() != null ? a.getModificationNotes() : "");
                                            am.put("hasSignature", a.getSignatureImage() != null);
                                            am.put("actionDate", a.getActionDate());
                                            return am;
                                        })
                                        .collect(Collectors.toList());
                                m.put("actions", actionList);
                                return m;
                            })
                            .collect(Collectors.toList());
                    return ResponseEntity.ok(Map.<String, Object>of("reports", reports, "total", reports.size()));
                })
                .orElse(ResponseEntity.ok(Map.of("reports", List.of(), "total", 0)));
    }

    // ─── GET /reports/{id}/validation-status ─────────────────────────────────

    @Operation(summary = "Statut de validation d'un rapport")
    @GetMapping("/{id}/validation-status")
    public ResponseEntity<Map<String, Object>> getValidationStatus(@PathVariable UUID id) {
        return repository.findById(id)
                .map(report -> {
                    List<Validation> validations = validationRepository.findByReportId(id);
                    Validation validation = validations.isEmpty() ? null : validations.get(0);

                    Map<String, Object> response = new HashMap<>();
                    response.put("report", Map.of(
                            "id", report.getId(),
                            "templateName", report.getTemplateName(),
                            "generatedAt", report.getGeneratedAt()
                    ));

                    if (validation != null) {
                        Map<String, Object> vm = new HashMap<>();
                        vm.put("id", validation.getId());
                        vm.put("workflowId", validation.getWorkflow() != null ? validation.getWorkflow().getId() : null);
                        vm.put("status", validation.getStatus());
                        vm.put("currentStep", validation.getCurrentStep());
                        vm.put("submittedAt", validation.getSubmittedAt());
                        vm.put("stepDetails", workflowService.getStepDetails(validation));
                        response.put("validation", vm);
                    }
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // ─── GET /reports/templates/status ───────────────────────────────────────

    @Operation(summary = "Statut de configuration des modèles")
    @GetMapping("/templates/status")
    public ResponseEntity<Map<String, Object>> getTemplatesStatus() {
        List<Template> templates = templateRepository.findAll();
        List<Map<String, Object>> statuses = templates.stream()
                .map(template -> {
                    Map<String, Object> s = new HashMap<>();
                    s.put("name", template.getName());
                    s.put("fileName", template.getFileName());
                    try {
                        TemplateCompletionService.CompletionResult r =
                                templateCompletionService.calculateCompletion(template.getName());
                        s.put("completionRate", Math.round(r.getCompletionRate()));
                        s.put("isComplete", r.isComplete());
                        s.put("totalPlaceholders", r.getTotalPlaceholders());
                        s.put("filledPlaceholders", r.getFilledPlaceholders());
                    } catch (Exception e) {
                        s.put("completionRate", 0);
                        s.put("isComplete", false);
                        s.put("totalPlaceholders", 0);
                        s.put("filledPlaceholders", 0);
                    }
                    return s;
                })
                .collect(Collectors.toList());
        return ResponseEntity.ok(Map.of("templates", statuses, "total", statuses.size()));
    }

    // ─── POST /reports/batch/generate ────────────────────────────────────────

    @Operation(summary = "Génération en masse de rapports")
    @PostMapping("/batch/generate")
    public ResponseEntity<Map<String, Object>> batchGenerateReports(
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {
        try {
            User user = getCurrentUser(request);
            @SuppressWarnings("unchecked")
            List<String> templateNames = (List<String>) requestBody.get("templateNames");
            String startDate = (String) requestBody.get("startDate");
            String endDate   = (String) requestBody.get("endDate");
            String format    = (String) requestBody.getOrDefault("format", "pdf");

            if (templateNames == null || templateNames.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "error", "templateNames est requis"));
            }

            List<Report> generatedReports = new java.util.ArrayList<>();
            List<Map<String, Object>> errors = new java.util.ArrayList<>();

            for (String templateName : templateNames) {
                try {
                    Map<String, Object> data = new HashMap<>();
                    if (startDate != null) { data.put("startDate", startDate); data.put("dateDebut", startDate); }
                    if (endDate   != null) { data.put("endDate",   endDate);   data.put("dateFin",   endDate);   }
                    generatedReports.add(reportGenerationService.generateReport(templateName, data, format, user));
                } catch (Exception e) {
                    errors.add(Map.of("templateName", templateName, "error", e.getMessage()));
                }
            }

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("generatedCount", generatedReports.size());
            response.put("totalRequested", templateNames.size());
            response.put("reports", generatedReports);
            if (!errors.isEmpty()) response.put("errors", errors);
            response.put("message", String.format("%d rapport(s) généré(s) sur %d demandé(s)",
                    generatedReports.size(), templateNames.size()));
            return ResponseEntity.status(201).body(response);
        } catch (Exception e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", e.getMessage()));
        }
    }
}
