/**
 * Client API pour le backend Spring Boot (BCEAO Reporting).
 * Tous les appels (auth, rapports, imports, validations, config) passent par ce client.
 */
// En déploiement Docker : /api (même origine, proxy nginx). En dev local : localhost:8082
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? 'http://localhost:8082' : '/api');

export async function apiCall(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('access_token');

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        ...options.headers,
      },
    });

    // Vérifier le type de contenu de la réponse
    const contentType = response.headers.get('content-type');

    // Si ce n'est pas du JSON, c'est probablement une erreur serveur
    if (!contentType || !contentType.includes('application/json')) {
      if (response.status === 401) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        localStorage.removeItem('profile');
        window.location.reload();
        throw new Error('Session expirée. Veuillez vous reconnecter.');
      }
      if (response.status === 404) {
        throw new Error(`Endpoint non implémenté: ${endpoint}`);
      }
      const text = await response.text();
      console.error('Non-JSON response:', text.substring(0, 200));
      throw new Error(`Réponse invalide du serveur (${response.status})`);
    }

    const data = await response.json();

    if (!response.ok) {
      // Si erreur 401 (non autorisé), déconnecter l'utilisateur
      if (response.status === 401) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        localStorage.removeItem('profile');
        // Recharger la page pour afficher le formulaire de connexion
        window.location.reload();
        throw new Error('Session expirée. Veuillez vous reconnecter.');
      }

      const errorMessage = typeof data.error === 'string'
        ? data.error
        : data.error?.message || data.message || 'API request failed';
      throw new Error(errorMessage);
    }

    return data;
  } catch (error: any) {
    // Gérer spécifiquement les erreurs de réseau
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      console.error('Network error for endpoint:', endpoint);
      throw new Error('Erreur de connexion au serveur. Vérifiez votre connexion réseau.');
    }

    // Si c'est déjà notre erreur formatée, la relancer
    if (error.message) {
      throw error;
    }

    // Sinon, créer un message d'erreur générique
    throw new Error('Une erreur est survenue lors de la communication avec le serveur');
  }
}