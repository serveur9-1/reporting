package com.example.reporting.controller;

import com.example.reporting.entity.Workflow;
import com.example.reporting.repository.WorkflowRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/config/workflows")
@RequiredArgsConstructor
public class WorkflowController {

    private final WorkflowRepository repository;

    @GetMapping
    @PreAuthorize("hasAuthority('config:workflows:read')")
    public ResponseEntity<Map<String, Object>> getAllWorkflows() {
        List<Workflow> workflows = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("workflows", workflows);
        response.put("total", workflows.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:workflows:write')")
    public ResponseEntity<Map<String, Object>> createOrUpdateWorkflow(@RequestBody Workflow workflow) {
        if (workflow.getId() == null || workflow.getId().isBlank()) {
            workflow.setId(UUID.randomUUID().toString());
        }
        // S'assurer que le workflow est actif par défaut
        if (workflow.getIsActive() == null) {
            workflow.setIsActive(true);
        }
        Workflow saved = repository.save(workflow);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("workflow", saved);
        return ResponseEntity.status(201).body(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('config:workflows:write')")
    public ResponseEntity<Map<String, Object>> deleteWorkflow(@PathVariable String id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Circuit de validation supprimé");
        return ResponseEntity.ok(response);
    }
}
