import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Calendar, Users, UserCog, IndianRupee, Layers, QrCode, CheckCircle2, X, ChevronLeft, ChevronRight, Search, PartyPopper, Activity, MessageCircle, Send, Bus, Bell, Loader2 } from "lucide-react";
import { api, apiCache } from "../lib/api";
import { ActivityLog, Invoice } from "../types";
import { 
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter
} from "../components/ui/dialog";
import { QRScanner } from "../components/QRScanner";
import { HolidayManager } from "../components/HolidayManager";
import { supabase } from "../lib/supabase";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Skeleton } from "../components/ui/skeleton";
import { APPLE_SPRING_SNAPPY, APPLE_SPRING_UI } from "../lib/motion";
import { SegmentedControl } from "../components/ui/segmented-control";
import { initAuth, googleSignIn, getAccessToken, logout as googleLogout } from "../lib/auth";
import { useAutoRefresh } from "../hooks/useAutoRefresh";
import { User } from "firebase/auth";
import { formatDate, isEmiDueWithin3Days, cn } from "../lib/utils";
import { LogoLoader } from "../components/ui/LogoLoader";
import { useTheme } from "../contexts/ThemeContext";
import { Flame as DiyaIcon } from "lucide-react";

const playBeep = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.50, ctx.currentTime); // C6 Note
    gain.gain.setValueAtTime(0.5, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
    
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch (e) {
    console.error("Audio error", e);
  }
};

const formatDateFriendly = (dateStr: string) => {
  return formatDate(dateStr);
};

