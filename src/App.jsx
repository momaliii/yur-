import { useEffect } from 'react';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import Router from './components/Router';
import Layout from './components/ui/Layout';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AdminRoute from './components/auth/AdminRoute';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import Clients from './pages/Clients';
import ClientDetail from './pages/ClientDetail';
import Income from './pages/Income';
import ExpectedIncome from './pages/ExpectedIncome';
import Receivables from './pages/Receivables';
import Expenses from './pages/Expenses';
import Debts from './pages/Debts';
import Goals from './pages/Goals';
import Savings from './pages/Savings';
import ToDoList from './pages/ToDoList';
import Reports from './pages/Reports';
import TaxReports from './pages/TaxReports';
import Invoices from './pages/Invoices';
import AIChat from './pages/AIChat';
import Settings from './pages/Settings';
import HelpCenter from './pages/HelpCenter';
import { useDataStore, useSettingsStore } from './stores/useStore';
import currencyService from './services/currency/currencyService';
import { useAuthStore } from './stores/useAuthStore';
import Profile from './pages/Profile';
import Login from './pages/auth/Login';
import SignUp from './pages/auth/SignUp';
import ResetPassword from './pages/auth/ResetPassword';
import AuthCallback from './pages/auth/AuthCallback';
import UpdatePassword from './pages/auth/UpdatePassword';
import Demo from './pages/auth/Demo';
import AdminPage from './pages/admin/AdminPage';
import ShareReport from './pages/ShareReport';
import ClientReports from './pages/ClientReports';
import ReportEditor from './pages/ReportEditor';
import FacebookCallback from './pages/auth/FacebookCallback';
import InvoiceShare from './pages/InvoiceShare';
import MonthlyReportShare from './pages/MonthlyReportShare';

// Component to handle legacy redirects with dynamic params
function LegacyRedirect({ basePath, suffix = '' }) {
  const params = useParams();
  const id = params?.id;
  const redirectPath = id ? `${basePath}/${id}${suffix}` : basePath;
  return <Navigate to={redirectPath} replace />;
}

