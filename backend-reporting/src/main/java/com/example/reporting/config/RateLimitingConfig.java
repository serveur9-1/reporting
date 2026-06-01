package com.example.reporting.config;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Configuration du rate limiting (ET-016)
 * Limite les requêtes API pour éviter les abus
 */
@Configuration
public class RateLimitingConfig {

    // Stockage des buckets par utilisateur/IP
    private final Map<String, Bucket> cache = new ConcurrentHashMap<>();

    /**
     * Crée ou récupère un bucket pour un identifiant (user ID ou IP)
     */
    public Bucket resolveBucket(String identifier) {
        return cache.computeIfAbsent(identifier, key -> createNewBucket());
    }

    /**
     * Crée un nouveau bucket avec limite de 100 requêtes par minute
     */
    private Bucket createNewBucket() {
        Bandwidth limit = Bandwidth.simple(100, Duration.ofMinutes(1));
        return Bucket.builder()
                .addLimit(limit)
                .build();
    }

    /**
     * Vérifie si une requête peut être traitée
     */
    public boolean tryConsume(String identifier) {
        Bucket bucket = resolveBucket(identifier);
        return bucket.tryConsume(1);
    }
}
