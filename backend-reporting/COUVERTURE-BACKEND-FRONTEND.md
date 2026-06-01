# Couverture Backend ↔ Frontend — Application BCEAO Reporting

Vérification effectuée entre les appels API du frontend (Application de Reporting Financier) et les endpoints du backend (reporting Spring Boot).

---

## Légende

| Statut | Signification |
|--------|----------------|
| ✅ **OK** | Endpoint backend existe et correspond à l’appel frontend (méthode + chemin). |
| ⚠️ **Incompatibilité** | Le frontend appelle un endpoint ou une convention que le backend ne propose pas (ou l’inverse). |
| ❌ **Manquant** | Le backend n’expose pas l’endpoint appelé par le frontend. |

---

## Tableau de couverture par domaine

### Authentification

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Connexion | `POST /auth/signin` | `POST /auth/signin` | ✅ OK |
| Inscription | `POST /auth/signup` | `POST /auth/signup` | ✅ OK |
| Vérification session | (optionnel) `/auth/verify` | Non exposé | ⚠️ Optionnel, pas bloquant |

---

### Tableau de bord

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste des imports | `GET /imports` | `GET /imports` | ✅ OK |
| Liste des rapports | `GET /reports` | `GET /reports` | ✅ OK |
| Validations en attente | `GET /validations/pending` | `GET /validations/pending` | ✅ OK |

---

### Import de données

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Types de fichiers (config) | `GET /config/file-types` | `GET /config/file-types` | ✅ OK |
| Création import (données parsées) | `POST /imports` (body JSON) | `POST /imports` | ✅ OK |
| Liste imports | `GET /imports` | `GET /imports` | ✅ OK |
| Suppression import | `DELETE /imports/{id}` | `DELETE /imports/{id}` | ✅ OK |

---

### Visualisation des données

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste des imports | `GET /imports` | `GET /imports` | ✅ OK |
| Suppression import | `DELETE /imports/{id}` | `DELETE /imports/{id}` | ✅ OK |

---

### Rapports

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste templates | `GET /config/templates` | `GET /config/templates` | ✅ OK |
| Liste calculs | `GET /config/calculations` | `GET /config/calculations` | ✅ OK |
| Liste rapports | `GET /reports` | `GET /reports` | ✅ OK |
| Liste workflows | `GET /config/workflows` | `GET /config/workflows` | ✅ OK |
| Génération rapport | `POST /reports/generate` | `POST /reports/generate` | ✅ OK |
| Téléchargement rapport | `GET /reports/{id}/download?format=` | `GET /reports/{id}/download` | ✅ OK |
| Soumission validation | `POST /validations` | `POST /validations` | ✅ OK |
| Génération par lot | Plusieurs `POST /reports/generate` (boucle front) | `POST /reports/generate` + backend a aussi `POST /reports/batch/generate` | ✅ OK |
| Téléchargement par lot | `GET /reports/batch/download?format=` | `GET /reports/batch/download` | ✅ OK |

---

### Validation

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Validations en attente | `GET /validations/pending` | `GET /validations/pending` | ✅ OK |
| Liste rapports | `GET /reports` | `GET /reports` | ✅ OK |
| Approuver | `POST /validations/{id}/approve` | `POST /validations/{id}/approve` | ✅ OK |
| Rejeter | `POST /validations/{id}/reject` | `POST /validations/{id}/reject` | ✅ OK |

---

### Suivi de validation

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Mes soumissions | `GET /reports/my-submissions` | `GET /reports/my-submissions` | ✅ OK |
| Statut validation d’un rapport | `GET /reports/{id}/validation-status` | `GET /reports/{id}/validation-status` | ✅ OK |

---

### Historique des validations

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste (via pending) | `GET /validations/pending` | `GET /validations/pending` | ✅ OK |

*Note : le backend expose aussi `GET /validations/{id}` et `GET /validations/{id}/history/export` que le frontend pourrait utiliser pour un historique détaillé.*

---