export default function App() {
  const { initializeData } = useDataStore();
  const { exchangeRates, setExchangeRates, lastRateUpdate } = useSettingsStore();
  const { session, isAuthLoading } = useAuthStore();

  useEffect(() => {
    if (isAuthLoading) return;
    if (!session) return;
    // Check if running in Electron
    const isElectron = !!(window.electron || (typeof window !== 'undefined' && window.process && window.process.type === 'renderer'));
    
    // Check if running in Capacitor (mobile)
    const isCapacitor = !!(typeof window !== 'undefined' && window.Capacitor);
    
    // Initialize data and wait for completion
    const initApp = async () => {
      try {
        // Initialize database
        console.log('Initializing database...');
        await initializeData();
        console.log('Database initialized successfully');
        
        // Load exchange rates if not already loaded or if older than 24 hours
        const shouldUpdateRates = 
          Object.keys(exchangeRates).length === 0 || 
          !lastRateUpdate || 
          (new Date().getTime() - new Date(lastRateUpdate).getTime()) > 24 * 60 * 60 * 1000;
        
        if (shouldUpdateRates) {
          await currencyService.getExchangeRates('USD').then((rates) => {
            setExchangeRates(rates);
          }).catch((error) => {
            console.error('Failed to load exchange rates:', error);
          });
        }
        
        // Small delay to ensure everything is rendered
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Notify Electron that app is ready (if running in Electron)
        if (isElectron) {
          try {
            // Try to use window.electron API (if exposed via preload)
            if (window.electron && typeof window.electron.send === 'function') {
              window.electron.send('app-ready');
              console.log('App-ready signal sent via window.electron');
            } else if (typeof window !== 'undefined' && window.require) {
              // Fallback to direct require (if contextIsolation is disabled)
              try {
                const { ipcRenderer } = window.require('electron');
                ipcRenderer.send('app-ready');
                console.log('App-ready signal sent via ipcRenderer');
              } catch (e) {
                console.warn('Could not send app-ready signal:', e);
              }
            } else {
              console.warn('Electron IPC not available');
            }
          } catch (error) {
            console.error('Error sending app-ready signal:', error);
          }
        }
        
        // Handle mobile app lifecycle (Capacitor)
        if (isCapacitor && window.Capacitor?.Plugins?.App) {
          const { App } = window.Capacitor.Plugins;
          
          // Handle app state changes
          App.addListener('appStateChange', ({ isActive }) => {
            console.log('App state changed. Is active?', isActive);
          });
          
          // Handle back button on Android
          if (window.Capacitor.getPlatform() === 'android') {
            App.addListener('backButton', ({ canGoBack }) => {
              if (!canGoBack) {
                App.exitApp();
              } else {
                window.history.back();
              }
            });
          }
        }
      } catch (error) {
        console.error('Initialization error:', error);
        console.error('Error details:', error.stack);
        // Still notify ready even if there's an error
        if (isElectron) {
          try {
            if (window.electron && typeof window.electron.send === 'function') {
              window.electron.send('app-ready');
            } else if (typeof window !== 'undefined' && window.require) {
              try {
                const { ipcRenderer } = window.require('electron');
                ipcRenderer.send('app-ready');
              } catch (e) {
                console.warn('Could not send app-ready signal after error:', e);
              }
            }
          } catch (e) {
            console.error('Error sending app-ready signal after initialization error:', e);
          }
        }
      }
    };
    
    initApp();
  }, [initializeData, exchangeRates, lastRateUpdate, setExchangeRates, session, isAuthLoading]);

  return (
    <Router>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/auth/facebook/callback" element={<FacebookCallback />} />
        <Route path="/update-password" element={<UpdatePassword />} />
        <Route path="/share/:token" element={<ShareReport />} />
        <Route path="/invoice/:token" element={<InvoiceShare />} />
        <Route path="/monthly-report/:token" element={<MonthlyReportShare />} />

        {/* Legacy path redirects - redirect old paths to /app/* */}
        <Route path="/clients" element={<Navigate to="/app/clients" replace />} />
        <Route 
          path="/clients/:id" 
          element={
            <LegacyRedirect 
              basePath="/app/clients" 
            />
          } 
        />
        <Route path="/income" element={<Navigate to="/app/income" replace />} />
        <Route path="/expected-income" element={<Navigate to="/app/expected-income" replace />} />
        <Route path="/receivables" element={<Navigate to="/app/receivables" replace />} />
        <Route path="/expenses" element={<Navigate to="/app/expenses" replace />} />
        <Route path="/debts" element={<Navigate to="/app/debts" replace />} />
        <Route path="/goals" element={<Navigate to="/app/goals" replace />} />
        <Route path="/savings" element={<Navigate to="/app/savings" replace />} />
        <Route path="/todos" element={<Navigate to="/app/todos" replace />} />
        <Route path="/reports" element={<Navigate to="/app/reports" replace />} />
        <Route 
          path="/reports/:id/edit" 
          element={
            <LegacyRedirect 
              basePath="/app/reports" 
              suffix="/edit"
            />
          } 
        />
        <Route path="/client-reports" element={<Navigate to="/app/client-reports" replace />} />
        <Route 
          path="/client-reports/:id" 
          element={
            <LegacyRedirect 
              basePath="/app/client-reports" 
            />
          } 
        />
        <Route path="/tax-reports" element={<Navigate to="/app/tax-reports" replace />} />
        <Route path="/invoices" element={<Navigate to="/app/invoices" replace />} />
        <Route path="/ai-chat" element={<Navigate to="/app/ai-chat" replace />} />
        <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
        <Route path="/help" element={<Navigate to="/app/help" replace />} />
        <Route path="/admin" element={<Navigate to="/app/admin" replace />} />

        {/* Protected app routes */}
        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="clients" element={<Clients />} />
          <Route path="clients/:id" element={<ClientDetail />} />
          <Route path="income" element={<Income />} />
          <Route path="expected-income" element={<ExpectedIncome />} />
          <Route path="receivables" element={<Receivables />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="debts" element={<Debts />} />
          <Route path="goals" element={<Goals />} />
          <Route path="savings" element={<Savings />} />
          <Route path="todos" element={<ToDoList />} />
          <Route path="reports" element={<Reports />} />
          <Route path="client-reports" element={<ClientReports />} />
          <Route path="client-reports/:id" element={<ClientReports />} />
          <Route path="reports/:id/edit" element={<ReportEditor />} />
          <Route path="tax-reports" element={<TaxReports />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="ai-chat" element={<AIChat />} />
          <Route path="settings" element={<Settings />} />
          <Route path="profile" element={<Profile />} />
          <Route path="help" element={<HelpCenter />} />

          {/* Admin route */}
          <Route
            path="admin"
            element={
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            }
          />
        </Route>
      </Routes>
    </Router>
  );
}
