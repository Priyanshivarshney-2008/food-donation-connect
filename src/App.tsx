import { DemoAssistant } from './components/DemoAssistant';
import { DemoGuide } from './components/DemoGuide';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { Stage2AppProvider, useStage2App } from './context/Stage2AppContext';
import { AuthPage } from './pages/AuthPage';
import { AvailableDonationsPage } from './pages/AvailableDonationsPage';
import { DonationDetailsPage } from './pages/DonationDetailsPage';
import { ImpactDashboardPage } from './pages/ImpactDashboardPage';
import { MyDonationsPage } from './pages/MyDonationsPage';
import { MyPickupsPage } from './pages/MyPickupsPage';
import { OfferFoodPage } from './pages/OfferFoodPage';
import { PassportPage } from './pages/PassportPage';

function AppShell() {
  const { currentPage } = useStage2App();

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

      <DemoGuide />
      <DemoAssistant />

      <footer className="border-t border-slate-200 bg-white pb-36 md:pb-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <p>Food Donation Connect — Stage 2 Browser Demo (Local Mock State)</p>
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
    <Stage2AppProvider>
      <AppShell />
    </Stage2AppProvider>
  );
}
