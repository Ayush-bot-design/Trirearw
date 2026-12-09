/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, ReactNode, lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { PageLayout } from "./components/layout/PageLayout";
import { Dashboard } from "./pages/Dashboard";
import { Login } from "./pages/Login";
import { AccessDenied } from "./components/AccessDenied";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CustomCursor } from "./components/CustomCursor";
import { api, invalidateApiCache } from "./lib/api";
import { supabase } from "./lib/supabase";
import { hasPermission, PermissionKey, refreshPermissions } from "./lib/permissions";
import { useAuth } from "./contexts/AuthContext";
import { LogoLoader } from "./components/ui/LogoLoader";

// Route-level code splitting so secondary modules never block initial JS parse or 60 FPS startup
const Attendance = lazy(() => import("./pages/Attendance").then((m) => ({ default: m.Attendance })));
const Students = lazy(() => import("./pages/Students").then((m) => ({ default: m.Students })));
const StudentProfile = lazy(() => import("./pages/StudentProfile").then((m) => ({ default: m.StudentProfile })));
const Staff = lazy(() => import("./pages/Staff").then((m) => ({ default: m.Staff })));
const StaffProfile = lazy(() => import("./pages/StaffProfile").then((m) => ({ default: m.StaffProfile })));
const Fees = lazy(() => import("./pages/Fees").then((m) => ({ default: m.Fees })));
const Ledger = lazy(() => import("./pages/Ledger").then((m) => ({ default: m.Ledger })));
const Batches = lazy(() => import("./pages/Batches"));
const Expenses = lazy(() => import("./pages/Expenses").then((m) => ({ default: m.Expenses })));
const Assignments = lazy(() => import("./pages/Assignments"));
const CourseSyllabus = lazy(() => import("./pages/CourseSyllabus"));
const OMR = lazy(() => import("./pages/OMR").then((m) => ({ default: m.OMR })));
const Enquiries = lazy(() => import("./pages/Enquiries").then((m) => ({ default: m.Enquiries })));
const Permissions = lazy(() => import("./pages/Permissions").then((m) => ({ default: m.Permissions })));
const AuditLogs = lazy(() => import("./pages/AuditLogs").then((m) => ({ default: m.AuditLogs })));
const BackupRestore = lazy(() => import("./pages/BackupRestore").then((m) => ({ default: m.BackupRestore })));

// Pure GPU compositor opacity transition (never creates a transform containing block,
// so all fixed drawers/modals inside any route stay perfectly anchored at 60 FPS)
const PAGE_FADE_TRANSITION = {
  duration: 0.17,
  ease: [0.22, 1, 0.36, 1] as const,
};

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center app-fade-in">
      <LogoLoader className="w-12 h-12 text-slate-800" />
    </div>
  );
}

// Route wrapper mapping paths and roles to authorization criteria
function PermittedRoute({ element, permissionKey }: { element: ReactNode; permissionKey: PermissionKey }) {
  const { profile } = useAuth();
  const userRole = profile?.role || "Admin"; // fallback to Admin purely for logic safety
  if (!hasPermission(userRole, permissionKey)) {
    return <AccessDenied />;
  }
  return <>{element}</>;
}

// Route wrapper restrict-locking page to Admin-only clearance
function AdminRoute({ element }: { element: ReactNode }) {
  const { profile } = useAuth();
  const userRole = profile?.role || "Admin"; // fallback
  if (userRole !== "Admin") {
    return <AccessDenied />;
  }
  return <>{element}</>;
}

