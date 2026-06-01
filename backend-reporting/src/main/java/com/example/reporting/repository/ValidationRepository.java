package com.example.reporting.repository;

import com.example.reporting.entity.Validation;
import com.example.reporting.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ValidationRepository extends JpaRepository<Validation, UUID> {
    List<Validation> findByReportId(UUID reportId);
    List<Validation> findByStatus(String status);
    List<Validation> findBySubmittedBy(User user);
}
