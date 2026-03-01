import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import OnboardingGate from '../auth/OnboardingGate';
// import NotificationChecker from '../NotificationChecker';
import { useUIStore } from '../../stores/useStore';
import NotificationCenter from '../NotificationCenter';
import SignOutButton from './SignOutButton';

export default function Layout() {
  const { sidebarOpen, sidebarMinimized } = useUIStore();
  const headerLeft = sidebarOpen
    ? sidebarMinimized
      ? 'lg:left-20'
      : 'lg:left-64'
    : 'lg:left-20';

  return (
    <OnboardingGate>
      <div className="min-h-screen">
        <Sidebar />

        <header
          className={`fixed top-0 right-0 left-0 z-40 transition-[left] duration-300 ease-in-out ${headerLeft}`}
        >
          <div className="h-16 px-4 sm:px-6 lg:px-8 glass border-b border-white/10 flex items-center justify-end gap-2">
            <NotificationCenter />
            <SignOutButton showLabel={false} />
          </div>
        </header>
        
        <main
          className={`transition-all duration-300 ease-in-out min-h-screen
            ${sidebarOpen 
              ? sidebarMinimized 
                ? 'lg:ml-20' 
                : 'lg:ml-64'
              : 'lg:ml-20'
            } ml-0`}
        >
          <div className="px-4 sm:px-6 lg:px-8 pb-4 sm:pb-6 lg:pb-8 pt-20">
            <Outlet />
          </div>
        </main>
        {/* <NotificationChecker /> */}
      </div>
    </OnboardingGate>
  );
}

