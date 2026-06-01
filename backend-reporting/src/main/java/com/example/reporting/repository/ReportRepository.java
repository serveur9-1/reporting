package com.example.reporting.repository;

import com.example.reporting.entity.Report;
import com.example.reporting.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Repository
public interface ReportRepository extends JpaRepository<Report, UUID> {
    Page<Report> findByGeneratedBy(User user, Pageable pageable);
    Page<Report> findByStatus(String status, Pageable pageable);
    List<Report> findByDateRangeStartBetween(LocalDate start, LocalDate end);

    // User-scoped queries (archived filter)
    Page<Report> findByGeneratedByAndArchivedOrderByGeneratedAtDesc(User user, boolean archived, Pageable pageable);

    // Admin queries (all users, archived filter)
    Page<Report> findByArchivedOrderByGeneratedAtDesc(boolean archived, Pageable pageable);

    // Search by template name — user-scoped
    @Query("SELECT r FROM Report r WHERE r.generatedBy = :user AND r.archived = :archived " +
           "AND LOWER(r.templateName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "ORDER BY r.generatedAt DESC")
    Page<Report> searchByUser(@Param("user") User user,
                               @Param("archived") boolean archived,
                               @Param("search") String search,
                               Pageable pageable);

    // Search by template name — admin (all users)
    @Query("SELECT r FROM Report r WHERE r.archived = :archived " +
           "AND LOWER(r.templateName) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "ORDER BY r.generatedAt DESC")
    Page<Report> searchAll(@Param("archived") boolean archived,
                            @Param("search") String search,
                            Pageable pageable);
}
