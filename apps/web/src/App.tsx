import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AppLayout } from './components/AppLayout';
import { FullPageLoader } from './components/ui/misc';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { NotFoundPage } from './pages/NotFoundPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })),
);
const InvoicesPage = lazy(() =>
  import('./pages/InvoicesPage').then((module) => ({ default: module.InvoicesPage })),
);
const InvoiceFormPage = lazy(() =>
  import('./pages/InvoiceFormPage').then((module) => ({ default: module.InvoiceFormPage })),
);
const InvoiceDetailPage = lazy(() =>
  import('./pages/InvoiceDetailPage').then((module) => ({ default: module.InvoiceDetailPage })),
);
const BillsPage = lazy(() =>
  import('./pages/BillsPage').then((module) => ({ default: module.BillsPage })),
);
const BillFormPage = lazy(() =>
  import('./pages/BillFormPage').then((module) => ({ default: module.BillFormPage })),
);
const BillDetailPage = lazy(() =>
  import('./pages/BillDetailPage').then((module) => ({ default: module.BillDetailPage })),
);
const JournalPage = lazy(() =>
  import('./pages/JournalPage').then((module) => ({ default: module.JournalPage })),
);
const JournalEntryFormPage = lazy(() =>
  import('./pages/JournalEntryFormPage').then((module) => ({
    default: module.JournalEntryFormPage,
  })),
);
const JournalEntryDetailPage = lazy(() =>
  import('./pages/JournalEntryDetailPage').then((module) => ({
    default: module.JournalEntryDetailPage,
  })),
);
const AccountsPage = lazy(() =>
  import('./pages/AccountsPage').then((module) => ({ default: module.AccountsPage })),
);
const ContactsPage = lazy(() =>
  import('./pages/ContactsPage').then((module) => ({ default: module.ContactsPage })),
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((module) => ({ default: module.ReportsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader label="Opening Ledgerly" />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Suspense fallback={<FullPageLoader label="Opening Ledgerly" />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/app/:orgId"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="invoices/new" element={<InvoiceFormPage />} />
          <Route path="invoices/:invoiceId" element={<InvoiceDetailPage />} />
          <Route path="invoices/:invoiceId/edit" element={<InvoiceFormPage />} />
          <Route path="bills" element={<BillsPage />} />
          <Route path="bills/new" element={<BillFormPage />} />
          <Route path="bills/:billId" element={<BillDetailPage />} />
          <Route path="bills/:billId/edit" element={<BillFormPage />} />
          <Route path="journal" element={<JournalPage />} />
          <Route path="journal/new" element={<JournalEntryFormPage />} />
          <Route path="journal/:entryId" element={<JournalEntryDetailPage />} />
          <Route path="journal/:entryId/edit" element={<JournalEntryFormPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="contacts" element={<ContactsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
