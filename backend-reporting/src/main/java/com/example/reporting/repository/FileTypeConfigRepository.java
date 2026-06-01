package com.example.reporting.repository;

import com.example.reporting.entity.FileTypeConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface FileTypeConfigRepository extends JpaRepository<FileTypeConfig, UUID> {
    Optional<FileTypeConfig> findByName(String name);
    boolean existsByName(String name);
    Optional<FileTypeConfig> findByCode(String code);
}
