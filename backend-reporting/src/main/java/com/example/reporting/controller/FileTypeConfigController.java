package com.example.reporting.controller;

import com.example.reporting.entity.FileTypeConfig;
import com.example.reporting.repository.FileTypeConfigRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/config/file-types")
@RequiredArgsConstructor
public class FileTypeConfigController {

    private final FileTypeConfigRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('config:file-types:read')")
    public ResponseEntity<Map<String, Object>> getAllConfigs() {
        List<FileTypeConfig> configs = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("configs", configs);
        response.put("total", configs.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:file-types:write')")
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> createOrUpdateConfig(@RequestBody Map<String, Object> request) {
        String name = (String) request.get("name");

        // Idempotent sur le nom : mise à jour si déjà existant
        FileTypeConfig config = repository.findByName(name).orElse(new FileTypeConfig());
        config.setName(name);

        // Code métier (identifiant SQL unique)
        String code = (String) request.get("code");
        if (code != null && !code.trim().isEmpty()) {
            config.setCode(code.trim().toUpperCase());
        }

        // Frontend envoie "formats", entité utilise "extensions"
        Object formats = request.get("formats");
        if (formats == null) formats = request.get("extensions");
        if (formats instanceof List) {
            config.setExtensions((List<String>) formats);
        }

        // Règles de validation
        Map<String, Object> validationRules = new HashMap<>();

        // Colonnes requises (liste plate – rétrocompatibilité)
        if (request.containsKey("requiredColumns"))
            validationRules.put("requiredColumns", request.get("requiredColumns"));

        // Définitions détaillées par colonne (type, format, pattern, description)
        if (request.containsKey("columnDefs"))
            validationRules.put("columnDefs", request.get("columnDefs"));

        // Clé d'unicité composite (stockée sous les deux clés pour rétrocompatibilité)
        if (request.containsKey("uniqueKey")) {
            List<String> uniqueKey = (List<String>) request.get("uniqueKey");
            validationRules.put("uniqueKey", uniqueKey);
            validationRules.put("uniqueKeys", uniqueKey); // utilisé par ImportValidationService
        }

        if (request.containsKey("rejectDuplicates"))
            validationRules.put("rejectDuplicates", request.get("rejectDuplicates"));
        if (request.containsKey("ignoreEmptyLines"))
            validationRules.put("ignoreEmptyLines", request.get("ignoreEmptyLines"));
        if (request.containsKey("dataRange"))
            validationRules.put("dataRange", request.get("dataRange"));

        if (!validationRules.isEmpty()) config.setValidationRules(validationRules);

        FileTypeConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.status(201).body(response);
    }

    @DeleteMapping("/{name}")
    @PreAuthorize("hasAuthority('config:file-types:write')")
    public ResponseEntity<Map<String, Object>> deleteConfig(@PathVariable String name) {
        Map<String, Object> response = new HashMap<>();
        return repository.findByName(name).map(config -> {
            if (config.isProtected()) {
                response.put("success", false);
                response.put("message", "Cette configuration est protégée et ne peut pas être supprimée.");
                return ResponseEntity.status(403).body(response);
            }
            repository.delete(config);
            response.put("success", true);
            response.put("message", "Configuration supprimée avec succès");
            return ResponseEntity.ok(response);
        }).orElseGet(() -> {
            response.put("success", false);
            response.put("message", "Configuration introuvable");
            return ResponseEntity.status(404).body(response);
        });
    }
}
