package com.example.reporting.service;

import com.example.reporting.entity.DatabaseConfig;
import com.example.reporting.entity.Import;
import com.example.reporting.entity.User;
import com.example.reporting.repository.DatabaseConfigRepository;
import com.example.reporting.repository.ImportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.sql.*;
import java.time.LocalDateTime;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class DatabaseImportService {

    private final DatabaseConfigRepository configRepository;
    private final ImportRepository importRepository;

    /**
     * Importe des données depuis une base de données externe
     */
    public Import importFromDatabase(UUID configId, String query, User user) {
        DatabaseConfig config = configRepository.findById(configId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration base de données non trouvée"));

        if (config.getIsActive() == null || !config.getIsActive()) {
            throw new IllegalStateException("La configuration base de données n'est pas active");
        }

        try {
            // Se connecter à la base de données
            Connection connection = createConnection(config);

            // Exécuter la requête
            List<Map<String, Object>> data = executeQuery(connection, query);

            // Créer l'import
            Import importEntity = new Import();
            importEntity.setFileName("db_import_" + LocalDateTime.now() + ".json");
            importEntity.setFileType("database");
            importEntity.setData(data);
            importEntity.setRowCount(data.size());
            importEntity.setColumnCount(data.isEmpty() ? 0 : data.get(0).size());
            importEntity.setImportedBy(user);
            importEntity.setImportDate(LocalDateTime.now());
            importEntity.setStatus("completed");

            connection.close();

            // Mettre à jour la date de test
            config.setLastTested(LocalDateTime.now());
            configRepository.save(config);

            return importRepository.save(importEntity);
        } catch (SQLException e) {
            log.error("Erreur SQL lors de l'import depuis la base de données: {}", e.getMessage());
            throw new RuntimeException("Erreur lors de l'import depuis la base de données", e);
        }
    }

    /**
     * Retourne la liste des schémas et tables disponibles pour une config enregistrée.
     */
    public List<Map<String, Object>> getTables(UUID configId) {
        DatabaseConfig config = configRepository.findById(configId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration base de données non trouvée"));

        try (Connection conn = createConnection(config)) {
            return executeQuery(conn, buildTablesQuery(config.getType(), config.getDatabase()));
        } catch (SQLException e) {
            log.error("Erreur lors du chargement des tables: {}", e.getMessage());
            throw new RuntimeException("Impossible de charger les tables : " + e.getMessage(), e);
        }
    }

    /**
     * Retourne la liste des schémas et tables disponibles à partir de paramètres ad-hoc
     * (avant sauvegarde de la config).
     */
    public List<Map<String, Object>> getTablesWithParams(Map<String, Object> params) {
        String type     = getString(params, "type");
        String host     = getString(params, "host");
        Number portNum  = (Number) params.get("port");
        int    port     = portNum != null ? portNum.intValue() : defaultPort(type);
        String database = getString(params, "database");
        String username = getString(params, "username");
        String password = params.get("password") != null ? String.valueOf(params.get("password")) : "";
        boolean ssl     = Boolean.TRUE.equals(params.get("ssl"));

        try {
            String url = buildConnectionUrlFromParams(type, host, port, database, ssl);
            Properties props = new Properties();
            props.setProperty("user", username);
            props.setProperty("password", password);
            try (Connection conn = DriverManager.getConnection(url, props)) {
                return executeQuery(conn, buildTablesQuery(type, database));
            }
        } catch (SQLException e) {
            log.error("Erreur lors du chargement des tables (ad-hoc): {}", e.getMessage());
            throw new RuntimeException("Impossible de charger les tables : " + e.getMessage(), e);
        }
    }

    /**
     * Construit la requête SQL d'introspection des tables selon le type de BDD.
     */
    private String buildTablesQuery(String type, String database) {
        String t = type != null ? type.toLowerCase() : "";
        switch (t) {
            case "mysql":
                // Pour MySQL, on filtre les schémas système
                return "SELECT table_schema, table_name, table_type " +
                       "FROM information_schema.tables " +
                       "WHERE table_schema NOT IN " +
                       "  ('information_schema','mysql','performance_schema','sys') " +
                       "ORDER BY table_schema, table_name";
            case "sqlserver":
            case "mssql":
                return "SELECT TABLE_SCHEMA AS table_schema, " +
                       "       TABLE_NAME  AS table_name, " +
                       "       TABLE_TYPE  AS table_type " +
                       "FROM INFORMATION_SCHEMA.TABLES " +
                       "ORDER BY TABLE_SCHEMA, TABLE_NAME";
            case "postgresql":
            case "postgres":
            default:
                return "SELECT table_schema, table_name, table_type " +
                       "FROM information_schema.tables " +
                       "WHERE table_schema NOT IN " +
                       "  ('pg_catalog','information_schema','pg_toast') " +
                       "  AND table_schema NOT LIKE 'pg_temp_%' " +
                       "ORDER BY table_schema, table_name";
        }
    }

    /**
     * Crée une connexion à la base de données
     */
    private Connection createConnection(DatabaseConfig config) throws SQLException {
        String url = buildConnectionUrl(config);
        Properties props = new Properties();
        props.setProperty("user", config.getUsername());
        props.setProperty("password", decryptPassword(config.getPasswordEncrypted()));

        if (config.getConnectionTimeout() != null) {
            props.setProperty("connectTimeout", String.valueOf(config.getConnectionTimeout() * 1000));
        }

        return DriverManager.getConnection(url, props);
    }

    /**
     * Construit l'URL de connexion JDBC à partir d'une config enregistrée (avec SSL).
     */
    private String buildConnectionUrl(DatabaseConfig config) {
        String type = config.getType().toLowerCase();
        boolean ssl = Boolean.TRUE.equals(config.getSsl());

        switch (type) {
            case "postgresql":
            case "postgres":
                String pgSsl = ssl ? "?sslmode=require" : "";
                return String.format("jdbc:postgresql://%s:%d/%s%s",
                        config.getHost(), config.getPort(), config.getDatabase(), pgSsl);
            case "mysql":
                String mySsl = ssl ? "?useSSL=true" : "";
                return String.format("jdbc:mysql://%s:%d/%s%s",
                        config.getHost(), config.getPort(), config.getDatabase(), mySsl);
            case "sqlserver":
            case "mssql":
                return String.format("jdbc:sqlserver://%s:%d;databaseName=%s",
                        config.getHost(), config.getPort(), config.getDatabase());
            case "oracle":
                return String.format("jdbc:oracle:thin:@%s:%d:%s",
                        config.getHost(), config.getPort(), config.getDatabase());
            default:
                throw new IllegalArgumentException("Type de base de données non supporté: " + type);
        }
    }

    /**
     * Exécute une requête SQL et retourne les résultats
     */
    private List<Map<String, Object>> executeQuery(Connection connection, String query) throws SQLException {
        List<Map<String, Object>> results = new ArrayList<>();

        try (Statement stmt = connection.createStatement();
             ResultSet rs = stmt.executeQuery(query)) {

            ResultSetMetaData metaData = rs.getMetaData();
            int columnCount = metaData.getColumnCount();

            while (rs.next()) {
                Map<String, Object> row = new HashMap<>();
                for (int i = 1; i <= columnCount; i++) {
                    String columnName = metaData.getColumnName(i);
                    Object value = rs.getObject(i);
                    row.put(columnName, value);
                }
                results.add(row);
            }
        }

        return results;
    }

    /**
     * Teste la connexion à une base de données à partir de paramètres ad-hoc (sans config enregistrée).
     * Utilisé par le frontend pour tester avant sauvegarde.
     *
     * @param params map avec type, host, port, database, username, password, ssl (optionnel)
     * @return map avec success, message, version (optionnel), error (en cas d'échec)
     */
    public Map<String, Object> testConnectionWithParams(Map<String, Object> params) {
        Map<String, Object> result = new HashMap<>();
        String type = getString(params, "type");
        String host = getString(params, "host");
        Number portNum = (Number) params.get("port");
        int port = portNum != null ? portNum.intValue() : defaultPort(type);
        String database = getString(params, "database");
        String username = getString(params, "username");
        String password = params.get("password") != null ? String.valueOf(params.get("password")) : "";
        Boolean ssl = params.get("ssl") != null && Boolean.TRUE.equals(params.get("ssl"));

        if (type == null || host == null || database == null || username == null) {
            result.put("success", false);
            result.put("error", "Paramètres manquants: type, host, database et username sont requis.");
            return result;
        }

        try {
            String url = buildConnectionUrlFromParams(type, host, port, database, ssl);
            Properties props = new Properties();
            props.setProperty("user", username);
            props.setProperty("password", password);
            Connection connection = DriverManager.getConnection(url, props);
            boolean isValid = connection.isValid(5);
            String version = null;
            if (isValid) {
                try (Statement st = connection.createStatement();
                     ResultSet rs = st.executeQuery("SELECT version()")) {
                    if (rs.next()) {
                        version = rs.getString(1);
                    }
                } catch (SQLException e) {
                    // Ignore if version() not supported
                }
            }
            connection.close();
            result.put("success", true);
            result.put("message", "Connexion réussie à la base de données");
            if (version != null) {
                result.put("version", version);
            }
            return result;
        } catch (SQLException e) {
            log.error("Erreur lors du test de connexion: {}", e.getMessage());
            result.put("success", false);
            result.put("error", e.getMessage());
            return result;
        }
    }

    private static String getString(Map<String, Object> params, String key) {
        Object v = params.get(key);
        return v == null ? null : String.valueOf(v).trim();
    }

    private static int defaultPort(String type) {
        if (type == null) return 5432;
        switch (type.toLowerCase()) {
            case "mysql": return 3306;
            case "sqlserver":
            case "mssql": return 1433;
            case "postgresql":
            case "postgres":
            default: return 5432;
        }
    }

    private static String buildConnectionUrlFromParams(String type, String host, int port, String database, boolean ssl) {
        String t = type.toLowerCase();
        switch (t) {
            case "postgresql":
            case "postgres":
                String pgSsl = ssl ? "?sslmode=require" : "";
                return String.format("jdbc:postgresql://%s:%d/%s%s", host, port, database, pgSsl);
            case "mysql":
                String mySsl = ssl ? "?useSSL=true" : "";
                return String.format("jdbc:mysql://%s:%d/%s%s", host, port, database, mySsl);
            case "sqlserver":
            case "mssql":
                return String.format("jdbc:sqlserver://%s:%d;databaseName=%s", host, port, database);
            case "oracle":
                return String.format("jdbc:oracle:thin:@%s:%d:%s", host, port, database);
            default:
                return String.format("jdbc:postgresql://%s:%d/%s", host, port, database);
        }
    }

    /**
     * Teste la connexion à une base de données (config déjà enregistrée)
     */
    public boolean testConnection(UUID configId) {
        DatabaseConfig config = configRepository.findById(configId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration base de données non trouvée"));

        try {
            Connection connection = createConnection(config);
            boolean isValid = connection.isValid(5);
            connection.close();
            
            if (isValid) {
                config.setLastTested(LocalDateTime.now());
                configRepository.save(config);
            }
            
            return isValid;
        } catch (SQLException e) {
            log.error("Erreur lors du test de connexion: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Déchiffre le mot de passe (simplifié)
     */
    private String decryptPassword(String encryptedPassword) {
        // TODO: Implémenter un vrai déchiffrement
        return encryptedPassword;
    }
}
