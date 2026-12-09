import { NavLink, useLocation } from "react-router-dom";
import {
  LogOut,
  PanelLeft,
  PanelBottom,
  PanelRight,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Fragment, memo, useState, useEffect, useRef, useMemo, type MouseEvent } from "react";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
  type MotionValue,
} from "motion/react";
import { hasPermission } from "../../lib/permissions";
import { api } from "../../lib/api";
import { useAutoRefresh } from "../../hooks/useAutoRefresh";
import { useAuth } from "../../contexts/AuthContext";

export type DockPosition = "left" | "bottom" | "right";

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  onToggleExpand?: () => void;
  dockPosition?: DockPosition;
  onDockPositionChange?: (pos: DockPosition) => void;
}

interface NavItemDef {
  name: string;
  tabLabel: string;
  to: string;
  permissionKey: any;
  isExternal?: boolean;
  group: "core" | "workspace" | "admin";
}

interface MagnetTabTileProps {
  item?: NavItemDef;
  label: string;
  isActive?: boolean;
  isTrayTrigger?: boolean;
  isTrayOpen?: boolean;
  hasBadge?: boolean;
  dockPosition: DockPosition;
  pointerAxis: MotionValue<number>;
  onClick?: () => void;
}

const MagnetTabTile = memo(function MagnetTabTile({
  item,
  label,
  isActive = false,
  isTrayTrigger = false,
  isTrayOpen = false,
  hasBadge = false,
  dockPosition,
  pointerAxis,
  onClick,
}: MagnetTabTileProps) {
  const tileRef = useRef<HTMLDivElement>(null);
  const cachedRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);

  const isHorizontal = dockPosition === "bottom";

  useEffect(() => {
    const measure = () => {
      const el = tileRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      cachedRectRef.current = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    };
    measure();
    window.addEventListener("resize", measure, { passive: true });
    return () => window.removeEventListener("resize", measure);
  }, [dockPosition, label]);

  // Proximity-based magnetic wave magnification using cached coordinates (zero forced layout)
  const distance = useTransform(pointerAxis, (pos) => {
    const r = cachedRectRef.current;
    if (!r || pos === -9999) return 9999;
    const center = isHorizontal ? r.left + r.width / 2 : r.top + r.height / 2;
    return Math.abs(pos - center);
  });

  const targetScale = useTransform(distance, [0, 44, 92, 145], [1.14, 1.07, 1.02, 1]);
  const scale = useSpring(targetScale, {
    stiffness: 420,
    damping: 26,
    mass: 0.45,
  });

  // Subtle magnetic cursor pull toward the pointer
  const magXRaw = useMotionValue(0);
  const magYRaw = useMotionValue(0);
  const magX = useSpring(magXRaw, { stiffness: 360, damping: 22, mass: 0.4 });
  const magY = useSpring(magYRaw, { stiffness: 360, damping: 22, mass: 0.4 });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const r = cachedRectRef.current;
    if (!r) return;
    const offsetX = e.clientX - (r.left + r.width / 2);
    const offsetY = e.clientY - (r.top + r.height / 2);
    magXRaw.set(Math.max(-5, Math.min(5, offsetX * 0.16)));
    magYRaw.set(Math.max(-4, Math.min(4, offsetY * 0.2)));
  };

  const handleMouseEnter = () => {
    const el = tileRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      cachedRectRef.current = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    }
  };

  const handleMouseLeave = () => {
    magXRaw.set(0);
    magYRaw.set(0);
  };

  const originClass = isHorizontal
    ? "origin-bottom"
    : dockPosition === "right"
    ? "origin-right"
    : "origin-left";

  const tileBody = (
    <motion.div
      ref={tileRef}
      style={{
        scale,
        x: magX,
        y: magY,
        zIndex: isActive ? 10 : 1,
      }}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      whileTap={{ scale: 0.95 }}
      className={cn(
        "group relative flex items-center justify-between gap-1.5 rounded-[13px] will-change-transform transition-[color,border-color,box-shadow] duration-150 cursor-pointer select-none",
        originClass,
        isHorizontal
          ? "h-[34px] px-3 whitespace-nowrap"
          : "w-[96px] sm:w-[114px] h-[34px] sm:h-[38px] px-2.5 sm:px-3",
        isActive
          ? "glass-magnet-tile-active text-white"
          : "glass-magnet-tile text-[#334155]"
      )}
    >
      <span
        className={cn(
          "truncate text-[11px] sm:text-[12px] tracking-[-0.01em] leading-none",
          isActive
            ? "font-semibold text-white"
            : "font-medium text-slate-700 group-hover:font-semibold group-hover:text-slate-900"
        )}
      >
        {label}
      </span>

      <div className="flex items-center gap-1 shrink-0">
        {hasBadge && (
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
            <span
              className={cn(
                "relative inline-flex rounded-full h-2 w-2 bg-rose-500",
                isActive ? "ring-1 ring-[#141414]" : "ring-1 ring-white"
              )}
            />
          </span>
        )}

        {isTrayTrigger && (
          <ChevronRight
            className={cn(
              "h-3 w-3 transition-transform duration-150",
              isTrayOpen && !isHorizontal && "rotate-90",
              isActive ? "text-white/80" : "text-slate-400"
            )}
          />
        )}
      </div>
    </motion.div>
  );

  if (item) {
    if (item.isExternal) {
      return (
        <a
          href={item.to}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.name}
          onClick={onClick}
          className="outline-none"
        >
          {tileBody}
        </a>
      );
    }

    return (
      <NavLink
        to={item.to}
        end={item.to === "/"}
        aria-label={item.name}
        onClick={onClick}
        className="outline-none"
      >
        {tileBody}
      </NavLink>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="outline-none bg-transparent border-0 p-0 text-left"
    >
      {tileBody}
    </button>
  );
});

