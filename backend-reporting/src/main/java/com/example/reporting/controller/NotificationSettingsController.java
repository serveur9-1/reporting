package com.example.reporting.controller;

import com.example.reporting.entity.NotificationSettings;
import com.example.reporting.repository.NotificationSettingsRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/config/notifications")
@RequiredArgsConstructor
public class NotificationSettingsController {

    private final NotificationSettingsRepository repository;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getSettings(HttpServletRequest request) {
        String token = extractToken(request);
        String email = jwtService.extractUsername(token);
        
        return userRepository.findByEmail(email)
                .flatMap(user -> repository.findByUser(user))
                .map(settings -> {
                    Map<String, Object> response = new HashMap<>();
                    Map<String, Object> settingsMap = new HashMap<>();
                    
                    settingsMap.put("email", settings.getEmailNotifications() != null ? 
                            settings.getEmailNotifications() : new HashMap<>());
                    settingsMap.put("inApp", settings.getInAppNotifications() != null ? 
                            settings.getInAppNotifications() : new HashMap<>());
                    settingsMap.put("slack", settings.getSlackNotifications() != null ? 
                            settings.getSlackNotifications() : new HashMap<>());
                    
                    response.put("settings", settingsMap);
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.ok(Map.of("settings", new HashMap<>())));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> saveSettings(
            @RequestBody Map<String, Object> request,
            HttpServletRequest httpRequest) {
        
        String token = extractToken(httpRequest);
        String email = jwtService.extractUsername(token);
        
        return userRepository.findByEmail(email)
                .map(user -> {
                    NotificationSettings settings = repository.findByUser(user)
                            .orElse(new NotificationSettings());
                    settings.setUser(user);
                    
                    @SuppressWarnings("unchecked")
                    Map<String, Object> settingsData = (Map<String, Object>) request.get("settings");
                    if (settingsData != null) {
                        if (settingsData.containsKey("email")) {
                            @SuppressWarnings("unchecked")
                            Map<String, Object> emailSettings = (Map<String, Object>) settingsData.get("email");
                            settings.setEmailNotifications(emailSettings);
                        }
                        if (settingsData.containsKey("inApp")) {
                            @SuppressWarnings("unchecked")
                            Map<String, Object> inAppSettings = (Map<String, Object>) settingsData.get("inApp");
                            settings.setInAppNotifications(inAppSettings);
                        }
                        if (settingsData.containsKey("slack")) {
                            @SuppressWarnings("unchecked")
                            Map<String, Object> slackSettings = (Map<String, Object>) settingsData.get("slack");
                            settings.setSlackNotifications(slackSettings);
                        }
                    }
                    
                    repository.save(settings);
                    
                    Map<String, Object> response = new HashMap<>();
                    response.put("success", true);
                    response.put("message", "Paramètres de notification sauvegardés");
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.badRequest().build());
    }

    private String extractToken(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            return authHeader.substring(7);
        }
        return "";
    }
}
