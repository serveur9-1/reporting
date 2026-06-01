-- Extension pour UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: users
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

-- Table: profiles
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

-- Table: file_type_configs
CREATE TABLE file_type_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) UNIQUE NOT NULL,
  extensions TEXT[],
  validation_rules JSONB,
  mappings JSONB,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: workflows
CREATE TABLE workflows (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  steps JSONB NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: templates
CREATE TABLE templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) UNIQUE NOT NULL,
  file_data TEXT,
  file_name VARCHAR(255),
  orientation VARCHAR(20) DEFAULT 'portrait',
  placeholders TEXT[],
  tables JSONB,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: calculations
CREATE TABLE calculations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) UNIQUE NOT NULL,
  linked_template VARCHAR(255),
  linked_placeholder VARCHAR(255),
  type VARCHAR(50),
  formula TEXT,
  data_source TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: imports
CREATE TABLE imports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(100),
  data JSONB NOT NULL,
  row_count INTEGER,
  column_count INTEGER,
  import_date TIMESTAMP DEFAULT NOW(),
  imported_by UUID REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'completed',
  error_message TEXT
);

-- Table: reports
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_name VARCHAR(255) NOT NULL,
  generated_data JSONB,
  file_data TEXT,
  format VARCHAR(10),
  status VARCHAR(50) DEFAULT 'generated',
  generated_by UUID REFERENCES users(id),
  generated_at TIMESTAMP DEFAULT NOW(),
  date_range_start DATE,
  date_range_end DATE
);

-- Table: validations
CREATE TABLE validations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID REFERENCES reports(id) ON DELETE CASCADE,
  workflow_id VARCHAR(100) REFERENCES workflows(id),
  current_step INTEGER DEFAULT 1,
  status VARCHAR(50) DEFAULT 'pending',
  submitted_by UUID REFERENCES users(id),
  submitted_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP,
  validation_history JSONB
);

-- Table: validation_actions
CREATE TABLE validation_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  validation_id UUID REFERENCES validations(id) ON DELETE CASCADE,
  step_number INTEGER NOT NULL,
  action VARCHAR(50) NOT NULL,
  comment TEXT,
  validator_id UUID REFERENCES users(id),
  validator_name VARCHAR(255),
  signature_id UUID REFERENCES user_signatures(id),
  signature_image TEXT,
  request_modifications BOOLEAN DEFAULT false,
  modification_notes TEXT,
  action_date TIMESTAMP DEFAULT NOW()
);

-- Table: email_import_configs
CREATE TABLE email_import_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  email_address VARCHAR(255) NOT NULL,
  email_password_encrypted TEXT,
  file_type VARCHAR(100),
  auto_import BOOLEAN DEFAULT false,
  schedule VARCHAR(100),
  last_sync TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  subject_filter VARCHAR(500),
  sender_filter VARCHAR(255),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: api_configs
CREATE TABLE api_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  base_url VARCHAR(500) NOT NULL,
  auth_type VARCHAR(50) DEFAULT 'none',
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

-- Table: database_configs
CREATE TABLE database_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL,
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

-- Table: notification_settings
CREATE TABLE notification_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) UNIQUE,
  email_notifications JSONB,
  in_app_notifications JSONB,
  slack_notifications JSONB,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: roles
CREATE TABLE roles (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  permissions JSONB,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: groups
CREATE TABLE groups (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  members JSONB,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: user_groups
CREATE TABLE user_groups (
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  group_id VARCHAR(100) REFERENCES groups(id) ON DELETE CASCADE,
  joined_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (user_id, group_id)
);

-- Table: idp_configs
CREATE TABLE idp_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL,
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

-- Indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_imports_imported_by ON imports(imported_by);
CREATE INDEX idx_imports_import_date ON imports(import_date);
CREATE INDEX idx_reports_generated_by ON reports(generated_by);
CREATE INDEX idx_reports_status ON reports(status);
CREATE INDEX idx_validations_report_id ON validations(report_id);
CREATE INDEX idx_validations_status ON validations(status);
CREATE INDEX idx_validation_actions_validation_id ON validation_actions(validation_id);

-- Table: audit_logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  user_email VARCHAR(255),
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50),
  resource_id UUID,
  details TEXT,
  ip_address VARCHAR(45),
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp);

-- Table: user_signatures
CREATE TABLE user_signatures (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  signature_image TEXT,
  signature_type VARCHAR(20) DEFAULT 'image',
  is_default BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_signatures_user_id ON user_signatures(user_id);
