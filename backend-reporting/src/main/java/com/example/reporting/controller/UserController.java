package com.example.reporting.controller;

import com.example.reporting.dto.UserDto;
import com.example.reporting.entity.User;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
@Tag(name = "Utilisateurs", description = "Gestion des utilisateurs")
@SecurityRequirement(name = "bearerAuth")
public class UserController {

    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final ObjectMapper objectMapper;
    private final PasswordEncoder passwordEncoder;

    @Operation(
            summary = "Liste de tous les utilisateurs",
            description = "Récupère la liste complète des utilisateurs du système"
    )
    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllUsers() {
        List<User> users = userRepository.findAll();
        List<UserDto> userDtos = users.stream()
                .map(this::mapToUserDto)
                .collect(Collectors.toList());

        Map<String, Object> response = new HashMap<>();
        response.put("users", userDtos);
        response.put("total", userDtos.size());

        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Profil de l'utilisateur connecté")
    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getMe(HttpServletRequest request) {
        User user = getCurrentUser(request);
        Map<String, Object> profile = parseProfileData(user.getProfileData());
        Map<String, Object> response = new HashMap<>();
        response.put("id", user.getId());
        response.put("email", user.getEmail());
        response.put("name", user.getName());
        response.put("role", user.getRole());
        response.put("signatureData", profile.get("signatureData"));
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Mettre à jour le profil (nom, signature)")
    @PutMapping("/me")
    public ResponseEntity<Map<String, Object>> updateMe(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {
        User user = getCurrentUser(request);

        if (body.containsKey("name") && body.get("name") != null) {
            user.setName(body.get("name").toString());
        }

        Map<String, Object> profile = parseProfileData(user.getProfileData());
        if (body.containsKey("signatureData")) {
            profile.put("signatureData", body.get("signatureData"));
        }
        try {
            user.setProfileData(objectMapper.writeValueAsString(profile));
        } catch (Exception e) {
            user.setProfileData("{}");
        }

        userRepository.save(user);

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("name", user.getName());
        response.put("signatureData", profile.get("signatureData"));
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Changer le mot de passe de l'utilisateur connecté")
    @PostMapping("/me/change-password")
    public ResponseEntity<Map<String, Object>> changePassword(
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {
        User user = getCurrentUser(request);
        String currentPassword = body.get("currentPassword");
        String newPassword = body.get("newPassword");

        if (currentPassword == null || newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", "Mot de passe actuel requis et nouveau mot de passe (≥ 6 caractères)"));
        }
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", "Mot de passe actuel incorrect"));
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("success", true, "message", "Mot de passe modifié avec succès"));
    }

    private User getCurrentUser(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            throw new RuntimeException("Token manquant");
        }
        String email = jwtService.extractUsername(authHeader.substring(7));
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Utilisateur non trouvé"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseProfileData(String profileData) {
        if (profileData == null || profileData.isBlank()) return new HashMap<>();
        try {
            return objectMapper.readValue(profileData, Map.class);
        } catch (Exception e) {
            return new HashMap<>();
        }
    }

    private UserDto mapToUserDto(User user) {
        return UserDto.builder()
                .id(user.getId())
                .email(user.getEmail())
                .name(user.getName())
                .role(user.getRole())
                .isActive(user.getIsActive())
                .createdAt(user.getCreatedAt())
                .lastLogin(user.getLastLogin())
                .build();
    }
}
