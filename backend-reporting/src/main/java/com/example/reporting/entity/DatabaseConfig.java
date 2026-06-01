package com.example.reporting.entity;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "database_configs")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class DatabaseConfig {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, length = 50)
    private String type;

    @Column(nullable = false)
    private String host;

    @Column(nullable = false)
    private Integer port;

    @Column(nullable = false)
    private String database;

    @Column(nullable = false)
    private String username;

    @JsonAlias("password")
    @Column(name = "password_encrypted", nullable = false, columnDefinition = "TEXT")
    private String passwordEncrypted;

    @Column(columnDefinition = "TEXT")
    private String description;

    /** Activer SSL/TLS pour la connexion */
    @Column(name = "ssl", columnDefinition = "boolean not null default true")
    private Boolean ssl = true;

    @Column(name = "connection_timeout")
    private Integer connectionTimeout = 30;

    @Column(name = "is_active")
    private Boolean isActive = true;

    @Column(name = "last_tested")
    private LocalDateTime lastTested;

    /**
     * Tables sélectionnées comme sources de données.
     * Format : [{schema: "public", table: "forex_rates"}, ...]
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "selected_tables", columnDefinition = "jsonb")
    private List<Map<String, Object>> selectedTables;

    @ManyToOne
    @JoinColumn(name = "created_by")
    private User createdBy;

    @CreationTimestamp
    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // Getters/Setters manuels (contournement incompatibilité Lombok / Java 25)
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }
    public Integer getPort() { return port; }
    public void setPort(Integer port) { this.port = port; }
    public String getDatabase() { return database; }
    public void setDatabase(String database) { this.database = database; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPasswordEncrypted() { return passwordEncrypted; }
    public void setPasswordEncrypted(String passwordEncrypted) { this.passwordEncrypted = passwordEncrypted; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Boolean getSsl() { return ssl; }
    public void setSsl(Boolean ssl) { this.ssl = ssl; }
    public Integer getConnectionTimeout() { return connectionTimeout; }
    public void setConnectionTimeout(Integer connectionTimeout) { this.connectionTimeout = connectionTimeout; }
    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean isActive) { this.isActive = isActive; }
    public LocalDateTime getLastTested() { return lastTested; }
    public void setLastTested(LocalDateTime lastTested) { this.lastTested = lastTested; }
    public List<Map<String, Object>> getSelectedTables() { return selectedTables; }
    public void setSelectedTables(List<Map<String, Object>> selectedTables) { this.selectedTables = selectedTables; }
    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
