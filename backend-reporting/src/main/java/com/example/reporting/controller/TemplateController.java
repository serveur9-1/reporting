package com.example.reporting.controller;

import com.example.reporting.entity.Template;
import com.example.reporting.entity.User;
import com.example.reporting.repository.TemplateRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.service.TemplateService;
import com.example.reporting.service.TemplateCompletionService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/config/templates")
@RequiredArgsConstructor
public class TemplateController {

    private final TemplateRepository repository;
    private final TemplateService templateService;
    private final TemplateCompletionService templateCompletionService;
    private final UserRepository userRepository;

    @Value("${app.templates.upload-dir:./uploads/templates}")
    private String uploadDir;

    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getPrincipal() == null || !(auth.getPrincipal() instanceof org.springframework.security.core.userdetails.UserDetails)) {
            return null;
        }
        String email = ((org.springframework.security.core.userdetails.UserDetails) auth.getPrincipal()).getUsername();
        return userRepository.findByEmail(email).orElse(null);
    }

    @GetMapping
    @PreAuthorize("hasAuthority('config:templates:read')")
    public ResponseEntity<Map<String, Object>> getAllTemplates() {
        List<Template> templates = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("templates", templates);
        response.put("total", templates.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:templates:write')")
    public ResponseEntity<Map<String, Object>> createOrUpdateTemplate(@RequestBody Template template) {
        User currentUser = getCurrentUser();
        // Upsert by name when no id is provided (e.g. metadata-only edit from frontend)
        if (template.getId() == null && template.getName() != null) {
            Optional<Template> existing = repository.findByName(template.getName());
            if (existing.isPresent()) {
                Template t = existing.get();
                if (template.getOrientation() != null) t.setOrientation(template.getOrientation());
                if (template.getFileData() != null) t.setFileData(template.getFileData());
                if (template.getPlaceholders() != null) t.setPlaceholders(template.getPlaceholders());
                if (template.getTables() != null) t.setTables(template.getTables());
                t.setUpdatedBy(currentUser);
                Template saved = repository.save(t);
                Map<String, Object> response = new HashMap<>();
                response.put("success", true);
                response.put("template", saved);
                return ResponseEntity.ok(response);
            }
        }
        if (template.getId() == null) {
            template.setCreatedBy(currentUser);
        }
        template.setUpdatedBy(currentUser);
        Template saved = repository.save(template);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("template", saved);
        return ResponseEntity.status(201).body(response);
    }

    @DeleteMapping("/{name}")
    @PreAuthorize("hasAuthority('config:templates:write')")
    public ResponseEntity<Map<String, Object>> deleteTemplate(@PathVariable String name) {
        repository.findByName(name).ifPresent(repository::delete);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Modèle supprimé");
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{name}/download")
    @PreAuthorize("hasAuthority('config:templates:read')")
    public ResponseEntity<byte[]> downloadTemplate(@PathVariable String name) {
        return repository.findByName(name)
                .map(template -> {
                    try {
                        if (template.getFilePath() == null) {
                            return ResponseEntity.notFound().<byte[]>build();
                        }
                        Path path = Paths.get(template.getFilePath());
                        if (!Files.exists(path)) {
                            return ResponseEntity.notFound().<byte[]>build();
                        }
                        byte[] data = Files.readAllBytes(path);
                        String mime = template.getFileMimeType() != null
                                ? template.getFileMimeType()
                                : "application/octet-stream";
                        String fileName = template.getFileName() != null
                                ? template.getFileName()
                                : template.getName();
                        return ResponseEntity.ok()
                                .header(HttpHeaders.CONTENT_TYPE, mime)
                                .header(HttpHeaders.CONTENT_DISPOSITION,
                                        "attachment; filename=\"" + fileName + "\"")
                                .body(data);
                    } catch (IOException e) {
                        return ResponseEntity.status(500).<byte[]>build();
                    }
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Upload un fichier DOCX ou HTML :
     * - sauvegarde le binaire original sur le serveur (pour téléchargement)
     * - stocke le HTML de prévisualisation généré côté client (htmlContent)
     * - détecte les placeholders si aucun n'est fourni
     */
    @PostMapping("/upload")
    @PreAuthorize("hasAuthority('config:templates:write')")
    public ResponseEntity<Map<String, Object>> uploadTemplate(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "name", required = false) String name,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "orientation", required = false, defaultValue = "portrait") String orientation,
            @RequestParam(value = "htmlContent", required = false) String htmlContent,
            @RequestParam(value = "placeholders", required = false) String placeholdersJson) {
        try {
            String fileName = file.getOriginalFilename();
            String templateName = (name != null && !name.isBlank()) ? name : fileName;

            // Sauvegarder le binaire original sur le disque
            Path dir = Paths.get(uploadDir);
            Files.createDirectories(dir);
            String uniqueFile = UUID.randomUUID() + "_" + fileName;
            Path savedPath = dir.resolve(uniqueFile);
            Files.write(savedPath, file.getBytes());

            // Créer ou mettre à jour le template
            Template template = repository.findByName(templateName).orElse(new Template());

            // Supprimer l'ancien fichier sur disque si on remplace
            if (template.getFilePath() != null) {
                try { Files.deleteIfExists(Paths.get(template.getFilePath())); } catch (Exception ignored) {}
            }

            if (template.getName() == null) {
                template.setName(templateName);
            }
            template.setFileName(fileName);
            template.setFilePath(savedPath.toAbsolutePath().toString());
            template.setFileMimeType(file.getContentType());
            template.setOrientation(orientation);

            // HTML de prévisualisation généré par mammoth côté client
            if (htmlContent != null && !htmlContent.isBlank()) {
                template.setFileData(htmlContent);
            }

            // Placeholders transmis depuis le frontend (JSON array)
            if (placeholdersJson != null && !placeholdersJson.isBlank()) {
                try {
                    ObjectMapper mapper = new ObjectMapper();
                    List<String> parsed = mapper.readValue(
                            placeholdersJson, new TypeReference<List<String>>() {});
                    template.setPlaceholders(parsed);
                } catch (Exception ignored) {}
            }
            // Si aucun placeholder transmis, extraire depuis le HTML
            if ((template.getPlaceholders() == null || template.getPlaceholders().isEmpty())
                    && htmlContent != null) {
                template.setPlaceholders(templateService.extractPlaceholdersFromContent(htmlContent));
            }

            User currentUser = getCurrentUser();
            if (template.getCreatedBy() == null) {
                template.setCreatedBy(currentUser);
            }
            template.setUpdatedBy(currentUser);

            Template saved = repository.save(template);

            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("template", saved);
            response.put("placeholders", saved.getPlaceholders());
            return ResponseEntity.status(201).body(response);
        } catch (Exception e) {
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("error", e.getMessage());
            return ResponseEntity.status(500).body(response);
        }
    }

    /**
     * Récupère les placeholders détectés d'un template
     */
    @GetMapping("/{name}/placeholders")
    @PreAuthorize("hasAuthority('config:templates:read')")
    public ResponseEntity<Map<String, Object>> getTemplatePlaceholders(@PathVariable String name) {
        try {
            List<String> placeholders = templateService.extractPlaceholders(name);
            
            Map<String, Object> response = new HashMap<>();
            response.put("templateName", name);
            response.put("placeholders", placeholders);
            response.put("count", placeholders.size());
            
            // Séparer les placeholders simples et les placeholders de colonnes
            List<String> simplePlaceholders = new java.util.ArrayList<>();
            List<String> columnPlaceholders = new java.util.ArrayList<>();
            
            for (String placeholder : placeholders) {
                if (placeholder.startsWith("col:")) {
                    columnPlaceholders.add(placeholder);
                } else {
                    simplePlaceholders.add(placeholder);
                }
            }
            
            response.put("simplePlaceholders", simplePlaceholders);
            response.put("columnPlaceholders", columnPlaceholders);
            
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.status(500).body(response);
        }
    }

    /**
     * Récupère le statut de configuration d'un template (pourcentage, placeholders configurés/non configurés)
     */
    @GetMapping("/{name}/completion")
    @PreAuthorize("hasAuthority('config:templates:read')")
    public ResponseEntity<Map<String, Object>> getTemplateCompletion(@PathVariable String name) {
        try {
            TemplateCompletionService.CompletionResult result = templateCompletionService.calculateCompletion(name);
            
            Map<String, Object> response = new HashMap<>();
            response.put("templateName", name);
            response.put("totalPlaceholders", result.getTotalPlaceholders());
            response.put("filledPlaceholders", result.getFilledPlaceholders());
            response.put("completionRate", Math.round(result.getCompletionRate()));
            response.put("completionPercentage", String.format("%.0f%%", result.getCompletionRate()));
            response.put("isComplete", result.isComplete());
            response.put("unfilledPlaceholders", result.getUnfilledPlaceholders());
            response.put("unfilledCount", result.getUnfilledPlaceholders().size());
            response.put("simplePlaceholdersCount", result.getSimplePlaceholdersCount());
            response.put("filledSimplePlaceholders", result.getFilledSimplePlaceholders());
            response.put("tablePlaceholdersCount", result.getTablePlaceholdersCount());
            response.put("filledTablePlaceholders", result.getFilledTablePlaceholders());
            
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.status(500).body(response);
        }
    }
}
