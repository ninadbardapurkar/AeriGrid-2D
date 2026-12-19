import { useEffect, useState } from 'react';
import { TopDownCanvas } from './canvas/TopDownCanvas';
import { SideViewCanvas } from './canvas/SideViewCanvas';
import { ViewportPills } from './components/ViewportPills';
import { ChassisSketchBar } from './components/ChassisSketchBar';
import { PropPopover } from './components/PropPopover';
import { StressLegend } from './components/StressLegend';
import { ControlRail } from './components/ControlRail';
import { BootScreen } from './components/BootScreen';
import { useProjectStore } from './store/useProjectStore';

export function App() {
  const [bootDone, setBootDone] = useState(false);
  const sideViewOpen = useProjectStore((s) => s.sideViewOpen);

  useEffect(() => {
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
  }, []);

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
          <ViewportPills />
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

      {!bootDone && <BootScreen onComplete={() => setBootDone(true)} />}
    </div>
  );
}

export default App;
