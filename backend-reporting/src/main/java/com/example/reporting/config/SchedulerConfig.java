package com.example.reporting.config;

import com.example.reporting.entity.EmailImportConfig;
import com.example.reporting.entity.User;
import com.example.reporting.repository.EmailImportConfigRepository;
import com.example.reporting.repository.UserRepository;
import com.example.reporting.service.EmailImportService;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

@Component
@RequiredArgsConstructor
public class SchedulerConfig {
    private static final Logger log = LoggerFactory.getLogger(SchedulerConfig.class);

    private final EmailImportConfigRepository emailImportConfigRepository;
    private final EmailImportService emailImportService;
    private final UserRepository userRepository;

    /**
     * Synchronisation automatique des emails configurés (EP-018, EP-024)
     * Exécuté toutes les heures
     */
    @Scheduled(fixedRate = 3600000) // 1 heure en millisecondes
    public void syncEmailImports() {
        log.info("Démarrage de la synchronisation automatique des emails");
        
        List<EmailImportConfig> configs = emailImportConfigRepository.findAll().stream()
                .filter(config -> Boolean.TRUE.equals(config.getIsActive()))
                .filter(config -> Boolean.TRUE.equals(config.getAutoImport()))
                .toList();

        for (EmailImportConfig config : configs) {
            try {
                // Vérifier la fréquence de synchronisation
                if (shouldSync(config)) {
                    // Récupérer l'utilisateur créateur
                    User user = config.getCreatedBy();
                    if (user == null) {
                        // Essayer de trouver un admin par défaut
                        Optional<User> adminUser = userRepository.findAll().stream()
                                .filter(u -> "admin".equals(u.getRole()))
                                .findFirst();
                        if (adminUser.isEmpty()) {
                            log.warn("Aucun utilisateur admin trouvé pour la synchronisation email {}", config.getId());
                            continue;
                        }
                        user = adminUser.get();
                    }

                    emailImportService.importFromEmail(config.getId(), user);
                    log.info("Synchronisation email réussie pour la configuration: {}", config.getName());
                }
            } catch (Exception e) {
                log.error("Erreur lors de la synchronisation email pour la configuration {}: {}", 
                    config.getId(), e.getMessage());
            }
        }
    }

    /**
     * Vérifie si une configuration doit être synchronisée selon sa fréquence
     */
    private boolean shouldSync(EmailImportConfig config) {
        if (config.getSchedule() == null || config.getSchedule().isEmpty()) {
            return true; // Par défaut, synchroniser
        }

        // Parser la fréquence (format: "5-1440" minutes ou expression cron)
        try {
            // Format simple: nombre de minutes
            int frequencyMinutes = Integer.parseInt(config.getSchedule());
            if (config.getLastSync() == null) {
                return true; // Première synchronisation
            }
            
            long minutesSinceLastSync = java.time.Duration.between(
                config.getLastSync(), 
                java.time.LocalDateTime.now()
            ).toMinutes();
            
            return minutesSinceLastSync >= frequencyMinutes;
        } catch (NumberFormatException e) {
            // Si ce n'est pas un nombre, pourrait être une expression cron
            // Pour l'instant, on synchronise toujours
            return true;
        }
    }
}
