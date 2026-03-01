import { HashRouter, BrowserRouter } from 'react-router-dom';

/**
 * Router component that chooses the appropriate router based on the environment:
 * - BrowserRouter for web (allows Supabase auth redirects to work properly)
 * - HashRouter for Electron/Capacitor (works with file:// protocol)
 */
export default function Router({ children }) {
  // Check if running in Electron
  const isElectron = !!(
    window.electron ||
    (typeof window !== 'undefined' && window.process && window.process.type === 'renderer')
  );

  // Check if running in Capacitor (mobile)
  const isCapacitor = !!(typeof window !== 'undefined' && window.Capacitor);

  // Use HashRouter for Electron/Capacitor, BrowserRouter for web
  if (isElectron || isCapacitor) {
    return <HashRouter>{children}</HashRouter>;
  }

  return <BrowserRouter>{children}</BrowserRouter>;
}
