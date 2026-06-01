package com.example.reporting.entity;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

/**
 * Configuration SMTP globale de l'application (une seule ligne, id fixe "default").
 */
@Entity
@Table(name = "smtp_config")
@Data
@NoArgsConstructor
public class SmtpConfig {

    @Id
    private String id = "default";

    private String host;
    private Integer port = 587;
    private String username;

    @Column(name = "password_enc")
    private String passwordEnc;

    @Column(name = "from_email")
    private String fromEmail;

    @Column(name = "from_name")
    private String fromName;

    @Column(name = "enable_tls")
    private Boolean enableTls = true;

    @Column(name = "enable_ssl")
    private Boolean enableSsl = false;

    private Boolean enabled = false;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // Manual getters/setters (Lombok workaround)
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }
    public Integer getPort() { return port; }
    public void setPort(Integer port) { this.port = port; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPasswordEnc() { return passwordEnc; }
    public void setPasswordEnc(String passwordEnc) { this.passwordEnc = passwordEnc; }
    public String getFromEmail() { return fromEmail; }
    public void setFromEmail(String fromEmail) { this.fromEmail = fromEmail; }
    public String getFromName() { return fromName; }
    public void setFromName(String fromName) { this.fromName = fromName; }
    public Boolean getEnableTls() { return enableTls; }
    public void setEnableTls(Boolean enableTls) { this.enableTls = enableTls; }
    public Boolean getEnableSsl() { return enableSsl; }
    public void setEnableSsl(Boolean enableSsl) { this.enableSsl = enableSsl; }
    public Boolean getEnabled() { return enabled; }
    public void setEnabled(Boolean enabled) { this.enabled = enabled; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
