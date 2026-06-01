package com.example.reporting.config;

import com.example.reporting.entity.FileTypeConfig;
import com.example.reporting.entity.User;
import com.example.reporting.repository.FileTypeConfigRepository;
import com.example.reporting.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Additive initializer: creates OR updates the "Relevé SWIFT" FileTypeConfig on every startup.
 *
 * Unlike DataSeeder (which runs only on an empty database), this initializer
 * is safe to run against an existing populated database.
 *
 * On every startup it ensures:
 *  - The config exists (creates it if not)
 *  - validationRules.parser = "swift_mt950" is present (adds it if missing)
 *  - code = RELEVE_SWIFT is set (sets it if missing)
 *  - columnDefs are present (adds them if missing)
 *
 * The "Relevé SWIFT" config:
 *  - code    = RELEVE_SWIFT  (SQL identifier: FROM "RELEVE_SWIFT")
 *  - formats = xlsx, xls
 *  - parser  = swift_mt950  (triggers SwiftMt950ParserService in FileUploadService)
 *  - protected = true (cannot be deleted from the UI)
 */
@Slf4j
@Component
@Order(2)
@RequiredArgsConstructor
public class SwiftMt950ConfigInitializer implements CommandLineRunner {

    private final FileTypeConfigRepository fileTypeConfigRepository;
    private final UserRepository userRepository;

    @Override
    @Transactional
    public void run(String... args) {
        log.info("SwiftMt950ConfigInitializer: vérification de la configuration 'Relevé SWIFT'...");

        Optional<FileTypeConfig> existing = fileTypeConfigRepository.findByName("Relevé SWIFT");

        if (existing.isPresent()) {
            // Config exists — ensure it has the parser key and code.
            // IMPORTANT: always create a NEW HashMap so Hibernate detects the field change
            // (modifying the existing map in-place leaves the same object reference,
            //  which Hibernate may silently ignore in dirty checking for JSON columns).
            FileTypeConfig config = existing.get();
            boolean changed = false;

            Map<String, Object> existingRules = config.getValidationRules();
            log.info("SwiftMt950ConfigInitializer: validationRules existantes = {}", existingRules);

            // Build a fresh copy of the rules map
            Map<String, Object> newRules = new HashMap<>();
            if (existingRules != null) newRules.putAll(existingRules);

            if (!"swift_mt950".equals(newRules.get("parser"))) {
                newRules.put("parser", "swift_mt950");
                changed = true;
            }
            // Always refresh columnDefs to ensure format annotations (e.g. YYYY-MM-DD) are current
            newRules.put("columnDefs", buildColumnDefs());
            changed = true;

            if (config.getCode() == null || config.getCode().trim().isEmpty()) {
                config.setCode("RELEVE_SWIFT");
                changed = true;
            }
            if (config.getExtensions() == null || config.getExtensions().isEmpty()) {
                config.setExtensions(List.of("xlsx", "xls"));
                changed = true;
            }

            if (changed) {
                config.setValidationRules(newRules); // NEW reference — Hibernate detects change
                fileTypeConfigRepository.save(config);
                fileTypeConfigRepository.flush();
                log.info("FileTypeConfig 'Relevé SWIFT' mis à jour avec parser=swift_mt950.");
            } else {
                log.info("FileTypeConfig 'Relevé SWIFT' déjà correctement configuré (parser=swift_mt950).");
            }
            return;
        }

        // Config doesn't exist — create it
        User admin = userRepository.findByEmail("admin@baci.ci").orElse(null);

        FileTypeConfig config = new FileTypeConfig();
        config.setName("Relevé SWIFT");
        config.setCode("RELEVE_SWIFT");
        config.setExtensions(List.of("xlsx", "xls"));
        config.setValidationRules(buildValidationRules());
        config.setMappings(Map.of());
        config.setProtected(true);
        config.setCreatedBy(admin);

        fileTypeConfigRepository.save(config);
        log.info("FileTypeConfig 'Relevé SWIFT' (code: RELEVE_SWIFT) créé avec succès.");
    }

