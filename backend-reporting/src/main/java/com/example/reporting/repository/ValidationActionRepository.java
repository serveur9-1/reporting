package com.example.reporting.repository;

import com.example.reporting.entity.ValidationAction;
import com.example.reporting.entity.Validation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ValidationActionRepository extends JpaRepository<ValidationAction, UUID> {
    List<ValidationAction> findByValidation(Validation validation);
    List<ValidationAction> findByValidationId(UUID validationId);
    List<ValidationAction> findByValidationOrderByActionDateAsc(Validation validation);
    List<ValidationAction> findByValidationIdOrderByActionDateAsc(UUID validationId);
    List<ValidationAction> findByValidatorId(UUID validatorId);
}
