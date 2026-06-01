import React, { useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { HakosLogo } from '../ui/hakos-logo';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

interface LoginFormProps {
  onLoginSuccess: (user: any, profile: any) => void;
}

export function LoginForm({ onLoginSuccess }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // ── Forgot password state ──
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState<'email' | 'reset'>('email');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiCall('/auth/signin', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('access_token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('profile', JSON.stringify(data.profile));
      toast.success('Connexion réussie');
      onLoginSuccess(data.user, data.profile);
    } catch (error: any) {
      toast.error(error.message || 'Une erreur est survenue');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async () => {
    if (!forgotEmail.trim()) { toast.error('Entrez votre adresse email'); return; }
    setForgotLoading(true);
    try {
      const data = await apiCall('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      toast.success(data.message);
      if (data.resetToken) {
        setResetToken(data.resetToken);
        setForgotStep('reset');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetToken.trim()) { toast.error('Token requis'); return; }
    if (newPassword.length < 6) { toast.error('Le mot de passe doit contenir au moins 6 caractères'); return; }
    if (newPassword !== confirmPassword) { toast.error('Les mots de passe ne correspondent pas'); return; }
    setForgotLoading(true);
    try {
      const data = await apiCall('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      toast.success(data.message);
      setForgotOpen(false);
      setForgotStep('email');
      setForgotEmail(''); setResetToken(''); setNewPassword(''); setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setForgotLoading(false);
    }
  };

  const closeForgot = () => {
    setForgotOpen(false);
    setForgotStep('email');
    setForgotEmail(''); setResetToken(''); setNewPassword(''); setConfirmPassword('');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#f5f0eb] p-4">
      <Card className="w-full max-w-md border-[var(--baci-orange)]/20 shadow-lg">
        <CardHeader className="text-center">
          <div className="flex flex-col items-center gap-2">
            <HakosLogo color="var(--baci-orange)" size={56} />
            <CardTitle className="text-2xl font-bold text-[var(--baci-orange)] tracking-wider">
              HAKO'S
            </CardTitle>
            <p className="text-xs text-[var(--baci-brown-light)]">by Gnanzouky Technologies</p>
          </div>
          <p className="text-center text-[var(--baci-brown-light)] mt-3">
            Connectez-vous à votre compte
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label="Mot de passe"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Chargement...' : 'Se connecter'}
            </Button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-sm text-[var(--baci-orange)] hover:underline"
              >
                Mot de passe oublié ?
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      <p className="mt-6 text-xs text-[var(--baci-brown-light)]/70 text-center">
        © 2026 Gnanzouky Technologies. Tous droits réservés.
      </p>

      {/* ── Forgot password dialog ── */}
      <Dialog.Root open={forgotOpen} onOpenChange={closeForgot}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white rounded-xl shadow-xl p-6 w-full max-w-md z-50">
            <div className="flex items-center justify-between mb-4">
              <Dialog.Title className="text-lg font-bold">
                {forgotStep === 'email' ? 'Mot de passe oublié' : 'Nouveau mot de passe'}
              </Dialog.Title>
              <button onClick={closeForgot} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            {forgotStep === 'email' ? (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Entrez votre adresse email. Vous recevrez un lien (ou token) pour réinitialiser votre mot de passe.
                </p>
                <Input
                  label="Email"
                  type="email"
                  value={forgotEmail}
                  onChange={e => setForgotEmail(e.target.value)}
                  placeholder="votre@email.com"
                />
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={closeForgot}>Annuler</Button>
                  <Button onClick={handleForgotRequest} disabled={forgotLoading}>
                    {forgotLoading ? 'Envoi...' : 'Envoyer'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Entrez le token de réinitialisation reçu par email et choisissez un nouveau mot de passe.
                </p>
                <Input
                  label="Token de réinitialisation"
                  value={resetToken}
                  onChange={e => setResetToken(e.target.value)}
                  placeholder="Token reçu par email"
                />
                <Input
                  label="Nouveau mot de passe"
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 caractères"
                />
                <Input
                  label="Confirmer le mot de passe"
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Répétez le mot de passe"
                />
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setForgotStep('email')}>Retour</Button>
                  <Button onClick={handleResetPassword} disabled={forgotLoading}>
                    {forgotLoading ? 'Réinitialisation...' : 'Réinitialiser'}
                  </Button>
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
