package com.example.reporting.controller;

import com.example.reporting.entity.Calculation;
import com.example.reporting.repository.CalculationRepository;
import com.example.reporting.service.CalculationExcelService;
import com.example.reporting.service.CalculationSqlService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/config/calculations")
@RequiredArgsConstructor
public class CalculationController {

    private final CalculationRepository repository;
    private final CalculationSqlService calculationSqlService;
    private final CalculationExcelService calculationExcelService;

    @GetMapping
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<Map<String, Object>> getAllCalculations() {
        List<Calculation> calculations = repository.findAll();
        Map<String, Object> response = new HashMap<>();
        response.put("calculations", calculations);
        response.put("total", calculations.size());
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('config:calculations:write')")
    public ResponseEntity<Map<String, Object>> createCalculation(@RequestBody Calculation calculation) {
        // Upsert by name: if a calculation with this name already exists, update it
        if (calculation.getId() == null && calculation.getName() != null) {
            Optional<Calculation> existing = repository.findByName(calculation.getName());
            if (existing.isPresent()) {
                Calculation c = existing.get();
                c.setLinkedTemplate(calculation.getLinkedTemplate());
                c.setLinkedPlaceholder(calculation.getLinkedPlaceholder());
                c.setType(calculation.getType());
                c.setFormula(calculation.getFormula());
                c.setDataSource(calculation.getDataSource());
                Calculation saved = repository.save(c);
                Map<String, Object> response = new HashMap<>();
                response.put("success", true);
                response.put("calculation", saved);
                return ResponseEntity.ok(response);
            }
        }
        Calculation saved = repository.save(calculation);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("calculation", saved);
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('config:calculations:write')")
    public ResponseEntity<Map<String, Object>> updateCalculation(
            @PathVariable UUID id,
            @RequestBody Calculation calculation) {
        Optional<Calculation> existing = repository.findById(id);
        if (existing.isEmpty()) {
            Map<String, Object> err = new HashMap<>();
            err.put("success", false);
            err.put("error", "Calcul non trouvé: " + id);
            return ResponseEntity.status(404).body(err);
        }
        Calculation c = existing.get();
        c.setName(calculation.getName());
        c.setLinkedTemplate(calculation.getLinkedTemplate());
        c.setLinkedPlaceholder(calculation.getLinkedPlaceholder());
        c.setType(calculation.getType());
        c.setFormula(calculation.getFormula());
        c.setDataSource(calculation.getDataSource());
        Calculation saved = repository.save(c);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("calculation", saved);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{name}")
    @PreAuthorize("hasAuthority('config:calculations:write')")
    public ResponseEntity<Map<String, Object>> deleteCalculation(@PathVariable String name) {
        repository.findByName(name).ifPresent(repository::delete);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Calcul supprimé");
        return ResponseEntity.ok(response);
    }

    /**
     * Récupère les calculs pour un template spécifique
     */
    @GetMapping("/template/{templateName}")
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<Map<String, Object>> getCalculationsByTemplate(@PathVariable String templateName) {
        List<Calculation> calculations = repository.findByLinkedTemplate(templateName);
        
        Map<String, Object> response = new HashMap<>();
        response.put("templateName", templateName);
        response.put("calculations", calculations);
        response.put("count", calculations.size());
        
        return ResponseEntity.ok(response);
    }

    /**
     * Récupère les calculs pour un placeholder spécifique
     */
    @GetMapping("/placeholder/{placeholder}")
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<Map<String, Object>> getCalculationsByPlaceholder(@PathVariable String placeholder) {
        List<Calculation> calculations = repository.findAll().stream()
                .filter(c -> placeholder.equals(c.getLinkedPlaceholder()))
                .collect(Collectors.toList());

        Map<String, Object> response = new HashMap<>();
        response.put("placeholder", placeholder);
        response.put("calculations", calculations);
        response.put("count", calculations.size());

        return ResponseEntity.ok(response);
    }

    /**
     * Retourne les sources de données disponibles pour les requêtes SQL de calcul :
     * types de fichiers importés avec leurs colonnes, nombre d'imports, date du dernier import.
     */
    @GetMapping("/datasources")
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<Map<String, Object>> getDataSources() {
        List<Map<String, Object>> datasources = calculationSqlService.getDataSources();
        Map<String, Object> response = new HashMap<>();
        response.put("datasources", datasources);
        return ResponseEntity.ok(response);
    }

    /**
     * Exécute une requête SQL de calcul en mode aperçu (max 100 lignes).
     * Les variables {dateDebut} et {dateFin} sont remplacées par les valeurs fournies.
     * Les noms de tables correspondent aux types de fichiers importés.
     * Seules les requêtes SELECT sont autorisées.
     */
    @PostMapping("/preview")
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<Map<String, Object>> previewCalculation(@RequestBody Map<String, Object> body) {
        String sql = (String) body.get("sql");
        String dateDebut = body.get("dateDebut") != null ? String.valueOf(body.get("dateDebut")) : null;
        String dateFin = body.get("dateFin") != null ? String.valueOf(body.get("dateFin")) : null;

        Map<String, Object> result = calculationSqlService.executePreview(sql, dateDebut, dateFin);
        if (Boolean.TRUE.equals(result.get("success"))) {
            return ResponseEntity.ok(result);
        }
        return ResponseEntity.badRequest().body(result);
    }

    // ── Export / Import XLSX ──────────────────────────────────────────────────

    /**
     * Télécharge le modèle XLSX vierge (avec exemples) à remplir puis importer.
     */
    @GetMapping("/export/template")
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<byte[]> downloadBlankTemplate() {
        try {
            byte[] bytes = calculationExcelService.buildBlankTemplate();
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.parseMediaType(
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
            headers.setContentDisposition(
                    ContentDisposition.attachment().filename("modele_calculs.xlsx").build());
            return ResponseEntity.ok().headers(headers).body(bytes);
        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    /**
     * Exporte les calculs existants d'un template (ou tous si templateName absent)
     * dans un fichier XLSX téléchargeable.
     */
    @GetMapping("/export")
    @PreAuthorize("hasAuthority('config:calculations:read')")
    public ResponseEntity<byte[]> exportCalculations(
            @RequestParam(required = false) String template) {
        try {
            byte[] bytes = calculationExcelService.exportByTemplate(template);
            String date = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
            String filename = (template != null && !template.isBlank())
                    ? "calculs_" + template.replaceAll("[^a-zA-Z0-9_-]", "_") + "_" + date + ".xlsx"
                    : "calculs_tous_" + date + ".xlsx";
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.parseMediaType(
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
            headers.setContentDisposition(
                    ContentDisposition.attachment().filename(filename).build());
            return ResponseEntity.ok().headers(headers).body(bytes);
        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    /**
     * Importe des calculs depuis un fichier XLSX (upsert par nom_calcul).
     * Retourne un résumé : créés, mis à jour, ignorés, erreurs.
     */
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('config:calculations:write')")
    public ResponseEntity<Map<String, Object>> importCalculations(
            @RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            Map<String, Object> err = new HashMap<>();
            err.put("success", false);
            err.put("error", "Fichier vide");
            return ResponseEntity.badRequest().body(err);
        }
        try {
            Map<String, Object> result = calculationExcelService.importFromExcel(file);
            return ResponseEntity.ok(result);
        } catch (IllegalArgumentException e) {
            Map<String, Object> err = new HashMap<>();
            err.put("success", false);
            err.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(err);
        } catch (Exception e) {
            Map<String, Object> err = new HashMap<>();
            err.put("success", false);
            err.put("error", "Erreur lors de l'import : " + e.getMessage());
            return ResponseEntity.internalServerError().body(err);
        }
    }
}
