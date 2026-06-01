import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { apiCall, API_BASE_URL } from '../../../lib/api';
import { toast } from 'sonner';
import {
  Archive, Search, FileDown, ArchiveRestore, CheckCircle,
  Calendar, User, FileText, ChevronLeft, ChevronRight,
} from 'lucide-react';

export function DocumentArchive() {
  const [reports, setReports] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 20;

  const load = useCallback(async (q: string, p: number) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        archived: 'true',
        page: String(p),
        limit: String(PAGE_SIZE),
      });
      if (q.trim()) params.set('search', q.trim());
      const data = await apiCall(`/reports?${params}`);
      setReports(data.reports || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(search, page); }, []);

  const handleSearch = () => { setPage(0); load(search, 0); };

  const handleUnarchive = async (id: string) => {
    try {
      await apiCall(`/reports/${id}/unarchive`, { method: 'POST' });
      toast.success('Document désarchivé');
      load(search, page);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const downloadPdf = (report: any) => {
    if (!report.fileData) { toast.error('Fichier non disponible'); return; }
    const link = document.createElement('a');
    link.href = `data:application/pdf;base64,${report.fileData}`;
    link.download = `${report.templateName}_${report.id.substring(0, 8)}.pdf`;
    link.click();
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-3">
          <Archive className="w-8 h-8 text-primary" />
          Archives de documents
        </h1>
        <p className="text-muted-foreground mt-1">
          Consultez et gérez les documents signés et archivés
        </p>
      </div>

      {/* Search bar */}
      <Card className="mb-6">
        <CardContent className="pt-4">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="Rechercher par nom de rapport..."
                className="w-full pl-9 rounded-md border border-border bg-input-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <Button onClick={handleSearch}>
              <Search className="w-4 h-4 mr-2" />
              Rechercher
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Archive className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{total}</p>
                <p className="text-sm text-muted-foreground">Documents archivés</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{reports.filter(r => r.status === 'approved').length}</p>
                <p className="text-sm text-muted-foreground">Approuvés (page actuelle)</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
                <FileText className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalPages}</p>
                <p className="text-sm text-muted-foreground">Pages de résultats</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Table */}
      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Chargement...
          </CardContent>
        </Card>
      ) : reports.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <Archive className="w-16 h-16 mx-auto text-muted-foreground opacity-30 mb-4" />
            <p className="text-muted-foreground font-medium">Aucun document archivé</p>
            <p className="text-sm text-muted-foreground mt-1">
              Archivez des rapports signés depuis la page Rapports
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {total} document{total > 1 ? 's' : ''} archivé{total > 1 ? 's' : ''}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rapport</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Généré par</TableHead>
                    <TableHead>Date génération</TableHead>
                    <TableHead>Date archivage</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="font-medium">{r.templateName}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                          r.status === 'approved'
                            ? 'bg-green-100 text-green-700'
                            : r.status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}>
                          {r.status === 'approved' ? 'Approuvé'
                            : r.status === 'rejected' ? 'Rejeté'
                            : r.status === 'generated' ? 'Généré'
                            : r.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 text-sm">
                          <User className="w-3.5 h-3.5 text-muted-foreground" />
                          {r.generatedBy?.name || r.generatedBy?.email || '—'}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {r.generatedAt
                            ? new Date(r.generatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                            : '—'}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.archivedAt
                          ? new Date(r.archivedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {r.fileData && (
                            <Button
                              size="sm" variant="ghost"
                              title="Télécharger le PDF"
                              onClick={() => downloadPdf(r)}
                            >
                              <FileDown className="w-4 h-4" />
                            </Button>
                          )}
                          <Button
                            size="sm" variant="ghost"
                            title="Désarchiver"
                            onClick={() => handleUnarchive(r.id)}
                          >
                            <ArchiveRestore className="w-4 h-4 text-orange-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t">
                <p className="text-sm text-muted-foreground">
                  Page {page + 1} / {totalPages}
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm" variant="outline"
                    disabled={page === 0}
                    onClick={() => { const p = page - 1; setPage(p); load(search, p); }}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    size="sm" variant="outline"
                    disabled={page >= totalPages - 1}
                    onClick={() => { const p = page + 1; setPage(p); load(search, p); }}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
