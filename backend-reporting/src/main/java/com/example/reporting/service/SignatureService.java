package com.example.reporting.service;

import com.example.reporting.entity.User;
import com.example.reporting.entity.UserSignature;
import com.example.reporting.repository.UserSignatureRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SignatureService {

    private final UserSignatureRepository signatureRepository;

    /**
     * Crée ou met à jour une signature pour un utilisateur
     */
    @Transactional
    public UserSignature saveSignature(User user, String signatureImage, String signatureType, Boolean isDefault) {
        // Si c'est la signature par défaut, désactiver les autres
        if (Boolean.TRUE.equals(isDefault)) {
            signatureRepository.findByUserAndIsDefaultTrue(user)
                    .ifPresent(existing -> {
                        existing.setIsDefault(false);
                        signatureRepository.save(existing);
                    });
        }

        UserSignature signature = new UserSignature();
        signature.setUser(user);
        signature.setSignatureImage(signatureImage);
        signature.setSignatureType(signatureType != null ? signatureType : "image");
        signature.setIsDefault(isDefault != null ? isDefault : false);
        signature.setIsActive(true);

        return signatureRepository.save(signature);
    }

    /**
     * Récupère la signature par défaut d'un utilisateur
     */
    public UserSignature getDefaultSignature(User user) {
        return signatureRepository.findByUserAndIsDefaultTrue(user)
                .orElse(null);
    }

    /**
     * Récupère toutes les signatures actives d'un utilisateur
     */
    public List<UserSignature> getUserSignatures(User user) {
        return signatureRepository.findByUserAndIsActiveTrue(user);
    }

    /**
     * Désactive une signature
     */
    @Transactional
    public void deactivateSignature(UUID signatureId, User user) {
        signatureRepository.findById(signatureId)
                .filter(sig -> sig.getUser().getId().equals(user.getId()))
                .ifPresent(signature -> {
                    signature.setIsActive(false);
                    signatureRepository.save(signature);
                });
    }
}
