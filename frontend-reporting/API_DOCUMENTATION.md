# 📚 DOCUMENTATION COMPLÈTE API & BASE DE DONNÉES

## 🗄️ SCHÉMA DE BASE DE DONNÉES

### **Table: users**
```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  role VARCHAR(50) DEFAULT 'user',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  last_login TIMESTAMP,
  profile_data JSONB
);
```

### **Table: profiles**
```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(255),
  department VARCHAR(100),
  phone VARCHAR(50),
  preferences JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: file_type_configs**
```sql
CREATE TABLE file_type_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) UNIQUE NOT NULL,
  extensions TEXT[], -- ['csv', 'xlsx']
  validation_rules JSONB,
  mappings JSONB,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: workflows**
```sql
CREATE TABLE workflows (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  steps JSONB NOT NULL, -- Array of step objects
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: templates**
```sql
CREATE TABLE templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) UNIQUE NOT NULL,
  file_data TEXT, -- Base64 encoded file
  file_name VARCHAR(255),
  orientation VARCHAR(20) DEFAULT 'portrait', -- 'portrait' or 'landscape'
  placeholders TEXT[], -- ['date', 'montant', 'client']
  tables JSONB, -- Array of table objects
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: calculations**
```sql
CREATE TABLE calculations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) UNIQUE NOT NULL,
  linked_template VARCHAR(255),
  linked_placeholder VARCHAR(255),
  type VARCHAR(50), -- 'simple', 'formula', 'database', 'table'
  formula TEXT,
  data_source TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: imports**
```sql
CREATE TABLE imports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(100),
  data JSONB NOT NULL,
  row_count INTEGER,
  column_count INTEGER,
  import_date TIMESTAMP DEFAULT NOW(),
  imported_by UUID REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'completed', -- 'completed', 'failed', 'processing'
  error_message TEXT
);
```

### **Table: reports**
```sql
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_name VARCHAR(255) NOT NULL,
  generated_data JSONB,
  file_data TEXT, -- Base64 encoded generated file
  format VARCHAR(10), -- 'pdf', 'docx'
  status VARCHAR(50) DEFAULT 'generated', -- 'generated', 'validated', 'rejected'
  generated_by UUID REFERENCES users(id),
  generated_at TIMESTAMP DEFAULT NOW(),
  date_range_start DATE,
  date_range_end DATE
);
```

### **Table: validations**
```sql
CREATE TABLE validations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  workflow_id VARCHAR(100) REFERENCES workflows(id),
  current_step INTEGER DEFAULT 1,
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'in_progress'
  submitted_by UUID REFERENCES users(id),
  submitted_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP,
  validation_history JSONB -- Array of validation actions
);
```

### **Table: validation_actions**
```sql
CREATE TABLE validation_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  validation_id UUID REFERENCES validations(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL,
  action VARCHAR(50) NOT NULL, -- 'approved', 'rejected'
  comment TEXT,
  validator_id UUID REFERENCES users(id),
  validator_name VARCHAR(255),
  action_date TIMESTAMP DEFAULT NOW()
);
```

### **Table: email_import_configs**
```sql
CREATE TABLE email_import_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  email_address VARCHAR(255) NOT NULL,
  email_password_encrypted TEXT,
  file_type VARCHAR(100),
  auto_import BOOLEAN DEFAULT false,
  schedule VARCHAR(100), -- 'daily', 'hourly', 'weekly'
  last_sync TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: api_configs**
```sql
CREATE TABLE api_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  base_url VARCHAR(500) NOT NULL,
  auth_type VARCHAR(50) DEFAULT 'none', -- 'none', 'api-key', 'basic', 'bearer'
  api_key_encrypted TEXT,
  username VARCHAR(255),
  password_encrypted TEXT,
  headers JSONB,
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  last_used TIMESTAMP,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: database_configs**
```sql
CREATE TABLE database_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL, -- 'postgresql', 'mysql', 'mssql', 'oracle'
  host VARCHAR(255) NOT NULL,
  port INTEGER NOT NULL,
  database VARCHAR(255) NOT NULL,
  username VARCHAR(255) NOT NULL,
  password_encrypted TEXT NOT NULL,
  connection_timeout INTEGER DEFAULT 30,
  is_active BOOLEAN DEFAULT true,
  last_tested TIMESTAMP,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: notification_settings**
