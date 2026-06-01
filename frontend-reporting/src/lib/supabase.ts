/**
 * Réexport du client API backend (Spring Boot).
 * L'application utilise le backend BCEAO Reporting, pas Supabase.
 * Préférer: import { apiCall } from '../../../lib/api';
 */
export { API_BASE_URL, apiCall } from './api';
