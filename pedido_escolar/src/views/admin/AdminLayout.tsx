import React, { lazy, Suspense, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Users,
  Layers,
  QrCode,
  Settings,
  LogOut,
  ArrowLeft,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
const AdminDashboardView = lazy(() => import('./AdminDashboardView').then((m) => ({ default: m.AdminDashboardView })));
const AdminOrdersView = lazy(() => import('./AdminOrdersView').then((m) => ({ default: m.AdminOrdersView })));
const AdminClassReportView = lazy(() => import('./AdminClassReportView').then((m) => ({ default: m.AdminClassReportView })));
const AdminProductionMapView = lazy(() => import('./AdminProductionMapView').then((m) => ({ default: m.AdminProductionMapView })));
const AdminQrScannerView = lazy(() => import('./AdminQrScannerView').then((m) => ({ default: m.AdminQrScannerView })));
const AdminCatalogManagementView = lazy(() => import('./AdminCatalogManagementView').then((m) => ({ default: m.AdminCatalogManagementView })));

interface AdminLayoutProps {
  onNavigatePublic: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ onNavigatePublic }) => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('dashboard');

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'orders', label: 'Pedidos', icon: Package },
    { key: 'class-report', label: 'Relatório por Turma', icon: Users },
    { key: 'production-map', label: 'Mapa de Produção', icon: Layers },
    { key: 'scanner', label: 'Scanner Retirada', icon: QrCode },
    { key: 'catalog-settings', label: 'Catálogo & Preços', icon: Settings },
  ];

  return (
    <div className="seven-admin max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 space-y-4 sm:space-y-6 overflow-x-hidden">
      {/* Admin Subheader Bar (no-print) */}
      <div className="no-print bg-slate-900 text-white p-4 sm:p-5 rounded-3xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/20 text-sky-400 flex items-center justify-center border border-sky-500/30 font-bold">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-sm sm:text-base font-['Outfit']">
                Painel Administrativo Seven
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500 text-slate-950">
                PRODUÇÃO & OPERAÇÃO
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Operador: <strong className="text-slate-200">{user?.name || 'Administrador Seven'}</strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
          <button
            onClick={onNavigatePublic}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Loja Pública
          </button>
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-800/40 text-xs font-bold transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </div>

      {/* Tabs Navigation (no-print) */}
      <div className="no-print bg-[#0F4D49] p-2 rounded-2xl border border-teal-700 shadow-sm flex items-center gap-1 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-teal-100 hover:bg-teal-700 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab View — cada módulo é baixado somente quando a aba é aberta. */}
      <div>
        <Suspense fallback={
          <div className="min-h-[35vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
          </div>
        }>
          {activeTab === 'dashboard' && <AdminDashboardView onTabChange={setActiveTab} />}
          {activeTab === 'orders' && <AdminOrdersView />}
          {activeTab === 'class-report' && <AdminClassReportView />}
          {activeTab === 'production-map' && <AdminProductionMapView />}
          {activeTab === 'scanner' && <AdminQrScannerView />}
          {activeTab === 'catalog-settings' && <AdminCatalogManagementView />}
        </Suspense>
      </div>
    </div>
  );
};
