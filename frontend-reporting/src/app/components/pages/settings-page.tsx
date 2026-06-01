import React from 'react';
import { FileTypesConfig } from './settings-file-types';
import { WorkflowsConfig, APIConfig } from './settings-workflows';
import { DatabasesConfig } from './databases-config';
import { EmailImportConfig } from './email-import-config';
import TemplatesConfig from './templates-config';
import { CalculationsConfigPage } from './settings-calculations';
import { NotificationsConfig } from './notifications-config';
import { SecurityRoles } from './security-roles';
import { SecurityUsers } from './security-users';
import { SecurityGroups } from './security-groups';
import { SecurityIdP } from './security-idp';

interface SettingsPageProps {
  section: string;
}

export function SettingsPage({ section }: SettingsPageProps) {
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {section === 'file-types' && <FileTypesConfig />}
      {section === 'workflows' && <WorkflowsConfig />}
      {section === 'databases' && <DatabasesConfig />}
      {section === 'api' && <APIConfig />}
      {section === 'email' && <EmailImportConfig />}
      {section === 'templates' && <TemplatesConfig />}
      {section === 'calculations' && <CalculationsConfigPage />}
      {section === 'notifications' && <NotificationsConfig />}
      {section === 'roles' && <SecurityRoles />}
      {section === 'users' && <SecurityUsers />}
      {section === 'groups' && <SecurityGroups />}
      {section === 'idp' && <SecurityIdP />}
    </div>
  );
}
