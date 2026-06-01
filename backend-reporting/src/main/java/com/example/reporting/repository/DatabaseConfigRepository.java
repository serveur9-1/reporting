package com.example.reporting.repository;

import com.example.reporting.entity.DatabaseConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface DatabaseConfigRepository extends JpaRepository<DatabaseConfig, UUID> {
    List<DatabaseConfig> findByIsActiveTrue();
}
