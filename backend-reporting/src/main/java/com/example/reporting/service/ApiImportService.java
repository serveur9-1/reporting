package com.example.reporting.service;

import com.example.reporting.entity.ApiConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.ApiConfigRepository;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.util.*;
import java.util.Base64;

@Service
@RequiredArgsConstructor
public class ApiImportService {
    private static final Logger log = LoggerFactory.getLogger(ApiImportService.class);

    private final ApiConfigRepository configRepository;
    private final ImportRepository importRepository;
    private final RestTemplate restTemplate = new RestTemplate();

    /**
     * Importe des données depuis une API externe avec retry automatique (EP-023)
     */
    public Import importFromApi(UUID configId, String endpoint, Map<String, String> params, User user) {
        ApiConfig config = configRepository.findById(configId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration API non trouvée"));

        if (config.getIsActive() == null || !config.getIsActive()) {
            throw new IllegalStateException("La configuration API n'est pas active");
        }

        int maxRetries = 3;
        int retryDelay = 1000; // 1 seconde entre les tentatives
        Exception lastException = null;

        for (int attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                // Construire l'URL
                String url = buildUrl(config.getBaseUrl(), endpoint, params);

                // Créer les headers
                HttpHeaders headers = createHeaders(config);

                // Faire la requête
                HttpEntity<String> entity = new HttpEntity<>(headers);
                ResponseEntity<Object> response = restTemplate.exchange(
                        url, HttpMethod.GET, entity, Object.class
                );

                // Traiter la réponse selon le Content-Type
                String contentType = response.getHeaders().getFirst("Content-Type");
                Object responseData = response.getBody();
                List<Map<String, Object>> data;
                
                if (contentType != null && contentType.contains("xml")) {
                    // Support XML (EP-020)
                    data = convertXmlToData(responseData != null ? responseData.toString() : "");
                } else {
                    // Support JSON (par défaut)
                    data = convertResponseToData(responseData);
                }

                // Créer l'import
                Import importEntity = new Import();
                importEntity.setFileName("api_import_" + LocalDateTime.now() + ".json");
                importEntity.setFileType("api");
                importEntity.setData(data);
                importEntity.setRowCount(data.size());
                importEntity.setColumnCount(data.isEmpty() ? 0 : data.get(0).size());
                importEntity.setImportedBy(user);
                importEntity.setImportDate(LocalDateTime.now());
                importEntity.setStatus("completed");

                // Mettre à jour la date d'utilisation
                config.setLastUsed(LocalDateTime.now());
                configRepository.save(config);

                return importRepository.save(importEntity);
            } catch (Exception e) {
                lastException = e;
                log.warn("Tentative {} échouée pour l'import API {}: {}", attempt, configId, e.getMessage());
                
                if (attempt < maxRetries) {
                    try {
                        Thread.sleep(retryDelay * attempt); // Délai progressif
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        throw new RuntimeException("Import interrompu", ie);
                    }
                }
            }
        }

        // Toutes les tentatives ont échoué
        log.error("Échec de l'import API après {} tentatives: {}", maxRetries, lastException != null ? lastException.getMessage() : "Erreur inconnue");
        throw new RuntimeException("Erreur lors de l'import depuis API après " + maxRetries + " tentatives: " + 
            (lastException != null ? lastException.getMessage() : "Erreur inconnue"), lastException);
    }

    /**
     * Construit l'URL complète
     */
    private String buildUrl(String baseUrl, String endpoint, Map<String, String> params) {
        String url = baseUrl;
        if (!url.endsWith("/") && !endpoint.startsWith("/")) {
            url += "/";
        }
        url += endpoint;

        if (params != null && !params.isEmpty()) {
            StringBuilder queryString = new StringBuilder("?");
            params.forEach((key, value) -> 
                queryString.append(key).append("=").append(value).append("&")
            );
            url += queryString.toString();
            if (url.endsWith("&")) {
                url = url.substring(0, url.length() - 1);
            }
        }

        return url;
    }

    /**
     * Crée les headers HTTP avec authentification
     */
    private HttpHeaders createHeaders(ApiConfig config) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        // Ajouter les headers personnalisés
        if (config.getHeaders() != null) {
            config.getHeaders().forEach((key, value) -> 
                headers.set(key, String.valueOf(value))
            );
        }

        // Gérer l'authentification
        String authType = config.getAuthType();
        switch (authType) {
            case "api_key" -> headers.set("X-API-Key", decryptPassword(config.getApiKeyEncrypted()));
            case "bearer" -> headers.setBearerAuth(decryptPassword(config.getApiKeyEncrypted()));
            case "basic" -> {
                String credentials = config.getUsername() + ":" + decryptPassword(config.getPasswordEncrypted());
                String encoded = Base64.getEncoder().encodeToString(credentials.getBytes());
                headers.set("Authorization", "Basic " + encoded);
            }
        }

        return headers;
    }

    /**
     * Convertit la réponse API en format de données (support JSON et XML - EP-020)
     */
    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> convertResponseToData(Object responseData) {
        List<Map<String, Object>> data = new ArrayList<>();

        if (responseData instanceof List) {
            for (Object item : (List<?>) responseData) {
                if (item instanceof Map) {
                    data.add((Map<String, Object>) item);
                }
            }
        } else if (responseData instanceof Map) {
            Map<String, Object> map = (Map<String, Object>) responseData;
            
            // Chercher une clé commune comme "data", "results", "items"
            Object dataKey = map.get("data");
            if (dataKey == null) dataKey = map.get("results");
            if (dataKey == null) dataKey = map.get("items");
            
            if (dataKey instanceof List) {
                for (Object item : (List<?>) dataKey) {
                    if (item instanceof Map) {
                        data.add((Map<String, Object>) item);
                    }
                }
            } else {
                // Si pas de liste, utiliser le map directement
                data.add(map);
            }
        }

        return data;
    }

    /**
     * Convertit XML en format de données (EP-020)
     */
    private List<Map<String, Object>> convertXmlToData(String xmlContent) {
        List<Map<String, Object>> data = new ArrayList<>();
        
        try {
            // Utiliser Jackson XML ou JAXB pour parser le XML
            // Pour l'instant, conversion basique
            // TODO: Implémenter avec Jackson XML ou JAXB pour support complet
            log.warn("Support XML non encore implémenté complètement - conversion basique pour: {}", xmlContent.substring(0, Math.min(100, xmlContent.length())));
            // Placeholder: dans une vraie implémentation, parser le XML ici
        } catch (Exception e) {
            log.error("Erreur lors de la conversion XML: {}", e.getMessage());
        }
        
        return data;
    }

    /**
     * Déchiffre le mot de passe (simplifié)
     */
    private String decryptPassword(String encryptedPassword) {
        // TODO: Implémenter un vrai déchiffrement
        return encryptedPassword;
    }
}
