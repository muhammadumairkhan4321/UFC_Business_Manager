import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Barcode,
  BookOpen,
  Boxes,
  Crown,
  DatabaseBackup,
  FileText,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Tag,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch, getStoredToken, hasPerm, setStoredToken } from './api.js';
import { LoginView } from './components/LoginView.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import {
  BarcodesPage,
  CategoriesPage,
  DamagesPage,
  InventoryPage,
  ProductsPage,
} from './pages/CatalogInventoryPages.jsx';
import {
  CustomerPricingPage,
  CustomersPage,
  PurchasesPage,
  SuppliersPage,
} from './pages/PurchasesPartnersPages.jsx';
import { InvoicesPage, PosBillingPage, ReturnsPage } from './pages/SalesPosPages.jsx';
import {
  ExpensesPage,
  LedgerPage,
  PaymentsPage,
  ProfitLossPage,
  ReportsPage,
} from './pages/AccountsFinancePages.jsx';
import {
  BackupsPage,
  SettingsPage,
  UsersPage,
  WebsiteSyncPage,
} from './pages/AdminSystemPages.jsx';

const NAV_GROUPS = [
  {
    group: 'Core Operations',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'view_dashboard' },
      { id: 'pos', label: 'Sales & POS Billing', icon: ShoppingCart, perm: 'pos_sell' },
      { id: 'invoices', label: 'Invoices', icon: Receipt, perm: 'view_invoices' },
      { id: 'returns', label: 'Returns & Exchanges', icon: RotateCcw, perm: 'manage_returns' },
    ],
  },
  {
    group: 'Catalog & Fragile Stock',
    items: [
      { id: 'products', label: 'Products', icon: Package, perm: null },
      { id: 'categories', label: 'Categories', icon: Layers, perm: null },
      { id: 'barcodes', label: 'Barcodes', icon: Barcode, perm: null },
      { id: 'inventory', label: 'Inventory & Stock', icon: Boxes, perm: null },
      { id: 'damages', label: 'Damaged / Broken Stock', icon: ShieldAlert, perm: null },
    ],
  },
  {
    group: 'Suppliers & Customers',
    items: [
      { id: 'suppliers', label: 'Suppliers', icon: Truck, perm: null },
      { id: 'purchases', label: 'Purchases', icon: ShoppingBag, perm: 'manage_purchases' },
      { id: 'customers', label: 'Retailers & Customers', icon: Users, perm: null },
      { id: 'customer_pricing', label: 'Customer-Wise Pricing', icon: Tag, perm: null },
    ],
  },
  {
    group: 'Accounts & Finance',
    items: [
      { id: 'customer_ledger', label: 'Customer Ledger', icon: BookOpen, perm: null },
      { id: 'supplier_ledger', label: 'Supplier Ledger', icon: BookOpen, perm: null },
      { id: 'payments', label: 'Payments', icon: Wallet, perm: null },
      { id: 'expenses', label: 'Expenses', icon: FileText, perm: 'manage_expenses' },
      { id: 'profit_loss', label: 'Profit & Loss (Admin)', icon: TrendingUp, perm: 'view_profit' },
      { id: 'reports', label: 'Reports & Exports', icon: BarChart3, perm: 'view_reports' },
    ],
  },
  {
    group: 'Administration & System',
    items: [
      { id: 'users', label: 'Users & Permissions', icon: Crown, perm: 'manage_users' },
      { id: 'settings', label: 'Settings', icon: Settings, perm: 'manage_settings' },
      { id: 'backups', label: 'Backup & Recovery', icon: DatabaseBackup, perm: 'manage_backups' },
      { id: 'website_sync', label: 'Future Website Sync', icon: Globe, perm: 'manage_website_sync' },
    ],
  },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [settings, setSettings] = useState({});
  const [activePage, setActivePage] = useState('dashboard');
  const [ledgerTargetId, setLedgerTargetId] = useState(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  const loadBootstrap = async () => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    try {
      const [{ user: me }, cfg] = await Promise.all([
        apiFetch('/auth/me'),
        apiFetch('/settings'),
      ]);
      setUser(me);
      setSettings(cfg);
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    loadBootstrap();
    const onUnauth = () => setUser(null);
    window.addEventListener('ufc:unauthorized', onUnauth);
    return () => window.removeEventListener('ufc:unauthorized', onUnauth);
  }, []);

  const handleLogin = async (loggedInUser) => {
    setUser(loggedInUser);
    setActivePage('dashboard');
    const cfg = await apiFetch('/settings');
    setSettings(cfg);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken('');
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] flex items-center justify-center text-[#E8CC6E] font-royal text-xl">
        Loading UMAIR FOREIGN CROCKERY...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={handleLogin} />;
  }

  const navigate = (pageId, extraId = null) => {
    setLedgerTargetId(extraId);
    setActivePage(pageId);
    setMobileMenu(false);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage user={user} settings={settings} onNavigate={navigate} />;
      case 'pos':
        return <PosBillingPage user={user} settings={settings} />;
      case 'invoices':
        return <InvoicesPage user={user} settings={settings} />;
      case 'returns':
        return <ReturnsPage user={user} settings={settings} />;
      case 'products':
        return <ProductsPage user={user} settings={settings} />;
      case 'categories':
        return <CategoriesPage user={user} />;
      case 'barcodes':
        return <BarcodesPage settings={settings} />;
      case 'inventory':
        return <InventoryPage user={user} settings={settings} />;
      case 'damages':
        return <DamagesPage user={user} settings={settings} />;
      case 'suppliers':
        return <SuppliersPage user={user} settings={settings} onOpenLedger={navigate} />;
      case 'purchases':
        return <PurchasesPage user={user} settings={settings} />;
      case 'customers':
        return <CustomersPage user={user} settings={settings} onOpenLedger={navigate} />;
      case 'customer_pricing':
        return <CustomerPricingPage user={user} settings={settings} />;
      case 'customer_ledger':
        return (
          <LedgerPage
            partyType="customer"
            initialPartyId={ledgerTargetId}
            user={user}
            settings={settings}
          />
        );
      case 'supplier_ledger':
        return (
          <LedgerPage
            partyType="supplier"
            initialPartyId={ledgerTargetId}
            user={user}
            settings={settings}
          />
        );
      case 'payments':
        return <PaymentsPage user={user} settings={settings} />;
      case 'expenses':
        return <ExpensesPage user={user} settings={settings} />;
      case 'profit_loss':
        return <ProfitLossPage settings={settings} />;
      case 'reports':
        return <ReportsPage user={user} settings={settings} />;
      case 'users':
        return <UsersPage />;
      case 'settings':
        return <SettingsPage onSettingsUpdated={setSettings} />;
      case 'backups':
        return <BackupsPage />;
      case 'website_sync':
        return <WebsiteSyncPage />;
      default:
        return <DashboardPage user={user} settings={settings} onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#FAF7F0]">
      {/* Luxury Black Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-72 bg-[#0B0B0D] text-[#FAF7F0] border-r border-[#C9A227]/40 flex flex-col transition-transform duration-200 ${
          mobileMenu ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Official Brand Crest */}
        <div className="p-4 border-b border-[#C9A227]/35 flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-white p-1 border border-[#C9A227] shrink-0 overflow-hidden">
            <img
              src="/assets/ufc-logo.jpg"
              alt="UFC Official Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="font-royal font-bold text-sm text-[#E8CC6E] leading-tight truncate">
              UMAIR FOREIGN CROCKERY
            </div>
            <div className="text-[11px] italic text-[#FAF7F0]/70 truncate">
              {settings.tagline || 'Elegance for Every Home'}
            </div>
          </div>
          <button
            onClick={() => setMobileMenu(false)}
            className="lg:hidden ml-auto text-[#E8CC6E]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((grp) => {
            const visibleItems = grp.items.filter(
              (item) => !item.perm || hasPerm(user, item.perm)
            );
            if (!visibleItems.length) return null;
            return (
              <div key={grp.group}>
                <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-[#C9A227]/80">
                  {grp.group}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigate(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-[#C9A227] to-[#E8CC6E] text-[#0B0B0D] font-bold shadow'
                            : 'text-[#FAF7F0]/85 hover:bg-[#1C1C22] hover:text-[#E8CC6E]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Signed-in User Footer */}
        <div className="p-3.5 border-t border-[#C9A227]/35 bg-[#141418] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#E8CC6E] truncate">{user.full_name}</div>
            <div className="text-[11px] uppercase tracking-wider text-[#FAF7F0]/60">
              {user.role} • Offline Mode
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign Out"
            className="p-2 rounded-lg border border-[#C9A227]/40 hover:bg-[#0B0B0D] text-[#E8CC6E] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Mobile / Quick Header */}
        <header className="no-print bg-white border-b border-[#C9A227]/35 px-4 lg:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenu(true)}
              className="lg:hidden p-2 rounded-lg border border-[#C9A227]/40 text-[#0B0B0D]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#5A5344]">
              <span className="font-bold text-[#0B0B0D]">UMAIR FOREIGN CROCKERY</span> •{' '}
              <span className="text-[#7A5C12]">Local Offline Storage Active</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasPerm(user, 'pos_sell') && activePage !== 'pos' && (
              <button
                onClick={() => navigate('pos')}
                className="px-3.5 py-1.5 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> Quick POS
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">{renderPage()}</main>
      </div>
    </div>
  );
}