export function Dashboard({ isWelcomeActive = false }: { isWelcomeActive?: boolean }) {
  const navigate = useNavigate();
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [stats, setStats] = useState({
    students: 0,
    staff: 0,
    fees: 0,
    expenses: 0,
    pendingEnquiries: 0,
    pendingInvoices: 0
  });
  const [loading, setLoading] = useState(() => !apiCache.has('students'));
  const [error, setError] = useState<string | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<"Check In" | "Check Out">("Check In");
  const [useCamera, setUseCamera] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [lastScannedStudent, setLastScannedStudent] = useState<{name: string, contact: string, mode: string} | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Daily Attendance Interactive States
  const [studentList, setStudentList] = useState<any[]>([]);
  const [fullStaffList, setFullStaffList] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [staffAttendanceRecords, setStaffAttendanceRecords] = useState<any[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState<boolean>(false);
  const [staffAttendanceLoading, setStaffAttendanceLoading] = useState<boolean>(false);
  const [attendanceSearch, setAttendanceSearch] = useState<string>("");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [studentStatusFilter, setStudentStatusFilter] = useState<string>("All");
  const [studentTransportFilter, setStudentTransportFilter] = useState<string>("All");
  const [studentBatchFilter, setStudentBatchFilter] = useState<string>("All");
  const [staffAttendanceSearch, setStaffAttendanceSearch] = useState<string>("");
  const [staffStatusFilter, setStaffStatusFilter] = useState<string>("All");
  const [holidays, setHolidays] = useState<any[]>([]);

  // Overdue Invoices states
  const [dashboardInvoices, setDashboardInvoices] = useState<Invoice[]>([]);
  const [dashboardBatches, setDashboardBatches] = useState<{ id: string; name: string }[]>([]);
  const [showOverdueModal, setShowOverdueModal] = useState(false);
  const [overdueSearch, setOverdueSearch] = useState("");
  const [overduePaymentMode, setOverduePaymentMode] = useState("All");
  const [overdueBatchFilter, setOverdueBatchFilter] = useState("All");
  const [overdueSort, setOverdueSort] = useState("dueDate_desc");
  const [overdueDateType, setOverdueDateType] = useState<'all' | 'month' | 'date'>('all');
  const [overdueDateValue, setOverdueDateValue] = useState("");
  const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set());
  const [bulkReminderDialogOpen, setBulkReminderDialogOpen] = useState(false);
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false);
  const [selectedInvoiceForReminder, setSelectedInvoiceForReminder] = useState<Invoice | null>(null);
  const [hideUpcomingBanner, setHideUpcomingBanner] = useState(() => localStorage.getItem("hideUpcomingBanner") === "true");
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [bulkSendResult, setBulkSendResult] = useState<{
    success: number;
    failed: number;
    details: { name: string; error?: string; status: 'success' | 'failed' }[];
  } | null>(null);

  const loadHolidays = async () => {
    if (!supabase) return;
    const { data } = await supabase.from('holidays').select('*');
    if (data) setHolidays(data);
  };

  const currentHoliday = useMemo(() => {
    return holidays.find(h => h.date === selectedDate);
  }, [holidays, selectedDate]);

  const loadDailyAttendance = async (dateStr: string) => {
    if (!supabase) return;
    setAttendanceLoading(true);
    try {
      const { data, error } = await supabase
        .from('student_attendance')
        .select('*')
        .eq('date', dateStr);
      if (!error && data) {
        setAttendanceRecords(data);
      }
    } finally {
      setAttendanceLoading(false);
    }
  };

  const loadStaffDailyAttendance = async (dateStr: string) => {
    if (!supabase) return;
    setStaffAttendanceLoading(true);
    try {
      const { data, error } = await supabase
        .from('staff_attendance')
        .select('*')
        .eq('date', dateStr);
      if (!error && data) {
        setStaffAttendanceRecords(data);
      }
    } finally {
      setStaffAttendanceLoading(false);
    }
  };

  const handleToggleAttendance = async (studentId: string, actionStatus: string) => {
    if (!supabase) return;
    if (currentHoliday) {
      alert(`Cannot mark attendance on a holiday: ${currentHoliday.reason || 'General Holiday'}`);
      return;
    }
    try {
      await supabase
        .from('student_attendance')
        .upsert({
          student_id: studentId,
          date: selectedDate,
          status: actionStatus,
          subject: 'Check In',
          marked_by: 'Dashboard Quick Action',
          created_at: new Date().toISOString()
        }, { onConflict: 'student_id,date,subject' });
      
      await loadDailyAttendance(selectedDate);
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleTransport = async (studentId: string, currentValue: boolean) => {
    try {
      await api.updateStudentTransport(studentId, !currentValue);
      setStudentList(prev => prev.map(s => s.id === studentId ? { ...s, transport_facilitated: !currentValue } : s));
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleStaffAttendance = async (staffId: string, actionStatus: string) => {
    if (!supabase) return;
    if (currentHoliday) {
      alert(`Cannot mark staff attendance on a holiday: ${currentHoliday.reason || 'General Holiday'}`);
      return;
    }
    try {
      await supabase
        .from('staff_attendance')
        .upsert({
          staff_id: staffId,
          date: selectedDate,
          status: actionStatus,
          created_at: new Date().toISOString()
        }, { onConflict: 'staff_id,date' });
      
      await loadStaffDailyAttendance(selectedDate);
    } catch (e) {
      console.error(e);
    }
  };

  const adjustDate = (days: number) => {
    try {
      const current = new Date(selectedDate);
      if (isNaN(current.getTime())) return;
      current.setDate(current.getDate() + days);
      setSelectedDate(current.toISOString().split('T')[0]);
    } catch (e) {
      console.error(e);
    }
  };

  const isToday = selectedDate === new Date().toISOString().split('T')[0];

  const attendanceBreakdown = useMemo(() => {
    let activeStudents = studentList.filter(s => s.status !== 'Deactive' && s.status !== 'Graduated');

    if (studentTransportFilter !== "All") {
      activeStudents = activeStudents.filter((s: any) => {
        if (studentTransportFilter === "Transport") return s.transport_facilitated === true;
        if (studentTransportFilter === "No Transport") return !s.transport_facilitated;
        return true;
      });
    }

    if (studentBatchFilter !== "All") {
      activeStudents = activeStudents.filter((s: any) => s.batch_id === studentBatchFilter);
    }

    const total = activeStudents.length || 0;
    const recordsMap: Record<string, string> = {};
    const checkOutMap: Record<string, string> = {};

    const studentIdsSet = new Set(activeStudents.map(s => s.id));

    const generalRecords = attendanceRecords.filter(r => 
      (r.subject === 'General' || r.subject === 'Check In' || !r.subject) &&
      studentIdsSet.has(r.student_id)
    );
    
    attendanceRecords.filter(r => 
      r.subject === 'Check Out' &&
      studentIdsSet.has(r.student_id)
    ).forEach(r => {
      checkOutMap[r.student_id] = r.scanned_at || r.created_at;
    });

    generalRecords.forEach(r => {
      recordsMap[r.student_id] = r.status;
    });

    const present = generalRecords.filter(r => r.status === 'Present').length;
    const absent = generalRecords.filter(r => r.status === 'Absent').length;
    const late = generalRecords.filter(r => r.status === 'Late').length;
    const excused = generalRecords.filter(r => r.status === 'Excused').length;
    const markedCount = present + absent + late + excused;
    const unmarked = Math.max(0, total - markedCount);
    const rate = total > 0 ? (present / total) * 100 : 0;

    return { total, present, absent, late, excused, unmarked, rate, recordsMap, checkOutMap };
  }, [studentList, attendanceRecords, studentBatchFilter, studentTransportFilter]);

  const staffAttendanceBreakdown = useMemo(() => {
    const total = fullStaffList.length || 0;
    const recordsMap: Record<string, string> = {};
    staffAttendanceRecords.forEach(r => {
      recordsMap[r.staff_id] = r.status;
    });

    const present = staffAttendanceRecords.filter(r => r.status === 'Present').length;
    const absent = staffAttendanceRecords.filter(r => r.status === 'Absent').length;
    const late = staffAttendanceRecords.filter(r => r.status === 'Late').length;
    const rate = total > 0 ? (present / total) * 100 : 0;
    const unmarked = Math.max(0, total - staffAttendanceRecords.length);

    return { total, present, absent, late, unmarked, rate, recordsMap };
  }, [fullStaffList, staffAttendanceRecords]);

  const filteredAttendanceStudents = useMemo(() => {
    let filtered = studentList.filter((s: any) => s.status !== 'Deactive' && s.status !== 'Graduated');
    if (studentStatusFilter !== "All") {
      filtered = filtered.filter((s: any) => {
        const status = attendanceBreakdown.recordsMap[s.id] || 'Unmarked';
        return status === studentStatusFilter;
      });
    }

    if (studentTransportFilter !== "All") {
      filtered = filtered.filter((s: any) => {
        if (studentTransportFilter === "Transport") return s.transport_facilitated === true;
        if (studentTransportFilter === "No Transport") return !s.transport_facilitated;
        return true;
      });
    }

    if (studentBatchFilter !== "All") {
      filtered = filtered.filter((s: any) => s.batch_id === studentBatchFilter);
    }

    const searchLower = attendanceSearch.toLowerCase().trim();
    if (searchLower !== '') {
      filtered = filtered.filter((s: any) => 
        (s.name?.toLowerCase() || "").includes(searchLower) ||
        (s.id?.toLowerCase() || "").includes(searchLower)
      );
    }
    return filtered;
  }, [studentList, attendanceSearch, studentStatusFilter, studentTransportFilter, studentBatchFilter, attendanceBreakdown]);

  const filteredAttendanceStaff = useMemo(() => {
    let filtered = fullStaffList;
    if (staffStatusFilter !== "All") {
      filtered = filtered.filter((s: any) => {
        const status = staffAttendanceBreakdown.recordsMap[s.id] || 'Unmarked';
        return status === staffStatusFilter;
      });
    }

    const searchLower = staffAttendanceSearch.toLowerCase().trim();
    if (searchLower !== '') {
      filtered = filtered.filter((s: any) => 
        (s.first_name?.toLowerCase() || "").includes(searchLower) ||
        (s.last_name?.toLowerCase() || "").includes(searchLower) ||
        (s.id?.toLowerCase() || "").includes(searchLower)
      );
    }
    return filtered;
  }, [fullStaffList, staffAttendanceSearch, staffStatusFilter, staffAttendanceBreakdown]);

  const handleBulkAutoSend = async () => {
    setIsSendingBulk(true);
    let successCount = 0;
    let failCount = 0;
    const details: { name: string; error?: string; status: 'success' | 'failed' }[] = [];

    for (const id of selectedForBulk) {
      const invoice = filteredDashboardOverdueInvoices.find(i => i.id === id);
      if (!invoice) continue;

      const phoneStr = invoice.studentWhatsapp || invoice.studentContact;
      const studentName = invoice.studentName || 'Student';

      if (!phoneStr) {
        failCount++;
        details.push({ name: studentName, status: 'failed', error: 'No contact number provided.' });
        continue;
      }

      try {
        const response = await fetch('/api/sms/send-overdue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName: studentName,
            contact: phoneStr,
            overdueAmount: invoice.dueAmount ?? invoice.amount
          })
        });

        const result = await response.json().catch(() => ({ error: 'Failed to parse response' }));

        if (response.ok) {
          successCount++;
          details.push({ name: studentName, status: 'success' });
        } else {
          failCount++;
          details.push({ name: studentName, status: 'failed', error: result.error || `HTTP ${response.status}` });
        }
      } catch (err: any) {
        failCount++;
        details.push({ name: studentName, status: 'failed', error: err.message || 'Network error' });
      }
    }

    setIsSendingBulk(false);
    setBulkReminderDialogOpen(false);
    setBulkSendResult({ success: successCount, failed: failCount, details });
  };

  const loadDashboardData = async (dateStr: string) => {
    if (!supabase) return;
    if (!apiCache.has('students')) setLoading(true);
    setAttendanceLoading(true);
    setStaffAttendanceLoading(true);
    setError(null);

    try {
      // CONSOLDATED DATA FETCHING: Single parallel execution for all initial dashboard data
      const [
        logs, 
        students, 
        staff, 
        invoices, 
        expenses,
        holidaysData,
        studentAtt,
        staffAtt,
        enquiries,
        batches
      ] = await Promise.all([
        api.getActivityLogs(),
        api.getStudents(),
        api.getStaff(),
        api.getInvoices(),
        api.getExpenses(),
        supabase.from('holidays').select('*'),
        supabase.from('student_attendance').select('*').eq('date', dateStr),
        supabase.from('staff_attendance').select('*').eq('date', dateStr),
        api.getEnquiries(),
        api.getBatches()
      ]);

      // Bulk State Updates (Reduces re-renders)
      setHolidays(holidaysData.data || []);
      setAttendanceRecords(studentAtt.data || []);
      setStaffAttendanceRecords(staffAtt.data || []);
      setStudentList(students);
      setFullStaffList(staff);
      setActivityLogs(logs as ActivityLog[]);
      setDashboardInvoices((invoices as Invoice[]) || []);
      setDashboardBatches((batches as any[]) || []);
      const validInvoices = (invoices as any[]).filter((i: any) => {
        const studentIdMatch = i.studentId || i.student_id;
        const student = students.find((s: any) => s.id === studentIdMatch);
        if (student && (student.status === 'Deactive' || student.status === 'Graduated')) {
          return false;
        }
        return true;
      });

      setStats({
        students: students.length,
        staff: staff.length,
        fees: validInvoices.reduce((acc: number, inv: any) => acc + (inv.amountPaid ?? (inv.status === 'Paid' ? (inv.amount || 0) : 0)), 0),
        expenses: expenses.length,
        pendingEnquiries: Array.isArray(enquiries) ? enquiries.filter((e: any) => e.status === 'New').length : 0,
        pendingInvoices: validInvoices.filter((i: any) => i.status === 'Overdue' || i.status === 'Partial' || i.status === 'Upcoming').length
      });
    } catch (err: any) {
      console.error("Dashboard Load Error:", err);
      setError(err.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
      setAttendanceLoading(false);
      setStaffAttendanceLoading(false);
    }
  };

  const dashboardOverdueInvoices = useMemo(() => {
    return dashboardInvoices.filter(i => {
      // API now handles getComputedInvoiceStatus and sets the status to 'Overdue' if past due
      return i.status === 'Overdue' || i.status === 'Partial';
    });
  }, [dashboardInvoices]);

  const dashboardOverdueTotalAmount = useMemo(() => {
    return dashboardOverdueInvoices.reduce((sum, i) => sum + (i.dueAmount ?? i.amount), 0);
  }, [dashboardOverdueInvoices]);

  const upcomingInvoicesList = useMemo(() => {
    return dashboardInvoices.filter(i => {
      const studentIdMatch = i.studentId || (i as any).student_id;
      const student = studentList.find(s => s.id === studentIdMatch);
      if (student && (student.status === 'Deactive' || student.status === 'Graduated')) {
        return false;
      }
      return i.status !== 'Paid' && isEmiDueWithin3Days(i.dueDate, i.status);
    });
  }, [dashboardInvoices, studentList]);

  const upcomingInvoicesByStudent = useMemo(() => {
    const studentMap = new Map<string, { studentName: string; amount: number; dueDate: string }>();
    upcomingInvoicesList.forEach(inv => {
      const name = inv.studentName || 'Student';
      const key = inv.studentId || name;
      if (!studentMap.has(key)) {
        studentMap.set(key, {
          studentName: name,
          amount: inv.dueAmount ?? inv.amount,
          dueDate: inv.dueDate
        });
      } else {
        const existing = studentMap.get(key)!;
        existing.amount += (inv.dueAmount ?? inv.amount);
      }
    });
    return Array.from(studentMap.values());
  }, [upcomingInvoicesList]);

  const filteredDashboardOverdueInvoices = useMemo(() => {
    const filtered = dashboardOverdueInvoices.filter(i => {
      const matchesSearch = !overdueSearch || 
        i.studentName?.toLowerCase().includes(overdueSearch.toLowerCase()) ||
        i.studentId?.toLowerCase().includes(overdueSearch.toLowerCase()) ||
        i.category?.toLowerCase().includes(overdueSearch.toLowerCase()) ||
        (i.dueAmount ?? i.amount).toString().includes(overdueSearch) ||
        i.studentContact?.toLowerCase().includes(overdueSearch.toLowerCase()) ||
        i.studentWhatsapp?.toLowerCase().includes(overdueSearch.toLowerCase());

      const matchesPaymentMode = overduePaymentMode === "All" || i.paymentMethod === overduePaymentMode;
      const matchesBatch = overdueBatchFilter === "All" || (i.batchIds && i.batchIds.includes(overdueBatchFilter));
      
      let matchesDate = true;
      if (overdueDateType === 'month' && overdueDateValue) {
        matchesDate = i.dueDate.startsWith(overdueDateValue);
      } else if (overdueDateType === 'date' && overdueDateValue) {
        matchesDate = i.dueDate.startsWith(overdueDateValue);
      }
      
      return matchesSearch && matchesPaymentMode && matchesDate && matchesBatch;
    });

    // NOW AGGREGATE BY STUDENT
    const aggregatedMap = new Map<string, any>();
    
    filtered.forEach(inv => {
      const key = inv.studentId || 'unknown';
      if (!aggregatedMap.has(key)) {
        aggregatedMap.set(key, {
          ...inv,
          id: key, // Use studentId as the unique row ID for checkboxes & bulk select
          category: inv.category || 'Overdue Installment',
          categories: [inv.category || 'Overdue Installment'],
          dueDate: inv.dueDate,
          dueDates: [inv.dueDate],
          amount: inv.amount,
          amountPaid: inv.amountPaid ?? 0,
          dueAmount: inv.dueAmount ?? inv.amount,
          invoiceCount: 1,
          invoiceIds: [inv.id]
        });
      } else {
        const existing = aggregatedMap.get(key)!;
        existing.amount += inv.amount;
        existing.amountPaid = (existing.amountPaid ?? 0) + (inv.amountPaid ?? 0);
        existing.dueAmount = (existing.dueAmount ?? existing.amount) + (inv.dueAmount ?? inv.amount);
        existing.invoiceCount += 1;
        if (inv.category && !existing.categories.includes(inv.category)) {
          existing.categories.push(inv.category);
        }
        if (inv.dueDate) {
          existing.dueDates.push(inv.dueDate);
        }
        existing.invoiceIds.push(inv.id);
      }
    });

    const aggregatedList = Array.from(aggregatedMap.values()).map(row => {
      const count = row.invoiceCount;
      const distinctCategories = Array.from(new Set(row.categories)) as string[];
      const categoryStr = count > 1 
        ? `Overdue Total (${distinctCategories.join(', ')})`
        : distinctCategories[0] || 'Overdue Fee';
        
      let earliestDate = row.dueDate;
      if (row.dueDates && row.dueDates.length > 0) {
        earliestDate = row.dueDates.reduce((oldest: string, current: string) => {
          return new Date(current) < new Date(oldest) ? current : oldest;
        });
      }

      return {
        ...row,
        category: categoryStr,
        dueDate: earliestDate
      };
    });

    return aggregatedList.sort((a, b) => {
      if (overdueSort === 'amount_asc') return (a.dueAmount ?? a.amount) - (b.dueAmount ?? b.amount);
      if (overdueSort === 'amount_desc') return (b.dueAmount ?? b.amount) - (a.dueAmount ?? a.amount);
      if (overdueSort === 'dueDate_asc') return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      if (overdueSort === 'dueDate_desc') return new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime();
      return 0;
    });
  }, [dashboardInvoices, overdueSearch, overduePaymentMode, overdueBatchFilter, overdueSort, overdueDateType, overdueDateValue]);

  const handleGoogleLogin = async () => {
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      console.error('Login failed:', err);
    }
  };

  const handleSyncToCalendar = async () => {
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    const confirmed = window.confirm(
      "Are you sure you want to create a daily attendance summary event in your Google Calendar?"
    );
    if (!confirmed) return;

    setIsSyncing(true);
    try {
      const date = new Date().toISOString().split('T')[0];
      const { data: attendanceData } = await supabase
        .from('student_attendance')
        .select('*')
        .eq('date', date);

      const presentCount = attendanceData?.filter(a => a.status === 'Present').length || 0;
      const totalCount = attendanceData?.length || 0;

      const event = {
        summary: `School Attendance - ${date}`,
        description: `Total Students Marked: ${totalCount}\nPresent: ${presentCount}\nAbsent/Late/Excused: ${totalCount - presentCount}`,
        start: {
          date: date,
        },
        end: {
          date: date,
        }
      };

      const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(event)
      });

      if (!res.ok) throw new Error('Failed to create calendar event');
      alert('Successfully synced to Google Calendar!');
    } catch (error) {
      console.error('Calendar sync error:', error);
      alert('Failed to sync with calendar. Try signing in again.');
      setNeedsAuth(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleScanSuccess = async (rawInput: string) => {
    let decodedText = rawInput.trim();
    if (decodedText.startsWith('ATTENDANCE_SCAN:')) {
      decodedText = decodedText.split(':')[1];
    }
    const id = decodedText.toUpperCase();
    const date = new Date().toISOString().split('T')[0];
    
    const todayHoliday = holidays.find(h => h.date === date);
    if (todayHoliday) {
      setScanResult(`SYSTEM BLOCK: Today is a Holiday (${todayHoliday.reason || 'General Holiday'})`);
      setTimeout(() => setScanResult(null), 4000);
      return;
    }
    
    try {
      const { data: staffData } = await supabase.from('staffs').select('id, first_name, last_name').eq('id', id).maybeSingle();
      
      if (staffData) {
         const { error } = await supabase
          .from('staff_attendance')
          .upsert({
            staff_id: staffData.id,
            date: date,
            status: 'Present',
            notes: scannerMode === "Check Out" ? "Scanned Out" : null
          }, { onConflict: 'staff_id,date' });

         if (error) {
            setScanResult(`Error recording ${scannerMode} for staff or duplicate`);
         } else {
            playBeep();
            setScanResult(`${scannerMode} recorded for Staff: ${staffData.first_name} ${staffData.last_name}`);
         }
      } else {
         let foundStudent: any = null;
         let displayName = "";
         let targetStudentId = "";
         let contactNumber = "";

         // 1. Try student_profiles first (where modern students are registered)
         const { data: profileBySerial } = await supabase
           .from('student_profiles')
           .select('id, student_id, first_name, last_name, parent1_contact, parent1_whatsapp')
           .eq('student_id', id)
           .maybeSingle();

         if (profileBySerial) {
           foundStudent = profileBySerial;
           displayName = `${profileBySerial.first_name || ""} ${profileBySerial.last_name || ""}`.trim();
           targetStudentId = profileBySerial.student_id || profileBySerial.id;
           contactNumber = profileBySerial.parent1_whatsapp || profileBySerial.parent1_contact || "";
         } else {
           const { data: profileByUuid } = await supabase
             .from('student_profiles')
             .select('id, student_id, first_name, last_name, parent1_contact, parent1_whatsapp')
             .eq('id', id)
             .maybeSingle();

           if (profileByUuid) {
             foundStudent = profileByUuid;
             displayName = `${profileByUuid.first_name || ""} ${profileByUuid.last_name || ""}`.trim();
             targetStudentId = profileByUuid.student_id || profileByUuid.id;
             contactNumber = profileByUuid.parent1_whatsapp || profileByUuid.parent1_contact || "";
           }
         }

         // 2. Fallback to legacy students table if not found
         if (!foundStudent) {
           const { data: studentBySerial } = await supabase
             .from('students')
             .select('id, student_id, name, contact')
             .eq('student_id', id)
             .maybeSingle();

           if (studentBySerial) {
             foundStudent = studentBySerial;
             displayName = studentBySerial.name;
             targetStudentId = studentBySerial.student_id || studentBySerial.id;
             contactNumber = studentBySerial.contact || "";
           } else {
             const { data: studentByUuid } = await supabase
               .from('students')
               .select('id, student_id, name, contact')
               .eq('id', id)
               .maybeSingle();

             if (studentByUuid) {
               foundStudent = studentByUuid;
               displayName = studentByUuid.name;
               targetStudentId = studentByUuid.student_id || studentByUuid.id;
               contactNumber = studentByUuid.contact || "";
             }
           }
         }

         if (foundStudent && targetStudentId) {
            const { error } = await supabase
              .from('student_attendance')
              .upsert({
                student_id: targetStudentId,
                date: date,
                status: 'Present',
                subject: scannerMode === 'Check Out' ? 'Check Out' : 'Check In',
                marked_by: `QR/Manual Scanner - ${scannerMode}`
              }, { onConflict: 'student_id,date,subject' });
              
            if (error) {
              setScanResult(`Error recording ${scannerMode} for student or duplicate`);
              setLastScannedStudent(null);
            } else {
              playBeep();
              setScanResult(`${scannerMode} recorded for Student: ${displayName}`);
              setLastScannedStudent({ name: displayName, contact: contactNumber, mode: scannerMode });
            }
         } else {
            setScanResult(`Invalid ID: Not Found in System (${id})`);
            setLastScannedStudent(null);
         }
      }
    } catch (err) {
      console.error(err);
      setScanResult('Database Error while scanning');
    }
    
    setTimeout(() => { 
          // Just clear the result after a longer time so they can click the button
          setScanResult(null);
          setLastScannedStudent(null);
        }, 8000);
  };

  useEffect(() => {
    loadDashboardData(selectedDate);
    initAuth(
      (u, t) => { setNeedsAuth(false); setUser(u); setToken(t); },
      () => { setNeedsAuth(true); setUser(null); setToken(null); }
    );
  }, []);

  // Real-time listener for updates to keep dashboard perfectly in sync
  useAutoRefresh(() => {
    loadDashboardData(selectedDate);
  }, ['enquiries', 'expenses', 'students', 'student_profiles']);

  useEffect(() => {
    // Only fetch date-specific data when date changes after initial load
    if (!loading) {
       loadDailyAttendance(selectedDate);
       loadStaffDailyAttendance(selectedDate);
    }
  }, [selectedDate]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="glass-card rounded-[16px] px-10 py-8 flex flex-col items-center">
          <LogoLoader className="w-12 h-12 text-[#234B8C]" />
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500 animate-pulse">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-30">
        <div>
          <h1 className="desktop-page-title">Dashboard Overview</h1>
          <p className="text-sm text-slate-500 mt-1">Admin control panel &amp; front-desk monitoring</p>
        </div>

        <div className="flex items-center gap-3">
          {needsAuth ? (
            <Button variant="outline" onClick={handleGoogleLogin} className="flex gap-2 items-center rounded-full">
              <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-4 h-4">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                <path fill="none" d="M0 0h48v48H0z"></path>
              </svg>
              Sign in Calendar
            </Button>
          ) : (
            <Button variant="outline" onClick={handleSyncToCalendar} disabled={isSyncing} className="gap-2 rounded-full text-[#234B8C]">
              <Calendar className="h-4 w-4" />
              {isSyncing ? "Syncing..." : "Sync Calendar"}
            </Button>
          )}

          <Dialog open={isScannerOpen} onOpenChange={setIsScannerOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 rounded-full">
                <QrCode className="h-4 w-4" />
                Scan Attendance
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-[#234B8C]" />
                  Front Desk Scanner
                </DialogTitle>
                <DialogDescription className="hidden">
                  Point the Student or Staff ID card QR code at the camera, or scan using a USB barcode scanner.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 flex flex-col items-center">
                 {isScannerOpen && (
                   <div className="w-full flex flex-col gap-4">
                     <SegmentedControl
                       options={[
                         { value: "Check In", label: "Check In" },
                         { value: "Check Out", label: "Check Out" },
                       ]}
                       value={scannerMode}
                       onChange={(val) => {
                         setScannerMode(val as "Check In" | "Check Out");
                         setScanResult(null);
                         setLastScannedStudent(null);
                       }}
                       className="w-full"
                     />

                     <div className="w-full bg-slate-50/95 border border-slate-200/75 p-4 rounded-[16px] flex flex-col items-center justify-center gap-3">
                       <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 text-center">Scan Barcode or Type ID</p>
                       <form className="w-full" onSubmit={(e) => {
                          e.preventDefault();
                          const val = new FormData(e.currentTarget).get('manual_id') as string;
                          if (val) handleScanSuccess(val);
                          e.currentTarget.reset();
                       }}>
                         <input 
                           name="manual_id"
                           autoFocus
                           autoComplete="off"
                           placeholder="READY TO SCAN..."
                           className="w-full glass-input font-mono text-center font-bold text-slate-900 rounded-[10px] h-12 px-4 text-lg placeholder:text-slate-300 tabular-nums-metric"
                         />
                       </form>
                     </div>

                     <Button 
                       variant="ghost" 
                       size="sm" 
                       className="text-xs text-slate-500 mx-auto rounded-full"
                       onClick={() => setUseCamera(!useCamera)}
                     >
                       {useCamera ? "Hide Camera" : "Open Device Camera"}
                     </Button>

                     {useCamera && (
                       <QRScanner 
                          onScan={handleScanSuccess} 
                          onClose={() => { setIsScannerOpen(false); setScanResult(null); setLastScannedStudent(null); }} 
                       />
                     )}
                   </div>
                 )}
                 
                 {scanResult && (
                   <div 
                     data-edge="top"
                     className={`apple-toast mt-4 p-4 rounded-[14px] w-full flex flex-col items-center justify-center gap-3 ${
                       scanResult.includes('Error') || scanResult.includes('Invalid') 
                         ? 'glass-toggle-a' 
                         : 'glass-toggle-p'
                     }`}
                   >
                     <div className="flex items-center gap-3">
                       {scanResult.includes('recorded') ? <CheckCircle2 className="h-5 w-5" /> : <X className="h-5 w-5" />}
                       <span className="text-sm font-bold">{scanResult}</span>
                     </div>
                     
                     {lastScannedStudent && lastScannedStudent.contact && (
                       <div className="mt-2 w-full grid grid-cols-2 gap-2">
                         <a 
                           href={`https://wa.me/${lastScannedStudent.contact.replace(/\D/g, '')}?text=Dear%20Parent%2C%20${encodeURIComponent(lastScannedStudent.name)}%20has%20been%20marked%20${encodeURIComponent(lastScannedStudent.mode === 'Check In' ? 'PRESENT (Checked In)' : 'Checked Out')}%20at%20${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`}
                           target="_blank"
                           rel="noopener noreferrer"
                           className="flex items-center justify-center gap-1.5 bg-[#25D366] hover:bg-[#128C7E] text-white py-2 px-3 rounded-full font-semibold text-xs transition-colors"
                         >
                           <MessageCircle className="w-4 h-4" />
                           WhatsApp
                         </a>
                         <a 
                           href={`sms:${lastScannedStudent.contact.replace(/\D/g, '')}?body=Dear%20Parent%2C%20${encodeURIComponent(lastScannedStudent.name)}%20has%20been%20marked%20${encodeURIComponent(lastScannedStudent.mode === 'Check In' ? 'PRESENT (Checked In)' : 'Checked Out')}%20at%20${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`}
                           className="flex items-center justify-center gap-1.5 bg-[#234B8C] hover:bg-[#1c3d73] text-white py-2 px-3 rounded-full font-semibold text-xs transition-colors"
                         >
                           <Send className="w-4 h-4" />
                           SMS
                         </a>
                       </div>
                     )}
                     {lastScannedStudent && !lastScannedStudent.contact && scanResult.includes('recorded') && (
                       <span className="text-xs text-slate-500 mt-2 text-center">No contact number available to send SMS/WhatsApp.</span>
                     )}
                   </div>
                 )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {upcomingInvoicesList.length > 0 && !hideUpcomingBanner && (
        <div className="glass-card rounded-[16px] p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-20">
          <div className="flex gap-4 items-start md:items-center">
            <div className="p-3 rounded-[14px] flex items-center justify-center glass-toggle-l shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-base text-slate-900">Upcoming EMI / Fee Deadlines</h4>
              <p className="text-xs mt-1 text-slate-600 tabular-nums-metric">
                {upcomingInvoicesByStudent.length} {upcomingInvoicesByStudent.length === 1 ? 'student has' : 'students have'} installments due within 3 days. Total imminent pending amount: <strong className="font-bold text-slate-900 tabular-nums-metric">₹{upcomingInvoicesList.reduce((sum, i) => sum + (i.dueAmount ?? i.amount), 0).toLocaleString()}</strong>
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums-metric">
                {upcomingInvoicesByStudent.slice(0, 4).map((st, idx) => (
                   <span key={idx} className="inline-flex items-center gap-1.5 font-medium">
                    {idx > 0 && <span className="text-slate-300" aria-hidden="true">·</span>}
                    <span>{st.studentName} (₹{st.amount.toLocaleString()})</span>
                  </span>
                ))}
                {upcomingInvoicesByStudent.length > 4 && (
                  <span className="text-xs font-semibold text-[#b45309]">
                    · +{upcomingInvoicesByStudent.length - 4} more
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            <Button 
              size="sm"
              variant="outline"
              className="text-xs font-semibold rounded-full h-9 px-4"
              onClick={() => {
                setOverdueSearch("");
                setOverdueDateType("all");
                setOverduePaymentMode("All");
                setOverdueBatchFilter("All");
                setShowOverdueModal(true);
              }}
            >
              View Invoices
            </Button>
            <Button 
              size="sm"
              variant="ghost"
              className="text-xs font-medium rounded-full h-9 px-3 text-slate-500 hover:text-slate-900"
              onClick={() => {
                localStorage.setItem("hideUpcomingBanner", "true");
                setHideUpcomingBanner(true);
              }}
            >
              Hide
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="glass-card rounded-[16px] p-6 flex flex-col items-center justify-center text-center space-y-3">
          <Activity className="h-10 w-10 text-destructive" />
          <p className="text-lg font-bold text-destructive">Dashboard Connection Error</p>
          <p className="text-sm text-muted-foreground max-w-lg">{error}</p>
          <Button onClick={() => loadDashboardData(selectedDate)} variant="outline" className="mt-2 rounded-full">
            Retry Connection
          </Button>
        </div>
      )}
      
      {/* BENTO WORKSPACE GRID */}
      <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-5 w-full pb-8 relative z-10">
        
        {/* Priority Actions */}
        <div className="md:col-span-2 lg:col-span-2">
          <Card className="h-32 rounded-[16px] p-5 flex flex-col justify-between glass-card glass-card-interactive">
            <div className="flex justify-between items-start">
              <div className="h-9 w-9 flex items-center justify-center rounded-[12px] bg-[#234B8C]/10 text-[#234B8C] border border-slate-200/60">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums-metric">{stats.pendingEnquiries}</div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider mt-0.5 text-slate-500">Pending Enquiries</p>
            </div>
          </Card>
        </div>

        <div className="md:col-span-2 lg:col-span-2" onClick={() => setShowOverdueModal(true)}>
          <Card className="h-32 rounded-[16px] p-5 flex flex-col justify-between glass-card glass-card-interactive cursor-pointer">
            <div className="flex justify-between items-start">
              <div className="h-9 w-9 flex items-center justify-center rounded-[12px] bg-rose-500/12 text-[#be123c] border border-slate-200/60">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-3xl font-bold tracking-tight text-[#be123c] tabular-nums-metric">₹{dashboardOverdueTotalAmount.toLocaleString()}</div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider mt-0.5 text-slate-500 tabular-nums-metric">{dashboardOverdueInvoices.length} Overdue / Due Soon</p>
            </div>
          </Card>
        </div>

        {/* Small KPI Grid */}
        <div className="md:col-span-2 lg:col-span-2 grid grid-cols-2 gap-4 h-32">
          {[
             { title: "Total Students", value: stats.students },
             { title: "Total Staff", value: stats.staff }
          ].map((kpi, idx) => (
             <Card key={idx} className="rounded-[16px] p-4 flex flex-col justify-center glass-card glass-card-interactive h-full">
               <div className="text-2xl font-bold text-slate-900 tabular-nums-metric">{kpi.value}</div>
               <p className="text-[10.5px] font-semibold uppercase tracking-wider mt-1 text-slate-500">{kpi.title}</p>
             </Card>
          ))}
        </div>

        <div className="md:col-span-4 lg:col-span-6 w-full">
           <HolidayManager />
        </div>

      {/* Overdue Invoices Modal */}
      <Dialog open={showOverdueModal} onOpenChange={setShowOverdueModal}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between mt-2 pr-4">
              <div>
                <DialogTitle className="flex items-center text-xl font-bold">
                  Overdue Invoices
                </DialogTitle>
                <DialogDescription className="mt-1">
                  All pending and overdue invoices.
                </DialogDescription>
              </div>
              {selectedForBulk.size > 0 && (
                <Button 
                  size="sm" 
                  className="rounded-full flex items-center gap-1.5"
                  onClick={() => setBulkReminderDialogOpen(true)}
                >
                  <MessageCircle className="w-4 h-4" />
                  Bulk Notify ({selectedForBulk.size})
                </Button>
              )}
            </div>
          </DialogHeader>

          <div className="flex flex-wrap gap-2 py-4 relative z-30">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
              <Input 
                placeholder="Search by ID, name, amount..." 
                className="pl-9 w-[250px] glass-input"
                value={overdueSearch}
                onChange={(e) => setOverdueSearch(e.target.value)}
              />
            </div>
          
            <select
              className="h-10 px-3 py-1 rounded-[10px] glass-input text-sm font-medium max-w-[200px] truncate"
              value={overdueDateType}
              onChange={(e) => {
                setOverdueDateType(e.target.value as any);
                setOverdueDateValue('');
              }}
            >
              <option value="all">All Time</option>
              <option value="month">By Month</option>
              <option value="date">By Date</option>
            </select>
            
            {overdueDateType === 'month' && (
              <Input
                type="month"
                className="h-10 w-[160px] glass-input tabular-nums-metric"
                value={overdueDateValue}
                onChange={(e) => setOverdueDateValue(e.target.value)}
              />
            )}

            {overdueDateType === 'date' && (
              <Input
                type="date"
                className="h-10 w-[160px] glass-input tabular-nums-metric"
                value={overdueDateValue}
                onChange={(e) => setOverdueDateValue(e.target.value)}
              />
            )}

            <select
              className="h-10 px-3 py-1 rounded-[10px] glass-input text-sm font-medium max-w-[200px] truncate"
              value={overdueBatchFilter}
              onChange={(e) => setOverdueBatchFilter(e.target.value)}
            >
              <option value="All">All Batches</option>
              {dashboardBatches.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>

            <select
              className="h-10 px-3 py-1 rounded-[10px] glass-input text-sm font-medium max-w-[200px]"
              value={overdueSort}
              onChange={(e) => setOverdueSort(e.target.value)}
            >
              <option value="dueDate_desc">Date (New-Old)</option>
              <option value="dueDate_asc">Date (Old-New)</option>
              <option value="amount_desc">Amount (High-Low)</option>
              <option value="amount_asc">Amount (Low-High)</option>
            </select>
          </div>

          <div className="relative z-10">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input 
                      type="checkbox" 
                      className="rounded border-slate-300 text-[#234B8C] focus:ring-[#234B8C]"
                      checked={filteredDashboardOverdueInvoices.length > 0 && selectedForBulk.size === filteredDashboardOverdueInvoices.length}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedForBulk(new Set(filteredDashboardOverdueInvoices.map(i => i.id)));
                        } else {
                          setSelectedForBulk(new Set());
                        }
                      }}
                    />
                  </TableHead>
                  <TableHead>Invoices</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDashboardOverdueInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center">
                      No overdue invoices found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDashboardOverdueInvoices.map((invoice, i) => {
                    const isDueSoon = isEmiDueWithin3Days(invoice.dueDate, 'Unpaid');
                    return (
                      <TableRow 
                        key={invoice.id || i}
                        className={isDueSoon ? "bg-amber-500/8 hover:bg-amber-500/14" : ""}
                      >
                        <TableCell>
                          <input 
                            type="checkbox" 
                            className="rounded border-slate-300 text-[#234B8C] focus:ring-[#234B8C]"
                            checked={selectedForBulk.has(invoice.id)}
                            onChange={(e) => {
                              const newSet = new Set(selectedForBulk);
                              if (e.target.checked) newSet.add(invoice.id);
                              else newSet.delete(invoice.id);
                              setSelectedForBulk(newSet);
                            }}
                          />
                        </TableCell>
                        <TableCell className="font-medium text-xs text-slate-500 tabular-nums-metric">
                          {invoice.invoiceCount > 1 ? `${invoice.invoiceCount} Invoices` : invoice.invoiceIds?.[0] || '1 Invoice'}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-900">{invoice.studentName}</div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums-metric">{invoice.studentId}</div>
                          {(() => {
                            if (!invoice.batchIds) return null;
                            const invoiceBatches = dashboardBatches.filter((b: any) => invoice.batchIds?.includes(b.id));
                            const batchNameJoined = invoiceBatches.map((b: any) => b.name).join(", ");
                            if (!batchNameJoined) return null;
                            return (
                              <div className="text-[10px] text-[#234B8C] font-semibold uppercase tracking-wider mt-0.5">
                                Batch: {batchNameJoined}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="text-sm">{invoice.category}</TableCell>
                        <TableCell className="text-sm tabular-nums-metric">
                          <div className="flex flex-col gap-1">
                            <div>
                              {(() => {
                                const d = new Date(invoice.dueDate);
                                return !isNaN(d.getTime()) 
                                  ? `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}` 
                                  : invoice.dueDate;
                              })()}
                            </div>
                            {isDueSoon && (
                              <Badge variant="warning" className="text-[10px] py-0 px-2 w-fit font-semibold">
                                Due Soon
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-[#be123c] tabular-nums-metric">
                          ₹{invoice.dueAmount ?? invoice.amount}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-[#234B8C] hover:bg-[#234B8C]/10 rounded-full"
                            onClick={() => {
                              setSelectedInvoiceForReminder(invoice);
                              setReminderDialogOpen(true);
                            }}
                          >
                            <Send className="w-4 h-4 mr-1" />
                            Remind
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reminder Dialog */}
      <Dialog open={reminderDialogOpen} onOpenChange={setReminderDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <MessageCircle className="h-6 w-6 text-[#234B8C]" />
              Send Reminder via WhatsApp
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              Select the contact number to send a fee reminder to {selectedInvoiceForReminder?.studentName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {(!selectedInvoiceForReminder?.studentContact && !selectedInvoiceForReminder?.studentWhatsapp) ? (
               <div className="text-rose-600 text-sm">No contact numbers found for this student.</div>
            ) : (
               <div className="space-y-2">
                 {selectedInvoiceForReminder?.studentWhatsapp && (
                   <Button variant="outline" className="w-full justify-start text-left rounded-[14px]" onClick={() => {
                        const message = `Hello, this is a reminder from *Triyuga Classes* regarding the pending fee for student *${selectedInvoiceForReminder?.studentName || 'your child'}*'s *${selectedInvoiceForReminder?.category}* of *₹${selectedInvoiceForReminder?.dueAmount ?? selectedInvoiceForReminder?.amount}*. Please clear it at the earliest. Thank you!`;
                        window.open(`https://wa.me/${selectedInvoiceForReminder.studentWhatsapp}?text=${encodeURIComponent(message)}`, '_blank');
                   }}>
                     <span className="font-bold mr-2">WhatsApp:</span> {selectedInvoiceForReminder.studentWhatsapp}
                   </Button>
                 )}
                 {selectedInvoiceForReminder?.studentContact && selectedInvoiceForReminder?.studentContact !== selectedInvoiceForReminder?.studentWhatsapp && (
                   <Button variant="outline" className="w-full justify-start text-left rounded-[14px]" onClick={() => {
                        const message = `Hello, this is a reminder from *Triyuga Classes* regarding the pending fee for student *${selectedInvoiceForReminder?.studentName || 'your child'}*'s *${selectedInvoiceForReminder?.category}* of *₹${selectedInvoiceForReminder?.dueAmount ?? selectedInvoiceForReminder?.amount}*. Please clear it at the earliest. Thank you!`;
                        window.open(`https://wa.me/${selectedInvoiceForReminder?.studentContact}?text=${encodeURIComponent(message)}`, '_blank');
                   }}>
                     <span className="font-bold mr-2">Contact:</span> {selectedInvoiceForReminder.studentContact}
                   </Button>
                 )}
               </div>
            )}
          </div>
          <DialogFooter>
             <Button variant="outline" onClick={() => setReminderDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Reminder Dialog */}
      <Dialog open={bulkReminderDialogOpen} onOpenChange={setBulkReminderDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <MessageCircle className="h-6 w-6 text-[#234B8C]" />
              Bulk Send WhatsApp Reminders
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              You have selected {selectedForBulk.size} overdue invoices.
              Click on each student below to sequentially open WhatsApp with a standardized reminder message.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-4 max-h-[300px] overflow-y-auto pr-2">
            {Array.from(selectedForBulk).map(id => {
              const invoice = filteredDashboardOverdueInvoices.find(i => i.id === id);
              if (!invoice) return null;
              
              const phoneStr = invoice.studentWhatsapp || invoice.studentContact;
              const hasPhone = !!phoneStr;

              return (
                <div key={invoice.id} className="flex items-center justify-between p-3 glass-row">
                  <div className="flex flex-col">
                    <span className="font-semibold text-sm text-slate-900">{invoice.studentName}</span>
                    {(() => {
                      if (!invoice.batchIds) return null;
                      const invoiceBatches = dashboardBatches.filter((b: any) => invoice.batchIds?.includes(b.id));
                      const batchNameJoined = invoiceBatches.map((b: any) => b.name).join(", ");
                      if (!batchNameJoined) return null;
                      return (
                        <span className="text-[10px] text-[#234B8C] font-semibold uppercase mt-0.5">
                          Batch: {batchNameJoined}
                        </span>
                      );
                    })()}
                    <span className="text-xs text-slate-500 tabular-nums-metric">{invoice.category} · ₹{invoice.dueAmount ?? invoice.amount}</span>
                  </div>
                  {hasPhone ? (
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="h-8 rounded-full"
                      onClick={() => {
                        const message = `Hello, this is a reminder from *Triyuga Classes* regarding the pending fee for student *${invoice.studentName || 'your child'}* - *${invoice.category}* of *₹${invoice.dueAmount ?? invoice.amount}*. Please clear it at the earliest. Thank you!`;
                        window.open(`https://wa.me/${phoneStr}?text=${encodeURIComponent(message)}`, '_blank');
                      }}
                    >
                      <Send className="w-3.5 h-3.5 mr-1" />
                      Send
                    </Button>
                  ) : (
                    <span className="text-xs text-rose-600 font-medium">No Contact</span>
                  )}
                </div>
              );
            })}
          </div>
          <DialogFooter className="flex items-center justify-between sm:justify-between w-full">
             <Button 
               className="flex-1 mr-2 rounded-full" 
               onClick={handleBulkAutoSend}
               disabled={isSendingBulk}
             >
               {isSendingBulk ? (
                 <Loader2 className="w-4 h-4 mr-2 animate-spin" />
               ) : (
                 <Send className="w-4 h-4 mr-2" />
               )}
               {isSendingBulk ? 'Sending...' : 'Auto Send All via SMS'}
             </Button>
             <Button variant="outline" onClick={() => setBulkReminderDialogOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Send Result Dialog */}
      <Dialog open={!!bulkSendResult} onOpenChange={(open) => !open && setBulkSendResult(null)}>
        <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              {bulkSendResult?.failed === 0 ? <CheckCircle2 className="w-6 h-6 text-[#047857]" /> : <Activity className="w-6 h-6 text-[#b45309]" />}
              Send Results
            </DialogTitle>
            <DialogDescription className="tabular-nums-metric">
              Successfully sent: {bulkSendResult?.success} · Failed: {bulkSendResult?.failed}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-2">
            {bulkSendResult?.details.map((detail, idx) => (
              <div key={idx} className="flex flex-col p-3 glass-row text-sm">
                <div className="flex items-center justify-between font-semibold">
                  <span>{detail.name}</span>
                  {detail.status === 'success' ? (
                    <span className="text-[#047857] flex items-center text-xs"><CheckCircle2 className="w-3 h-3 mr-1"/> Sent</span>
                  ) : (
                    <span className="text-[#be123c] flex items-center text-xs"><X className="w-3 h-3 mr-1"/> Failed</span>
                  )}
                </div>
                {detail.error && (
                  <div className="text-[#be123c] text-xs mt-1 bg-rose-500/10 p-1.5 rounded-[10px]">
                    {detail.error}
                  </div>
                )}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button onClick={() => setBulkSendResult(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  </div>
  );
}
