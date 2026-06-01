package com.example.reporting.repository;

import com.example.reporting.entity.Calculation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CalculationRepository extends JpaRepository<Calculation, UUID> {
    Optional<Calculation> findByName(String name);
    boolean existsByName(String name);
    List<Calculation> findByLinkedTemplate(String templateName);
}
