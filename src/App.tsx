import { useState } from 'react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AdminDashboard } from './components/AdminDashboard';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { Navbar, type PageRoute } from './components/Navbar';
import { RecoveryForm } from './components/RecoveryForm';
import { RecoveryStatusPage } from './components/RecoveryStatusPage';
import { SupportCenter } from './components/SupportCenter';
import type { RecoveryRequestPublic } from './types';

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageRoute>('home');
  const [selectedIssue, setSelectedIssue] = useState<string | undefined>(undefined);
  const [recentRequests, setRecentRequests] = useState<RecoveryRequestPublic[]>([]);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const navigate = (page: PageRoute) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectIssue = (issue: string) => {
    setSelectedIssue(issue);
    navigate('recover');
  };

  const handleRecoveryCreated = (request: RecoveryRequestPublic) => {
    setRecentRequests((prev) => [request, ...prev.slice(0, 4)]);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0B0E] text-zinc-100">
      <Navbar currentPage={currentPage} onNavigate={navigate} />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage onNavigate={navigate} onSelectIssue={handleSelectIssue} />
        )}
        {currentPage === 'recover' && (
          <RecoveryForm
            initialIssue={selectedIssue}
            onSuccess={handleRecoveryCreated}
            onNavigate={navigate}
          />
        )}
        {currentPage === 'status' && (
          <RecoveryStatusPage
            recentRequests={recentRequests}
            onNavigate={navigate}
          />
        )}
        {currentPage === 'support' && <SupportCenter onNavigate={navigate} />}
        {currentPage === 'admin' && (
          <AdminDashboard
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
          />
        )}
      </main>

      <Footer onNavigate={navigate} />

      <ToastContainer
        position="bottom-right"
        autoClose={4000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnHover
        theme="dark"
        toastClassName="!bg-[#14171F] !text-zinc-100 !border !border-white/10 !rounded-lg !shadow-xl"
      />
    </div>
  );
}
