import { useState, useEffect, useRef, type CSSProperties } from "react";
import { Bell, Menu, X } from "lucide-react";
import { Button } from "../ui/button";
import { useLocation } from "react-router-dom";
import { api } from "../../lib/api";
import { ActivityLog } from "../../types";
import { useAutoRefresh } from "../../hooks/useAutoRefresh";
import { useAuth } from "../../contexts/AuthContext";
import { AnimatePresence, motion } from "motion/react";

interface HeaderProps {
  toggleSidebar: () => void;
}

export function Header({ toggleSidebar }: HeaderProps) {
  const location = useLocation();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsMounted, setNotificationsMounted] = useState(false);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadLogs = async () => {
    const data = await api.getActivityLogs();
    if (data) {
      const sorted = (data as ActivityLog[]).sort(
        (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime() || b.id - a.id
      );
      setLogs(sorted.slice(0, 10));
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  useAutoRefresh(() => {
    loadLogs();
  }, ["activity_logs"]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (notificationsOpen) {
      setNotificationsMounted(true);
    } else {
      const timer = window.setTimeout(() => setNotificationsMounted(false), 200);
      return () => window.clearTimeout(timer);
    }
  }, [notificationsOpen]);

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === "/") return "Dashboard";
    if (path.startsWith("/attendance")) return "Attendance Register";
    if (path.startsWith("/students/")) return "Student Management";
    if (path.startsWith("/students")) return "Student Management";
    if (path.startsWith("/enquiries")) return "Enquiries";
    if (path.startsWith("/staff/")) return "Staff Profile";
    if (path.startsWith("/staff")) return "Staff Management";
    if (path.startsWith("/batches")) return "Batch & Installments";
    if (path.startsWith("/fees")) return "Fee Management";
    if (path.startsWith("/ledger")) return "Ledger Management";
    if (path.startsWith("/expenses")) return "Expense Management";
    if (path.startsWith("/assignments")) return "Assignments";
    if (path.startsWith("/course-syllabus")) return "Course & Syllabus";
    if (path.startsWith("/permissions")) return "Access Controls";
    if (path.startsWith("/audit-logs")) return "Audit Logs";
    if (path.startsWith("/backup-restore")) return "Backup & Restore";
    return "Dashboard";
  };

  const { profile } = useAuth();
  const userFullname = profile?.full_name || profile?.username || "User";
  const userRole = profile?.role || "Admin";

  return (
    <header className="h-14 glass-header flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 shrink-0 w-full">
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          title="Toggle Navigation Dock"
          className="h-8 w-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 shrink-0 cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </Button>

        {/* Triyuga Classes Brand Mark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-[9px] flex items-center justify-center overflow-hidden shrink-0 bg-gradient-to-br from-[#2E5CB8] to-[#1D3E7A] shadow-[0_2px_8px_-2px_rgba(35,75,140,0.4),inset_0_1px_0_rgba(255,255,255,0.35)]">
            <svg viewBox="0 0 100 100" className="w-full h-full p-1.5" xmlns="http://www.w3.org/2000/svg">
              <path d="M 25,45 L 25,20 L 75,20 L 75,80 L 45,80" fill="none" stroke="#F2B23E" strokeWidth="4.5" />
              <path d="M 38,35 L 62,35 M 50,35 L 50,65" fill="none" stroke="#FFFFFF" strokeWidth="5.5" />
            </svg>
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[11px] font-extrabold tracking-[0.06em] text-slate-900 uppercase">
              TRIYUGA
            </span>
            <span className="text-[9.5px] font-bold tracking-[0.12em] text-amber-600 uppercase mt-0.5">
              CLASSES
            </span>
          </div>
        </div>

        <div className="h-4 w-[1px] bg-slate-200 hidden sm:block" />

        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={getPageTitle()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="text-[13.5px] font-semibold tracking-[-0.01em] text-slate-700 truncate"
          >
            {getPageTitle()}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="flex items-center gap-3 ml-auto">
        <div className="relative" ref={dropdownRef}>
          <Button
            variant="outline"
            size="icon"
            className="relative rounded-full w-8 h-8 text-slate-600 hover:text-slate-900 cursor-pointer"
            onClick={() => setNotificationsOpen((prev) => !prev)}
            aria-expanded={notificationsOpen}
            title="Activity Notifications"
          >
            <Bell className="h-4 w-4" />
            {logs.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#234B8C]" />
            )}
          </Button>

          {notificationsMounted && (
            <div
              data-ending-style={!notificationsOpen ? "" : undefined}
              style={{ "--transform-origin": "top right" } as CSSProperties}
              className="apple-popover glass-popover absolute right-0 mt-2 w-80 rounded-[18px] overflow-hidden z-50"
            >
              <div className="px-4 py-3 border-b border-white/75 bg-white/40 flex items-center justify-between">
                <h3 className="font-semibold text-xs text-slate-800">
                  Activity Notifications
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 rounded-full text-slate-400 hover:text-slate-700"
                  onClick={() => setNotificationsOpen(false)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-white/60 bg-transparent">
                {logs.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">
                    No new notifications
                  </div>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3.5 flex gap-3 items-start transition-colors duration-150 hover:bg-white/45"
                    >
                      <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-[#234B8C]/10 border border-[#234B8C]/15">
                        <Bell className="h-3.5 w-3.5 text-[#234B8C]" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <p className="text-xs font-medium leading-snug text-slate-800">
                          {log.action}
                        </p>
                        <div className="flex items-center text-[11px] gap-1.5 text-slate-500 tabular-nums">
                          {log.user && (
                            <span className="font-medium text-slate-700">{log.user}</span>
                          )}
                          {log.user && <span aria-hidden="true">·</span>}
                          <span>
                            {new Date(log.time).toLocaleString(undefined, {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 pl-3 border-l border-black/[0.08]">
          <div className="flex flex-col items-end">
            <span className="text-xs font-semibold leading-none text-slate-900">
              {userFullname}
            </span>
            <span className="text-[11px] font-medium text-slate-500 mt-0.5">
              {userRole}
            </span>
          </div>
          <div className="rounded-full w-8 h-8 flex items-center justify-center bg-[#234B8C]/12 text-[#234B8C] border border-[#234B8C]/20 text-xs font-bold select-none">
            {userFullname ? userFullname.charAt(0).toUpperCase() : "U"}
          </div>
        </div>
      </div>
    </header>
  );
}