function AnimatedRoutes({ showWelcome }: { showWelcome: boolean }) {
  const location = useLocation();

  return (
    <AnimatePresence
      mode="wait"
      initial={false}
      onExitComplete={() => {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      }}
    >
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={PAGE_FADE_TRANSITION}
        className="w-full"
      >
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location}>
            <Route path="/" element={<PermittedRoute element={<Dashboard isWelcomeActive={showWelcome} />} permissionKey="dashboard" />} />
            <Route path="/attendance" element={<PermittedRoute element={<Attendance />} permissionKey="dashboard" />} />
            <Route path="/students" element={<PermittedRoute element={<Students />} permissionKey="students" />} />
            <Route path="/students/:id" element={<PermittedRoute element={<StudentProfile />} permissionKey="students" />} />
            <Route path="/enquiries" element={<PermittedRoute element={<Enquiries />} permissionKey="enquiries" />} />
            <Route path="/staff" element={<PermittedRoute element={<Staff />} permissionKey="staff" />} />
            <Route path="/staff/:id" element={<PermittedRoute element={<StaffProfile />} permissionKey="staff" />} />
            <Route path="/fees" element={<PermittedRoute element={<Fees />} permissionKey="fees" />} />
            <Route path="/ledger" element={<PermittedRoute element={<Ledger />} permissionKey="ledger" />} />
            <Route path="/batches" element={<PermittedRoute element={<Batches />} permissionKey="batches" />} />
            <Route path="/expenses" element={<PermittedRoute element={<Expenses />} permissionKey="expenses" />} />
            <Route path="/assignments" element={<PermittedRoute element={<Assignments />} permissionKey="assignments" />} />
            <Route path="/course-syllabus" element={<PermittedRoute element={<CourseSyllabus />} permissionKey="course_syllabus" />} />
            <Route path="/omr" element={<PermittedRoute element={<OMR />} permissionKey="omr" />} />
            <Route path="/permissions" element={<AdminRoute element={<Permissions />} />} />
            <Route path="/audit-logs" element={<AdminRoute element={<AuditLogs />} />} />
            <Route path="/backup-restore" element={<AdminRoute element={<BackupRestore />} />} />
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  const { session, loading, profile } = useAuth();
  const isAuthenticated = !!session;

  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeTriggered, setWelcomeTriggered] = useState(false);

  useEffect(() => {
    if (!loading && profile && !welcomeTriggered) {
      setShowWelcome(true);
      setWelcomeTriggered(true);
    }
  }, [loading, profile, welcomeTriggered]);
  const [, setPermissionsTrigger] = useState(0);
  
  // Real-time developer quick switcher or user details updates listeners
  useEffect(() => {
    const handleUpdate = () => {
      setPermissionsTrigger((prev) => prev + 1);
    };
    window.addEventListener('triyuga_permissions_updated', handleUpdate);
    return () => {
      window.removeEventListener('triyuga_permissions_updated', handleUpdate);
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      // Refresh permissions from Supabase to ensure synchronization
      refreshPermissions();

      // Defer background dataset prefetching to browser idle time so initial paint
      // and Welcome / Dashboard animations never contend with 6 simultaneous payloads.
      let idleId: number | null = null;
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      const runPrefetch = () => {
        Promise.all([
          api.getStudents(),
          api.getStaff(),
          api.getInvoices(),
          api.getExpenses(),
          api.getActivityLogs(),
          api.getBatches()
        ]).catch(err => {
          console.warn("Background prefetching did not complete fully:", err);
        });
      };

      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === "function") {
        idleId = win.requestIdleCallback(runPrefetch, { timeout: 1500 });
      } else {
        timeoutId = setTimeout(runPrefetch, 800);
      }
      
      // Global real-time listener for multi-user seamless updates
      let globalRealtime: any = null;
      if (supabase) {
        globalRealtime = supabase
          .channel('global-app-sync')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public' },
            (payload) => {
              if (payload.table) {
                invalidateApiCache(payload.table);
              }
            }
          )
          .subscribe();
      }
      
      // Cross-tab synchronization (particularly robust for local development without Supabase connections)
      const handleStorageEvent = (e: StorageEvent) => {
        if (e.key && e.key.startsWith('triyuga_db_')) {
          const table = e.key.replace('triyuga_db_', '');
          invalidateApiCache(table);
        }
      };
      window.addEventListener('storage', handleStorageEvent);

      return () => {
        if (idleId !== null && typeof win.cancelIdleCallback === "function") {
          win.cancelIdleCallback(idleId);
        }
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
        }
        if (supabase && globalRealtime) {
          supabase.removeChannel(globalRealtime);
        }
        window.removeEventListener('storage', handleStorageEvent);
      };
    }
  }, [isAuthenticated]);

  const authViewKey = loading ? "auth-loading" : !isAuthenticated ? "auth-login" : "auth-app";

  return (
    <MotionConfig reducedMotion="user">
      <CustomCursor />
      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.div
            key={authViewKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PAGE_FADE_TRANSITION}
            className="min-h-screen flex items-center justify-center bg-[#000000]"
          >
            <LogoLoader className="w-16 h-16 text-white" />
          </motion.div>
        ) : !isAuthenticated ? (
          <motion.div
            key={authViewKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PAGE_FADE_TRANSITION}
          >
            <Router>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="*" element={<Navigate to="/login" replace />} />
              </Routes>
            </Router>
          </motion.div>
        ) : (
          <motion.div
            key={authViewKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PAGE_FADE_TRANSITION}
          >
            <AnimatePresence>
              {showWelcome && (
                <WelcomeScreen 
                  onComplete={() => {
                    setShowWelcome(false);
                  }} 
                />
              )}
            </AnimatePresence>
            <Router>
              <PageLayout>
                <AnimatedRoutes showWelcome={showWelcome} />
              </PageLayout>
            </Router>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