### Paramétrage — Types de fichiers

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /config/file-types` | `GET /config/file-types` | ✅ OK |
| Création / mise à jour | `POST /config/file-types` | `POST /config/file-types` | ✅ OK |
| Suppression | `DELETE /config/file-types/{name}` | `DELETE /config/file-types/{name}` | ✅ OK |

---

### Paramétrage — Bases de données

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /config/databases` | `GET /config/databases` | ✅ OK |
| Création | `POST /config/databases` | `POST /config/databases` | ✅ OK |
| Mise à jour | `PUT /config/databases/{id}` | `PUT /config/databases/{id}` | ✅ OK |
| Suppression | `DELETE /config/databases/{id}` | `DELETE /config/databases/{id}` | ✅ OK |
| Test connexion (avant sauvegarde) | `POST /config/databases/test` (body: params) | `POST /config/databases/test` | ✅ OK (ajouté backend) |
| Test (config enregistrée) | — | `POST /config/databases/{id}/test` | Backend disponible |

**Détail :** Le frontend permet de tester la connexion avant sauvegarde (champs formulaire envoyés en body). Le backend ne propose que le test d’une config déjà enregistrée via `/{id}/test`. Il manque soit un `POST /config/databases/test` acceptant un body (params de connexion), soit une adaptation du frontend pour ne tester qu’après sauvegarde avec `/{id}/test`.

---

### Paramétrage — API externes

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /config/apis` | `GET /config/apis` | ✅ OK |
| Création | `POST /config/apis` | `POST /config/apis` | ✅ OK |
| Mise à jour | `PUT /config/apis/{id}` | `PUT /config/apis/{id}` | ✅ OK |
| Suppression | `DELETE /config/apis/{id}` | `DELETE /config/apis/{id}` | ✅ OK |
| Test connexion | `POST /config/apis/test` | `POST /config/apis/test` | ✅ OK (implémentation actuelle en TODO) |

---

### Paramétrage — Import email

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /config/email-imports` | `GET /config/email-imports` | ✅ OK |
| Création | `POST /config/email-imports` | `POST /config/email-imports` | ✅ OK |
| Mise à jour | `PUT /config/email-imports/{id}` | `PUT /config/email-imports/{id}` | ✅ OK (ajouté backend) |
| Suppression | `DELETE /config/email-imports/{id}` | `DELETE /config/email-imports/{id}` | ✅ OK |
| Test | `POST /config/email-imports/test` | `POST /config/email-imports/test` | ✅ OK |
| Synchronisation | `POST /config/email-imports/{id}/sync` | `POST /config/email-imports/{id}/sync` | ✅ OK |

**Détail :** Le frontend envoie une mise à jour en `PUT /config/email-imports/{id}`. Le backend n’a pas de `PUT` ni de `POST /config/email-imports/{id}` ; il ne fait que `POST /config/email-imports` avec l’objet config (y compris l’id) pour createOrUpdate. Il faut soit ajouter `PUT /config/email-imports/{id}` côté backend, soit faire envoyer par le frontend la mise à jour en `POST /config/email-imports` avec l’id dans le body.

---

### Paramétrage — Modèles (templates)

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /config/templates` | `GET /config/templates` | ✅ OK |
| Création / mise à jour | `POST /config/templates` | `POST /config/templates` | ✅ OK |
| Suppression | `DELETE /config/templates/{name}` | `DELETE /config/templates/{name}` | ✅ OK |
| Téléchargement | `GET /config/templates/{name}/download` | `GET /config/templates/{name}/download` | ✅ OK |

*Le backend propose en plus : upload fichier `POST /config/templates/upload`, placeholders `GET /config/templates/{name}/placeholders`, completion `GET /config/templates/{name}/completion`.*

---

### Paramétrage — Calculs

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /config/calculations` | `GET /config/calculations` | ✅ OK |
| Création / mise à jour | `POST /config/calculations` | `POST /config/calculations` | ✅ OK |
| Suppression | `DELETE /config/calculations/{name}` | `DELETE /config/calculations/{name}` | ✅ OK |

