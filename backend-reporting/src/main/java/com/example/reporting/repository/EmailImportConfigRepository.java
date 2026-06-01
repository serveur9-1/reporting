package com.example.reporting.repository;

import com.example.reporting.entity.EmailImportConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface EmailImportConfigRepository extends JpaRepository<EmailImportConfig, UUID> {
    List<EmailImportConfig> findByIsActiveTrue();
}
