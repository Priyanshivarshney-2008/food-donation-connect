import { DemoAssistant } from './components/DemoAssistant';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { AppProvider, useApp } from './context/AppContext';
import { AuthPage } from './pages/AuthPage';
import { AvailableDonationsPage } from './pages/AvailableDonationsPage';
import { DonationDetailsPage } from './pages/DonationDetailsPage';
import { ImpactDashboardPage } from './pages/ImpactDashboardPage';
import { MyDonationsPage } from './pages/MyDonationsPage';
import { MyPickupsPage } from './pages/MyPickupsPage';
import { OfferFoodPage } from './pages/OfferFoodPage';
import { PassportPage } from './pages/PassportPage';

function AppShell() {
  const { currentPage } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F5] text-slate-900">
      <Navbar />
      <ToastContainer />

      <div className="flex-1">
        {currentPage === 'available' && <AvailableDonationsPage />}
        {currentPage === 'offer' && <OfferFoodPage />}
        {currentPage === 'my-donations' && <MyDonationsPage />}
        {currentPage === 'details' && <DonationDetailsPage />}
        {currentPage === 'my-pickups' && <MyPickupsPage />}
        {currentPage === 'impact' && <ImpactDashboardPage />}
        {currentPage === 'passport' && <PassportPage />}
        {currentPage === 'auth' && <AuthPage />}
      </div>

      <DemoAssistant />

      <footer className="border-t border-slate-200 bg-white pb-28 md:pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <p>Food Donation Connect — Express + SQLite Backend</p>
          <p>
            General guidance, does not certify food safety. All details are
            donor-declared and unverified.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
