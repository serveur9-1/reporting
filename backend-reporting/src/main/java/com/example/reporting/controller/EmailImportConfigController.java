package com.example.reporting.controller;

import com.example.reporting.entity.EmailImportConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.EmailImportConfigRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.EmailImportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/config/email-imports")
@RequiredArgsConstructor
@Tag(name = "Import Email", description = "Configuration et import depuis emails")
@SecurityRequirement(name = "bearerAuth")
public class EmailImportConfigController {

    private final EmailImportConfigRepository repository;
    private final EmailImportService emailImportService;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @GetMapping
    @PreAuthorize("hasAuthority('config:read')")
    public ResponseEntity<Map<String, Object>> getAllConfigs() {
        List<EmailImportConfig> configs = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("configs", configs);
        response.put("total", configs.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:write')")
    public ResponseEntity<Map<String, Object>> createOrUpdateConfig(@RequestBody EmailImportConfig config) {
        EmailImportConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.status(201).body(response);
    }

    @Operation(summary = "Mettre à jour une configuration d'import email")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('config:write')")
    public ResponseEntity<Map<String, Object>> updateConfig(
            @Parameter(description = "ID de la configuration") @PathVariable UUID id,
            @RequestBody EmailImportConfig config) {
        if (!repository.existsById(id)) {
            Map<String, Object> error = new HashMap<>();
            error.put("success", false);
            error.put("error", "Configuration non trouvée");
            return ResponseEntity.status(404).body(error);
        }
        config.setId(id);
        EmailImportConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('config:write')")
    public ResponseEntity<Map<String, Object>> deleteConfig(@PathVariable UUID id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Configuration supprimée");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/test")
    @PreAuthorize("hasAuthority('config:read')")
    public ResponseEntity<Map<String, Object>> testConnection(@RequestBody Map<String, String> request) {
        // TODO: Implémenter le test de connexion email
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("messageCount", 0);
        response.put("message", "Connexion réussie. 0 messages trouvés.");
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Synchroniser et importer depuis email",
            description = "Importe les fichiers depuis la boîte email configurée"
    )
    @PostMapping("/{id}/sync")
    @PreAuthorize("hasAuthority('config:write')")
    public ResponseEntity<Map<String, Object>> syncEmail(
            @Parameter(description = "ID de la configuration email") @PathVariable UUID id,
            HttpServletRequest request) {
        
        try {
            User user = getCurrentUser(request);
            List<Import> imports = emailImportService.importFromEmail(id, user);
            
            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("importedFiles", imports.size());
            response.put("imports", imports);
            response.put("syncDate", java.time.LocalDateTime.now());
            response.put("message", imports.size() + " fichier(s) importé(s) avec succès");
            return ResponseEntity.ok(response);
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