    private Map<String, Object> buildValidationRules() {
        Map<String, Object> rules = new HashMap<>();

        // Marker that triggers SwiftMt950ParserService in FileUploadService
        rules.put("parser", "swift_mt950");

        // Column definitions — used by CalculationSqlService when no imports exist yet
        rules.put("columnDefs", buildColumnDefs());

        return rules;
    }

    private List<Map<String, Object>> buildColumnDefs() {
        List<Map<String, Object>> defs = new ArrayList<>();

        // Sheet / file metadata
        defs.add(col("feuille",           "text",    "Nom de la feuille Excel (banque_date)"));
        defs.add(col("fichier",           "text",    "Nom du fichier Excel source"));
        defs.add(col("banque",            "text",    "Identifiant de la banque (extrait du nom de feuille)"));
        defs.add(col("date_releve",       "date",    "Date du relevé (YYYY-MM-DD, extraite du nom de feuille)"));

        // SWIFT envelope / header
        defs.add(col("expediteur_bic",    "text",    "BIC de l'expéditeur (bloc SWIFT)"));
        defs.add(col("destinataire_bic",  "text",    "BIC du destinataire"));
        defs.add(col("destinataire",      "text",    "Nom complet du destinataire"));
        defs.add(col("reference_message", "text",    "Référence du message (en-tête Excel)"));
        defs.add(col("reference_f20",     "text",    "Référence transaction :20:"));
        defs.add(col("compte",            "text",    "Numéro de compte :25:"));
        defs.add(col("devise",            "text",    "Devise du compte (3 lettres ISO)"));

        // Opening balance :60F:/:60M:
        defs.add(col("solde_ouverture_sens",    "text",    "Sens solde ouverture (C=crédit, D=débit)"));
        defs.add(col("solde_ouverture_date",    "date",    "Date du solde d'ouverture"));
        defs.add(col("solde_ouverture_montant", "decimal", "Montant du solde d'ouverture"));

        // Closing balance :62F:/:62M:
        defs.add(col("solde_cloture_sens",    "text",    "Sens solde de clôture (C=crédit, D=débit)"));
        defs.add(col("solde_cloture_date",    "date",    "Date du solde de clôture"));
        defs.add(col("solde_cloture_montant", "decimal", "Montant du solde de clôture"));

        // Transaction fields from :61:
        defs.add(col("date_valeur",         "date",    "Date valeur de la transaction (YYMMDD → YYYY-MM-DD)"));
        defs.add(col("date_comptable",      "date",    "Date comptable si différente de la date valeur"));
        defs.add(col("sens",                "text",    "C=Crédit, D=Débit, RC=Reversal Crédit, RD=Reversal Débit"));
        defs.add(col("montant",             "decimal", "Montant de la transaction"));
        defs.add(col("type_transaction",    "text",    "Code SWIFT de type de transaction (4 caractères, ex: SFTR, NTRF)"));
        defs.add(col("code_identification", "text",    "Référence banque après // dans :61:"));
        defs.add(col("reference_donneur",   "text",    "Référence donneur d'ordre (2ème ligne de :61:)"));
        defs.add(col("reference_banque",    "text",    "Référence banque (3ème ligne de :61:)"));
        defs.add(col("detail",              "text",    "Libellé de la transaction (:86: Information to Account Owner)"));

        return defs;
    }

    private Map<String, Object> col(String name, String type, String description) {
        Map<String, Object> def = new LinkedHashMap<>();
        def.put("name", name);
        def.put("type", type);
        def.put("required", false);
        def.put("description", description);
        // Date columns produced by the SWIFT parser are always ISO YYYY-MM-DD
        if ("date".equals(type)) {
            def.put("format", "YYYY-MM-DD");
        }
        return def;
    }
}
