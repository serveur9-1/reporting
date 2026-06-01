package com.example.reporting.service;

import com.example.reporting.entity.NotificationSettings;
import com.example.reporting.entity.User;
import com.example.reporting.entity.Validation;
import com.example.reporting.repository.NotificationSettingsRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final JavaMailSender mailSender;
    private final NotificationSettingsRepository notificationSettingsRepository;

    /**
     * Envoie une notification de validation
     */
    public void sendValidationNotification(Validation validation, String action, User recipient) {
        Optional<NotificationSettings> settings = notificationSettingsRepository.findByUserId(recipient.getId());
        
        if (settings.isEmpty() || !isNotificationEnabled(settings.get(), "validation")) {
            log.debug("Notifications désactivées pour l'utilisateur {}", recipient.getEmail());
            return;
        }

        try {
            String subject = "Notification de validation - " + action;
            String message = buildValidationMessage(validation, action);
            
            sendEmail(recipient.getEmail(), subject, message);
            log.info("Email de validation envoyé à {}", recipient.getEmail());
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email: {}", e.getMessage());
        }
    }

    /**
     * Envoie une notification de rapport généré
     */
    public void sendReportGeneratedNotification(User user, String reportName) {
        Optional<NotificationSettings> settings = notificationSettingsRepository.findByUserId(user.getId());
        
        if (settings.isEmpty() || !isNotificationEnabled(settings.get(), "report")) {
            return;
        }

        try {
            String subject = "Rapport généré: " + reportName;
            String message = "Votre rapport '" + reportName + "' a été généré avec succès.\n\n" +
                    "Vous pouvez le télécharger depuis l'application.";
            
            sendEmail(user.getEmail(), subject, message);
            log.info("Email de rapport généré envoyé à {}", user.getEmail());
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email: {}", e.getMessage());
        }
    }

    /**
     * Envoie une notification d'import terminé
     */
    public void sendImportCompletedNotification(User user, String fileName, int rowCount) {
        Optional<NotificationSettings> settings = notificationSettingsRepository.findByUserId(user.getId());
        
        if (settings.isEmpty() || !isNotificationEnabled(settings.get(), "import")) {
            return;
        }

        try {
            String subject = "Import terminé: " + fileName;
            String message = "L'import du fichier '" + fileName + "' a été terminé avec succès.\n\n" +
                    "Nombre de lignes importées: " + rowCount;
            
            sendEmail(user.getEmail(), subject, message);
            log.info("Email d'import envoyé à {}", user.getEmail());
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email: {}", e.getMessage());
        }
    }

    /**
     * Construit le message de validation
     */
    private String buildValidationMessage(Validation validation, String action) {
        StringBuilder message = new StringBuilder();
        
        message.append("Bonjour,\n\n");
        
        switch (action) {
            case "submitted" -> message.append("Un nouveau rapport a été soumis à validation.\n\n");
            case "approved" -> message.append("Une validation a été approuvée.\n\n");
            case "rejected" -> message.append("Une validation a été rejetée.\n\n");
        }
        
        message.append("Détails:\n");
        message.append("- Rapport: ").append(validation.getReport().getTemplateName()).append("\n");
        message.append("- Workflow: ").append(validation.getWorkflow() != null ? validation.getWorkflow().getName() : "N/A").append("\n");
        message.append("- Étape actuelle: ").append(validation.getCurrentStep()).append("\n");
        message.append("- Statut: ").append(validation.getStatus()).append("\n\n");
        
        message.append("Connectez-vous à l'application pour plus de détails.\n\n");
        message.append("Cordialement,\n");
        message.append("Système de Reporting");
        
        return message.toString();
    }

    /**
     * Vérifie si une notification est activée
     */
    private boolean isNotificationEnabled(NotificationSettings settings, String type) {
        if (settings == null) {
            return true; // Par défaut activé
        }

        Map<String, Object> emailNotifications = settings.getEmailNotifications();
        if (emailNotifications == null) {
            return true;
        }

        Object enabled = emailNotifications.get("enabled");
        if (enabled instanceof Boolean && !(Boolean) enabled) {
            return false;
        }

        // Vérifier les types spécifiques
        @SuppressWarnings("unchecked")
        Map<String, Boolean> types = (Map<String, Boolean>) emailNotifications.get("types");
        if (types != null) {
            Boolean typeEnabled = types.get(type);
            return typeEnabled == null || typeEnabled;
        }

        return true;
    }

    /**
     * Envoie un email
     */
    private void sendEmail(String to, String subject, String text) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setTo(to);
            message.setSubject(subject);
            message.setText(text);
            message.setFrom("noreply@reporting.com"); // Configurer dans application.properties
            
            mailSender.send(message);
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email à {}: {}", to, e.getMessage());
            throw new RuntimeException("Erreur lors de l'envoi de l'email", e);
        }
    }

    /**
     * Crée une notification in-app (à stocker en base de données si nécessaire)
     */
    public void createInAppNotification(User user, String title, String message, String type) {
        // TODO: Implémenter le stockage des notifications in-app
        log.info("Notification in-app pour {}: {} - {}", user.getEmail(), title, message);
    }
}
