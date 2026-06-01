package com.example.reporting.controller;

import com.example.reporting.dto.UserDto;
import com.example.reporting.entity.User;
import com.example.reporting.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/security/users")
@RequiredArgsConstructor
public class SecurityUserController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @GetMapping
    @PreAuthorize("hasAuthority('security:users:read')")
    public ResponseEntity<Map<String, Object>> getAllUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int limit,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status) {
        
        Pageable pageable = PageRequest.of(page, limit);
        Page<User> usersPage = userRepository.findAll(pageable);
        
        List<UserDto> userDtos = usersPage.getContent().stream()
                .filter(user -> role == null || user.getRole().equals(role))
                .filter(user -> status == null || 
                        (status.equals("active") && user.getIsActive()) ||
                        (status.equals("inactive") && !user.getIsActive()))
                .map(this::mapToUserDto)
                .collect(Collectors.toList());
        
        Map<String, Object> response = new HashMap<>();
        response.put("users", userDtos);
        response.put("total", usersPage.getTotalElements());
        response.put("page", page);
        response.put("limit", limit);
        return ResponseEntity.ok(response);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('security:users:write')")
    public ResponseEntity<Map<String, Object>> createUser(@RequestBody Map<String, Object> request) {
        User user = new User();
        user.setEmail((String) request.get("email"));
        user.setName((String) request.get("name"));
        // Accepter roleId (front) ou role (API)
        String role = (String) request.get("roleId");
        if (role == null || role.isBlank()) role = (String) request.get("role");
        user.setRole(role != null && !role.isBlank() ? role : "user");
        user.setIsActive((Boolean) request.getOrDefault("isActive", true));
        
        if (request.containsKey("password")) {
            user.setPasswordHash(passwordEncoder.encode((String) request.get("password")));
        }
        
        User saved = userRepository.save(user);
        
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("user", mapToUserDto(saved));
        response.put("message", "Utilisateur créé. Un email de bienvenue a été envoyé.");
        return ResponseEntity.status(201).body(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('security:users:write')")
    public ResponseEntity<Map<String, Object>> updateUser(@PathVariable UUID id, @RequestBody Map<String, Object> request) {
        return userRepository.findById(id)
                .map(user -> {
                    if (request.containsKey("email")) user.setEmail((String) request.get("email"));
                    if (request.containsKey("name")) user.setName((String) request.get("name"));
                    String role = (String) request.get("roleId");
                    if (role == null || role.isBlank()) role = (String) request.get("role");
                    if (role != null && !role.isBlank()) user.setRole(role);
                    if (request.containsKey("isActive")) user.setIsActive((Boolean) request.get("isActive"));
                    if (request.containsKey("password") && request.get("password") != null
                            && !((String) request.get("password")).isBlank()) {
                        user.setPasswordHash(passwordEncoder.encode((String) request.get("password")));
                    }
                    
                    User saved = userRepository.save(user);
                    Map<String, Object> response = new HashMap<>();
                    response.put("success", true);
                    response.put("user", mapToUserDto(saved));
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('security:users:write')")
    public ResponseEntity<Map<String, Object>> deleteUser(@PathVariable UUID id) {
        userRepository.deleteById(id);
        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Utilisateur supprimé");
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}/status")
    @PreAuthorize("hasAuthority('security:users:write')")
    public ResponseEntity<Map<String, Object>> updateUserStatus(
            @PathVariable UUID id,
            @RequestBody Map<String, Boolean> request) {
        
        return userRepository.findById(id)
                .map(user -> {
                    user.setIsActive(request.get("isActive"));
                    User saved = userRepository.save(user);
                    Map<String, Object> response = new HashMap<>();
                    response.put("success", true);
                    response.put("user", mapToUserDto(saved));
                    response.put("message", "Statut de l'utilisateur mis à jour");
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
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
