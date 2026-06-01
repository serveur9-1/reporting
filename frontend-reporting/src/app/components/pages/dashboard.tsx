import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { FileText, Upload, CheckCircle, Clock, XCircle, AlertTriangle, Timer, TrendingUp, Users, Activity } from 'lucide-react';
import { apiCall } from '../../../lib/api';

function formatDuration(hours: number): string {
  if (hours < 0 || Number.isNaN(hours)) return '0 min';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 24) return `${Math.round(hours * 10) / 10}h`;
  const d = Math.floor(hours / 24);
  const h = Math.round(hours % 24);
  return h > 0 ? `${d}j ${h}h` : `${d}j`;
}

export function Dashboard() {
  const [stats, setStats] = useState({
    totalImports: 0,
    totalReports: 0,
    pendingValidations: 0,
    approvedReports: 0,
  });
  const [valStats, setValStats] = useState<any>(null);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const [imports, reports, validations, vs] = await Promise.all([
        apiCall('/imports').catch(() => ({ imports: [] })),
        apiCall('/reports').catch(() => ({ reports: [] })),
        apiCall('/validations/pending').catch(() => ({ validations: [] })),
        apiCall('/validations/stats').catch(() => null),
      ]);

      setStats({
        totalImports: imports.imports?.length || 0,
        totalReports: reports.reports?.length || 0,
        pendingValidations: validations.validations?.length || 0,
        approvedReports: reports.reports?.filter((r: any) => r.status === 'approved').length || 0,
      });
      if (vs && !vs.error) setValStats(vs);
    } catch (error: any) {
      console.error('Error loading stats:', error);
    }
  };

  const statCards = [
    {
      title: 'Imports de données',
      value: stats.totalImports,
      icon: Upload,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
    },
    {
      title: 'Rapports générés',
      value: stats.totalReports,
      icon: FileText,
      color: 'text-green-600',
      bgColor: 'bg-green-50',
    },
    {
      title: 'En attente de validation',
      value: stats.pendingValidations,
      icon: Clock,
      color: 'text-orange-600',
      bgColor: 'bg-orange-50',
    },
    {
      title: 'Rapports approuvés',
      value: stats.approvedReports,
      icon: CheckCircle,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-50',
    },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 lg:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold">Tableau de bord</h1>
        <p className="text-muted-foreground mt-2">
          Vue d'ensemble de vos rapports et validations
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.title}>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{stat.title}</p>
                    <p className="text-3xl font-bold mt-2">{stat.value}</p>
                  </div>
                  <div className={`p-3 rounded-lg ${stat.bgColor}`}>
                    <Icon className={`w-6 h-6 ${stat.color}`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ── Validation circuit performance ─────────────────────────────────── */}
      {valStats && (
        <div className="mt-8">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            Performances du circuit de validation
          </h2>

          {/* KPI row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label: 'Taux d\'approbation', value: `${valStats.approvalRate}%`, icon: TrendingUp, color: 'text-green-600', bg: 'bg-green-50' },
              { label: 'Taux de rejet', value: `${valStats.rejectionRate}%`, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
              { label: 'Temps moyen traitement', value: formatDuration(valStats.avgProcessingHours), icon: Timer, color: 'text-blue-600', bg: 'bg-blue-50' },
              { label: 'Modifications demandées', value: valStats.modificationRequested, icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50' },
            ].map(kpi => {
              const Icon = kpi.icon;
              return (
                <Card key={kpi.label}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs text-muted-foreground">{kpi.label}</p>
                        <p className="text-2xl font-bold mt-1">{kpi.value}</p>
                      </div>
                      <div className={`p-2 rounded-lg ${kpi.bg}`}>
                        <Icon className={`w-5 h-5 ${kpi.color}`} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Status breakdown */}
            <Card>
              <CardHeader><CardTitle className="text-base">Répartition des statuts</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { label: 'Approuvés', count: valStats.approved, color: 'bg-green-500', textColor: 'text-green-700' },
                    { label: 'En attente / En cours', count: valStats.pending, color: 'bg-yellow-400', textColor: 'text-yellow-700' },
                    { label: 'Rejetés', count: valStats.rejected, color: 'bg-red-500', textColor: 'text-red-700' },
                    { label: 'Modifications demandées', count: valStats.modificationRequested, color: 'bg-orange-400', textColor: 'text-orange-700' },
                  ].map(item => {
                    const pct = valStats.total > 0 ? Math.round((item.count / valStats.total) * 100) : 0;
                    return (
                      <div key={item.label}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className={`font-medium ${item.textColor}`}>{item.label}</span>
                          <span className="text-muted-foreground">{item.count} ({pct}%)</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2">
                          <div className={`${item.color} h-2 rounded-full transition-all`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                  <p className="text-xs text-muted-foreground pt-1">Total : {valStats.total} validation(s)</p>
                </div>
              </CardContent>
            </Card>

            {/* Recent activity + by workflow */}
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" />Activité récente</CardTitle></CardHeader>
              <CardContent>
                {(valStats.recentActions || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">Aucune action récente</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {valStats.recentActions.map((a: any, i: number) => (
                      <div key={i} className="flex items-center justify-between text-sm py-1.5 border-b last:border-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            a.action === 'approved' ? 'bg-green-500' :
                            a.action === 'rejected' ? 'bg-red-500' : 'bg-orange-400'
                          }`} />
                          <span className="font-medium truncate">{a.validatorName || 'Validateur'}</span>
                          <span className="text-muted-foreground text-xs truncate hidden sm:block">— {a.templateName}</span>
                        </div>
                        <span className="text-xs text-muted-foreground flex-shrink-0 ml-2">
                          {a.actionDate ? new Date(a.actionDate).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {Object.keys(valStats.byWorkflow || {}).length > 0 && (
                  <div className="mt-3 pt-3 border-t">
                    <p className="text-xs font-medium text-muted-foreground mb-2">Par circuit</p>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(valStats.byWorkflow).map(([name, count]: any) => (
                        <span key={name} className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                          {name}: <strong>{count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
        <Card>
          <CardHeader>
            <CardTitle>Rapports BCEAO</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-muted rounded-md">
                <span className="font-medium">TTHU</span>
                <span className="text-sm text-muted-foreground">
                  Taxe sur les transferts hors UEMOA
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-muted rounded-md">
                <span className="font-medium">Besoins courants</span>
                <span className="text-sm text-muted-foreground">
                  État des besoins courants
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-muted rounded-md">
                <span className="font-medium">Positions extérieures</span>
                <span className="text-sm text-muted-foreground">
                  Relations financières extérieures
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fichiers sources</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full"></div>
                <span>Relevé correspondant Swift</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full"></div>
                <span>Extraction fiche de taux</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full"></div>
                <span>Extraction IT transferts émis/reçus</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full"></div>
                <span>État des besoins courants</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full"></div>
                <span>Modèle fiche TTHU</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-primary rounded-full"></div>
                <span>Extraction T24 CSV</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}