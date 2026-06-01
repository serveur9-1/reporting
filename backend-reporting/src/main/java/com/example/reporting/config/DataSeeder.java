package com.example.reporting.config;

import com.example.reporting.entity.*;
import com.example.reporting.repository.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Peuple la base de données avec des données de démonstration au premier démarrage.
 * Si reporting.seed.reset=true, vide d'abord la BD puis recrée tout.
 * Sinon, ne s'exécute que si aucun utilisateur n'existe encore.
 */
@Slf4j
@Component
@Order(1)
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final RoleRepository roleRepository;
    private final GroupRepository groupRepository;
    private final WorkflowRepository workflowRepository;
    private final FileTypeConfigRepository fileTypeConfigRepository;
    private final TemplateRepository templateRepository;
    private final CalculationRepository calculationRepository;
    private final ImportRepository importRepository;
    private final ReportRepository reportRepository;
    private final ValidationRepository validationRepository;
    private final ValidationActionRepository validationActionRepository;
    private final NotificationSettingsRepository notificationSettingsRepository;
    private final UserSignatureRepository userSignatureRepository;
    private final AuditLogRepository auditLogRepository;
    private final EmailImportConfigRepository emailImportConfigRepository;
    private final ApiConfigRepository apiConfigRepository;
    private final DatabaseConfigRepository databaseConfigRepository;
    private final IdpConfigRepository idpConfigRepository;
    private final PasswordEncoder passwordEncoder;

    @PersistenceContext
    private EntityManager entityManager;

    @Value("${reporting.seed.reset:false}")
    private boolean seedReset;

    @Override
    @Transactional
    public void run(String... args) {
        if (seedReset) {
            log.info("Vidage de la base de données (reporting.seed.reset=true)...");
            clearDatabase();
        } else if (userRepository.count() > 0) {
            log.info("Base déjà peuplée, skip du seed.");
            return;
        }
        log.info("Peuplement initial de la base de données...");

        User admin = createUsers();
        User declarant = userRepository.findByEmail("user@baci.ci").orElseThrow();
        User validatorUser = userRepository.findByEmail("validateur@baci.ci").orElseThrow();

        createProfiles(admin);
        createRoles(admin);
        createGroups(admin);
        Workflow workflow = createWorkflows(admin);
        createFileTypeConfigs(admin);
        createTemplatesAndCalculations(admin);

        createImports(declarant, admin);
        List<Report> reports = createReports(declarant);
        List<Validation> validations = createValidations(workflow, reports, declarant, validatorUser, admin);
        createValidationActions(validations, validatorUser, admin);
        createNotificationSettings(admin, declarant, validatorUser);
        createUserSignatures(admin);
        createAuditLogs(admin, declarant);

        log.info("Peuplement terminé.");
    }

    /** Vide toutes les tables dans l'ordre des clés étrangères. */
    private void clearDatabase() {
        validationActionRepository.deleteAll();
        validationRepository.deleteAll();
        reportRepository.deleteAll();
        importRepository.deleteAll();
        auditLogRepository.deleteAll();
        notificationSettingsRepository.deleteAll();
        userSignatureRepository.deleteAll();
        calculationRepository.deleteAll();
        templateRepository.deleteAll();
        fileTypeConfigRepository.deleteAll();
        workflowRepository.deleteAll();
        emailImportConfigRepository.deleteAll();
        apiConfigRepository.deleteAll();
        databaseConfigRepository.deleteAll();
        idpConfigRepository.deleteAll();
        roleRepository.deleteAll();
        groupRepository.deleteAll();
        profileRepository.deleteAll();
        userRepository.deleteAll();
        entityManager.flush();
        entityManager.clear();
        log.info("Base vidée.");
    }

    private User createUsers() {
        String encodedPassword = passwordEncoder.encode("admin123");
        User admin = new User();
        admin.setEmail("admin@baci.ci");
        admin.setPasswordHash(encodedPassword);
        admin.setName("Administrateur");
        admin.setRole("admin");
        admin.setIsActive(true);
        admin.setProfileData(null);
        admin = userRepository.save(admin);

        User validator = new User();
        validator.setEmail("validateur@baci.ci");
        validator.setPasswordHash(passwordEncoder.encode("valid123"));
        validator.setName("Validateur");
        validator.setRole("validator");
        validator.setIsActive(true);
        validator.setProfileData(null);
        userRepository.save(validator);

        User user = new User();
        user.setEmail("user@baci.ci");
        user.setPasswordHash(passwordEncoder.encode("user123"));
        user.setName("Utilisateur déclarant");
        user.setRole("user");
        user.setIsActive(true);
        user.setProfileData(null);
        userRepository.save(user);

        log.info("3 utilisateurs créés (admin@baci.ci / admin123, validateur / valid123, user / user123)");
        return admin;
    }

    private void createProfiles(User admin) {
        Profile p = new Profile();
        p.setUser(admin);
        p.setDisplayName("Administrateur BCEAO Reporting");
        p.setDepartment("Reporting");
        profileRepository.save(p);
    }

    private void createRoles(User admin) {
        List<String> adminPermissions = List.of(
                "config:read", "config:write", "config:databases:read", "config:databases:write",
                "config:file-types:read", "config:file-types:write", "config:templates:read", "config:templates:write",
                "config:workflows:read", "config:workflows:write", "config:notifications:read", "config:notifications:write",
                "config:calculations:read", "config:calculations:write", "config:roles:read", "config:roles:write",
                "config:groups:read", "config:groups:write", "security:users:read", "security:users:write",
                "security:groups:read", "security:groups:write", "security:roles:read", "security:roles:write"
        );
        String[][] roles = {
                {"admin", "Administrateur", "Accès complet au paramétrage et à la gestion"},
                {"validator", "Validateur", "Validation des rapports"},
                {"user", "Utilisateur", "Déclaration et génération de rapports"}
        };
        for (String[] r : roles) {
            Role role = new Role();
            role.setId(r[0]);
            role.setName(r[1]);
            role.setDescription(r[2]);
            role.setPermissions("admin".equals(r[0]) ? adminPermissions : List.of());
            role.setCreatedBy(admin);
            roleRepository.save(role);
        }
        log.info("Rôles config créés (permissions admin liées).");
    }

    private void createGroups(User admin) {
        Group g = new Group();
        g.setId("reporting-users");
        g.setName("Utilisateurs Reporting");
        g.setDescription("Groupe par défaut pour les déclarants");
        g.setMembers(new ArrayList<>());
        g.setCreatedBy(admin);
        groupRepository.save(g);
        log.info("Groupes config créés.");
    }

    private Workflow createWorkflows(User admin) {
        List<Map<String, Object>> steps = List.of(
                Map.of("order", 1, "name", "Soumission", "role", "user"),
                Map.of("order", 2, "name", "Validation", "role", "validator"),
                Map.of("order", 3, "name", "Approbation finale", "role", "admin")
        );
        Workflow w = new Workflow();
        w.setId("validation-standard");
        w.setName("Circuit de validation standard");
        w.setDescription("Soumission → Validation → Approbation");
        w.setSteps(steps);
        w.setIsActive(true);
        w.setCreatedBy(admin);
        w = workflowRepository.save(w);
        log.info("Workflow de validation créé.");
        return w;
    }

    private void createFileTypeConfigs(User admin) {
        // Types génériques
        String[] types = {"CSV", "XLSX", "JSON", "PDF"};
        for (String name : types) {
            FileTypeConfig c = new FileTypeConfig();
            c.setName(name);
            c.setExtensions(List.of(name.toLowerCase()));
            c.setValidationRules(Map.of());
            c.setMappings(Map.of());
            c.setCreatedBy(admin);
            fileTypeConfigRepository.save(c);
        }

        // Configuration EURX — protégée par défaut, non supprimable
        List<Map<String, Object>> eurxColumnDefs = List.of(
            Map.of("name", "RIC",  "required", true,  "type", "text",    "description", "Reuters Instrument Code"),
            Map.of("name", "Bid",  "required", true,  "type", "decimal", "format", "dot", "description", "Prix acheteur"),
            Map.of("name", "Ask",  "required", true,  "type", "decimal", "format", "dot", "description", "Prix vendeur"),
            Map.of("name", "Srce", "required", true,  "type", "text",    "description", "Source de la cotation"),
            Map.of("name", "Time", "required", false, "type", "text",    "description", "Heure de la cotation"),
            Map.of("name", "date", "required", true,  "type", "date",    "format", "yyyy-MM-dd", "description", "Date extraite du nom de fichier")
        );

        List<String> eurxUniqueKey = List.of("RIC", "Bid", "Ask", "Srce", "date");

        Map<String, Object> eurxRules = new HashMap<>();
        eurxRules.put("columnDefs", eurxColumnDefs);
        eurxRules.put("requiredColumns", List.of("RIC", "Bid", "Ask", "Srce", "date"));
        eurxRules.put("uniqueKey",  eurxUniqueKey);
        eurxRules.put("uniqueKeys", eurxUniqueKey);
        eurxRules.put("rejectDuplicates", false);
        eurxRules.put("ignoreEmptyLines", true);

        FileTypeConfig eurx = new FileTypeConfig();
        eurx.setName("EURX");
        eurx.setCode("EURX");
        eurx.setExtensions(List.of("pdf"));
        eurx.setValidationRules(eurxRules);
        eurx.setMappings(Map.of());
        eurx.setProtected(true);
        eurx.setCreatedBy(admin);
        fileTypeConfigRepository.save(eurx);

        // Configuration Relevé SWIFT — parser moteur dédié
        FileTypeConfig swift = new FileTypeConfig();
        swift.setName("Relevé SWIFT");
        swift.setCode("RELEVE_SWIFT");
        swift.setExtensions(List.of("xlsx", "xls"));
        swift.setValidationRules(buildSwiftValidationRules());
        swift.setMappings(Map.of());
        swift.setProtected(true);
        swift.setCreatedBy(admin);
        fileTypeConfigRepository.save(swift);

        log.info("Types de fichiers créés (CSV, XLSX, JSON, PDF, EURX, Relevé SWIFT — protégés).");
    }

    private Map<String, Object> buildSwiftValidationRules() {
        Map<String, Object> rules = new HashMap<>();
        rules.put("parser", "swift_mt950");
        List<Map<String, Object>> defs = new ArrayList<>();
        String[][] cols = {
            {"feuille",                 "text",    "Nom de la feuille Excel (banque_date)"},
            {"fichier",                 "text",    "Nom du fichier Excel source"},
            {"banque",                  "text",    "Identifiant de la banque"},
            {"date_releve",             "date",    "Date du relevé (YYYY-MM-DD)"},
            {"expediteur_bic",          "text",    "BIC de l'expéditeur"},
            {"destinataire_bic",        "text",    "BIC du destinataire"},
            {"destinataire",            "text",    "Nom du destinataire"},
            {"reference_message",       "text",    "Référence du message"},
            {"reference_f20",           "text",    "Référence transaction :20:"},
            {"compte",                  "text",    "Numéro de compte :25:"},
            {"devise",                  "text",    "Devise (3 lettres ISO)"},
            {"solde_ouverture_sens",    "text",    "Sens solde ouverture (C/D)"},
            {"solde_ouverture_date",    "date",    "Date solde ouverture"},
            {"solde_ouverture_montant", "decimal", "Montant solde ouverture"},
            {"solde_cloture_sens",      "text",    "Sens solde clôture (C/D)"},
            {"solde_cloture_date",      "date",    "Date solde clôture"},
            {"solde_cloture_montant",   "decimal", "Montant solde clôture"},
            {"date_valeur",             "date",    "Date valeur transaction"},
            {"date_comptable",          "date",    "Date comptable"},
            {"sens",                    "text",    "C=Crédit, D=Débit, RC/RD=Reversal"},
            {"montant",                 "decimal", "Montant transaction"},
            {"type_transaction",        "text",    "Code SWIFT 4 chars (ex: SFTR, NTRF)"},
            {"code_identification",     "text",    "Référence banque après //"},
            {"reference_donneur",       "text",    "Référence donneur d'ordre"},
            {"reference_banque",        "text",    "Référence banque"},
            {"detail",                  "text",    "Libellé transaction (:86:)"}
        };
        for (String[] c : cols) {
            Map<String, Object> def = new LinkedHashMap<>();
            def.put("name", c[0]);
            def.put("type", c[1]);
            def.put("required", false);
            def.put("description", c[2]);
            defs.add(def);
        }
        rules.put("columnDefs", defs);
        return rules;
    }

    private void createTemplatesAndCalculations(User admin) {
        // Modèle Annexe1_MCCE (comme dans les maquettes Figma)
        List<String> placeholders = List.of(
                "NOM DE L'ETABLISSEMENT",
                "JJ/MM/AAAA",
                "col:NOM_CORRESPONDANT",
                "col:CODE_BIC",
                "col:DEV",
                "col:SOLDE",
                "col:COURS",
                "col:EQUIV.CFA",
                "col:PAYS",
                "MONTANT 1.1",
                "MONTANT 1.2",
                "TOTAL A",
                "MONTANT E",
                "POSEX"
        );

        Template t1 = new Template();
        t1.setName("Annexe1_MCCE");
        t1.setFileName("Annexe1_MCCE.docx");
        t1.setOrientation("portrait");
        t1.setPlaceholders(placeholders);
        t1.setTables(new ArrayList<>());
        t1.setCreatedBy(admin);
        templateRepository.save(t1);

        // Second modèle (vide) pour illustrer la liste
        Template t2 = new Template();
        t2.setName("Annexe_MCCE_2011");
        t2.setFileName("Annexe_MCCE_2011.docx");
        t2.setOrientation("portrait");
        t2.setPlaceholders(new ArrayList<>());
        t2.setTables(new ArrayList<>());
        t2.setCreatedBy(admin);
        templateRepository.save(t2);

        // 2 calculs pour Annexe1_MCCE (comme dans Figma)
        Calculation c1 = new Calculation();
        c1.setName("nom_etablissement");
        c1.setLinkedTemplate("Annexe1_MCCE");
        c1.setLinkedPlaceholder("NOM DE L'ETABLISSEMENT");
        c1.setType("CONSTANTE");
        c1.setFormula("BACI");
        c1.setDataSource(null);
        c1.setCreatedBy(admin);
        calculationRepository.save(c1);

        Calculation c2 = new Calculation();
        c2.setName("date_du_jour");
        c2.setLinkedTemplate("Annexe1_MCCE");
        c2.setLinkedPlaceholder("JJ/MM/AAAA");
        c2.setType("FONCTION");
        c2.setFormula("Date du jour");
        c2.setDataSource(null);
        c2.setCreatedBy(admin);
        calculationRepository.save(c2);

        log.info("Modèles (Annexe1_MCCE, Annexe_MCCE_2011) et 2 calculs créés.");
    }

    private void createImports(User declarant, User admin) {
        List<Map<String, Object>> sampleData = List.of(
                Map.<String, Object>of("ETABLISSEMENT", "BACI", "DATE", "2026-01-15", "MONTANT", 1500000.0),
                Map.<String, Object>of("ETABLISSEMENT", "BACI", "DATE", "2026-01-16", "MONTANT", 2100000.0),
                Map.<String, Object>of("ETABLISSEMENT", "BACI", "DATE", "2026-01-17", "MONTANT", 1800000.0)
        );
        Import imp = new Import();
        imp.setFileName("donnees_janvier_2026.csv");
        imp.setFileType("CSV");
        imp.setData(sampleData);
        imp.setRowCount(3);
        imp.setColumnCount(3);
        imp.setImportedBy(declarant);
        imp.setStatus("completed");
        importRepository.save(imp);

        List<Map<String, Object>> sampleData2 = List.of(
                Map.<String, Object>of("CODE_BIC", "BACI CI AB", "DEVISE", "XOF", "SOLDE", 50000000.0)
        );
        Import imp2 = new Import();
        imp2.setFileName("positions_swift_2026.xlsx");
        imp2.setFileType("XLSX");
        imp2.setData(sampleData2);
        imp2.setRowCount(1);
        imp2.setColumnCount(3);
        imp2.setImportedBy(admin);
        imp2.setStatus("completed");
        importRepository.save(imp2);

        log.info("Imports de démonstration créés.");
    }

    private List<Report> createReports(User declarant) {
        List<Report> reports = new ArrayList<>();
        Report r1 = new Report();
        r1.setTemplateName("Annexe1_MCCE");
        r1.setGeneratedData(Map.of("NOM DE L'ETABLISSEMENT", "BACI", "JJ/MM/AAAA", "26/02/2026"));
        r1.setFormat("pdf");
        r1.setStatus("generated");
        r1.setGeneratedBy(declarant);
        r1.setDateRangeStart(LocalDate.of(2026, 1, 1));
        r1.setDateRangeEnd(LocalDate.of(2026, 1, 31));
        reports.add(reportRepository.save(r1));

        Report r2 = new Report();
        r2.setTemplateName("Annexe1_MCCE");
        r2.setGeneratedData(Map.of("NOM DE L'ETABLISSEMENT", "BACI", "JJ/MM/AAAA", "11/02/2026"));
        r2.setFormat("docx");
        r2.setStatus("draft");
        r2.setGeneratedBy(declarant);
        r2.setDateRangeStart(LocalDate.of(2026, 2, 1));
        r2.setDateRangeEnd(LocalDate.of(2026, 2, 28));
        reports.add(reportRepository.save(r2));

        Report r3 = new Report();
        r3.setTemplateName("Annexe1_MCCE");
        r3.setGeneratedData(Map.of("NOM DE L'ETABLISSEMENT", "BACI", "JJ/MM/AAAA", "15/02/2026"));
        r3.setFormat("pdf");
        r3.setStatus("approved");
        r3.setGeneratedBy(declarant);
        r3.setDateRangeStart(LocalDate.of(2026, 2, 1));
        r3.setDateRangeEnd(LocalDate.of(2026, 2, 15));
        reports.add(reportRepository.save(r3));

        log.info("Rapports de démonstration créés.");
        return reports;
    }

    private List<Validation> createValidations(Workflow workflow, List<Report> reports, User declarant, User validatorUser, User admin) {
        List<Validation> validations = new ArrayList<>();

        // Validation en attente (rapport 1)
        Validation v1 = new Validation();
        v1.setReport(reports.get(0));
        v1.setWorkflow(workflow);
        v1.setCurrentStep(2);
        v1.setStatus("pending");
        v1.setSubmittedBy(declarant);
        v1.setValidationHistory(new ArrayList<>());
        validations.add(validationRepository.save(v1));

        // Validation en attente (rapport 2 - brouillon)
        Validation v2 = new Validation();
        v2.setReport(reports.get(1));
        v2.setWorkflow(workflow);
        v2.setCurrentStep(1);
        v2.setStatus("pending");
        v2.setSubmittedBy(declarant);
        v2.setValidationHistory(new ArrayList<>());
        validations.add(validationRepository.save(v2));

        // Validation approuvée (rapport 3)
        Validation v3 = new Validation();
        v3.setReport(reports.get(2));
        v3.setWorkflow(workflow);
        v3.setCurrentStep(3);
        v3.setStatus("approved");
        v3.setSubmittedBy(declarant);
        v3.setCompletedAt(LocalDateTime.now().minusDays(2));
        v3.setValidationHistory(List.of(
                Map.<String, Object>of("step", 1, "action", "submitted", "date", LocalDateTime.now().minusDays(5).toString()),
                Map.<String, Object>of("step", 2, "action", "approve", "validator", validatorUser.getName(), "date", LocalDateTime.now().minusDays(3).toString()),
                Map.<String, Object>of("step", 3, "action", "approve", "validator", admin.getName(), "date", LocalDateTime.now().minusDays(2).toString())
        ));
        validations.add(validationRepository.save(v3));

        log.info("Validations de démonstration créées (2 en attente, 1 approuvée).");
        return validations;
    }

    private void createValidationActions(List<Validation> validations, User validatorUser, User admin) {
        // Actions pour la validation approuvée (index 2)
        Validation approved = validations.get(2);

        ValidationAction a1 = new ValidationAction();
        a1.setValidation(approved);
        a1.setStepNumber(1);
        a1.setAction("submit");
        a1.setComment("Soumission pour validation");
        a1.setValidatorName(approved.getSubmittedBy().getName());
        validationActionRepository.save(a1);

        ValidationAction a2 = new ValidationAction();
        a2.setValidation(approved);
        a2.setStepNumber(2);
        a2.setAction("approve");
        a2.setComment("Conformité vérifiée");
        a2.setValidator(validatorUser);
        a2.setValidatorName(validatorUser.getName());
        validationActionRepository.save(a2);

        ValidationAction a3 = new ValidationAction();
        a3.setValidation(approved);
        a3.setStepNumber(3);
        a3.setAction("approve");
        a3.setComment("Approbation finale");
        a3.setValidator(admin);
        a3.setValidatorName(admin.getName());
        validationActionRepository.save(a3);

        log.info("Historique des actions de validation créé.");
    }

    private void createNotificationSettings(User admin, User declarant, User validatorUser) {
        Map<String, Object> emailOn = Map.of("enabled", true, "reportSubmitted", true, "reportApproved", true);
        Map<String, Object> inAppOn = Map.of("enabled", true, "reportSubmitted", true);
        Map<String, Object> slackOff = Map.of("enabled", false);

        for (User u : List.of(admin, declarant, validatorUser)) {
            NotificationSettings ns = new NotificationSettings();
            ns.setUser(u);
            ns.setEmailNotifications(emailOn);
            ns.setInAppNotifications(inAppOn);
            ns.setSlackNotifications(slackOff);
            notificationSettingsRepository.save(ns);
        }
        log.info("Paramètres de notification créés pour tous les utilisateurs.");
    }

    private void createUserSignatures(User admin) {
        UserSignature sig = new UserSignature();
        sig.setUser(admin);
        sig.setSignatureType("image");
        sig.setIsDefault(true);
        sig.setIsActive(true);
        sig.setSignatureImage(null); // pas d'image en seed
        userSignatureRepository.save(sig);
        log.info("Signature par défaut créée pour l'admin.");
    }

    private void createAuditLogs(User admin, User declarant) {
        String[][] entries = {
                {"LOGIN", "auth", "Connexion admin"},
                {"CREATE", "template", "Création modèle Annexe1_MCCE"},
                {"IMPORT", "import", "Import donnees_janvier_2026.csv"},
                {"GENERATE", "report", "Génération rapport Annexe1_MCCE"},
                {"SUBMIT", "validation", "Soumission en validation"}
        };
        for (int i = 0; i < entries.length; i++) {
            String[] e = entries[i];
            AuditLog logEntry = new AuditLog();
            logEntry.setUserId(admin.getId());
            logEntry.setUserEmail(admin.getEmail());
            logEntry.setAction(e[0]);
            logEntry.setResourceType(e[1]);
            logEntry.setDetails(e[2]);
            logEntry.setTimestamp(LocalDateTime.now().minusHours(entries.length - 1 - i));
            auditLogRepository.save(logEntry);
        }
        log.info("Journaux d'audit de démonstration créés.");
    }
}
