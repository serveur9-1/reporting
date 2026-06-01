package com.example.reporting.repository;

import com.example.reporting.entity.User;
import com.example.reporting.entity.UserSignature;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserSignatureRepository extends JpaRepository<UserSignature, UUID> {
    List<UserSignature> findByUserAndIsActiveTrue(User user);
    Optional<UserSignature> findByUserAndIsDefaultTrue(User user);
    Optional<UserSignature> findByUserIdAndIsDefaultTrue(UUID userId);
}
