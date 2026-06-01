package com.example.reporting.repository;

import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ImportRepository extends JpaRepository<Import, UUID> {
    Page<Import> findByImportedBy(User user, Pageable pageable);
    Page<Import> findByImportDateBetween(LocalDateTime start, LocalDateTime end, Pageable pageable);

    @Query(value = "SELECT DISTINCT file_type FROM imports WHERE status = 'completed' AND file_type IS NOT NULL ORDER BY file_type", nativeQuery = true)
    List<String> findDistinctFileTypes();

    @Query(value = "SELECT COUNT(*) FROM imports WHERE file_type = :fileType AND status = 'completed'", nativeQuery = true)
    long countByFileType(@Param("fileType") String fileType);

    @Query(value = "SELECT MAX(import_date) FROM imports WHERE file_type = :fileType AND status = 'completed'", nativeQuery = true)
    Optional<Object> findMaxImportDateByFileType(@Param("fileType") String fileType);

    @Query(value =
        "SELECT jsonb_object_keys(first_row) FROM " +
        "(SELECT data->0 AS first_row FROM imports " +
        " WHERE file_type = :fileType AND status = 'completed' AND data IS NOT NULL AND jsonb_array_length(data) > 0 " +
        " ORDER BY import_date DESC LIMIT 1) t",
        nativeQuery = true)
    List<String> findColumnsByFileType(@Param("fileType") String fileType);
}
