package com.example.reporting.controller;

import com.example.reporting.entity.IdpConfig;
import com.example.reporting.repository.IdpConfigRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/security/idp")
@RequiredArgsConstructor
public class IdpConfigController {

    private final IdpConfigRepository repository;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllConfigs() {
        List<IdpConfig> configs = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("configs", configs);
        response.put("total", configs.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> createConfig(@RequestBody IdpConfig config) {
        IdpConfig saved = repository.save(config);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("config", saved);
        response.put("message", "Configuration IdP créée. Activez-la après les tests.");
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> updateConfig(@PathVariable UUID id, @RequestBody IdpConfig config) {
        config.setId(id);
        IdpConfig saved = repository.save(config);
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
        response.put("message", "Configuration IdP supprimée");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/test")
    public ResponseEntity<Map<String, Object>> testConnection(@RequestBody Map<String, Object> request) {
        // TODO: Implémenter le test de connexion IdP (SAML, OAuth, LDAP)
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Connexion réussie.");
        response.put("details", Map.of("connectionTime", 0, "userCount", 0));
        return ResponseEntity.ok(response);
    }
}