```sql
CREATE TABLE notification_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) UNIQUE,
  email_notifications JSONB,
  in_app_notifications JSONB,
  slack_notifications JSONB,
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: roles**
```sql
CREATE TABLE roles (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  permissions JSONB, -- Array of permission strings
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: groups**
```sql
CREATE TABLE groups (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  members JSONB, -- Array of user IDs
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### **Table: user_groups**
```sql
CREATE TABLE user_groups (
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  group_id VARCHAR(100) REFERENCES groups(id) ON DELETE CASCADE,
  joined_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (user_id, group_id)
);
```

### **Table: idp_configs**
```sql
CREATE TABLE idp_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL, -- 'saml', 'oauth', 'ldap'
  entity_id VARCHAR(500),
  sso_url VARCHAR(500),
  certificate TEXT,
  client_id VARCHAR(255),
  client_secret_encrypted TEXT,
  auth_url VARCHAR(500),
  token_url VARCHAR(500),
  user_info_url VARCHAR(500),
  ldap_url VARCHAR(500),
  bind_dn VARCHAR(500),
  base_dn VARCHAR(500),
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🔐 **1. AUTHENTIFICATION**

### `POST /auth/signin`
Connexion d'un utilisateur

**Request:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response Success (200):**
```json
{
  "user": {
    "id": "uuid-user-123",
    "email": "user@example.com",
    "name": "Jean Dupont",
    "role": "user"
  },
  "profile": {
    "id": "uuid-profile-123",
    "displayName": "Jean Dupont",
    "department": "Finance",
    "phone": "+221 77 123 45 67",
    "preferences": {
      "language": "fr",
      "theme": "light"
    }
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response Error (401):**
```json
{
  "error": "Email ou mot de passe incorrect"
}
```

---

### `POST /auth/signup`
Inscription d'un nouvel utilisateur

**Request:**
```json
{
  "email": "newuser@example.com",
  "password": "securePassword123",
  "name": "Marie Martin",
  "role": "user"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "message": "Compte créé avec succès. Veuillez vous connecter.",
  "userId": "uuid-user-456"
}
```

**Response Error (400):**
```json
{
  "error": "Cet email est déjà utilisé"
}
```

---

## 👥 **2. UTILISATEURS**

### `GET /users`
Liste de tous les utilisateurs du système

**Headers:**
```
Authorization: Bearer <token>
```

**Response Success (200):**
```json
{
  "users": [
    {
      "id": "uuid-user-1",
      "email": "admin@example.com",
      "name": "Admin User",
      "role": "admin",
      "isActive": true,
      "createdAt": "2024-01-15T10:00:00Z",
      "lastLogin": "2024-02-22T09:30:00Z"
    },
    {
      "id": "uuid-user-2",
      "email": "validator@example.com",
      "name": "Validator User",
      "role": "validator",
      "isActive": true,
      "createdAt": "2024-01-20T14:30:00Z",
      "lastLogin": "2024-02-22T08:15:00Z"
    }
  ],
  "total": 2
}
```

---

## 📁 **3. TYPES DE FICHIERS**

### `GET /config/file-types`
Récupère toutes les configurations de types de fichiers

**Headers:**
```
Authorization: Bearer <token>
```

**Response Success (200):**
```json
{
  "configs": [
    {
      "id": "uuid-config-1",
      "name": "Relevés bancaires",
      "extensions": ["csv", "xlsx"],
      "validationRules": {
        "requiredColumns": ["date", "reference", "montant", "libelle"],
        "dateFormat": "DD/MM/YYYY",
        "columnMapping": {
          "date": "Date",
          "reference": "Référence",
          "montant": "Montant",
          "libelle": "Libellé"
        }
      },
      "mappings": {
        "date": "date_transaction",
        "reference": "ref_bancaire",
        "montant": "montant_euro",
        "libelle": "description"
      },
      "createdAt": "2024-01-10T10:00:00Z",
      "updatedAt": "2024-02-15T14:30:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /config/file-types`
Créer ou modifier une configuration de type de fichier

**Request:**
```json
{
  "name": "Relevés bancaires BCEAO",
  "extensions": ["csv", "xlsx", "xls"],
  "validationRules": {
    "requiredColumns": ["date", "reference", "montant", "libelle"],
    "dateFormat": "DD/MM/YYYY",
    "amountFormat": "0,00",
    "columnMapping": {
      "date": "Date",
      "reference": "Référence",
      "montant": "Montant",
      "libelle": "Libellé"
    }
  },
  "mappings": {
    "date": "date_transaction",
    "reference": "ref_bancaire",
    "montant": "montant_euro",
    "libelle": "description"
  }
}
```

**Response Success (201):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-config-2",
    "name": "Relevés bancaires BCEAO",
    "extensions": ["csv", "xlsx", "xls"],
    "validationRules": { /* ... */ },
    "mappings": { /* ... */ },
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/file-types/:name`
Supprimer une configuration

**Headers:**
```
Authorization: Bearer <token>
```

**Response Success (200):**
```json
{
  "success": true,
  "message": "Configuration supprimée avec succès"
}
```

---

## 🔄 **4. WORKFLOWS (Circuits de validation)**

### `GET /config/workflows`
Liste de tous les circuits de validation

**Response Success (200):**
```json
{
  "workflows": [
    {
      "id": "workflow_1708594800000",
      "name": "Validation rapports mensuels",
      "description": "Circuit de validation pour les rapports financiers mensuels",
      "steps": [
        {
          "id": "step_1708594801000",
          "type": "user",
          "validatorId": "uuid-user-validator1",
          "validatorName": "Jean Validateur",
          "order": 1,
          "required": true
        },
        {
          "id": "step_1708594802000",
          "type": "group",
          "validatorId": "group_finance",
          "validatorName": "Équipe Finance",
          "order": 2,
          "required": true
        },
        {
          "id": "step_1708594803000",
          "type": "role",
          "validatorId": "admin",
          "validatorName": "Administrateur",
          "order": 3,
          "required": false
        }
      ],
      "isActive": true,
      "createdAt": "2024-02-22T10:00:00Z",
      "updatedAt": "2024-02-22T10:00:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /config/workflows`
Créer ou modifier un circuit de validation

**Request:**
```json
{
  "id": "workflow_1708594800000",
  "name": "Validation rapports mensuels",
  "description": "Circuit de validation pour les rapports financiers mensuels",
  "steps": [
    {
      "id": "step_1708594801000",
      "type": "user",
      "validatorId": "uuid-user-validator1",
      "validatorName": "Jean Validateur",
      "order": 1,
      "required": true
    },
    {
      "id": "step_1708594802000",
      "type": "group",
      "validatorId": "group_finance",
      "validatorName": "Équipe Finance",
      "order": 2,
      "required": true
    }
  ]
}
```

**Response Success (201):**
```json
{
  "success": true,
  "workflow": {
    "id": "workflow_1708594800000",
    "name": "Validation rapports mensuels",
    "description": "Circuit de validation pour les rapports financiers mensuels",
    "steps": [ /* ... */ ],
    "createdAt": "2024-02-22T10:00:00Z"
  }
}
```

---

### `DELETE /config/workflows/:id`
Supprimer un circuit de validation

**Response Success (200):**
```json
{
  "success": true,
  "message": "Circuit de validation supprimé"
}
```

---

## 📄 **5. TEMPLATES (Modèles de rapport)**

### `GET /config/templates`
Liste de tous les modèles de rapport

**Response Success (200):**
```json
{
  "templates": [
    {
      "id": "uuid-template-1",
      "name": "Rapport mensuel financier",
      "fileName": "rapport_mensuel.docx",
      "orientation": "portrait",
      "placeholders": [
        "date",
        "periode",
        "montant_total",
        "nombre_transactions",
        "signature"
      ],
      "tables": [
        {
          "name": "transactions",
          "columns": ["date", "reference", "montant", "statut"]
        },
        {
          "name": "statistiques",
          "columns": ["categorie", "total", "pourcentage"]
        }
      ],
      "createdAt": "2024-02-10T14:00:00Z",
      "updatedAt": "2024-02-20T09:30:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /config/templates`
Créer ou modifier un modèle de rapport

**Request:**
```json
{
  "name": "Rapport mensuel financier",
  "fileData": "UEsDBBQABgAIAAAAIQBi7p1o... (base64 encoded docx file)",
  "fileName": "rapport_mensuel.docx",
  "orientation": "portrait",
  "placeholders": [
    "date",
    "periode",
    "montant_total",
    "nombre_transactions",
    "signature"
  ],
  "tables": [
    {
      "name": "transactions",
      "columns": ["date", "reference", "montant", "statut"]
    }
  ]
}
```

**Response Success (201):**
```json
{
  "success": true,
  "template": {
    "id": "uuid-template-2",
    "name": "Rapport mensuel financier",
    "fileName": "rapport_mensuel.docx",
    "orientation": "portrait",
    "placeholders": [ /* ... */ ],
    "tables": [ /* ... */ ],
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/templates/:name`
Supprimer un modèle

**Response Success (200):**
```json
{
  "success": true,
  "message": "Modèle supprimé"
}
```

---

### `GET /config/templates/:name/download`
Télécharger le fichier original d'un modèle

**Response Success (200):**
```json
{
  "fileData": "UEsDBBQABgAIAAAAIQBi7p1o... (base64 encoded file)",
  "fileName": "rapport_mensuel.docx",
  "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
}
```

---

## 🧮 **6. CALCULS**

### `GET /config/calculations`
Liste de tous les calculs configurés

**Response Success (200):**
```json
{
  "calculations": [
    {
      "id": "uuid-calc-1",
      "name": "calc_montant_total",
      "linkedTemplate": "Rapport mensuel financier",
      "linkedPlaceholder": "montant_total",
      "type": "database",
      "formula": null,
      "dataSource": "SELECT SUM(montant) FROM transactions WHERE date BETWEEN {{date_debut}} AND {{date_fin}}",
      "createdAt": "2024-02-15T10:00:00Z"
    },
    {
      "id": "uuid-calc-2",
      "name": "calc_date_jour",
      "linkedTemplate": "Rapport mensuel financier",
      "linkedPlaceholder": "date",
      "type": "simple",
      "formula": "current_date",
      "dataSource": null,
      "createdAt": "2024-02-15T10:05:00Z"
    },
    {
      "id": "uuid-calc-3",
      "name": "calc_transactions",
      "linkedTemplate": "Rapport mensuel financier",
      "linkedPlaceholder": "transactions",
      "type": "table",
      "formula": null,
      "dataSource": "SELECT date, reference, montant, statut FROM transactions WHERE date BETWEEN {{date_debut}} AND {{date_fin}} ORDER BY date DESC",
      "createdAt": "2024-02-15T10:10:00Z"
    }
  ],
  "total": 3
}
```

---

### `POST /config/calculations`
Créer ou modifier un calcul

**Request - Type Simple:**
```json
{
  "name": "calc_date_jour",
  "linkedTemplate": "Rapport mensuel financier",
  "linkedPlaceholder": "date",
  "type": "simple",
  "formula": "current_date",
  "dataSource": ""
}
```

**Request - Type Formula:**
```json
{
  "name": "calc_total_tva",
  "linkedTemplate": "Rapport mensuel financier",
  "linkedPlaceholder": "total_tva",
  "type": "formula",
  "formula": "SUM({{montant_ht}}) * 0.18",
  "dataSource": ""
}
```

**Request - Type Database:**
```json
{
  "name": "calc_montant_total",
  "linkedTemplate": "Rapport mensuel financier",
  "linkedPlaceholder": "montant_total",
  "type": "database",
  "formula": "",
  "dataSource": "SELECT SUM(montant) FROM transactions WHERE date BETWEEN {{date_debut}} AND {{date_fin}}"
}
```

**Request - Type Table:**
```json
{
  "name": "calc_transactions",
  "linkedTemplate": "Rapport mensuel financier",
  "linkedPlaceholder": "transactions",
  "type": "table",
  "formula": "",
  "dataSource": "SELECT date, reference, montant, statut FROM transactions WHERE date BETWEEN {{date_debut}} AND {{date_fin}} ORDER BY date DESC"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "calculation": {
    "id": "uuid-calc-4",
    "name": "calc_montant_total",
    "linkedTemplate": "Rapport mensuel financier",
    "linkedPlaceholder": "montant_total",
    "type": "database",
    "formula": "",
    "dataSource": "SELECT SUM(montant) FROM transactions...",
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/calculations/:name`
Supprimer un calcul

**Response Success (200):**
```json
{
  "success": true,
  "message": "Calcul supprimé"
}
```

---

## 📥 **7. IMPORTS DE DONNÉES**

### `GET /imports`
Liste de tous les imports effectués

**Query Parameters:**
```
?page=1&limit=50&sortBy=importDate&order=desc
```

**Response Success (200):**
```json
{
  "imports": [
    {
      "id": "uuid-import-1",
      "fileName": "releve_janvier_2024.csv",
      "fileType": "Relevés bancaires",
      "rowCount": 245,
      "columnCount": 8,
      "data": [
        {
          "date": "2024-01-15",
          "reference": "REF123456",
          "montant": 1500.50,
          "libelle": "Virement salaire",
          "type": "credit"
        },
        {
          "date": "2024-01-16",
          "reference": "REF123457",
          "montant": -250.00,
          "libelle": "Achat commerce",
          "type": "debit"
        }
      ],
      "importDate": "2024-02-20T14:30:00Z",
      "importedBy": "uuid-user-1",
      "status": "completed"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 50
}
```

---

### `POST /imports`
Créer un nouvel import de données

**Request:**
```json
{
  "fileName": "releve_fevrier_2024.csv",
  "fileType": "Relevés bancaires",
  "data": [
    {
      "date": "2024-02-01",
      "reference": "REF789012",
      "montant": 2500.00,
      "libelle": "Virement client ABC",
      "type": "credit"
    },
    {
      "date": "2024-02-05",
      "reference": "REF789013",
      "montant": -150.75,
      "libelle": "Abonnement téléphone",
      "type": "debit"
    }
  ],
  "importDate": "2024-02-22T10:30:00Z"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "import": {
    "id": "uuid-import-2",
    "fileName": "releve_fevrier_2024.csv",
    "fileType": "Relevés bancaires",
    "rowCount": 2,
    "columnCount": 5,
    "data": [ /* ... */ ],
    "importDate": "2024-02-22T10:30:00Z",
    "importedBy": "uuid-user-1",
    "status": "completed"
  }
}
```

**Response Error (400):**
```json
{
  "error": "Validation failed",
  "details": {
    "missingColumns": ["date", "montant"],
    "invalidRows": [
      {
        "row": 5,
        "error": "Format de date invalide"
      }
    ]
  }
}
```

---

### `DELETE /imports/:id`
Supprimer un import

**Response Success (200):**
```json
{
  "success": true,
  "message": "Import supprimé"
}
```

---

## 📊 **8. RAPPORTS**

### `GET /reports`
Liste de tous les rapports générés

**Query Parameters:**
```
?page=1&limit=50&status=generated&startDate=2024-01-01&endDate=2024-02-22
```

**Response Success (200):**
```json
{
  "reports": [
    {
      "id": "uuid-report-1",
      "templateName": "Rapport mensuel financier",
      "generatedData": {
        "date": "22/02/2024",
        "periode": "Janvier 2024",
        "montant_total": 125450.75,
        "nombre_transactions": 245,
        "transactions": [
          {
            "date": "15/01/2024",
            "reference": "REF123456",
            "montant": "1 500,50 €",
            "statut": "Validé"
          }
        ]
      },
      "format": "pdf",
      "status": "generated",
      "generatedBy": "uuid-user-1",
      "generatedAt": "2024-02-22T10:30:00Z",
      "dateRangeStart": "2024-01-01",
      "dateRangeEnd": "2024-01-31"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 50
}
```

---

### `POST /reports/generate`
Générer un nouveau rapport

**Request:**
```json
{
  "templateName": "Rapport mensuel financier",
  "dateRange": {
    "startDate": "2024-01-01",
    "endDate": "2024-01-31"
  },
  "calculations": [
    {
      "name": "calc_montant_total",
      "linkedPlaceholder": "montant_total",
      "type": "database",
      "dataSource": "SELECT SUM(montant) FROM transactions WHERE date BETWEEN '2024-01-01' AND '2024-01-31'"
    }
  ]
}
```

**Response Success (201):**
```json
{
  "success": true,
  "report": {
    "id": "uuid-report-2",
    "templateName": "Rapport mensuel financier",
    "generatedData": {
      "date": "22/02/2024",
      "periode": "Janvier 2024",
      "montant_total": 125450.75,
      "nombre_transactions": 245,
      "transactions": [ /* ... */ ]
    },
    "format": "docx",
    "status": "generated",
    "generatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `GET /reports/:id/download?format=pdf`
Télécharger un rapport généré

**Query Parameters:**
```
format: 'pdf' | 'docx'
```

**Response Success (200):**
```json
{
  "fileData": "JVBERi0xLjQKJeLjz9MKMyAwIG9iago8P... (base64 encoded file)",
  "fileName": "Rapport_mensuel_financier_22-02-2024.pdf",
  "mimeType": "application/pdf"
}
```

---

### `GET /reports/batch/download?format=pdf`
Télécharger plusieurs rapports en ZIP

**Query Parameters:**
```
format: 'pdf' | 'docx'
reportIds: comma-separated list of report IDs (optionnel si contexte de génération batch)
```

**Response Success (200):**
```json
{
  "fileData": "UEsDBBQABgAIAAAAIQBi7p1o... (base64 encoded ZIP file)",
  "fileName": "rapports_batch_22-02-2024.zip",
  "mimeType": "application/zip",
  "reportCount": 5
}
```

---

### `GET /reports/my-submissions`
Mes rapports soumis à validation (tracking)

**Response Success (200):**
```json
{
  "reports": [
    {
      "id": "uuid-report-1",
      "templateName": "Rapport mensuel financier",
      "status": "en_validation",
      "submittedAt": "2024-02-20T14:00:00Z",
      "currentStep": 2,
      "totalSteps": 3,
      "validations": [
        {
          "step": 1,
          "validatorName": "Jean Validateur",
          "status": "approved",
          "comment": "Approuvé",
          "date": "2024-02-21T09:00:00Z"
        },
        {
          "step": 2,
          "validatorName": "Équipe Finance",
          "status": "pending",
          "comment": null,
          "date": null
        }
      ]
    }
  ],
  "total": 1
}
```

---

### `GET /reports/:id/validation-status`
Statut détaillé de validation d'un rapport

**Response Success (200):**
```json
{
  "report": {
    "id": "uuid-report-1",
    "templateName": "Rapport mensuel financier",
    "generatedAt": "2024-02-20T14:00:00Z"
  },
  "validation": {
    "id": "uuid-validation-1",
    "workflowId": "workflow_1708594800000",
    "workflowName": "Validation rapports mensuels",
    "status": "en_cours",
    "currentStep": 2,
    "totalSteps": 3,
    "submittedAt": "2024-02-20T14:00:00Z"
  },
  "validations": [
    {
      "step": 1,
      "validatorName": "Jean Validateur",
      "validatorType": "user",
      "action": "approved",
      "comment": "Rapport conforme",
      "actionDate": "2024-02-21T09:00:00Z"
    },
    {
      "step": 2,
      "validatorName": "Équipe Finance",
      "validatorType": "group",
      "action": null,
      "comment": null,
      "actionDate": null,
      "status": "pending"
    },
    {
      "step": 3,
      "validatorName": "Administrateur",
      "validatorType": "role",
      "action": null,
      "comment": null,
      "actionDate": null,
      "status": "waiting"
    }
  ]
}
```

---

## ✅ **9. VALIDATIONS**

### `GET /validations/pending`
Validations en attente pour l'utilisateur connecté

**Response Success (200):**
```json
{
  "validations": [
    {
      "id": "uuid-validation-1",
      "reportId": "uuid-report-1",
      "reportName": "Rapport mensuel financier - Janvier 2024",
      "submittedBy": "uuid-user-1",
      "submittedByName": "Marie Martin",
      "submittedAt": "2024-02-20T14:00:00Z",
      "currentStep": 2,
      "totalSteps": 3,
      "workflowName": "Validation rapports mensuels",
      "priority": "normal",
      "daysWaiting": 2
    }
  ],
  "total": 1
}
```

---

### `POST /validations`
Soumettre un rapport à validation

**Request:**
```json
{
  "reportId": "uuid-report-2",
  "workflowId": "workflow_1708594800000"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "validation": {
    "id": "uuid-validation-2",
    "reportId": "uuid-report-2",
    "workflowId": "workflow_1708594800000",
    "currentStep": 1,
    "status": "pending",
    "submittedAt": "2024-02-22T10:30:00Z",
    "nextValidator": {
      "type": "user",
      "name": "Jean Validateur"
    }
  }
}
```

---

### `POST /validations/:id/approve`
Approuver une validation

**Request:**
```json
{
  "comment": "Rapport conforme, approuvé",
  "validatorName": "Jean Validateur"
}
```

**Response Success (200):**
```json
{
  "success": true,
  "validation": {
    "id": "uuid-validation-1",
    "currentStep": 2,
    "status": "en_cours",
    "nextValidator": {
      "type": "group",
      "name": "Équipe Finance"
    }
  },
  "message": "Validation approuvée. Passage à l'étape suivante."
}
```

**Response Success - Workflow Complété (200):**
```json
{
  "success": true,
  "validation": {
    "id": "uuid-validation-1",
    "status": "approved",
    "completedAt": "2024-02-22T10:30:00Z"
  },
  "message": "Circuit de validation complété. Rapport validé."
}
```

---

### `POST /validations/:id/reject`
Rejeter une validation

**Request:**
```json
{
  "comment": "Données incohérentes, veuillez vérifier les montants"
}
```

**Response Success (200):**
```json
{
  "success": true,
  "validation": {
    "id": "uuid-validation-1",
    "status": "rejected",
    "rejectedAt": "2024-02-22T10:30:00Z"
  },
  "message": "Validation rejetée. Le rapport a été renvoyé au créateur."
}
```

---

## 📧 **10. IMPORT EMAIL**

### `GET /config/email-imports`
Liste des configurations d'import email

**Response Success (200):**
```json
{
  "configs": [
    {
      "id": "uuid-email-1",
      "name": "Import relevés bancaires",
      "emailAddress": "imports@company.com",
      "fileType": "Relevés bancaires",
      "autoImport": true,
      "schedule": "daily",
      "lastSync": "2024-02-22T08:00:00Z",
      "isActive": true,
      "createdAt": "2024-02-01T10:00:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /config/email-imports`
Créer ou modifier une configuration

**Request:**
```json
{
  "name": "Import relevés bancaires",
  "emailAddress": "imports@company.com",
  "emailPassword": "securePassword123",
  "fileType": "Relevés bancaires",
  "autoImport": true,
  "schedule": "daily"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-email-2",
    "name": "Import relevés bancaires",
    "emailAddress": "imports@company.com",
    "fileType": "Relevés bancaires",
    "autoImport": true,
    "schedule": "daily",
    "isActive": true,
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/email-imports/:id`
Supprimer une configuration

**Response Success (200):**
```json
{
  "success": true,
  "message": "Configuration supprimée"
}
```

---

### `POST /config/email-imports/test`
Tester la connexion email

**Request:**
```json
{
  "emailAddress": "imports@company.com",
  "password": "securePassword123"
}
```

**Response Success (200):**
```json
{
  "success": true,
  "messageCount": 15,
  "message": "Connexion réussie. 15 messages trouvés."
}
```

**Response Error (400):**
```json
{
  "success": false,
  "error": "Échec de l'authentification"
}
```

---

### `POST /config/email-imports/:id/sync`
Synchronisation manuelle

**Response Success (200):**
```json
{
  "success": true,
  "importedFiles": 3,
  "files": [
    {
      "fileName": "releve_2024-02-20.csv",
      "importId": "uuid-import-10",
      "rowCount": 125
    },
    {
      "fileName": "releve_2024-02-21.csv",
      "importId": "uuid-import-11",
      "rowCount": 98
    },
    {
      "fileName": "releve_2024-02-22.csv",
      "importId": "uuid-import-12",
      "rowCount": 87
    }
  ],
  "syncDate": "2024-02-22T10:30:00Z"
}
```

---

## 🔌 **11. APIs EXTERNES**

### `GET /config/apis`
Liste des APIs externes configurées

**Response Success (200):**
```json
{
  "configs": [
    {
      "id": "uuid-api-1",
      "name": "API Swift BCEAO",
      "baseUrl": "https://api.swift-bceao.org/v1",
      "authType": "api-key",
      "description": "API pour récupérer les transactions Swift",
      "isActive": true,
      "lastUsed": "2024-02-21T15:30:00Z",
      "createdAt": "2024-02-01T10:00:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /config/apis`
Créer une API externe

**Request:**
```json
{
  "name": "API Swift BCEAO",
  "baseUrl": "https://api.swift-bceao.org/v1",
  "authType": "api-key",
  "apiKey": "sk_live_51HxK2jklasmdfnweoi...",
  "headers": {
    "Content-Type": "application/json",
    "X-Custom-Header": "value"
  },
  "description": "API pour récupérer les transactions Swift"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-api-2",
    "name": "API Swift BCEAO",
    "baseUrl": "https://api.swift-bceao.org/v1",
    "authType": "api-key",
    "description": "API pour récupérer les transactions Swift",
    "isActive": true,
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `PUT /config/apis/:id`
Modifier une API

**Request:**
```json
{
  "name": "API Swift BCEAO - Production",
  "baseUrl": "https://api.swift-bceao.org/v2",
  "authType": "bearer",
  "apiKey": "new_bearer_token_here",
  "headers": {
    "Content-Type": "application/json"
  },
  "description": "API mise à jour vers v2"
}
```

**Response Success (200):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-api-1",
    "name": "API Swift BCEAO - Production",
    "baseUrl": "https://api.swift-bceao.org/v2",
    "authType": "bearer",
    "description": "API mise à jour vers v2",
    "updatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/apis/:id`
Supprimer une API

**Response Success (200):**
```json
{
  "success": true,
  "message": "API supprimée"
}
```

---

### `POST /config/apis/test`
Tester la connexion à une API

**Request:**
```json
{
  "baseUrl": "https://api.swift-bceao.org/v1",
  "authType": "api-key",
  "apiKey": "sk_live_51HxK2jklasmdfnweoi..."
}
```

**Response Success (200):**
```json
{
  "success": true,
  "statusCode": 200,
  "responseTime": 245,
  "message": "Connexion réussie. API accessible."
}
```

**Response Error (400):**
```json
{
  "success": false,
  "statusCode": 401,
  "error": "Unauthorized - Invalid API Key"
}
```

---

## 🗄️ **12. BASES DE DONNÉES**

### `GET /config/databases`
Liste des connexions BDD

**Response Success (200):**
```json
{
  "configs": [
    {
      "id": "uuid-db-1",
      "name": "Base de données Production",
      "type": "postgresql",
      "host": "db.company.com",
      "port": 5432,
      "database": "company_prod",
      "username": "app_user",
      "connectionTimeout": 30,
      "isActive": true,
      "lastTested": "2024-02-22T09:00:00Z",
      "createdAt": "2024-02-01T10:00:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /config/databases`
Créer une connexion BDD

**Request:**
```json
{
  "name": "Base de données Production",
  "type": "postgresql",
  "host": "db.company.com",
  "port": 5432,
  "database": "company_prod",
  "username": "app_user",
  "password": "securePassword123",
  "connectionTimeout": 30
}
```

**Response Success (201):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-db-2",
    "name": "Base de données Production",
    "type": "postgresql",
    "host": "db.company.com",
    "port": 5432,
    "database": "company_prod",
    "username": "app_user",
    "isActive": true,
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `PUT /config/databases/:id`
Modifier une connexion

**Request:**
```json
{
  "name": "Base de données Production v2",
  "type": "postgresql",
  "host": "db-new.company.com",
  "port": 5433,
  "database": "company_prod_v2",
  "username": "app_user",
  "password": "newSecurePassword456",
  "connectionTimeout": 45
}
```

**Response Success (200):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-db-1",
    "name": "Base de données Production v2",
    "type": "postgresql",
    "host": "db-new.company.com",
    "port": 5433,
    "updatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/databases/:id`
Supprimer une connexion

**Response Success (200):**
```json
{
  "success": true,
  "message": "Connexion supprimée"
}
```

---

### `POST /config/databases/test`
Tester une connexion BDD

**Request:**
```json
{
  "type": "postgresql",
  "host": "db.company.com",
  "port": 5432,
  "database": "company_prod",
  "username": "app_user",
  "password": "securePassword123"
}
```

**Response Success (200):**
```json
{
  "success": true,
  "message": "Connexion réussie à la base de données",
  "responseTime": 156,
  "serverVersion": "PostgreSQL 15.2"
}
```

**Response Error (400):**
```json
{
  "success": false,
  "message": "Échec de la connexion",
  "error": "Connection refused - Could not connect to server"
}
```

---

## 🔔 **13. NOTIFICATIONS**

### `GET /config/notifications`
Récupérer les paramètres de notifications

**Response Success (200):**
```json
{
  "settings": {
    "email": {
      "validationRequested": true,
      "validationApproved": true,
      "validationRejected": true,
      "reportGenerated": false,
      "importCompleted": true,
      "importFailed": true
    },
    "inApp": {
      "validationRequested": true,
      "validationApproved": true,
      "validationRejected": true,
      "reportGenerated": true,
      "importCompleted": true,
      "importFailed": true
    },
    "slack": {
      "enabled": true,
      "webhookUrl": "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX",
      "channel": "#notifications",
      "validationRequested": true,
      "validationApproved": false,
      "validationRejected": true,
      "reportGenerated": false,
      "importCompleted": false,
      "importFailed": true
    }
  }
}
```

---

### `POST /config/notifications`
Sauvegarder les paramètres

**Request:**
```json
{
  "settings": {
    "email": {
      "validationRequested": true,
      "validationApproved": true,
      "validationRejected": true,
      "reportGenerated": false,
      "importCompleted": true,
      "importFailed": true
    },
    "inApp": {
      "validationRequested": true,
      "validationApproved": true,
      "validationRejected": true,
      "reportGenerated": true,
      "importCompleted": true,
      "importFailed": true
    },
    "slack": {
      "enabled": true,
      "webhookUrl": "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX",
      "channel": "#notifications",
      "validationRequested": true,
      "validationApproved": false,
      "validationRejected": true,
      "reportGenerated": false,
      "importCompleted": false,
      "importFailed": true
    }
  }
}
```

**Response Success (200):**
```json
{
  "success": true,
  "message": "Paramètres de notification sauvegardés"
}
```

---

## 🔒 **14. SÉCURITÉ - RÔLES**

### `GET /security/roles`
Liste des rôles

**Response Success (200):**
```json
{
  "roles": [
    {
      "id": "admin",
      "name": "Administrateur",
      "description": "Accès complet au système",
      "permissions": [
        "manage_users",
        "manage_roles",
        "manage_workflows",
        "manage_templates",
        "generate_reports",
        "validate_reports",
        "view_all_data",
        "manage_settings"
      ],
      "createdAt": "2024-01-01T10:00:00Z"
    },
    {
      "id": "validator",
      "name": "Validateur",
      "description": "Peut valider les rapports",
      "permissions": [
        "validate_reports",
        "view_reports",
        "view_own_data"
      ],
      "createdAt": "2024-01-01T10:00:00Z"
    },
    {
      "id": "user",
      "name": "Utilisateur",
      "description": "Utilisateur standard",
      "permissions": [
        "generate_reports",
        "view_own_reports",
        "import_data"
      ],
      "createdAt": "2024-01-01T10:00:00Z"
    }
  ],
  "total": 3
}
```

---

### `POST /security/roles`
Créer un rôle

**Request:**
```json
{
  "id": "analyst",
  "name": "Analyste",
  "description": "Analyste financier avec droits de lecture",
  "permissions": [
    "view_reports",
    "view_all_data",
    "generate_reports"
  ]
}
```

**Response Success (201):**
```json
{
  "success": true,
  "role": {
    "id": "analyst",
    "name": "Analyste",
    "description": "Analyste financier avec droits de lecture",
    "permissions": [
      "view_reports",
      "view_all_data",
      "generate_reports"
    ],
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `PUT /security/roles/:id`
Modifier un rôle

**Request:**
```json
{
  "name": "Analyste Senior",
  "description": "Analyste financier senior avec droits étendus",
  "permissions": [
    "view_reports",
    "view_all_data",
    "generate_reports",
    "validate_reports"
  ]
}
```

**Response Success (200):**
```json
{
  "success": true,
  "role": {
    "id": "analyst",
    "name": "Analyste Senior",
    "description": "Analyste financier senior avec droits étendus",
    "permissions": [
      "view_reports",
      "view_all_data",
      "generate_reports",
      "validate_reports"
    ],
    "updatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /security/roles/:id`
Supprimer un rôle

**Response Success (200):**
```json
{
  "success": true,
  "message": "Rôle supprimé"
}
```

---

## 👤 **15. SÉCURITÉ - UTILISATEURS**

### `GET /security/users`
Liste des utilisateurs (admin)

**Query Parameters:**
```
?page=1&limit=50&role=all&status=active
```

**Response Success (200):**
```json
{
  "users": [
    {
      "id": "uuid-user-1",
      "email": "admin@company.com",
      "name": "Admin User",
      "role": "admin",
      "groups": ["group_it", "group_finance"],
      "isActive": true,
      "createdAt": "2024-01-01T10:00:00Z",
      "lastLogin": "2024-02-22T09:00:00Z"
    },
    {
      "id": "uuid-user-2",
      "email": "validator@company.com",
      "name": "Jean Validateur",
      "role": "validator",
      "groups": ["group_finance"],
      "isActive": true,
      "createdAt": "2024-01-15T14:00:00Z",
      "lastLogin": "2024-02-22T08:30:00Z"
    }
  ],
  "total": 2,
  "page": 1,
  "limit": 50
}
```

---

### `POST /security/users`
Créer un utilisateur

**Request:**
```json
{
  "email": "newuser@company.com",
  "name": "Nouveau User",
  "password": "temporaryPassword123",
  "role": "user",
  "groups": ["group_finance"],
  "isActive": true
}
```

**Response Success (201):**
```json
{
  "success": true,
  "user": {
    "id": "uuid-user-3",
    "email": "newuser@company.com",
    "name": "Nouveau User",
    "role": "user",
    "groups": ["group_finance"],
    "isActive": true,
    "createdAt": "2024-02-22T10:30:00Z"
  },
  "message": "Utilisateur créé. Un email de bienvenue a été envoyé."
}
```

---

### `PUT /security/users/:id`
Modifier un utilisateur

**Request:**
```json
{
  "email": "updated@company.com",
  "name": "Utilisateur Modifié",
  "role": "validator",
  "groups": ["group_finance", "group_audit"],
  "isActive": true
}
```

**Response Success (200):**
```json
{
  "success": true,
  "user": {
    "id": "uuid-user-3",
    "email": "updated@company.com",
    "name": "Utilisateur Modifié",
    "role": "validator",
    "groups": ["group_finance", "group_audit"],
    "isActive": true,
    "updatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /security/users/:id`
Supprimer un utilisateur

**Response Success (200):**
```json
{
  "success": true,
  "message": "Utilisateur supprimé"
}
```

---

### `PUT /security/users/:id/status`
Activer/Désactiver un utilisateur

**Request:**
```json
{
  "isActive": false
}
```

**Response Success (200):**
```json
{
  "success": true,
  "user": {
    "id": "uuid-user-3",
    "email": "user@company.com",
    "isActive": false,
    "updatedAt": "2024-02-22T10:30:00Z"
  },
  "message": "Statut de l'utilisateur mis à jour"
}
```

---

## 👥 **16. SÉCURITÉ - GROUPES**

### `GET /security/groups`
Liste des groupes

**Response Success (200):**
```json
{
  "groups": [
    {
      "id": "group_finance",
      "name": "Équipe Finance",
      "description": "Département financier",
      "members": [
        {
          "userId": "uuid-user-1",
          "name": "Jean Dupont",
          "email": "jean@company.com"
        },
        {
          "userId": "uuid-user-2",
          "name": "Marie Martin",
          "email": "marie@company.com"
        }
      ],
      "memberCount": 2,
      "createdAt": "2024-01-10T10:00:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /security/groups`
Créer un groupe

**Request:**
```json
{
  "id": "group_audit",
  "name": "Équipe Audit",
  "description": "Département d'audit interne",
  "members": [
    {
      "userId": "uuid-user-5",
      "name": "Pierre Audit",
      "email": "pierre@company.com"
    }
  ]
}
```

**Response Success (201):**
```json
{
  "success": true,
  "group": {
    "id": "group_audit",
    "name": "Équipe Audit",
    "description": "Département d'audit interne",
    "members": [
      {
        "userId": "uuid-user-5",
        "name": "Pierre Audit",
        "email": "pierre@company.com"
      }
    ],
    "memberCount": 1,
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `PUT /security/groups/:id`
Modifier un groupe

**Request:**
```json
{
  "name": "Équipe Finance & Comptabilité",
  "description": "Département financier et comptable unifié",
  "members": [
    {
      "userId": "uuid-user-1",
      "name": "Jean Dupont",
      "email": "jean@company.com"
    },
    {
      "userId": "uuid-user-2",
      "name": "Marie Martin",
      "email": "marie@company.com"
    },
    {
      "userId": "uuid-user-6",
      "name": "Paul Comptable",
      "email": "paul@company.com"
    }
  ]
}
```

**Response Success (200):**
```json
{
  "success": true,
  "group": {
    "id": "group_finance",
    "name": "Équipe Finance & Comptabilité",
    "description": "Département financier et comptable unifié",
    "memberCount": 3,
    "updatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /security/groups/:id`
Supprimer un groupe

**Response Success (200):**
```json
{
  "success": true,
  "message": "Groupe supprimé"
}
```

---

## 🌐 **17. SÉCURITÉ - IdP (Identity Provider)**

### `GET /security/idp`
Liste des configurations IdP

**Response Success (200):**
```json
{
  "configs": [
    {
      "id": "uuid-idp-1",
      "name": "Azure AD SSO",
      "type": "saml",
      "entityId": "https://sts.windows.net/tenant-id/",
      "ssoUrl": "https://login.microsoftonline.com/tenant-id/saml2",
      "isActive": true,
      "createdAt": "2024-01-15T10:00:00Z"
    }
  ],
  "total": 1
}
```

---

### `POST /security/idp`
Créer une configuration IdP

**Request - SAML:**
```json
{
  "name": "Azure AD SSO",
  "type": "saml",
  "entityId": "https://sts.windows.net/tenant-id/",
  "ssoUrl": "https://login.microsoftonline.com/tenant-id/saml2",
  "certificate": "-----BEGIN CERTIFICATE-----\nMIIDdzCCAl+gAwIBAgIEAgAAuTANBg...\n-----END CERTIFICATE-----"
}
```

**Request - OAuth:**
```json
{
  "name": "Google OAuth",
  "type": "oauth",
  "clientId": "123456789-abcdefghijklmnop.apps.googleusercontent.com",
  "clientSecret": "GOCSPX-secretkeyhere",
  "authUrl": "https://accounts.google.com/o/oauth2/v2/auth",
  "tokenUrl": "https://oauth2.googleapis.com/token",
  "userInfoUrl": "https://www.googleapis.com/oauth2/v1/userinfo"
}
```

**Request - LDAP:**
```json
{
  "name": "Active Directory",
  "type": "ldap",
  "ldapUrl": "ldap://ad.company.com:389",
  "bindDn": "CN=Service Account,OU=Service Accounts,DC=company,DC=com",
  "bindPassword": "securePassword123",
  "baseDn": "DC=company,DC=com",
  "userSearchFilter": "(sAMAccountName={{username}})"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-idp-2",
    "name": "Azure AD SSO",
    "type": "saml",
    "entityId": "https://sts.windows.net/tenant-id/",
    "ssoUrl": "https://login.microsoftonline.com/tenant-id/saml2",
    "isActive": false,
    "createdAt": "2024-02-22T10:30:00Z"
  },
  "message": "Configuration IdP créée. Activez-la après les tests."
}
```

---

### `PUT /security/idp/:id`
Modifier une configuration

**Request:**
```json
{
  "name": "Azure AD SSO - Production",
  "type": "saml",
  "entityId": "https://sts.windows.net/new-tenant-id/",
  "ssoUrl": "https://login.microsoftonline.com/new-tenant-id/saml2",
  "certificate": "-----BEGIN CERTIFICATE-----\nNEWCERTIFICATEHERE...\n-----END CERTIFICATE-----",
  "isActive": true
}
```

**Response Success (200):**
```json
{
  "success": true,
  "config": {
    "id": "uuid-idp-1",
    "name": "Azure AD SSO - Production",
    "type": "saml",
    "isActive": true,
    "updatedAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /security/idp/:id`
Supprimer une configuration

**Response Success (200):**
```json
{
  "success": true,
  "message": "Configuration IdP supprimée"
}
```

---

### `POST /security/idp/test`
Tester une connexion IdP

**Request - SAML:**
```json
{
  "type": "saml",
  "entityId": "https://sts.windows.net/tenant-id/",
  "ssoUrl": "https://login.microsoftonline.com/tenant-id/saml2",
  "certificate": "-----BEGIN CERTIFICATE-----\n..."
}
```

**Request - LDAP:**
```json
{
  "type": "ldap",
  "ldapUrl": "ldap://ad.company.com:389",
  "bindDn": "CN=Service Account,OU=Service Accounts,DC=company,DC=com",
  "bindPassword": "securePassword123",
  "baseDn": "DC=company,DC=com"
}
```

**Response Success (200):**
```json
{
  "success": true,
  "message": "Connexion LDAP réussie. 1,245 utilisateurs trouvés.",
  "details": {
    "connectionTime": 123,
    "userCount": 1245
  }
}
```

**Response Error (400):**
```json
{
  "success": false,
  "message": "Échec de la connexion LDAP",
  "error": "Invalid credentials"
}
```

---

## 📊 **18. CONFIG - GROUPES & RÔLES (pour Workflows)**

### `GET /config/groups`
Liste des groupes pour workflows

**Response Success (200):**
```json
{
  "groups": [
    {
      "id": "group_finance",
      "name": "Équipe Finance",
      "memberCount": 5
    }
  ],
  "total": 1
}
```

---

### `POST /config/groups`
Créer un groupe

**Request:**
```json
{
  "id": "group_marketing",
  "name": "Équipe Marketing",
  "description": "Département marketing"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "group": {
    "id": "group_marketing",
    "name": "Équipe Marketing",
    "description": "Département marketing",
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/groups/:id`
Supprimer un groupe

**Response Success (200):**
```json
{
  "success": true,
  "message": "Groupe supprimé"
}
```

---

### `GET /config/roles`
Liste des rôles pour workflows

**Response Success (200):**
```json
{
  "roles": [
    {
      "id": "admin",
      "name": "Administrateur"
    },
    {
      "id": "validator",
      "name": "Validateur"
    },
    {
      "id": "user",
      "name": "Utilisateur"
    }
  ],
  "total": 3
}
```

---

### `POST /config/roles`
Créer un rôle

**Request:**
```json
{
  "id": "manager",
  "name": "Manager",
  "description": "Rôle de manager"
}
```

**Response Success (201):**
```json
{
  "success": true,
  "role": {
    "id": "manager",
    "name": "Manager",
    "description": "Rôle de manager",
    "createdAt": "2024-02-22T10:30:00Z"
  }
}
```

---

### `DELETE /config/roles/:id`
Supprimer un rôle

**Response Success (200):**
```json
{
  "success": true,
  "message": "Rôle supprimé"
}
```

---

## 🔍 **CODES D'ERREUR HTTP STANDARDS**

| Code | Signification | Utilisation |
|------|---------------|-------------|
| 200 | OK | Requête réussie |
| 201 | Created | Ressource créée avec succès |
| 400 | Bad Request | Données invalides ou manquantes |
| 401 | Unauthorized | Non authentifié |
| 403 | Forbidden | Accès interdit (pas les permissions) |
| 404 | Not Found | Ressource non trouvée |
| 409 | Conflict | Conflit (ex: email déjà utilisé) |
| 500 | Internal Server Error | Erreur serveur |

---

## 🔐 **AUTHENTIFICATION**

Tous les endpoints (sauf `/auth/signin` et `/auth/signup`) nécessitent un header d'authentification :

```
Authorization: Bearer <token>
```

Le token est obtenu lors de la connexion et doit être inclus dans toutes les requêtes.

---

## 📝 **NOTES IMPORTANTES**

1. **Timestamps** : Tous les timestamps sont au format ISO 8601 (UTC) : `2024-02-22T10:30:00Z`
2. **Pagination** : Les endpoints de liste supportent `?page=1&limit=50`
3. **Tri** : Utiliser `?sortBy=createdAt&order=desc`
4. **Filtres** : Utiliser `?status=active&role=admin`
5. **Chiffrement** : Les mots de passe et clés API doivent être chiffrés côté backend
6. **Validation** : Toutes les entrées doivent être validées et sanitizées
7. **CORS** : Configurer les headers CORS appropriés
8. **Rate Limiting** : Implémenter un rate limiting (ex: 100 req/min par IP)

---

Cette documentation complète permet au backend d'implémenter tous les endpoints avec les structures de données exactes attendues par le frontend ! 🚀
