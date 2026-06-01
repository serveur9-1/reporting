package com.example.reporting.repository;

import com.example.reporting.entity.SmtpConfig;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SmtpConfigRepository extends JpaRepository<SmtpConfig, String> {
}
