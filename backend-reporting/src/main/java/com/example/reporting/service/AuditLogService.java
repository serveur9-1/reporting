package com.example.reporting.service;

import com.example.reporting.entity.AuditLog;
import com.example.reporting.entity.User;
import com.example.reporting.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    /**
     * Enregistre une action dans les logs d'audit
     */
    public void logAction(User user, String action, String resourceType, UUID resourceId, String details) {
        AuditLog log = new AuditLog();
        log.setUserId(user != null ? user.getId() : null);
        log.setUserEmail(user != null ? user.getEmail() : "system");
        log.setAction(action);
        log.setResourceType(resourceType);
        log.setResourceId(resourceId);
        log.setDetails(details);
        log.setTimestamp(LocalDateTime.now());
        
        auditLogRepository.save(log);
    }

    /**
     * Enregistre une action avec IP
     */
    public void logAction(User user, String action, String resourceType, UUID resourceId, String details, String ipAddress) {
        AuditLog log = new AuditLog();
        log.setUserId(user != null ? user.getId() : null);
        log.setUserEmail(user != null ? user.getEmail() : "system");
        log.setAction(action);
        log.setResourceType(resourceType);
        log.setResourceId(resourceId);
        log.setDetails(details);
        log.setIpAddress(ipAddress);
        log.setTimestamp(LocalDateTime.now());
        
        auditLogRepository.save(log);
    }
}
