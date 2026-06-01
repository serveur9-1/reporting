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

@RestController
@RequestMapping("/config/roles")
@RequiredArgsConstructor
public class ConfigRoleController {

    private final RoleRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('config:roles:read')")
    public ResponseEntity<Map<String, Object>> getAllRoles() {
        List<Role> roles = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("roles", roles);
        response.put("total", roles.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:roles:write')")
    public ResponseEntity<Map<String, Object>> createRole(@RequestBody Role role) {
        Role saved = repository.save(role);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("role", saved);
        return ResponseEntity.status(201).body(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('config:roles:write')")
    public ResponseEntity<Map<String, Object>> deleteRole(@PathVariable String id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Rôle supprimé");
        return ResponseEntity.ok(response);
    }
}
