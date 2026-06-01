package com.example.reporting.controller;

import com.example.reporting.entity.User;
import com.example.reporting.entity.UserSignature;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.example.reporting.service.SignatureService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/signatures")
@RequiredArgsConstructor
@Tag(name = "Signatures", description = "Gestion des signatures visuelles")
@SecurityRequirement(name = "bearerAuth")
public class SignatureController {

    private final SignatureService signatureService;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @Operation(
            summary = "Créer ou mettre à jour une signature",
            description = "Enregistre une signature visuelle pour l'utilisateur connecté"
    )
    @PostMapping
    public ResponseEntity<Map<String, Object>> saveSignature(
            @RequestBody Map<String, Object> requestBody,
            HttpServletRequest request) {
        
        User user = getCurrentUser(request);
        String signatureImage = (String) requestBody.get("signatureImage");
        String signatureType = (String) requestBody.getOrDefault("signatureType", "image");
        Boolean isDefault = requestBody.get("isDefault") != null ? 
            (Boolean) requestBody.get("isDefault") : false;
        
        if (signatureImage == null || signatureImage.isEmpty()) {
            Map<String, Object> error = new HashMap<>();
            error.put("success", false);
            error.put("error", "L'image de signature est requise");
            return ResponseEntity.badRequest().body(error);
        }
        
        UserSignature signature = signatureService.saveSignature(user, signatureImage, signatureType, isDefault);
        
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("signature", signature);
        response.put("message", "Signature enregistrée avec succès");
        return ResponseEntity.status(201).body(response);
    }

    @Operation(
            summary = "Récupérer les signatures de l'utilisateur",
            description = "Récupère toutes les signatures actives de l'utilisateur connecté"
    )
    @GetMapping
    public ResponseEntity<Map<String, Object>> getUserSignatures(HttpServletRequest request) {
        User user = getCurrentUser(request);
        List<UserSignature> signatures = signatureService.getUserSignatures(user);
        UserSignature defaultSignature = signatureService.getDefaultSignature(user);
        
        Map<String, Object> response = new HashMap<>();
        response.put("signatures", signatures);
        response.put("defaultSignature", defaultSignature);
        response.put("total", signatures.size());
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Récupérer la signature par défaut",
            description = "Récupère la signature par défaut de l'utilisateur connecté"
    )
    @GetMapping("/default")
    public ResponseEntity<Map<String, Object>> getDefaultSignature(HttpServletRequest request) {
        User user = getCurrentUser(request);
        UserSignature signature = signatureService.getDefaultSignature(user);
        
        if (signature == null) {
            return ResponseEntity.notFound().build();
        }
        
        Map<String, Object> response = new HashMap<>();
        response.put("signature", signature);
        return ResponseEntity.ok(response);
    }

    @Operation(
            summary = "Désactiver une signature",
            description = "Désactive une signature de l'utilisateur connecté"
    )
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deactivateSignature(
            @Parameter(description = "ID de la signature") @PathVariable UUID id,
            HttpServletRequest request) {
        
        User user = getCurrentUser(request);
        signatureService.deactivateSignature(id, user);
        
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Signature désactivée");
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
