import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Bell, Mail, Save, CheckCircle, XCircle, Server, Eye, EyeOff, Lock } from 'lucide-react';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';

// ══════════════════════════════════════════════════════
// SMTP Config Section (sub-component)
// ══════════════════════════════════════════════════════
function SmtpConfigSection() {
  const [smtp, setSmtp] = useState({
    host: '', port: 587, username: '', password: '',
    fromEmail: '', fromName: '', enableTls: true, enableSsl: false, enabled: false,
  });
  const [hasPassword, setHasPassword] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiCall('/config/smtp').then(d => {
      setSmtp(prev => ({
        ...prev,
        host: d.host || '', port: d.port || 587,
        username: d.username || '', fromEmail: d.fromEmail || '',
        fromName: d.fromName || '', enableTls: d.enableTls ?? true,
        enableSsl: d.enableSsl ?? false, enabled: d.enabled ?? false,
      }));
      setHasPassword(!!d.hasPassword);
    }).catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const body: any = { ...smtp };
      if (!body.password) delete body.password; // don't overwrite if blank
      await apiCall('/config/smtp', { method: 'POST', body: JSON.stringify(body) });
      toast.success('Configuration SMTP sauvegardée');
      if (smtp.password) setHasPassword(true);
      setSmtp(p => ({ ...p, password: '' }));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Server className="w-5 h-5" />
          Configuration SMTP
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Paramétrez le serveur d'envoi d'emails pour toutes les notifications de l'application
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Enable toggle */}
        <label className="flex items-center gap-3 p-3 bg-muted/40 rounded-lg cursor-pointer">
          <input
            type="checkbox" checked={smtp.enabled}
            onChange={e => setSmtp(p => ({ ...p, enabled: e.target.checked }))}
            className="w-4 h-4"
          />
          <div>
            <span className="text-sm font-medium">Activer l'envoi d'emails</span>
            <p className="text-xs text-muted-foreground">Les notifications par email seront envoyées via ce serveur SMTP</p>
          </div>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Hôte SMTP *" value={smtp.host}
            onChange={e => setSmtp(p => ({ ...p, host: e.target.value }))}
            placeholder="smtp.gmail.com" />
          <div>
            <label className="block text-sm font-medium mb-1.5">Port *</label>
            <input type="number" value={smtp.port}
              onChange={e => setSmtp(p => ({ ...p, port: parseInt(e.target.value) || 587 }))}
              className="w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="587" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Nom d'utilisateur" value={smtp.username}
            onChange={e => setSmtp(p => ({ ...p, username: e.target.value }))}
            placeholder="user@example.com" />
          <div>
            <label className="block text-sm font-medium mb-1.5">
              Mot de passe {hasPassword && <span className="text-xs text-green-600 ml-1">(configuré)</span>}
            </label>
            <div className="relative">
              <input type={showPwd ? 'text' : 'password'} value={smtp.password}
                onChange={e => setSmtp(p => ({ ...p, password: e.target.value }))}
                placeholder={hasPassword ? '••••••• (laisser vide pour conserver)' : 'Mot de passe SMTP'}
                className="w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm pr-10 focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <button type="button" onClick={() => setShowPwd(!showPwd)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Email expéditeur" value={smtp.fromEmail}
            onChange={e => setSmtp(p => ({ ...p, fromEmail: e.target.value }))}
            placeholder="noreply@example.com" />
          <Input label="Nom expéditeur" value={smtp.fromName}
            onChange={e => setSmtp(p => ({ ...p, fromName: e.target.value }))}
            placeholder="HAKO'S Reporting" />
        </div>

        <div className="flex gap-6">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={smtp.enableTls}
              onChange={e => setSmtp(p => ({ ...p, enableTls: e.target.checked }))}
              className="w-4 h-4" />
            <span className="text-sm font-medium">STARTTLS (port 587)</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={smtp.enableSsl}
              onChange={e => setSmtp(p => ({ ...p, enableSsl: e.target.checked }))}
              className="w-4 h-4" />
            <span className="text-sm font-medium">SSL/TLS (port 465)</span>
          </label>
        </div>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={saving}>
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Sauvegarde...' : 'Enregistrer SMTP'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function NotificationsConfig() {
  const [notificationSettings, setNotificationSettings] = useState({
    importData: {
      inAppEnabled: true,
      emailEnabled: true,
      emailSubject: 'Nouvelles données importées',
      emailBody: 'Le fichier {{fileName}} a été importé avec succès. {{rowCount}} lignes ont été ajoutées.',
    },
    reportGenerated: {
      inAppEnabled: true,
      emailEnabled: true,
      emailSubject: 'Rapport généré : {{reportName}}',
      emailBody: 'Le rapport {{reportName}} a été généré avec succès pour la période du {{startDate}} au {{endDate}}.',
    },
    reportSubmitted: {
      inAppEnabled: true,
      emailEnabled: true,
      emailSubject: 'Rapport soumis à validation : {{reportName}}',
      emailBody: 'Le rapport {{reportName}} a été soumis pour validation. Vous pouvez suivre son état dans l\'application.',
    },
    reportApproved: {
      inAppEnabled: true,
      emailEnabled: true,
      emailSubject: 'Rapport approuvé : {{reportName}}',
      emailBody: 'Le rapport {{reportName}} a été approuvé par {{validatorName}} le {{approvalDate}}.',
    },
    reportRejected: {
      inAppEnabled: true,
      emailEnabled: true,
      emailSubject: 'Rapport rejeté : {{reportName}}',
      emailBody: 'Le rapport {{reportName}} a été rejeté par {{validatorName}}. Motif : {{reason}}',
    },
  });

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadNotificationSettings();
  }, []);

  const loadNotificationSettings = async () => {
    try {
      const result = await apiCall('/config/notifications');
      const raw = result?.settings;
      // Ne remplacer que si le backend renvoie la même structure (catégories importData, reportGenerated, etc.)
      if (raw && typeof raw === 'object' && 'importData' in raw) {
        setNotificationSettings((prev) => ({
          ...prev,
          ...raw,
        }));
      }
    } catch (error: any) {
      // Gérer silencieusement les erreurs pour les endpoints non implémentés
      if (!error.message?.includes('non implémenté') &&
          !error.message?.includes('connexion au serveur')) {
        console.error('Load notification settings error:', error.message);
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiCall('/config/notifications', {
        method: 'POST',
        body: JSON.stringify({ settings: notificationSettings }),
      });

      toast.success('Paramètres de notification sauvegardés');
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (category: string, field: string, value: any) => {
    setNotificationSettings({
      ...notificationSettings,
      [category]: {
        ...notificationSettings[category as keyof typeof notificationSettings],
        [field]: value,
      },
    });
  };

  const notificationTypes = [
    {
      key: 'passwordReset',
      title: 'Réinitialisation de mot de passe',
      description: 'Email envoyé lors d\'une demande de réinitialisation de mot de passe',
      variables: ['userName', 'resetLink', 'resetToken', 'expiresIn'],
    },
    {
      key: 'importData',
      title: 'Import de données',
      description: 'Notification lors de l\'import de nouvelles données',
      variables: ['fileName', 'rowCount', 'fileType', 'importDate'],
    },
    {
      key: 'reportGenerated',
      title: 'Rapport généré',
      description: 'Notification lors de la génération d\'un rapport',
      variables: ['reportName', 'startDate', 'endDate', 'generatedBy'],
    },
    {
      key: 'reportSubmitted',
      title: 'Rapport soumis à validation',
      description: 'Notification lors de la soumission d\'un rapport pour validation',
      variables: ['reportName', 'submittedBy', 'submissionDate'],
    },
    {
      key: 'reportApproved',
      title: 'Rapport approuvé',
      description: 'Notification lors de l\'approbation d\'un rapport',
      variables: ['reportName', 'validatorName', 'approvalDate', 'comments'],
    },
    {
      key: 'reportRejected',
      title: 'Rapport rejeté',
      description: 'Notification lors du rejet d\'un rapport',
      variables: ['reportName', 'validatorName', 'rejectionDate', 'reason'],
    },
  ];

  const defaultCategorySettings = {
    inAppEnabled: true,
    emailEnabled: true,
    emailSubject: '',
    emailBody: '',
  };

  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Notifications</h1>
        <p className="text-muted-foreground mt-2">
          Configurez les notifications in-app et par email pour les événements de l'application
        </p>
      </div>

      {/* SMTP Config */}
      <SmtpConfigSection />

      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Paramètres de notification</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Configurez les notifications in-app et par email pour les événements de l'application
              </p>
            </div>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (
                <>
                  <Save className="w-4 h-4 mr-2 animate-pulse" />
                  Sauvegarde...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Enregistrer
                </>
              )}
            </Button>
          </div>
        </CardHeader>
      </Card>

      <div className="space-y-6">
        {notificationTypes.map((type) => {
          const settings = (notificationSettings[type.key as keyof typeof notificationSettings]
            ?? defaultCategorySettings) as typeof defaultCategorySettings & { emailSubject?: string; emailBody?: string };
          return (
            <Card key={type.key}>
              <CardHeader>
                <CardTitle className="text-lg">{type.title}</CardTitle>
                <p className="text-sm text-muted-foreground">{type.description}</p>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Activation des notifications */}
                <div className="flex gap-6">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.inAppEnabled ?? true}
                      onChange={(e) => updateSetting(type.key, 'inAppEnabled', e.target.checked)}
                      className="w-4 h-4"
                    />
                    <Bell className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium">Notification in-app</span>
                  </label>

                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.emailEnabled ?? true}
                      onChange={(e) => updateSetting(type.key, 'emailEnabled', e.target.checked)}
                      className="w-4 h-4"
                    />
                    <Mail className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium">Notification par email</span>
                  </label>
                </div>

                {/* Configuration email */}
                {(settings.emailEnabled ?? true) && (
                  <div className="border rounded-md p-4 space-y-4 bg-muted/30">
                    <Input
                      label="Objet de l'email"
                      value={settings.emailSubject ?? ''}
                      onChange={(e) => updateSetting(type.key, 'emailSubject', e.target.value)}
                      placeholder="Objet du message"
                    />

                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Corps de l'email
                      </label>
                      <textarea
                        value={settings.emailBody ?? ''}
                        onChange={(e) => updateSetting(type.key, 'emailBody', e.target.value)}
                        className="w-full min-h-[120px] p-3 border border-border rounded-md resize-y"
                        placeholder="Contenu du message"
                      />
                    </div>

                    <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
                      <p className="text-xs font-medium text-blue-900 mb-2">Variables disponibles:</p>
                      <div className="flex flex-wrap gap-2">
                        {type.variables.map((variable) => (
                          <code key={variable} className="text-xs px-2 py-1 bg-white rounded border border-blue-300 text-blue-700">
                            {`{{${variable}}}`}
                          </code>
                        ))}
                      </div>
                      <p className="text-xs text-blue-700 mt-2">
                        Utilisez ces variables dans l'objet et le corps de l'email. Elles seront remplacées automatiquement.
                      </p>
                    </div>
                  </div>
                )}

                {/* Statut */}
                <div className="flex items-center gap-2 text-sm">
                  {((settings.inAppEnabled ?? true) || (settings.emailEnabled ?? true)) ? (
                    <>
                      <CheckCircle className="w-4 h-4 text-green-600" />
                      <span className="text-green-700 font-medium">
                        Notifications actives
                        {(settings.inAppEnabled ?? true) && (settings.emailEnabled ?? true) && ' (in-app + email)'}
                        {(settings.inAppEnabled ?? true) && !(settings.emailEnabled ?? true) && ' (in-app uniquement)'}
                        {!(settings.inAppEnabled ?? true) && (settings.emailEnabled ?? true) && ' (email uniquement)'}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-gray-400" />
                      <span className="text-muted-foreground">Notifications désactivées</span>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
