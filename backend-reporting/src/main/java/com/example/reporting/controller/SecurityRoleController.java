package com.example.reporting.controller;

import com.example.reporting.entity.Role;
import com.example.reporting.repository.RoleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/security/roles")
@RequiredArgsConstructor
public class SecurityRoleController {

    private final RoleRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('security:roles:read')")
    public ResponseEntity<Map<String, Object>> getAllRoles() {
        List<Role> roles = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("roles", roles);
        response.put("total", roles.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('security:roles:write')")
    public ResponseEntity<Map<String, Object>> createRole(@RequestBody Role role) {
        if (role.getId() == null || role.getId().isBlank()) {
            role.setId(UUID.randomUUID().toString());
        }
        Role saved = repository.save(role);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("role", saved);
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('security:roles:write')")
    public ResponseEntity<Map<String, Object>> updateRole(@PathVariable String id, @RequestBody Role role) {
        role.setId(id);
        Role saved = repository.save(role);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("role", saved);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('security:roles:write')")
    public ResponseEntity<Map<String, Object>> deleteRole(@PathVariable String id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Rôle supprimé");
        return ResponseEntity.ok(response);
    }
}