export function Sidebar({
  isOpen = false,
  onClose,
  onToggleExpand,
  dockPosition = "left",
  onDockPositionChange,
}: SidebarProps) {
  const location = useLocation();
  const { profile, logout } = useAuth();
  const [, setPermissionsTrigger] = useState(0);
  const [hasPendingExpenses, setHasPendingExpenses] = useState(false);
  const [trayHovered, setTrayHovered] = useState(false);
  const closeTrayTimerRef = useRef<number | null>(null);

  const pointerAxis = useMotionValue(-9999);
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = Boolean(prefersReducedMotion);

  const isHorizontal = dockPosition === "bottom";
  const isTrayOpen = isOpen || trayHovered;

  const trayListVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: reducedMotion
        ? { duration: 0.12 }
        : {
            staggerChildren: 0.022,
            delayChildren: 0.03,
          },
    },
    exit: {
      opacity: 0,
      transition: { duration: 0.09 },
    },
  };

  const trayItemVariants = {
    hidden: reducedMotion
      ? { opacity: 0 }
      : {
          opacity: 0,
          x: dockPosition === "right" ? 8 : isHorizontal ? 0 : -8,
          y: isHorizontal ? 6 : 0,
          scale: 0.96,
        },
    visible: {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      transition: reducedMotion
        ? { duration: 0.1 }
        : {
            type: "spring" as const,
            stiffness: 520,
            damping: 32,
            mass: 0.55,
          },
    },
  };

  const checkPendingExpenses = async () => {
    try {
      const data = await api.getExpenses();
      if (data && Array.isArray(data)) {
        const hasPending = data.some(
          (exp: any) => exp && ["Pending", "Awaiting Approval"].includes(exp.status)
        );
        setHasPendingExpenses(hasPending);
      }
    } catch (err) {
      console.error("Error fetching pending expenses for sidebar:", err);
    }
  };

  useEffect(() => {
    checkPendingExpenses();
  }, []);

  useAutoRefresh(() => {
    checkPendingExpenses();
  }, ["expenses"]);

  useEffect(() => {
    const handleUpdate = () => {
      setPermissionsTrigger((prev) => prev + 1);
    };
    window.addEventListener("triyuga_permissions_updated", handleUpdate);
    return () => {
      window.removeEventListener("triyuga_permissions_updated", handleUpdate);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTrayTimerRef.current) window.clearTimeout(closeTrayTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setTrayHovered(false);
    if (isOpen && onClose) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    if (onClose) onClose();
  };

  const handleCycleDockPosition = () => {
    const order: DockPosition[] = ["left", "bottom", "right"];
    const nextPos = order[(order.indexOf(dockPosition) + 1) % order.length];
    if (typeof window !== "undefined") {
      localStorage.setItem("triyuga_dock_position", nextPos);
      window.dispatchEvent(
        new CustomEvent("triyuga_dock_position_changed", { detail: nextPos })
      );
    }
    onDockPositionChange?.(nextPos);
  };

  const userRole = profile?.role || "Admin";

  const allItems: NavItemDef[] = useMemo(() => {
    const items: NavItemDef[] = [
      { name: "Dashboard", tabLabel: "Dashboard", to: "/", permissionKey: "dashboard", group: "core" },
      { name: "Attendance Register", tabLabel: "Attendance", to: "/attendance", permissionKey: "dashboard", group: "core" },
      { name: "Student Management", tabLabel: "Students", to: "/students", permissionKey: "students", group: "core" },
      { name: "Enquiries", tabLabel: "Enquiries", to: "/enquiries", permissionKey: "enquiries", group: "core" },
      { name: "Fee Management", tabLabel: "Fees", to: "/fees", permissionKey: "fees", group: "core" },
      { name: "Batch & Installments", tabLabel: "Batches", to: "/batches", permissionKey: "batches", group: "core" },

      { name: "Staff Management", tabLabel: "Staff", to: "/staff", permissionKey: "staff", group: "workspace" },
      { name: "Ledger Management", tabLabel: "Ledger", to: "/ledger", permissionKey: "ledger", group: "workspace" },
      { name: "Expense Management", tabLabel: "Expenses", to: "/expenses", permissionKey: "expenses", group: "workspace" },
      { name: "Assignments", tabLabel: "Assignments", to: "/assignments", permissionKey: "assignments", group: "workspace" },
      { name: "Course & Syllabus", tabLabel: "Syllabus", to: "/course-syllabus", permissionKey: "course_syllabus", group: "workspace" },
      { name: "OMR Tool", tabLabel: "OMR Tool", to: "/omr", permissionKey: "omr", group: "workspace" },
      { name: "Scholarship", tabLabel: "Scholarship", to: "https://triyugascholarship.online/#/admin", permissionKey: "dashboard", isExternal: true, group: "workspace" },
    ];

    if (userRole === "Admin") {
      items.push(
        { name: "Access Controls", tabLabel: "Access", to: "/permissions", permissionKey: "dashboard", group: "admin" },
        { name: "Audit Logs", tabLabel: "Audit Logs", to: "/audit-logs", permissionKey: "dashboard", group: "admin" },
        { name: "Backup & Restore", tabLabel: "Backup", to: "/backup-restore", permissionKey: "dashboard", group: "admin" }
      );
    }

    return items.filter((item) => hasPermission(userRole, item.permissionKey));
  }, [userRole]);

  const coreItems = allItems.filter((i) => i.group === "core");
  const trayItems = allItems.filter((i) => i.group !== "core");

  const isRouteActive = (to: string) => {
    if (to === "/") return location.pathname === "/";
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  const activeTrayItem = trayItems.find((i) => !i.isExternal && isRouteActive(i.to));

  const openTrayWithCancel = () => {
    if (closeTrayTimerRef.current) {
      window.clearTimeout(closeTrayTimerRef.current);
      closeTrayTimerRef.current = null;
    }
    setTrayHovered(true);
  };

  const scheduleCloseTray = () => {
    if (closeTrayTimerRef.current) window.clearTimeout(closeTrayTimerRef.current);
    closeTrayTimerRef.current = window.setTimeout(() => {
      setTrayHovered(false);
    }, 180);
  };

  const DockIcon =
    dockPosition === "bottom"
      ? PanelBottom
      : dockPosition === "right"
      ? PanelRight
      : PanelLeft;

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-30"
        />
      )}

      {/* Floating Magnet Side Navbar with Direct Tab Names */}
      <nav
        aria-label="Primary Workspace Navigation"
        onMouseMove={(e) => {
          pointerAxis.set(isHorizontal ? e.clientX : e.clientY);
        }}
        onMouseLeave={() => {
          pointerAxis.set(-9999);
        }}
        className={cn(
          "fixed z-40 flex gap-[6px]",
          isHorizontal
            ? "bottom-4 left-1/2 -translate-x-1/2 max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar py-2 px-2 flex-row items-center"
            : dockPosition === "right"
            ? "right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 flex-col items-end"
            : "left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 flex-col items-start"
        )}
      >
        {coreItems.map((item) => (
          <Fragment key={item.name}>
            <MagnetTabTile
              item={item}
              label={item.tabLabel}
              isActive={isRouteActive(item.to)}
              dockPosition={dockPosition}
              pointerAxis={pointerAxis}
            />
          </Fragment>
        ))}

        {/* More / Workspace Launcher Tab */}
        <div
          className="relative"
          onMouseEnter={openTrayWithCancel}
          onMouseLeave={scheduleCloseTray}
        >
          <MagnetTabTile
            label={activeTrayItem ? activeTrayItem.tabLabel : "More"}
            isActive={Boolean(activeTrayItem) || isTrayOpen}
            isTrayTrigger
            isTrayOpen={isTrayOpen}
            hasBadge={hasPendingExpenses}
            dockPosition={dockPosition}
            pointerAxis={pointerAxis}
            onClick={() => {
              if (onToggleExpand) {
                onToggleExpand();
              } else {
                setTrayHovered((prev) => !prev);
              }
            }}
          />

          {/* Floating Magnetic Workspace Tabs Tray with Crisp Spring Unfold & Stagger */}
          <AnimatePresence>
            {isTrayOpen && (
              <motion.div
                style={{
                  transformOrigin: isHorizontal
                    ? "bottom center"
                    : dockPosition === "right"
                    ? "right center"
                    : "left center",
                }}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : isHorizontal
                    ? { opacity: 0, y: 12, scale: 0.9, filter: "blur(4px)" }
                    : dockPosition === "right"
                    ? { opacity: 0, x: 12, scale: 0.9, filter: "blur(4px)" }
                    : { opacity: 0, x: -12, scale: 0.9, filter: "blur(4px)" }
                }
                animate={{
                  opacity: 1,
                  x: 0,
                  y: 0,
                  scale: 1,
                  filter: "blur(0px)",
                  transition: reducedMotion
                    ? { duration: 0.15 }
                    : {
                        type: "spring",
                        stiffness: 560,
                        damping: 33,
                        mass: 0.55,
                      },
                }}
                exit={
                  reducedMotion
                    ? { opacity: 0, transition: { duration: 0.1 } }
                    : isHorizontal
                    ? {
                        opacity: 0,
                        y: 8,
                        scale: 0.92,
                        filter: "blur(3px)",
                        transition: { duration: 0.13, ease: [0.32, 0, 0.67, 0] },
                      }
                    : dockPosition === "right"
                    ? {
                        opacity: 0,
                        x: 8,
                        scale: 0.92,
                        filter: "blur(3px)",
                        transition: { duration: 0.13, ease: [0.32, 0, 0.67, 0] },
                      }
                    : {
                        opacity: 0,
                        x: -8,
                        scale: 0.92,
                        filter: "blur(3px)",
                        transition: { duration: 0.13, ease: [0.32, 0, 0.67, 0] },
                      }
                }
                onMouseEnter={openTrayWithCancel}
                onMouseLeave={scheduleCloseTray}
                className={cn(
                  "fixed sm:absolute z-50 w-[214px] p-2 rounded-[18px] glass-popover will-change-transform",
                  isHorizontal
                    ? "bottom-16 left-1/2 -translate-x-1/2 sm:bottom-full sm:mb-3"
                    : dockPosition === "right"
                    ? "right-[112px] top-1/2 -translate-y-1/2 sm:right-full sm:mr-3"
                    : "left-[108px] top-1/2 -translate-y-1/2 sm:left-full sm:ml-3"
                )}
              >
                <div className="px-2 pb-1.5 mb-1 border-b border-white/70 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    All Modules
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {trayItems.length}
                  </span>
                </div>

                <motion.div
                  variants={trayListVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="max-h-[300px] overflow-y-auto no-scrollbar space-y-0.5"
                >
                  {trayItems.map((sub) => {
                    const active = !sub.isExternal && isRouteActive(sub.to);

                    if (sub.isExternal) {
                      return (
                        <motion.div
                          key={sub.name}
                          variants={trayItemVariants}
                          whileHover={reducedMotion ? undefined : { x: 2.5 }}
                          whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        >
                          <a
                            href={sub.to}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              setTrayHovered(false);
                              onClose?.();
                            }}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12.5px] font-medium text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 transition-colors"
                          >
                            <span className="truncate">{sub.name}</span>
                            <ExternalLink className="h-3 w-3 text-slate-400 shrink-0" />
                          </a>
                        </motion.div>
                      );
                    }

                    return (
                      <motion.div
                        key={sub.name}
                        variants={trayItemVariants}
                        whileHover={reducedMotion ? undefined : { x: 2.5 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                      >
                        <NavLink
                          to={sub.to}
                          onClick={() => {
                            setTrayHovered(false);
                            onClose?.();
                          }}
                          className={cn(
                            "flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[12.5px] transition-colors",
                            active
                              ? "bg-[#141414] text-white font-semibold shadow-sm"
                              : "text-slate-700 font-medium hover:bg-slate-100/90 hover:text-slate-950"
                          )}
                        >
                          <span className="truncate">{sub.name}</span>
                          {sub.name === "Expense Management" && hasPendingExpenses && (
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full shrink-0",
                                active ? "bg-amber-300" : "bg-rose-500"
                              )}
                            />
                          )}
                        </NavLink>
                      </motion.div>
                    );
                  })}
                </motion.div>

                {/* Dock Position & Logout Controls */}
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: reducedMotion ? 0 : 0.14, duration: 0.18 }}
                  className="pt-1.5 mt-1.5 border-t border-white/70 flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={handleCycleDockPosition}
                    className="flex-1 flex items-center justify-center gap-1.5 h-8 px-2 rounded-[9px] text-[11.5px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
                  >
                    <DockIcon className="h-3.5 w-3.5" />
                    <span className="capitalize">{dockPosition}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex-1 flex items-center justify-center gap-1.5 h-8 px-2 rounded-[9px] text-[11.5px] font-medium text-rose-600 hover:bg-rose-50 active:scale-95 transition-all cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout</span>
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </nav>
    </>
  );
}
