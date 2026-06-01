package com.example.reporting.repository;

import com.example.reporting.entity.ApiConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ApiConfigRepository extends JpaRepository<ApiConfig, UUID> {
    List<ApiConfig> findByIsActiveTrue();
}
