import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Upload,
  Eye,
  FileText,
  CheckCircle,
  Settings,
  LogOut,
  Database,
  Workflow,
  Clock,
  ChevronDown,
  ChevronRight,
  FileType,
  Calculator,
  Mail,
  Bell,
  Shield,
  Users,
  User,
  Key,
  Archive,
  X,
  CheckCheck,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { HakosLogo } from '../ui/hakos-logo';
import { apiCall } from '../../../lib/api';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onLogout: () => void;
  userRole: string;
  userName?: string;
  userEmail?: string;
}

export function Sidebar({ currentPage, onNavigate, onLogout, userRole, userName, userEmail }: SidebarProps) {
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [dataSourcesExpanded, setDataSourcesExpanded] = useState(false);
  const [securityExpanded, setSecurityExpanded] = useState(false);

  // ── Notifications ──
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    try {
      const data = await apiCall('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // silently fail
    }
  };

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const markOneRead = async (id: string) => {
    try {
      await apiCall(`/notifications/${id}/read`, { method: 'POST' });
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch {}
  };

  const markAllRead = async () => {
    try {
      await apiCall('/notifications/read-all', { method: 'POST' });
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };

  const menuItems = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, roles: ['user', 'validator', 'admin'] },
    { id: 'import', label: 'Import de données', icon: Upload, roles: ['user', 'admin'] },
    { id: 'data', label: 'Visualisation', icon: Eye, roles: ['user', 'validator', 'admin'] },
    { id: 'reports', label: 'Rapports', icon: FileText, roles: ['user', 'admin'] },
    { id: 'validation-tracking', label: 'Suivi de validation', icon: Clock, roles: ['user', 'admin'] },
    { id: 'validation', label: 'Validation', icon: CheckCircle, roles: ['validator', 'admin'] },
    { id: 'validation-history', label: 'Historique', icon: Database, roles: ['user', 'validator', 'admin'] },
    { id: 'document-archive', label: 'Archives', icon: Archive, roles: ['user', 'validator', 'admin'] },
  ];

  const dataSourcesSubMenu = [
    { id: 'settings-file-types', label: 'Types de fichiers', icon: FileType },
    { id: 'settings-databases', label: 'Bases de données', icon: Database },
    { id: 'settings-api', label: 'API externes', icon: Database },
    { id: 'settings-email', label: 'Import par email', icon: Mail },
  ];

  const securitySubMenu = [
    { id: 'settings-roles', label: 'Rôles et permissions', icon: Shield },
    { id: 'settings-users', label: 'Utilisateurs', icon: User },
    { id: 'settings-groups', label: 'Groupes', icon: Users },
    { id: 'settings-idp', label: 'Identity Provider', icon: Key },
  ];

  const settingsSubMenu = [
    { id: 'settings-workflows', label: 'Circuits de validation', icon: Workflow },
    { id: 'settings-templates', label: 'Modèles de rapport', icon: FileText },
    { id: 'settings-calculations', label: 'Calculs', icon: Calculator },
    { id: 'settings-notifications', label: 'Notifications', icon: Bell },
  ];

  const isOnDataSourcesPage = currentPage.startsWith('settings-file-types') ||
    currentPage.startsWith('settings-databases') ||
    currentPage.startsWith('settings-api') ||
    currentPage.startsWith('settings-email');

  const notifTypeLabel = (type: string) => {
    const map: Record<string, string> = {
      validation_submitted: 'Soumission',
      validation_approved: 'Approbation',
      validation_rejected: 'Rejet',
      report_generated: 'Rapport',
      import_done: 'Import',
      system: 'Système',
    };
    return map[type] || type;
  };

  return (
    <div className="h-screen w-64 bg-[var(--baci-orange)] text-white flex flex-col">
      <div className="p-4 border-b border-white/20">
        <div className="flex items-center gap-3">
          <HakosLogo color="white" size={44} />
          <div>
            <p className="text-lg font-bold text-white tracking-wider">HAKO'S</p>
            <p className="text-[10px] text-white/70 leading-tight">by Gnanzouky Technologies</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {menuItems
          .filter(item => item.roles.includes(userRole))
          .map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-md transition-colors',
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="text-sm font-medium">{item.label}</span>
              </button>
            );
          })}

        {/* Menu Paramétrage déroulant */}
        {userRole === 'admin' && (
          <div className="mt-2">
            <button
              onClick={() => setSettingsExpanded(!settingsExpanded)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3 rounded-md transition-colors',
                currentPage.startsWith('settings-')
                  ? 'bg-white/20 text-white'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              )}
            >
              <Settings className="w-5 h-5" />
              <span className="text-sm font-medium flex-1 text-left">Paramétrage</span>
              {settingsExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>

            {settingsExpanded && (
              <div className="mt-1 ml-4 space-y-1">
                {/* Sources de données */}
                <div>
                  <button
                    onClick={() => setDataSourcesExpanded(!dataSourcesExpanded)}
                    className={cn(
                      'w-full flex items-center gap-2 px-3 py-2 rounded-md transition-colors text-sm',
                      isOnDataSourcesPage ? 'bg-white/20 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
                    )}
                  >
                    <Database className="w-4 h-4" />
                    <span className="text-xs font-medium flex-1 text-left">Sources de données</span>
                    {dataSourcesExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {dataSourcesExpanded && (
                    <div className="mt-1 ml-3 space-y-1">
                      {dataSourcesSubMenu.map((subSubItem) => {
                        const SubSubIcon = subSubItem.icon;
                        return (
                          <button
                            key={subSubItem.id}
                            onClick={() => onNavigate(subSubItem.id)}
                            className={cn(
                              'w-full flex items-center gap-2 px-3 py-2 rounded-md transition-colors',
                              currentPage === subSubItem.id
                                ? 'bg-white/20 text-white'
                                : 'text-white/60 hover:bg-white/10 hover:text-white'
                            )}
                          >
                            <SubSubIcon className="w-3 h-3" />
                            <span className="text-xs font-medium">{subSubItem.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sécurité */}
                <div>
                  <button
                    onClick={() => setSecurityExpanded(!securityExpanded)}
                    className={cn(
                      'w-full flex items-center gap-2 px-3 py-2 rounded-md transition-colors text-sm',
                      currentPage.startsWith('settings-roles') || currentPage.startsWith('settings-users') ||
                      currentPage.startsWith('settings-groups') || currentPage.startsWith('settings-idp')
                        ? 'bg-white/20 text-white'
                        : 'text-white/70 hover:bg-white/10 hover:text-white'
                    )}
                  >
                    <Shield className="w-4 h-4" />
                    <span className="text-xs font-medium flex-1 text-left">Sécurité</span>
                    {securityExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {securityExpanded && (
                    <div className="mt-1 ml-3 space-y-1">
                      {securitySubMenu.map((subSubItem) => {
                        const SubSubIcon = subSubItem.icon;
                        return (
                          <button
                            key={subSubItem.id}
                            onClick={() => onNavigate(subSubItem.id)}
                            className={cn(
                              'w-full flex items-center gap-2 px-3 py-2 rounded-md transition-colors',
                              currentPage === subSubItem.id
                                ? 'bg-white/20 text-white'
                                : 'text-white/60 hover:bg-white/10 hover:text-white'
                            )}
                          >
                            <SubSubIcon className="w-3 h-3" />
                            <span className="text-xs font-medium">{subSubItem.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Autres sous-menus */}
                {settingsSubMenu.map((subItem) => {
                  const SubIcon = subItem.icon;
                  return (
                    <button
                      key={subItem.id}
                      onClick={() => onNavigate(subItem.id)}
                      className={cn(
                        'w-full flex items-center gap-2 px-3 py-2 rounded-md transition-colors text-sm',
                        currentPage === subItem.id
                          ? 'bg-white/20 text-white'
                          : 'text-white/70 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <SubIcon className="w-4 h-4" />
                      <span className="text-xs font-medium">{subItem.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Zone utilisateur */}
      <div className="p-4 border-t border-white/10 space-y-2">
        {/* Notifications bell */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="w-full flex items-center gap-3 px-4 py-2 rounded-md text-white/80 hover:bg-white/10 hover:text-white transition-colors"
          >
            <div className="relative">
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </div>
            <span className="text-sm font-medium flex-1 text-left">Notifications</span>
            {unreadCount > 0 && (
              <span className="text-xs bg-red-500 text-white px-1.5 py-0.5 rounded-full">{unreadCount}</span>
            )}
          </button>

          {/* Dropdown */}
          {notifOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-2 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-50 w-80">
              <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
                <span className="text-sm font-semibold text-gray-800">Notifications</span>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                    >
                      <CheckCheck className="w-3 h-3" />
                      Tout lire
                    </button>
                  )}
                  <button onClick={() => setNotifOpen(false)} className="text-gray-400 hover:text-gray-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="py-8 text-center text-sm text-gray-400">
                    <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    Aucune notification
                  </div>
                ) : (
                  notifications.slice(0, 20).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => { if (!n.isRead) markOneRead(n.id); }}
                      className={cn(
                        'px-4 py-3 border-b border-gray-50 cursor-pointer hover:bg-gray-50 transition-colors',
                        !n.isRead && 'bg-blue-50/60'
                      )}
                    >
                      <div className="flex items-start gap-2">
                        {!n.isRead && <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />}
                        <div className={cn('flex-1', n.isRead && 'ml-4')}>
                          <p className="text-xs text-gray-800 leading-snug">{n.message}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] text-gray-400">
                              {new Date(n.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded">
                              {notifTypeLabel(n.type)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profil utilisateur */}
        {(userName || userEmail) && (
          <button
            onClick={() => onNavigate('profile')}
            className={cn(
              'w-full text-left px-4 py-3 bg-white/10 rounded-md hover:bg-white/20 transition-colors',
              currentPage === 'profile' && 'bg-white/20'
            )}
          >
            <div className="flex items-center gap-2 mb-0.5">
              <User className="w-4 h-4 text-white/70 shrink-0" />
              {userName && <p className="text-sm font-medium text-white truncate">{userName}</p>}
            </div>
            {userEmail && <p className="text-xs text-white/70 truncate pl-6">{userEmail}</p>}
            <p className="text-xs text-white/50 mt-0.5 pl-6 capitalize">Rôle : {userRole}</p>
          </button>
        )}

        {/* Déconnexion */}
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-md text-white/80 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-5 h-5" />
          <span className="text-sm font-medium">Déconnexion</span>
        </button>
      </div>
    </div>
  );
}
