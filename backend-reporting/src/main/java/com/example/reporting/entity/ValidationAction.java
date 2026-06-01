package com.example.reporting.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "validation_actions")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ValidationAction {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "validation_id", nullable = false)
    private Validation validation;

    @Column(name = "step_number", nullable = false)
    private Integer stepNumber;

    @Column(nullable = false, length = 50)
    private String action;

    @Column(columnDefinition = "TEXT")
    private String comment;

    @ManyToOne
    @JoinColumn(name = "validator_id")
    private User validator;

    @Column(name = "validator_name")
    private String validatorName;

    @Column(name = "signature_id")
    private UUID signatureId; // Référence à la signature utilisée

    @Column(name = "signature_image", columnDefinition = "TEXT")
    private String signatureImage; // Image de signature (base64) au moment de l'action

    @Column(name = "request_modifications")
    private Boolean requestModifications = false;

    @Column(name = "modification_notes", columnDefinition = "TEXT")
    private String modificationNotes;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "signature_position", columnDefinition = "jsonb")
    private Map<String, Object> signaturePosition;
    // Structure : { "page": 1, "x": 0.72, "y": 0.85, "width": 0.15 }
    // x, y, width = fractions de la taille de la page PDF (0.0 à 1.0)

    public Map<String, Object> getSignaturePosition() { return signaturePosition; }
    public void setSignaturePosition(Map<String, Object> signaturePosition) { this.signaturePosition = signaturePosition; }

    @CreationTimestamp
    @Column(name = "action_date")
    private LocalDateTime actionDate;
}
