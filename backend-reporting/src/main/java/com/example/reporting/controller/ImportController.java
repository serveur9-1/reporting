package com.example.reporting.controller;

import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.ImportRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.FileUploadService;
import com.example.reporting.service.ImportValidationService;
import com.example.reporting.service.DataExportService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/imports")
@RequiredArgsConstructor
@Tag(name = "Imports", description = "Gestion des imports de fichiers")
@SecurityRequirement(name = "bearerAuth")
public class ImportController {

    private final ImportRepository repository;
    private final FileUploadService fileUploadService;
    private final ImportValidationService validationService;
    private final DataExportService dataExportService;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @Operation(
            summary = "Liste des imports",
            description = "Récupère la liste des imports avec pagination"
    )
    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllImports(
            @Parameter(description = "Numéro de page") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Nombre d'éléments par page") @RequestParam(defaultValue = "50") int limit,
            @Parameter(description = "Champ de tri") @RequestParam(required = false) String sortBy,
            @Parameter(description = "Ordre de tri (asc/desc)") @RequestParam(required = false) String order) {
        
        Sort sort = Sort.by(Sort.Direction.fromString(order != null ? order : "desc"), 
                sortBy != null ? sortBy : "importDate");
        Pageable pageable = PageRequest.of(page, limit, sort);
        
        Page<Import> imports = repository.findAll(pageable);
        
        Map<String, Object> response = new HashMap<>();
        response.put("imports", imports.getContent());
        response.put("total", imports.getTotalElements());
        response.put("page", page);
        response.put("limit", limit);
        
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Prévisualisation sans sauvegarde",
            description = "Parse un fichier et retourne les données sans les enregistrer en base"
    )
    @PostMapping("/preview")
    public ResponseEntity<Map<String, Object>> previewFile(
            @Parameter(description = "Fichier à prévisualiser") @RequestParam("file") MultipartFile file,
            @Parameter(description = "Nom du type de fichier (ex: 'Relevé SWIFT'); optionnel")
            @RequestParam(required = false) String fileType) {
        try {
            java.util.List<java.util.Map<String, Object>> data =
                    fileUploadService.parseFileForPreview(file, fileType);
            Map<String, Object> response = new HashMap<>();
            response.put("data", data);
            response.put("rowCount", data.size());
            response.put("columnCount", data.isEmpty() ? 0 : data.get(0).size());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, Object> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    @Operation(
            summary = "Upload de fichier",
            description = "Upload et parse un fichier Excel (XLSX, XLS) ou CSV"
    )
    @PostMapping("/upload")
    public ResponseEntity<Map<String, Object>> uploadFile(
            @Parameter(description = "Fichier à uploader (Excel ou CSV)") @RequestParam("file") MultipartFile file,
            @Parameter(description = "Nom du type de fichier (ex: 'Relevé SWIFT'); optionnel")
            @RequestParam(required = false) String fileType,
            HttpServletRequest request) {

        try {
            // Récupérer l'utilisateur actuel
            User user = getCurrentUser(request);

            // Traiter le fichier
            Import importEntity = fileUploadService.processFileUpload(file, fileType, user);
            
            // Générer le rapport d'import détaillé
            Map<String, Object> importReport = validationService.generateImportReport(
                importEntity, null, null);
            
            Map<String, Object> response = new HashMap<>();
            response.put("success", "completed".equals(importEntity.getStatus()));
            response.put("message", "completed".equals(importEntity.getStatus()) 
                ? "Fichier importé avec succès" 
                : "Échec de l'import: " + importEntity.getErrorMessage());
            response.put("import", importEntity);
            response.put("report", importReport);
            
            return ResponseEntity.status(201).body(response);
        } catch (IllegalArgumentException e) {
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        } catch (UnsupportedOperationException e) {
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        } catch (Exception e) {
            Map<String, Object> response = new HashMap<>();
            response.put("success", false);
            response.put("error", "Erreur lors du traitement du fichier: " + e.getMessage());
            return ResponseEntity.internalServerError().body(response);
        }
    }

    @Operation(
            summary = "Créer un import manuellement",
            description = "Crée un import avec des données JSON (pour compatibilité)"
    )
    @PostMapping
    public ResponseEntity<Map<String, Object>> createImport(@RequestBody Import importData) {
        Import saved = repository.save(importData);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("import", saved);
        return ResponseEntity.status(201).body(response);
    }

    @Operation(
            summary = "Exporter un import en CSV",
            description = "Exporte les données d'un import au format CSV"
    )
    @GetMapping("/{id}/export")
    public ResponseEntity<byte[]> exportImport(
            @Parameter(description = "ID de l'import") @PathVariable UUID id) {
        
        try {
            Import importEntity = repository.findById(id)
                    .orElseThrow(() -> new IllegalArgumentException("Import non trouvé"));
            
            byte[] csvData = dataExportService.exportImportToCsv(id);
            
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.parseMediaType("text/csv; charset=UTF-8"));
            headers.setContentDispositionFormData("attachment", 
                importEntity.getFileName().replaceAll("\\.[^.]+$", "") + "_export.csv");
            
            return ResponseEntity.ok()
                    .headers(headers)
                    .body(csvData);
        } catch (Exception e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @Operation(
            summary = "Supprimer un import",
            description = "Supprime un import par son ID"
    )
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteImport(
            @Parameter(description = "ID de l'import") @PathVariable UUID id) {
        repository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Import supprimé");
        return ResponseEntity.ok(response);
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
