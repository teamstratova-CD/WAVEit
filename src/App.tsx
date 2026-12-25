import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './components/AuthContext';
import { ToastProvider } from './components/ToastContext';

import { LandingPage } from './pages/LandingPage';
import { RedirectPage } from './pages/RedirectPage';
import { ActivateLookupPage } from './pages/ActivateLookupPage';
import { ActivateCardPage } from './pages/ActivateCardPage';
import { ActivateDetailsPage } from './pages/ActivateDetailsPage';
import { ActivateSetupPage } from './pages/ActivateSetupPage';
import { ActivateSuccessPage } from './pages/ActivateSuccessPage';
import { ManageLoginPage } from './pages/ManageLoginPage';
import {
  CustomerDashboardPage,
  CustomerDestinationPage,
  CustomerAnalyticsPage,
  CustomerSecurityPage,
} from './pages/CustomerPortalPages';
import { CustomerProfilesPage } from './pages/CustomerProfilesPage';
import {
  SupportPage,
  ReportAbusePage,
  PrivacyPage,
  TermsPage,
} from './pages/SupportAndLegalPages';

import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import {
  AdminBatchesPage,
  AdminNewBatchPage,
  AdminBatchDetailPage,
} from './pages/admin/AdminBatchesPage';
import {
  AdminProductsPage,
  AdminProductDetailPage,
} from './pages/admin/AdminProductsPage';
import {
  AdminActivationKeysPage,
  AdminCustomersPage,
  AdminCustomerDetailPage,
  AdminAnalyticsPage,
  AdminProductTypesPage,
  AdminDomainsPage,
  AdminAuditLogsPage,
  AdminSettingsPage,
} from './pages/admin/AdminManagementPages';
import { AdminSupportPage } from './pages/admin/AdminSupportPage';

function RequireAdmin() {
  const { authReady, adminUser, isAuthorizedAdmin } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] text-sm text-slate-500">
        Checking administrator session...
      </div>
    );
  }
  if (!adminUser || !isAuthorizedAdmin) {
    return <Navigate to="/admin/login" replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/c/:cardId" element={<RedirectPage />} />
              <Route path="/p/:cardId" element={<RedirectPage />} />
              <Route path="/activate" element={<ActivateLookupPage />} />
              <Route path="/activate/:cardId" element={<ActivateCardPage />} />
              <Route path="/activate/:cardId/details" element={<ActivateDetailsPage />} />
              <Route path="/activate/:cardId/setup" element={<ActivateSetupPage />} />
              <Route path="/activate/:cardId/success" element={<ActivateSuccessPage />} />
              <Route path="/manage" element={<ManageLoginPage />} />
              <Route path="/manage/:cardId" element={<ManageLoginPage />} />
              <Route path="/support" element={<SupportPage />} />
              <Route path="/report-abuse" element={<ReportAbusePage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />

              {/* Customer Owner Portal */}
              <Route path="/customer/dashboard" element={<CustomerDashboardPage />} />
              <Route path="/customer/profiles" element={<CustomerProfilesPage />} />
              <Route path="/customer/destination" element={<CustomerDestinationPage />} />
              <Route path="/customer/analytics" element={<CustomerAnalyticsPage />} />
              <Route path="/customer/security" element={<CustomerSecurityPage />} />

              {/* Administrator Console */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route element={<RequireAdmin />}>
                <Route path="/admin" element={<AdminOverviewPage />} />
                <Route path="/admin/batches" element={<AdminBatchesPage />} />
                <Route path="/admin/batches/new" element={<AdminNewBatchPage />} />
                <Route path="/admin/batches/:id" element={<AdminBatchDetailPage />} />
                <Route path="/admin/products" element={<AdminProductsPage />} />
                <Route path="/admin/products/:id" element={<AdminProductDetailPage />} />
                <Route path="/admin/activation-keys" element={<AdminActivationKeysPage />} />
                <Route path="/admin/customers" element={<AdminCustomersPage />} />
                <Route path="/admin/customers/:id" element={<AdminCustomerDetailPage />} />
                <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
                <Route path="/admin/product-types" element={<AdminProductTypesPage />} />
                <Route path="/admin/settings/domains" element={<AdminDomainsPage />} />
                <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
                <Route path="/admin/support" element={<AdminSupportPage />} />
                <Route path="/admin/settings" element={<AdminSettingsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
