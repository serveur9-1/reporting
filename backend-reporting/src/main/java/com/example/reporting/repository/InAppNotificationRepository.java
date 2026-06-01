package com.example.reporting.repository;

import com.example.reporting.entity.InAppNotification;
import com.example.reporting.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

public interface InAppNotificationRepository extends JpaRepository<InAppNotification, UUID> {

    List<InAppNotification> findByUserOrderByCreatedAtDesc(User user);

    @Query("SELECT COUNT(n) FROM InAppNotification n WHERE n.user = :user AND n.isRead = false")
    long countUnreadByUser(User user);

    @Modifying
    @Transactional
    @Query("UPDATE InAppNotification n SET n.isRead = true WHERE n.user = :user")
    void markAllReadByUser(User user);
}
