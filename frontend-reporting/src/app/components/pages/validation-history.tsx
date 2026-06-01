import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Input } from '../ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { apiCall } from '../../../lib/api';
import { toast } from 'sonner';
import { History, CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';

export function ValidationHistory() {
  const [validations, setValidations] = useState<any[]>([]);
  const [filteredValidations, setFilteredValidations] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadValidations();
  }, []);

  useEffect(() => {
    filterValidations();
  }, [searchTerm, statusFilter, validations]);

  const loadValidations = async () => {
    try {
      const result = await apiCall('/validations/all');
      setValidations(result.validations || []);
    } catch (error: any) {
      console.error('Load validations error:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterValidations = () => {
    let filtered = validations;

    if (statusFilter !== 'all') {
      if (statusFilter === 'pending') {
        filtered = filtered.filter(v => v.status === 'pending' || v.status === 'in_progress');
      } else {
        filtered = filtered.filter(v => v.status === statusFilter);
      }
    }

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      filtered = filtered.filter(v =>
        (v.templateName || '').toLowerCase().includes(q) ||
        (v.workflowName || '').toLowerCase().includes(q) ||
        (v.submittedBy || '').toLowerCase().includes(q)
      );
    }

    setFilteredValidations(filtered);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="flex items-center gap-1 text-xs px-2 py-1 bg-green-100 text-green-700 rounded-full">
            <CheckCircle className="w-3 h-3" />
            Approuvé
          </span>
        );
      case 'rejected':
        return (
          <span className="flex items-center gap-1 text-xs px-2 py-1 bg-red-100 text-red-700 rounded-full">
            <XCircle className="w-3 h-3" />
            Rejeté
          </span>
        );
      case 'pending':
      case 'in_progress':
        return (
          <span className="flex items-center gap-1 text-xs px-2 py-1 bg-orange-100 text-orange-700 rounded-full">
            <Clock className="w-3 h-3" />
            En attente
          </span>
        );
      case 'modification_requested':
        return (
          <span className="flex items-center gap-1 text-xs px-2 py-1 bg-yellow-100 text-yellow-700 rounded-full">
            <AlertTriangle className="w-3 h-3" />
            Modification demandée
          </span>
        );
      default:
        return <span className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded-full">{status}</span>;
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <p className="text-muted-foreground">Chargement...</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 lg:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold">Historique de validation</h1>
        <p className="text-muted-foreground mt-2">
          Consultez l'historique complet des validations
        </p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Filtres</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              placeholder="Rechercher par nom de rapport, circuit ou soumetteur..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            
            <select
              className="flex h-10 w-full rounded-md border border-border bg-input-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Tous les statuts</option>
              <option value="approved">Approuvés</option>
              <option value="rejected">Rejetés</option>
              <option value="pending">En attente</option>
              <option value="in_progress">En cours</option>
              <option value="modification_requested">Modification demandée</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {filteredValidations.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <History className="w-16 h-16 mx-auto text-muted-foreground opacity-50 mb-4" />
            <p className="text-muted-foreground">Aucune validation trouvée</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <div className="mb-4">
              <p className="text-sm text-muted-foreground">
                {filteredValidations.length} validation(s) affichée(s)
              </p>
            </div>

            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rapport</TableHead>
                  <TableHead>Circuit</TableHead>
                  <TableHead>Soumis par</TableHead>
                  <TableHead>Date de soumission</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Étapes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredValidations.map((validation) => (
                  <TableRow key={validation.id}>
                    <TableCell className="font-medium">
                      {validation.templateName || '—'}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {validation.workflowName || '—'}
                    </TableCell>
                    <TableCell>{validation.submittedBy || '—'}</TableCell>
                    <TableCell>
                      {validation.submittedAt
                        ? new Date(validation.submittedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                        : '—'}
                    </TableCell>
                    <TableCell>{getStatusBadge(validation.status)}</TableCell>
                    <TableCell>
                      <span className="text-sm">
                        {validation.currentStep ?? '—'}/{validation.totalSteps ?? '—'}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total approuvés</p>
                <p className="text-2xl font-bold text-green-600">
                  {validations.filter(v => v.status === 'approved').length}
                </p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total rejetés</p>
                <p className="text-2xl font-bold text-red-600">
                  {validations.filter(v => v.status === 'rejected').length}
                </p>
              </div>
              <XCircle className="w-8 h-8 text-red-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">En attente</p>
                <p className="text-2xl font-bold text-orange-600">
                  {validations.filter(v => v.status === 'pending' || v.status === 'in_progress').length}
                </p>
              </div>
              <Clock className="w-8 h-8 text-orange-600" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
