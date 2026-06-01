package com.example.reporting.repository;

import com.example.reporting.entity.IdpConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface IdpConfigRepository extends JpaRepository<IdpConfig, UUID> {
    List<IdpConfig> findByIsActiveTrue();
}
