import { useEffect, useState } from 'react';
import { TopDownCanvas } from './canvas/TopDownCanvas';
import { SideViewCanvas } from './canvas/SideViewCanvas';
import { ViewportPills } from './components/ViewportPills';
import { ChassisSketchBar } from './components/ChassisSketchBar';
import { PropPopover } from './components/PropPopover';
import { StressLegend } from './components/StressLegend';
import { ControlRail } from './components/ControlRail';
import { BootScreen } from './components/BootScreen';
import { DashboardPage } from './components/DashboardPage';
import { LoginPage } from './components/LoginPage';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { useRoute } from './hooks/useRoute';
import { useAuthStore } from './store/useAuthStore';
import {
  flushPendingWorkspaceSync,
  useProjectStore,
} from './store/useProjectStore';

const BOOT_SEEN_KEY = 'aerogrid_boot_seen_v1';

function hasSeenBootScreen(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(BOOT_SEEN_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function markBootScreenSeen(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(BOOT_SEEN_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

export function App() {
  const { route, navigate } = useRoute();
  const [bootDone, setBootDone] = useState<boolean>(hasSeenBootScreen);
  const sideViewOpen = useProjectStore((s) => s.sideViewOpen);
  const upgradeModalOpen = useAuthStore((s) => s.upgradeModalOpen);
  const closeUpgradeModal = useAuthStore((s) => s.closeUpgradeModal);
  const setReturnRouteAfterLogin = useAuthStore(
    (s) => s.setReturnRouteAfterLogin
  );

  useEffect(() => {
    void useAuthStore.getState().initAuth();

    const handlePageHide = () => {
      void flushPendingWorkspaceSync();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingWorkspaceSync();
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (route !== '/studio') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditingText =
        tag === 'INPUT' ||
        tag === 'SELECT' ||
        tag === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);

      // Ctrl+Z -> Undo, Ctrl+Y / Ctrl+Shift+Z -> Redo, Ctrl +/-/0 -> Canvas Zoom
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          useProjectStore.getState().undo();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          useProjectStore.getState().redo();
          return;
        }
        if (key === '+' || key === '=') {
          e.preventDefault();
          const { camera, setCamera } = useProjectStore.getState();
          setCamera({ zoom: Math.min(8.0, camera.zoom * 1.18) });
          return;
        }
        if (key === '-') {
          e.preventDefault();
          const { camera, setCamera } = useProjectStore.getState();
          setCamera({ zoom: Math.max(0.15, camera.zoom / 1.18) });
          return;
        }
        if (key === '0') {
          e.preventDefault();
          useProjectStore.getState().fitToFrame();
          return;
        }
      }

      // V -> Toggle Side-View drawer, F -> Fit to frame
      if (!isEditingText && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'v' || e.key === 'V') {
          e.preventDefault();
          useProjectStore.getState().toggleSideView();
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          useProjectStore.getState().fitToFrame();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [route]);

  const handleBootComplete = () => {
    markBootScreenSeen();
    setBootDone(true);
  };

  if (route === '/login') {
    return (
      <LoginPage
        onBack={() => navigate('/')}
        onSuccess={(target) => navigate(target)}
      />
    );
  }

  if (route === '/') {
    return (
      <>
        <DashboardPage
          onLaunchStudio={() => navigate('/studio')}
          onOpenLogin={() => {
            setReturnRouteAfterLogin('/');
            navigate('/login');
          }}
        />
        {!bootDone && <BootScreen onComplete={handleBootComplete} />}
      </>
    );
  }

  return (
    <div className="grid grid-cols-[1fr_clamp(336px,25vw,400px)] h-screen overflow-hidden bg-white text-black">
      {/* Left Graph Viewport (FIRST in DOM) */}
      <main
        style={{ touchAction: 'none' }}
        className="relative flex flex-col min-w-0 h-full overflow-hidden bg-white touch-none"
      >
        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          <TopDownCanvas />
          <ChassisSketchBar />
          <PropPopover />
          <ViewportPills onReturnDashboard={() => navigate('/')} />
          <StressLegend />
        </div>

        {sideViewOpen && (
          <div className="relative h-[30vh] shrink-0 border-t border-black bg-white overflow-hidden">
            <SideViewCanvas />
          </div>
        )}
      </main>

      {/* Right Control Rail (SECOND in DOM) */}
      <aside className="border-l border-black h-full overflow-hidden bg-white flex flex-col">
        <ControlRail />
      </aside>

      {!bootDone && <BootScreen onComplete={handleBootComplete} />}
      <ProUpgradeModal
        open={upgradeModalOpen}
        onClose={closeUpgradeModal}
        onGoToLogin={() => {
          setReturnRouteAfterLogin('/studio');
          navigate('/login');
        }}
      />
    </div>
  );
}

export default App;
