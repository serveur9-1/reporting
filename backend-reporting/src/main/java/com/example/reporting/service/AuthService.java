package com.example.reporting.service;

import com.example.reporting.dto.AuthRequest;
import com.example.reporting.dto.AuthResponse;
import com.example.reporting.dto.ProfileDto;
import com.example.reporting.dto.SignupRequest;
import com.example.reporting.dto.UserDto;
import com.example.reporting.entity.PasswordResetToken;
import com.example.reporting.entity.Profile;
import com.example.reporting.entity.User;
import com.example.reporting.repository.PasswordResetTokenRepository;
import com.example.reporting.repository.ProfileRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final UserDetailsService userDetailsService;
    private final ObjectMapper objectMapper;

    @Transactional
    public AuthResponse signin(AuthRequest request) {
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getEmail(),
                        request.getPassword()
                )
        );

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new RuntimeException("User not found"));

        user.setLastLogin(LocalDateTime.now());
        userRepository.save(user);

        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());
        String token = jwtService.generateToken(userDetails);

        Profile profile = profileRepository.findByUser(user).orElse(null);
        ProfileDto profileDto = profile != null ? mapToProfileDto(profile) : null;

        return AuthResponse.builder()
                .user(mapToUserDto(user))
                .profile(profileDto)
                .token(token)
                .build();
    }

    @Transactional
    public Map<String, Object> signup(SignupRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new RuntimeException("Cet email est déjà utilisé");
        }

        User user = new User();
        user.setEmail(request.getEmail());
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        user.setName(request.getName());
        user.setRole(request.getRole() != null ? request.getRole() : "user");
        user.setIsActive(true);

        user = userRepository.save(user);

        Map<String, Object> response = new HashMap<>();
        response.put("success", true);
        response.put("message", "Compte créé avec succès. Veuillez vous connecter.");
        response.put("userId", user.getId());

        return response;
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

    @Transactional
    public Map<String, Object> forgotPassword(String email) {
        User user = userRepository.findByEmail(email).orElse(null);
        Map<String, Object> response = new HashMap<>();
        // Always return success to avoid email enumeration
        if (user == null) {
            response.put("success", true);
            response.put("message", "Si cet email existe, un lien de réinitialisation a été envoyé.");
            return response;
        }
        // Delete existing tokens for this user
        passwordResetTokenRepository.deleteByUser(user);
        // Create new token (valid 1 hour)
        PasswordResetToken prt = new PasswordResetToken();
        prt.setToken(UUID.randomUUID().toString());
        prt.setUser(user);
        prt.setExpiresAt(LocalDateTime.now().plusHours(1));
        prt.setUsed(false);
        passwordResetTokenRepository.save(prt);
        response.put("success", true);
        response.put("message", "Si cet email existe, un lien de réinitialisation a été envoyé.");
        // In development: expose the token so the frontend can use it directly
        response.put("resetToken", prt.getToken());
        return response;
    }

    @Transactional
    public Map<String, Object> resetPassword(String token, String newPassword) {
        Map<String, Object> response = new HashMap<>();
        if (newPassword == null || newPassword.length() < 6) {
            response.put("success", false);
            response.put("error", "Le mot de passe doit contenir au moins 6 caractères");
            return response;
        }
        PasswordResetToken prt = passwordResetTokenRepository.findByToken(token).orElse(null);
        if (prt == null || Boolean.TRUE.equals(prt.getUsed()) || prt.getExpiresAt().isBefore(LocalDateTime.now())) {
            response.put("success", false);
            response.put("error", "Lien de réinitialisation invalide ou expiré");
            return response;
        }
        User user = prt.getUser();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        prt.setUsed(true);
        passwordResetTokenRepository.save(prt);
        response.put("success", true);
        response.put("message", "Mot de passe réinitialisé avec succès");
        return response;
    }

    private ProfileDto mapToProfileDto(Profile profile) {
        Map<String, Object> preferences = null;
        if (profile.getPreferences() != null) {
            try {
                preferences = objectMapper.readValue(profile.getPreferences(), new TypeReference<Map<String, Object>>() {});
            } catch (Exception e) {
                preferences = new HashMap<>();
            }
        }

        return ProfileDto.builder()
                .id(profile.getId())
                .displayName(profile.getDisplayName())
                .department(profile.getDepartment())
                .phone(profile.getPhone())
                .preferences(preferences)
                .build();
    }
}
