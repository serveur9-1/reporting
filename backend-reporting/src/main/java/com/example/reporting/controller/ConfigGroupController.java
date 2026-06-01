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

@RestController
@RequestMapping("/config/groups")
@RequiredArgsConstructor
public class ConfigGroupController {

    private final GroupRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('config:groups:read')")
    public ResponseEntity<Map<String, Object>> getAllGroups() {
        List<Group> groups = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("groups", groups);
        response.put("total", groups.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:groups:write')")
    public ResponseEntity<Map<String, Object>> createGroup(@RequestBody Group group) {
        Group saved = repository.save(group);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("group", saved);
        return ResponseEntity.status(201).body(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('config:groups:write')")
    public ResponseEntity<Map<String, Object>> deleteGroup(@PathVariable String id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Groupe supprimé");
        return ResponseEntity.ok(response);
    }
}