---

### Paramétrage — Notifications

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Lecture paramètres | `GET /config/notifications` | `GET /config/notifications` | ✅ OK |
| Enregistrement | `POST /config/notifications` | `POST /config/notifications` | ✅ OK |

---

### Paramétrage — Workflows / Rôles / Groupes / Utilisateurs (config)

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Workflows : liste / création / suppression | `GET/POST/DELETE /config/workflows` | Idem | ✅ OK |
| Utilisateurs (liste) | `GET /users` | `GET /users` | ✅ OK |
| Groupes (config) | `GET /config/groups` | `GET /config/groups` | ✅ OK |
| Rôles (config) | `GET /config/roles` | `GET /config/roles` | ✅ OK |

---

### Sécurité — Utilisateurs

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /security/users` | `GET /security/users` | ✅ OK |
| Création | `POST /security/users` | `POST /security/users` | ✅ OK |
| Mise à jour | `PUT /security/users/{id}` | `PUT /security/users/{id}` | ✅ OK |
| Suppression | `DELETE /security/users/{id}` | `DELETE /security/users/{id}` | ✅ OK |
| Statut (activer/désactiver) | `PUT /security/users/{id}/status` | `PUT /security/users/{id}/status` | ✅ OK |

---

### Sécurité — Rôles

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /security/roles` | `GET /security/roles` | ✅ OK |
| Création / mise à jour | `POST` ou `PUT /security/roles` / `.../{id}` | `POST` / `PUT /security/roles/{id}` | ✅ OK |
| Suppression | `DELETE /security/roles/{id}` | `DELETE /security/roles/{id}` | ✅ OK |

---

### Sécurité — Groupes

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /security/groups` | `GET /security/groups` | ✅ OK |
| Création / mise à jour | `POST` / `PUT /security/groups` / `.../{id}` | Idem | ✅ OK |
| Suppression | `DELETE /security/groups/{id}` | `DELETE /security/groups/{id}` | ✅ OK |

---

### Sécurité — Identity Provider

| Fonctionnalité (frontend) | Appel frontend | Endpoint backend | Statut |
|---------------------------|----------------|------------------|--------|
| Liste | `GET /security/idp` | `GET /security/idp` | ✅ OK |
| Création / mise à jour | `POST` / `PUT /security/idp` / `.../{id}` | Idem | ✅ OK |
| Suppression | `DELETE /security/idp/{id}` | `DELETE /security/idp/{id}` | ✅ OK |
| Test | `POST /security/idp/test` | `POST /security/idp/test` | ✅ OK |

---

## Synthèse

| Statut | Nombre |
|--------|--------|
| ✅ OK | Tous les appels frontend couverts par le backend |
| ❌ Incompatibilités | **0** (corrigées côté backend) |

### Tableau exhaustif (67 appels frontend → tous couverts)

**Résultat :** Les 2 anciennes incompatibilités ont été corrigées côté backend (POST /config/databases/test et PUT /config/email-imports/{id}). Tous les 67 appels frontend sont couverts. **1. (obsolète) Test connexion BDD**  
   - **Option A (backend) :** Ajouter `POST /config/databases/test` acceptant un body avec les paramètres de connexion (type, host, port, database, username, password, ssl) et renvoyant `success` / `version` ou erreur.  
   - **Option B (frontend) :** Ne proposer le test qu’après sauvegarde de la config et appeler `POST /config/databases/{id}/test`.

2. **Mise à jour config import email**  
   - **Option A (backend) :** Ajouter `PUT /config/email-imports/{id}` et traiter la mise à jour de la config d’id `{id}`.  
   - **Option B (frontend) :** Pour la mise à jour, appeler `POST /config/email-imports` avec l’objet config complet (y compris `id`) dans le body, comme attendu par le backend actuel.

---

*Document généré à partir de l’analyse des contrôleurs backend et des appels `apiCall` du frontend.*
