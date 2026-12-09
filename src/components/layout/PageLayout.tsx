import { ReactNode, useState, useEffect } from "react";
import { Sidebar, DockPosition } from "./Sidebar";
import { Header } from "./Header";
import { GlassTileWaveCanvas } from "./GlassTileWaveCanvas";
import { cn } from "../../lib/utils";
import { useLocation, useNavigate } from "react-router-dom";

export function PageLayout({ children }: { children: ReactNode }) {
  const [isTrayOpen, setIsTrayOpen] = useState<boolean>(false);
  const [dockPosition, setDockPosition] = useState<DockPosition>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("triyuga_dock_position");
      if (saved === "left" || saved === "bottom" || saved === "right") {
        return saved;
      }
    }
    return "left";
  });
  const location = useLocation();
  const navigate = useNavigate();

  const toggleTray = () => {
    setIsTrayOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleDockPosChange = (e: Event) => {
      const customEvent = e as CustomEvent<DockPosition>;
      if (customEvent.detail) {
        setDockPosition(customEvent.detail);
      }
    };
    window.addEventListener("triyuga_dock_position_changed", handleDockPosChange);
    return () => window.removeEventListener("triyuga_dock_position_changed", handleDockPosChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("open-add-student-wizard"));

        if (location.pathname !== "/students") {
          navigate("/students?add=true");
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, location.pathname]);

  const isOmr = location.pathname === "/omr";

  return (
    <div className="relative min-h-screen w-full flex flex-col font-sans spatial-canvas text-slate-900">
      {/* Interactive Glass Tile Wave Grid Canvas */}
      <GlassTileWaveCanvas />

      {/* Full-width Spatial Glass Top Header */}
      {!isOmr && <Header toggleSidebar={toggleTray} />}

      {/* Floating Magnet Side Navbar */}
      <Sidebar
        isOpen={isTrayOpen}
        onClose={() => setIsTrayOpen(false)}
        onToggleExpand={toggleTray}
        dockPosition={dockPosition}
        onDockPositionChange={setDockPosition}
      />

      {/* Main Workspace Canvas with clean breathing clearance around the Magnet Navbar */}
      <main
        className={cn(
          "relative z-10 flex-1 w-full spatial-canvas transition-[padding] duration-200 ease-out",
          isOmr
            ? "p-0"
            : dockPosition === "bottom"
            ? "px-4 sm:px-8 pt-6 pb-24"
            : dockPosition === "right"
            ? "pl-4 sm:pl-8 pr-[114px] sm:pr-[140px] py-6"
            : "pl-[114px] sm:pl-[140px] pr-4 sm:pr-8 py-6"
        )}
      >
        <div
          className={cn(
            "w-full",
            isOmr ? "" : "mx-auto max-w-[1600px]"
          )}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
