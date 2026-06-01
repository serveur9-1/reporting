# 📊 Application Reporting - Backend Spring Boot

Application de gestion de rapports avec système de validation, import de données, et génération de documents.

## 🚀 Démarrage rapide

### Prérequis
- Java 21
- PostgreSQL 12+
- Maven 3.8+ (ou utilisez le Maven Wrapper inclus)

### Installation

1. **Créer la base de données PostgreSQL**
   - Ouvrez pgAdmin
   - Créez une base de données nommée `reporting_db`
   - Exécutez le script `src/main/resources/db/migration/V1__init_schema.sql` pour créer les tables

2. **Configurer la connexion**
   - Modifiez `src/main/resources/application.properties` avec vos identifiants PostgreSQL :
   ```properties
   spring.datasource.username=votre_utilisateur
   spring.datasource.password=votre_mot_de_passe
   ```

3. **Démarrer l'application**
   ```bash
   # Windows
   .\mvnw.cmd spring-boot:run
   
   # Linux/Mac
   ./mvnw spring-boot:run
   ```

L'application sera accessible sur `http://localhost:8080`

## 📚 Structure du projet

```
src/main/java/com/example/reporting/
├── config/          # Configurations (Security, etc.)
├── controller/      # Controllers REST
├── dto/            # Data Transfer Objects
├── entity/         # Entités JPA
├── repository/     # Repositories JPA
├── security/       # Configuration sécurité JWT
└── service/        # Services métier
```

## 🔐 Authentification

### Inscription
```bash
POST /auth/signup
{
  "email": "user@example.com",
  "password": "password123",
  "name": "John Doe",
  "role": "user"
}
```

### Connexion
```bash
POST /auth/signin
{
  "email": "user@example.com",
  "password": "password123"
}
```

Réponse avec token JWT :
```json
{
  "user": { ... },
  "profile": { ... },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### Utilisation du token
Ajoutez le header dans toutes les requêtes :
```
Authorization: Bearer <token>
```

## 📋 Endpoints principaux

### Authentification
- `POST /auth/signin` - Connexion
- `POST /auth/signup` - Inscription

### Utilisateurs
- `GET /users` - Liste des utilisateurs

### Types de fichiers
- `GET /config/file-types` - Liste des configurations
- `POST /config/file-types` - Créer/modifier une configuration
- `DELETE /config/file-types/:name` - Supprimer une configuration

### Workflows
- `GET /config/workflows` - Liste des workflows
- `POST /config/workflows` - Créer/modifier un workflow
- `DELETE /config/workflows/:id` - Supprimer un workflow

### Templates
- `GET /config/templates` - Liste des templates
- `POST /config/templates` - Créer/modifier un template
- `DELETE /config/templates/:name` - Supprimer un template

### Imports
- `GET /imports` - Liste des imports
- `POST /imports` - Créer un import
- `DELETE /imports/:id` - Supprimer un import

### Rapports
- `GET /reports` - Liste des rapports
- `POST /reports/generate` - Générer un rapport
- `GET /reports/:id/download` - Télécharger un rapport

### Validations
- `GET /validations/pending` - Validations en attente
- `POST /validations` - Soumettre à validation
- `POST /validations/:id/approve` - Approuver
- `POST /validations/:id/reject` - Rejeter

## 🗄️ Base de données

Le schéma de base de données est défini dans `src/main/resources/db/migration/V1__init_schema.sql`.

Tables principales :
- `users` - Utilisateurs
- `profiles` - Profils utilisateurs
- `file_type_configs` - Configurations de types de fichiers
- `workflows` - Circuits de validation
- `templates` - Modèles de rapports
- `calculations` - Calculs configurés
- `imports` - Imports de données
- `reports` - Rapports générés
- `validations` - Validations en cours
- `validation_actions` - Historique des validations

## 🔧 Configuration

### Variables d'environnement
Vous pouvez surcharger les propriétés via des variables d'environnement ou un fichier `application-local.properties`.

### JWT
- Secret key : configuré dans `application.properties`
- Expiration : 24h par défaut

## 📝 Notes

- L'application utilise Spring Boot 4.0.3
- JPA/Hibernate pour l'accès aux données
- Spring Security avec JWT pour l'authentification
- PostgreSQL comme base de données
- Lombok pour réduire le code boilerplate

## 🛠️ Développement

### Compiler le projet
```bash
.\mvnw.cmd clean install
```

### Exécuter les tests
```bash
.\mvnw.cmd test
```

### Générer un JAR
```bash
.\mvnw.cmd clean package
```

## 📖 Documentation API

Voir la documentation complète de l'API dans le fichier de spécification fourni.

## ⚠️ Important

- Changez le secret JWT en production
- Utilisez des mots de passe forts
- Configurez CORS selon vos besoins
- Activez HTTPS en production
