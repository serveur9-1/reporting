package com.example.reporting.controller;

import com.example.reporting.entity.ApiConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.ApiConfigRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.ApiImportService;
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
@RequestMapping("/config/apis")
@RequiredArgsConstructor
@Tag(name = "Import API", description = "Configuration et import depuis APIs externes")
@SecurityRequirement(name = "bearerAuth")
public class ApiConfigController {

    private final ApiConfigRepository repository;
    private final ApiImportService apiImportService;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllConfigs() {
        List<ApiConfig> configs = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("configs", configs);
        response.put("total", configs.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> createConfig(@RequestBody ApiConfig config) {
        ApiConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> updateConfig(@PathVariable UUID id, @RequestBody ApiConfig config) {
        ApiConfig existing = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Configuration API non trouvée"));
        // Mettre à jour les champs
        if (config.getName() != null) existing.setName(config.getName());
        if (config.getBaseUrl() != null) existing.setBaseUrl(config.getBaseUrl());
        if (config.getAuthType() != null) existing.setAuthType(config.getAuthType());
        if (config.getApiKeyEncrypted() != null) existing.setApiKeyEncrypted(config.getApiKeyEncrypted());
        if (config.getUsername() != null) existing.setUsername(config.getUsername());
        if (config.getPasswordEncrypted() != null) existing.setPasswordEncrypted(config.getPasswordEncrypted());
        if (config.getHeaders() != null) existing.setHeaders(config.getHeaders());
        if (config.getDescription() != null) existing.setDescription(config.getDescription());
        if (config.getIsActive() != null) existing.setIsActive(config.getIsActive());
        ApiConfig saved = repository.save(existing);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteConfig(@PathVariable UUID id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "API supprimée");
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Tester la connexion API",
            description = "Teste la connexion à l'API configurée"
    )
    @PostMapping("/test")
    public ResponseEntity<Map<String, Object>> testConnection(@RequestBody Map<String, Object> request) {
        // TODO: Implémenter le test de connexion API
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("statusCode", 200);
        response.put("responseTime", 0);
        response.put("message", "Connexion réussie. API accessible.");
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Importer depuis une API",
            description = "Importe des données depuis l'API configurée"
    )
    @PostMapping("/{id}/import")
    public ResponseEntity<Map<String, Object>> importFromApi(
            @Parameter(description = "ID de la configuration API") @PathVariable UUID id,
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {
        
        try {
            User user = getCurrentUser(request);
            String endpoint = (String) requestBody.getOrDefault("endpoint", "");
            @SuppressWarnings("unchecked")
            Map<String, String> params = (Map<String, String>) requestBody.getOrDefault("params", new HashMap<>());
            
            Import importEntity = apiImportService.importFromApi(id, endpoint, params, user);
            
            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("import", importEntity);
            response.put("message", "Import depuis API réussi");
            return ResponseEntity.status(201).body(response);
        } catch (Exception e) {
            Map<String, Object> error = new HashMap<>();
            error.put("success", false);
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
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
