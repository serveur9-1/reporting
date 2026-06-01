package com.example.reporting.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "email_import_configs")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class EmailImportConfig {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(name = "email_address", nullable = false)
    private String emailAddress;

    @Column(name = "email_password_encrypted", columnDefinition = "TEXT")
    private String emailPasswordEncrypted;

    @Column(name = "file_type")
    private String fileType;

    @Column(name = "auto_import")
    private Boolean autoImport = false;

    private String schedule;

    @Column(name = "last_sync")
    private LocalDateTime lastSync;

    @Column(name = "is_active")
    private Boolean isActive = true;

    @Column(name = "subject_filter", length = 500)
    private String subjectFilter; // Filtre sur l'objet du message (EP-031)

    @Column(name = "sender_filter", length = 255)
    private String senderFilter; // Filtre sur l'expéditeur (EP-032)

    @ManyToOne
    @JoinColumn(name = "created_by")
    private User createdBy;

    @CreationTimestamp
    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // Getters/Setters manuels pour résoudre le problème Lombok
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmailAddress() { return emailAddress; }
    public void setEmailAddress(String emailAddress) { this.emailAddress = emailAddress; }
    public String getEmailPasswordEncrypted() { return emailPasswordEncrypted; }
    public void setEmailPasswordEncrypted(String emailPasswordEncrypted) { this.emailPasswordEncrypted = emailPasswordEncrypted; }
    public String getFileType() { return fileType; }
    public void setFileType(String fileType) { this.fileType = fileType; }
    public Boolean getAutoImport() { return autoImport; }
    public void setAutoImport(Boolean autoImport) { this.autoImport = autoImport; }
    public String getSchedule() { return schedule; }
    public void setSchedule(String schedule) { this.schedule = schedule; }
    public LocalDateTime getLastSync() { return lastSync; }
    public void setLastSync(LocalDateTime lastSync) { this.lastSync = lastSync; }
    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean isActive) { this.isActive = isActive; }
    public String getSubjectFilter() { return subjectFilter; }
    public void setSubjectFilter(String subjectFilter) { this.subjectFilter = subjectFilter; }
    public String getSenderFilter() { return senderFilter; }
    public void setSenderFilter(String senderFilter) { this.senderFilter = senderFilter; }
    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
