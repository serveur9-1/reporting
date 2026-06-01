package com.example.reporting.controller;

import com.example.reporting.entity.DatabaseConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.DatabaseConfigRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.DatabaseImportService;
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
@RequestMapping("/config/databases")
@RequiredArgsConstructor
@Tag(name = "Import Base de données", description = "Configuration et import depuis bases de données externes")
@SecurityRequirement(name = "bearerAuth")
public class DatabaseConfigController {

    private final DatabaseConfigRepository repository;
    private final DatabaseImportService databaseImportService;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @GetMapping
    @PreAuthorize("hasAuthority('config:databases:read')")
    public ResponseEntity<Map<String, Object>> getAllConfigs() {
        List<DatabaseConfig> configs = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("configs", configs);
        response.put("total", configs.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:databases:write')")
    public ResponseEntity<Map<String, Object>> createConfig(@RequestBody DatabaseConfig config) {
        DatabaseConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('config:databases:write')")
    public ResponseEntity<Map<String, Object>> updateConfig(@PathVariable UUID id, @RequestBody DatabaseConfig config) {
        config.setId(id);
        DatabaseConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('config:databases:write')")
    public ResponseEntity<Map<String, Object>> deleteConfig(@PathVariable UUID id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Connexion supprimée");
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Lister les schémas et tables (paramètres ad-hoc)",
            description = "Retourne la liste des schémas et tables disponibles à partir de paramètres de connexion fournis, sans config enregistrée"
    )
    @PostMapping("/tables")
    @PreAuthorize("hasAuthority('config:databases:read')")
    public ResponseEntity<Map<String, Object>> getTablesWithParams(@RequestBody Map<String, Object> requestBody) {
        try {
            List<Map<String, Object>> tables = databaseImportService.getTablesWithParams(requestBody);
            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("tables", tables);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> error = new HashMap<>();
            error.put("success", false);
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @Operation(
            summary = "Lister les schémas et tables (config enregistrée)",
            description = "Retourne la liste des schémas et tables disponibles pour une config enregistrée"
    )
    @GetMapping("/{id}/tables")
    @PreAuthorize("hasAuthority('config:databases:read')")
    public ResponseEntity<Map<String, Object>> getTablesForConfig(
            @Parameter(description = "ID de la configuration") @PathVariable UUID id) {
        try {
            List<Map<String, Object>> tables = databaseImportService.getTables(id);
            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("tables", tables);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> error = new HashMap<>();
            error.put("success", false);
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @Operation(
            summary = "Tester la connexion (paramètres ad-hoc)",
            description = "Teste la connexion à une base de données avec les paramètres fournis dans le body, sans config enregistrée"
    )
    @PostMapping("/test")
    @PreAuthorize("hasAuthority('config:databases:read')")
    public ResponseEntity<Map<String, Object>> testConnectionWithParams(@RequestBody Map<String, Object> requestBody) {
        Map<String, Object> result = databaseImportService.testConnectionWithParams(requestBody);
        Boolean success = (Boolean) result.get("success");
        if (Boolean.TRUE.equals(success)) {
            return ResponseEntity.ok(result);
        }
        return ResponseEntity.badRequest().body(result);
    }

    @Operation(
            summary = "Tester la connexion à la base de données",
            description = "Teste la connexion à la base de données configurée (config enregistrée)"
    )
    @PostMapping("/{id}/test")
    @PreAuthorize("hasAuthority('config:databases:read')")
    public ResponseEntity<Map<String, Object>> testConnection(
            @Parameter(description = "ID de la configuration") @PathVariable UUID id) {
        
        try {
            boolean isConnected = databaseImportService.testConnection(id);
            
            Map<String, Object> response = new HashMap<>();
            response.put("success", isConnected);
            response.put("message", isConnected ? "Connexion réussie à la base de données" : "Échec de la connexion");
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> error = new HashMap<>();
            error.put("success", false);
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @Operation(
            summary = "Importer depuis une base de données",
            description = "Importe des données depuis la base de données configurée en exécutant une requête SQL"
    )
    @PostMapping("/{id}/import")
    @PreAuthorize("hasAuthority('config:databases:write')")
    public ResponseEntity<Map<String, Object>> importFromDatabase(
            @Parameter(description = "ID de la configuration") @PathVariable UUID id,
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {
        
        try {
            User user = getCurrentUser(request);
            String query = (String) requestBody.get("query");
            
            if (query == null || query.isEmpty()) {
                Map<String, Object> error = new HashMap<>();
                error.put("success", false);
                error.put("error", "La requête SQL est requise");
                return ResponseEntity.badRequest().body(error);
            }
            
            Import importEntity = databaseImportService.importFromDatabase(id, query, user);
            
            Map<String, Object> response = new HashMap<>();
            response.put("success", true);
            response.put("import", importEntity);
            response.put("message", "Import depuis la base de données réussi");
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
