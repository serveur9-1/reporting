package com.example.reporting.controller;

import com.example.reporting.entity.Group;
import com.example.reporting.repository.GroupRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/security/groups")
@RequiredArgsConstructor
public class SecurityGroupController {

    private final GroupRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('security:groups:read')")
    public ResponseEntity<Map<String, Object>> getAllGroups() {
        List<Group> groups = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("groups", groups);
        response.put("total", groups.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('security:groups:write')")
    public ResponseEntity<Map<String, Object>> createGroup(@RequestBody Group group) {
        if (group.getId() == null || group.getId().isBlank()) {
            group.setId(UUID.randomUUID().toString());
        }
        Group saved = repository.save(group);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("group", saved);
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('security:groups:write')")
    public ResponseEntity<Map<String, Object>> updateGroup(@PathVariable String id, @RequestBody Group group) {
        group.setId(id);
        Group saved = repository.save(group);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("group", saved);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('security:groups:write')")
    public ResponseEntity<Map<String, Object>> deleteGroup(@PathVariable String id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Groupe supprimé");
        return ResponseEntity.ok(response);
    }
}
