import React, { useState, useEffect } from 'react';
import { Toaster } from 'sonner';
import { LoginForm } from './components/auth/login-form';
import { Sidebar } from './components/layout/sidebar';
import { Dashboard } from './components/pages/dashboard';
import { DataImport } from './components/pages/data-import';
import { DataVisualization } from './components/pages/data-visualization';
import { Reports } from './components/pages/reports';
import { Validation } from './components/pages/validation';
import { ValidationHistory } from './components/pages/validation-history';
import { ValidationTracking } from './components/pages/validation-tracking';
import { SettingsPage } from './components/pages/settings-page';
import { ProfilePage } from './components/pages/profile';
import { DocumentArchive } from './components/pages/document-archive';
import { Menu, X } from 'lucide-react';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    checkSession();
    
    // Vérifier la session toutes les 5 minutes
    const sessionCheckInterval = setInterval(() => {
      verifySession();
    }, 5 * 60 * 1000); // 5 minutes

    return () => clearInterval(sessionCheckInterval);
  }, []);

  const checkSession = async () => {
    const accessToken = localStorage.getItem('access_token');
    const user = localStorage.getItem('user');
    const profile = localStorage.getItem('profile');

    if (accessToken && user && profile) {
      try {
        // Données de session (token + user/profile) issues du backend Spring Boot
        setCurrentUser(JSON.parse(user));
        setUserProfile(JSON.parse(profile));
        setIsAuthenticated(true);
      } catch (error) {
        console.error('Session check error:', error);
        handleLogout();
      }
    }

    setLoading(false);
  };

  const verifySession = async () => {
    const accessToken = localStorage.getItem('access_token');

    if (!accessToken) {
      // Pas de token, déconnecter
      handleLogout();
      return;
    }

    // For JWT, we can trust the token if present, or make a simple API call
    // For now, just check if token exists
    try {
      // Optionally, make a call to /auth/verify or similar if backend has it
      // For now, assume token is valid if present
    } catch (error) {
      console.error('Session verification error:', error);
      handleLogout();
    }
  };

  const handleLoginSuccess = (user: any, profile: any) => {
    setCurrentUser(user);
    setUserProfile(profile);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    localStorage.removeItem('profile');
    setCurrentUser(null);
    setUserProfile(null);
    setIsAuthenticated(false);
    setCurrentPage('dashboard');
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard />;
      case 'import':
        return <DataImport />;
      case 'data':
        return <DataVisualization />;
      case 'reports':
        return <Reports />;
      case 'validation':
        return <Validation />;
      case 'validation-history':
        return <ValidationHistory />;
      case 'validation-tracking':
        return <ValidationTracking />;
      case 'settings-file-types':
        return <SettingsPage section="file-types" />;
      case 'settings-workflows':
        return <SettingsPage section="workflows" />;
      case 'settings-databases':
        return <SettingsPage section="databases" />;
      case 'settings-api':
        return <SettingsPage section="api" />;
      case 'settings-email':
        return <SettingsPage section="email" />;
      case 'settings-templates':
        return <SettingsPage section="templates" />;
      case 'settings-calculations':
        return <SettingsPage section="calculations" />;
      case 'settings-notifications':
        return <SettingsPage section="notifications" />;
      case 'settings-roles':
        return <SettingsPage section="roles" />;
      case 'settings-users':
        return <SettingsPage section="users" />;
      case 'settings-groups':
        return <SettingsPage section="groups" />;
      case 'settings-idp':
        return <SettingsPage section="idp" />;
      case 'profile':
        return <ProfilePage />;
      case 'document-archive':
        return <DocumentArchive />;
      default:
        return <Dashboard />;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f0eb]">
        <div className="text-center">
          <p className="text-2xl font-bold text-[var(--baci-orange)] tracking-wider mb-6">HAKO'S</p>
          <div className="w-12 h-12 border-4 border-[var(--baci-orange)] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-[var(--baci-brown)] font-medium">Chargement...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LoginForm onLoginSuccess={handleLoginSuccess} />
        <Toaster position="top-right" richColors />
      </>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Bouton hamburger - Visible sur mobile */}
      <button
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        className="fixed top-4 left-4 z-50 p-2 rounded-md bg-primary text-primary-foreground shadow-lg lg:hidden hover:bg-primary/90 transition-colors"
        aria-label={isSidebarOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
      >
        {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Overlay pour mobile quand le menu est ouvert */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed lg:static inset-y-0 left-0 z-40
        transform transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <Sidebar
          currentPage={currentPage}
          onNavigate={(page) => {
            setCurrentPage(page);
            setIsSidebarOpen(false); // Fermer le menu après navigation sur mobile
          }}
          onLogout={handleLogout}
          userRole={currentUser?.role || userProfile?.role || 'user'}
          userName={currentUser?.name || userProfile?.displayName}
          userEmail={currentUser?.email}
        />
      </div>
      
      <main className="flex-1 overflow-auto pt-14 lg:pt-0">
        {renderPage()}
      </main>

      <Toaster position="top-right" richColors />
    </div>
  );
}
