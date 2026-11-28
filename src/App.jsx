import React, { useMemo } from 'react';
import useWaitingRoomStore from './store/useWaitingRoomStore';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import CommandCenterPage from './pages/CommandCenterPage';
import MobileCameraNodePage from './pages/MobileCameraNodePage';

function parseCameraDeepLink() {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode && mode.toLowerCase() === 'camera') {
      const seat = (params.get('seat') || 'A4').toUpperCase();
      return { seatId: seat };
    }
  } catch {
    // Ignore malformed query params
  }
  return null;
}

export function App() {
  const currentView = useWaitingRoomStore((state) => state.currentView);
  const selectedSeatId = useWaitingRoomStore((state) => state.selectedSeatId);
  const setCurrentView = useWaitingRoomStore((state) => state.setCurrentView);

  const deepLinkCamera = useMemo(() => parseCameraDeepLink(), []);

  // Instant zero-login QR deep-link route: /?mode=camera&seat=A4
  if (deepLinkCamera) {
    return (
      <MobileCameraNodePage
        initialSeatId={deepLinkCamera.seatId}
        onExitNode={() => {
          window.history.replaceState({}, '', window.location.pathname);
          window.location.reload();
        }}
      />
    );
  }

  if (currentView === 'LOGIN') {
    return <LoginPage />;
  }

  if (currentView === 'FRONTDESK') {
    return <CommandCenterPage />;
  }

  if (currentView === 'CAMERA_NODE') {
    return (
      <MobileCameraNodePage
        initialSeatId={selectedSeatId || 'A4'}
        onExitNode={() => setCurrentView('FRONTDESK')}
      />
    );
  }

  return <LandingPage />;
}

export default App;
