package com.example.reporting.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "notification_settings")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class NotificationSettings {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne
    @JoinColumn(name = "user_id", unique = true)
    private User user;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "email_notifications", columnDefinition = "jsonb")
    private Map<String, Object> emailNotifications;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "in_app_notifications", columnDefinition = "jsonb")
    private Map<String, Object> inAppNotifications;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "slack_notifications", columnDefinition = "jsonb")
    private Map<String, Object> slackNotifications;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
