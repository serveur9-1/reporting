package com.example.reporting.controller;

import com.example.reporting.entity.InAppNotification;
import com.example.reporting.entity.User;
import com.example.reporting.repository.InAppNotificationRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.security.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/notifications")
@RequiredArgsConstructor
public class InAppNotificationController {

    private final InAppNotificationRepository repository;
    private final UserRepository userRepository;
    private final JwtService jwtService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getNotifications(HttpServletRequest request) {
        User user = currentUser(request);
        List<InAppNotification> notifs = repository.findByUserOrderByCreatedAtDesc(user);
        long unread = repository.countUnreadByUser(user);

        List<Map<String, Object>> items = notifs.stream().map(n -> Map.<String, Object>of(
            "id",        n.getId(),
            "message",   n.getMessage(),
            "type",      n.getType(),
            "isRead",    n.getIsRead(),
            "link",      n.getLink() != null ? n.getLink() : "",
            "createdAt", n.getCreatedAt() != null ? n.getCreatedAt().toString() : ""
        )).collect(Collectors.toList());

        return ResponseEntity.ok(Map.of(
            "notifications", items,
            "unreadCount", unread
        ));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<Map<String, Object>> markRead(
            @PathVariable UUID id, HttpServletRequest request) {
        currentUser(request); // ensure authenticated
        repository.findById(id).ifPresent(n -> {
            n.setIsRead(true);
            repository.save(n);
        });
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/read-all")
    public ResponseEntity<Map<String, Object>> markAllRead(HttpServletRequest request) {
        User user = currentUser(request);
        repository.markAllReadByUser(user);
        return ResponseEntity.ok(Map.of("success", true));
    }

    private User currentUser(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        String email = jwtService.extractUsername(header.substring(7));
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Utilisateur non trouvé"));
    }
}
