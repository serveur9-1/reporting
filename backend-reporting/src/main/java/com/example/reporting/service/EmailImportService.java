package com.example.reporting.service;

import com.example.reporting.entity.EmailImportConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.EmailImportConfigRepository;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import jakarta.mail.*;
import jakarta.mail.internet.MimeMultipart;
import jakarta.mail.internet.InternetAddress;
import java.io.InputStream;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class EmailImportService {
    private static final Logger log = LoggerFactory.getLogger(EmailImportService.class);

    private final EmailImportConfigRepository configRepository;
    private final ImportRepository importRepository;
    private final FileUploadService fileUploadService;

    /**
     * Importe les fichiers depuis un email configuré
     */
    public List<Import> importFromEmail(UUID configId, User user) {
        EmailImportConfig config = configRepository.findById(configId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration email non trouvée"));

        if (config.getIsActive() == null || !config.getIsActive()) {
            throw new IllegalStateException("La configuration email n'est pas active");
        }

        List<Import> imports = new ArrayList<>();

        try {
            // Se connecter à la boîte email
            Session session = createEmailSession(config);
            Store store = session.getStore("imaps");
            store.connect(config.getEmailAddress(), decryptPassword(config.getEmailPasswordEncrypted()));

            // Ouvrir la boîte de réception
            Folder inbox = store.getFolder("INBOX");
            inbox.open(Folder.READ_ONLY);

            // Récupérer les messages
            Message[] messages = inbox.getMessages();
            
            for (Message message : messages) {
                try {
                    // Appliquer les filtres (EP-031, EP-032)
                    if (shouldProcessMessage(message, config)) {
                        List<Import> messageImports = processEmailMessage(message, config, user);
                        imports.addAll(messageImports);
                    }
                } catch (Exception e) {
                    log.error("Erreur lors du traitement d'un email: {}", e.getMessage());
                }
            }

            inbox.close(false);
            store.close();

            // Mettre à jour la date de dernière synchronisation
            config.setLastSync(LocalDateTime.now());
            configRepository.save(config);

        } catch (Exception e) {
            log.error("Erreur lors de l'import depuis email: {}", e.getMessage());
            throw new RuntimeException("Erreur lors de l'import depuis email", e);
        }

        return imports;
    }

    /**
     * Traite un message email et extrait les fichiers
     */
    private List<Import> processEmailMessage(Message message, EmailImportConfig config, User user) throws Exception {
        List<Import> imports = new ArrayList<>();

        if (message.getContent() instanceof MimeMultipart) {
            MimeMultipart multipart = (MimeMultipart) message.getContent();
            
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart bodyPart = multipart.getBodyPart(i);
                
                if (Part.ATTACHMENT.equalsIgnoreCase(bodyPart.getDisposition()) || 
                    bodyPart.getFileName() != null) {
                    
                    String fileName = bodyPart.getFileName();
                    if (fileName != null && matchesFileType(fileName, config.getFileType())) {
                        InputStream fileStream = bodyPart.getInputStream();
                        
                        // Créer un MultipartFile simulé ou utiliser directement le stream
                        // Pour simplifier, on utilise FileUploadService avec un wrapper
                        Import importEntity = processAttachment(fileName, fileStream, user);
                        if (importEntity != null) {
                            imports.add(importEntity);
                        }
                    }
                }
            }
        }

        return imports;
    }

    /**
     * Traite une pièce jointe
     */
    private Import processAttachment(String fileName, InputStream fileStream, User user) {
        try {
            // Convertir InputStream en byte array pour FileUploadService
            // Note: FileUploadService attend un MultipartFile, donc on doit adapter
            // Pour l'instant, on crée directement l'Import
            byte[] fileBytes = fileStream.readAllBytes();
            
            // Utiliser FileUploadService si possible, sinon créer directement
            // TODO: Adapter FileUploadService pour accepter InputStream
            Import importEntity = new Import();
            importEntity.setFileName(fileName);
            importEntity.setFileType(getFileExtension(fileName));
            importEntity.setImportedBy(user);
            importEntity.setImportDate(LocalDateTime.now());
            importEntity.setStatus("completed");
            
            // Parser le fichier selon son type
            // Pour l'instant, on stocke juste les métadonnées
            // TODO: Parser réellement le fichier
            
            return importRepository.save(importEntity);
        } catch (Exception e) {
            log.error("Erreur lors du traitement de la pièce jointe {}: {}", fileName, e.getMessage());
            return null;
        }
    }

    /**
     * Crée une session email
     */
    private Session createEmailSession(EmailImportConfig config) {
        Properties props = new Properties();
        props.put("mail.store.protocol", "imaps");
        props.put("mail.imaps.host", extractHostFromEmail(config.getEmailAddress()));
        props.put("mail.imaps.port", "993");
        props.put("mail.imaps.ssl.enable", "true");

        return Session.getDefaultInstance(props, null);
    }

    /**
     * Extrait l'hôte depuis l'adresse email
     */
    private String extractHostFromEmail(String email) {
        // Simplifié: utiliser Gmail par défaut, ou extraire depuis le domaine
        if (email.contains("@gmail.com")) {
            return "imap.gmail.com";
        } else if (email.contains("@outlook.com") || email.contains("@hotmail.com")) {
            return "imap-mail.outlook.com";
        } else {
            // Extraire le domaine
            String domain = email.substring(email.indexOf("@") + 1);
            return "imap." + domain;
        }
    }

    /**
     * Vérifie si le fichier correspond au type configuré
     */
    private boolean matchesFileType(String fileName, String fileType) {
        if (fileType == null || fileType.isEmpty()) {
            return true; // Accepter tous les types si non spécifié
        }

        String extension = getFileExtension(fileName);
        return fileType.equalsIgnoreCase(extension);
    }

    private String getFileExtension(String fileName) {
        int lastDot = fileName.lastIndexOf('.');
        if (lastDot > 0 && lastDot < fileName.length() - 1) {
            return fileName.substring(lastDot + 1).toLowerCase();
        }
        return "";
    }

    /**
     * Vérifie si un message doit être traité selon les filtres configurés (EP-031, EP-032)
     */
    private boolean shouldProcessMessage(Message message, EmailImportConfig config) throws Exception {
        // Filtre sur le sujet (EP-031)
        if (config.getSubjectFilter() != null && !config.getSubjectFilter().isEmpty()) {
            String subject = message.getSubject();
            if (subject == null || !subject.contains(config.getSubjectFilter())) {
                return false;
            }
        }

        // Filtre sur l'expéditeur (EP-032)
        if (config.getSenderFilter() != null && !config.getSenderFilter().isEmpty()) {
            Address[] fromAddresses = message.getFrom();
            if (fromAddresses == null || fromAddresses.length == 0) {
                return false;
            }
            
            String senderEmail = ((InternetAddress) fromAddresses[0]).getAddress();
            if (!senderEmail.contains(config.getSenderFilter())) {
                return false;
            }
        }

        return true;
    }

    /**
     * Déchiffre le mot de passe (simplifié - utiliser un vrai chiffrement en production)
     */
    private String decryptPassword(String encryptedPassword) {
        // TODO: Implémenter un vrai déchiffrement
        // Pour l'instant, retourner tel quel (non sécurisé!)
        return encryptedPassword;
    }
}
