import { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAutoRefresh } from "../hooks/useAutoRefresh";
import { Card, CardContent } from "../components/ui/card";
import { IndianRupee, X, Calendar, User, Send, FileText, CheckCircle2, Search, MessageCircle, Trash2, Download, Loader2, Activity } from "lucide-react";
import Papa from "papaparse";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { api, apiCache } from "../lib/api";
import { Invoice } from "../types";
import { Skeleton } from "../components/ui/skeleton";
import { useAuth } from "../contexts/AuthContext";
import { motion, AnimatePresence } from "motion/react";
import { isSameMonth, subMonths, format } from "date-fns";
import { formatDate } from "../lib/utils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../components/ui/dialog";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { LogoLoader } from "../components/ui/LogoLoader";
import { useTheme } from "../contexts/ThemeContext";
import { cn } from "../lib/utils";
import { ThermalInvoiceModal } from "../components/receipt/ThermalInvoiceModal";
import { ThermalInvoiceData, ThermalInvoiceItem } from "../components/receipt/types";

const getPaidDateString = (paidDate: string | undefined | null) => {
  if (!paidDate) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(paidDate)) {
    return paidDate;
  }
  try {
    const dObj = new Date(paidDate);
    if (!isNaN(dObj.getTime())) {
      const year = dObj.getFullYear();
      const month = String(dObj.getMonth() + 1).padStart(2, '0');
      const day = String(dObj.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  } catch (err) {
    // ignore
  }
  if (paidDate.length >= 10) {
    return paidDate.substring(0, 10);
  }
  return null;
};

const getPaidMonthString = (paidDate: string | undefined | null) => {
  const ymd = getPaidDateString(paidDate);
  return ymd ? ymd.substring(0, 7) : null;
};

export function Fees() {
  const location = useLocation();
  const { profile } = useAuth();
  const userRole = profile?.role || "Admin";
  const [deleteConfirmDialogOpen, setDeleteConfirmDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [isDeletingInvoice, setIsDeletingInvoice] = useState(false);

  const [invoices, setInvoices] = useState<Invoice[]>(() => {
    return (apiCache.get('invoices')?.data || []) as Invoice[];
  });
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(() => !apiCache.has('invoices'));
  const [error, setError] = useState<string | null>(null);
  const [selectedList, setSelectedList] = useState<'collected' | 'overdue' | 'upcoming' | null>(location.state?.selectedList || null);
  const [groupBy, setGroupBy] = useState<'invoice' | 'student'>('student');

  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<Invoice | null>(null);
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentModeInput, setPaymentModeInput] = useState<string>("Online");
  const [paymentRefInput, setPaymentRefInput] = useState<string>("");
  const [paymentModeFilter, setPaymentModeFilter] = useState<string>("All");
  const [dateFilterType, setDateFilterType] = useState<'all' | 'month' | 'date' | 'range'>('all');
  const [dateFilterValue, setDateFilterValue] = useState<string>('');
  const [dateFilterStart, setDateFilterStart] = useState<string>('');
  const [dateFilterEnd, setDateFilterEnd] = useState<string>('');

  const [batchFilter, setBatchFilter] = useState<string>("All");
  const [batches, setBatches] = useState<{ id: string; name: string }[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [sortBy, setSortBy] = useState<string>('dueDate_desc');
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false);
  const [selectedInvoiceForReminder, setSelectedInvoiceForReminder] = useState<Invoice | null>(null);
  const [bulkReminderDialogOpen, setBulkReminderDialogOpen] = useState(false);
  const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set());
  const [viewInvoiceDialogOpen, setViewInvoiceDialogOpen] = useState(false);
  const [selectedInvoiceToView, setSelectedInvoiceToView] = useState<Invoice | null>(null);
  const [showThermalInvoice, setShowThermalInvoice] = useState(false);
  const [thermalInvoiceData, setThermalInvoiceData] = useState<ThermalInvoiceData | null>(null);
  const [bulkSendResult, setBulkSendResult] = useState<{
    success: number;
    failed: number;
    details: { name: string; error?: string; status: 'success' | 'failed' }[];
  } | null>(null);

  // Helper to format date as YYYY-MM-DD
  const getTodayYMD = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Overdue schedule settings states
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [dbScheduleEnabled, setDbScheduleEnabled] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("09:00");
  const [scheduleSelectedStudentIds, setScheduleSelectedStudentIds] = useState<string[]>([]);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [isCancellingSchedule, setIsCancellingSchedule] = useState(false);
  const [isTriggeringNow, setIsTriggeringNow] = useState(false);
  const [triggerResult, setTriggerResult] = useState<{ success: boolean; count: number; message: string } | null>(null);

  // Load schedule configuration
  const loadScheduleSettings = async () => {
    try {
      const enabledVal = await api.getSettings('overdue_schedule_enabled');
      const isEnabled = enabledVal === true;
      setScheduleEnabled(isEnabled);
      setDbScheduleEnabled(isEnabled);

      const dateVal = await api.getSettings('overdue_schedule_date');
      setScheduleDate(dateVal || getTodayYMD());

      const timeVal = await api.getSettings('overdue_schedule_time');
      if (timeVal) setScheduleTime(timeVal);

      const selectedVal = await api.getSettings('overdue_schedule_selected_student_ids');
      if (Array.isArray(selectedVal)) {
        setScheduleSelectedStudentIds(selectedVal);
      }
    } catch (err) {
      console.error("Failed to load schedule settings:", err);
    }
  };

  // Save schedule configuration
  const saveScheduleSettings = async () => {
    setIsSavingSchedule(true);
    setTriggerResult(null);
    try {
      await Promise.all([
        api.saveSettings('overdue_schedule_enabled', scheduleEnabled),
        api.saveSettings('overdue_schedule_date', scheduleDate),
        api.saveSettings('overdue_schedule_time', scheduleTime),
        api.saveSettings('overdue_schedule_selected_student_ids', scheduleSelectedStudentIds)
      ]);
      setDbScheduleEnabled(scheduleEnabled);
      setScheduleDialogOpen(false);
    } catch (err: any) {
      console.error("Failed to save schedule settings:", err);
      alert("Failed to save settings: " + err.message);
    } finally {
      setIsSavingSchedule(false);
    }
  };

  // Cancel schedule directly
  const handleCancelSchedule = async () => {
    setIsCancellingSchedule(true);
    try {
      await api.saveSettings('overdue_schedule_enabled', false);
      setScheduleEnabled(false);
      setDbScheduleEnabled(false);
      setScheduleDialogOpen(false);
    } catch (err: any) {
      console.error("Failed to cancel schedule settings:", err);
      alert("Failed to cancel schedule: " + err.message);
    } finally {
      setIsCancellingSchedule(false);
    }
  };

  // Open schedule dialog with pre-populated selection if any bulk item is selected
  const handleOpenScheduleDialog = () => {
    if (selectedForBulk.size > 0) {
      // Map selected invoice IDs to unique student IDs
      const sIds = new Set<string>();
      selectedForBulk.forEach(id => {
        const inv = filteredOverdueInvoices.find(i => i.id === id);
        if (inv && inv.studentId) sIds.add(inv.studentId);
      });
      setScheduleSelectedStudentIds(Array.from(sIds));
      setScheduleDialogOpen(true);
    } else {
      loadScheduleSettings().then(() => {
        setScheduleSelectedStudentIds(prev => {
          if (prev && prev.length > 0) return prev;
          return overdueStudents.map(s => s.studentId);
        });
        setScheduleDialogOpen(true);
      });
    }
  };

  // Trigger manual run of overdue check
  const triggerOverdueCheckNow = async () => {
    setIsTriggeringNow(true);
    setTriggerResult(null);
    try {
      const response = await fetch('/api/sms/trigger-overdue-check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setTriggerResult({
          success: true,
          count: data.count || 0,
          message: data.message || `Dispatched alerts to ${data.count} students.`
        });
      } else {
        setTriggerResult({
          success: false,
          count: 0,
          message: data.error || 'Failed to dispatch alerts.'
        });
      }
    } catch (err: any) {
      console.error("Error triggering manual overdue check:", err);
      setTriggerResult({
        success: false,
        count: 0,
        message: err.message || 'Error occurred while contacting the server.'
      });
    } finally {
      setIsTriggeringNow(false);
    }
  };

  // Load settings on mount
  useEffect(() => {
    loadScheduleSettings();
  }, []);

  // Reset bulk selection when changing lists
  useEffect(() => {
    setSelectedForBulk(new Set());
  }, [selectedList]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [invoicesData, batchesData, studentsData, transactionsData] = await Promise.all([
        api.getInvoices(),
        api.getBatches(),
        api.getStudents(),
        api.getTransactions()
      ]);
      if (invoicesData) {
        setInvoices(invoicesData as Invoice[]);
      }
      if (batchesData) {
        setBatches(batchesData as { id: string; name: string }[]);
      }
      if (studentsData) {
        setStudents(studentsData);
      }
      if (transactionsData) {
        setTransactions(transactionsData);
      }
    } catch (err: any) {
      console.error("Fees Load Error:", err);
      setError(err.message || "Failed to load fees and transaction data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useAutoRefresh(() => {
    loadData();
  }, ['invoices', 'batches', 'students', 'student_profiles', 'transactions']);

  const [search, setSearch] = useState("");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        document.getElementById('fees-search-input')?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  // Lists for display
  const computedInvoicesList = useMemo(() => {
    return invoices.map(inv => {
      const student = students.find(s => s.id === inv.studentId || s.uuid === inv.studentId || s.student_id === inv.studentId);
      
      // Standard actual payments (positive amount, excluding Discount/Scholarship and Late Fee)
      const amountPaid = transactions
        .filter(t => 
          (t.invoiceId === inv.id || t.invoice_id === inv.id) && 
          (t.status === 'Success' || t.status === 'success' || !t.status) &&
          t.type !== "Discount" &&
          t.category !== "Discount" &&
          t.type !== "Late Fee" &&
          !t.description?.toLowerCase().includes("discount") &&
          !t.description?.toLowerCase().includes("scholarship") &&
          !t.description?.toLowerCase().includes("late fee") &&
          !t.description?.toLowerCase().includes("penalty") &&
          Number(t.amount) > 0
        )
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

      // Discounts & Scholarships (negative amount, or classified as Discount/Scholarship)
      const discountAmount = transactions
        .filter(t => 
          (t.invoiceId === inv.id || t.invoice_id === inv.id) && 
          (t.status === 'Success' || t.status === 'success' || !t.status) &&
          (t.type === "Discount" ||
            t.category === "Discount" ||
            t.description?.toLowerCase().includes("discount") ||
            t.description?.toLowerCase().includes("scholarship") ||
            Number(t.amount) < 0)
        )
        .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);

      // Late fees (positive amount, classified as Late Fee)
      const lateFeeAmount = transactions
        .filter(t => 
          (t.invoiceId === inv.id || t.invoice_id === inv.id) && 
          (t.status === 'Success' || t.status === 'success' || !t.status) &&
          (t.type === "Late Fee" ||
            t.description?.toLowerCase().includes("late fee") ||
            t.description?.toLowerCase().includes("penalty")) &&
          Number(t.amount) > 0
        )
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

      const totalAmount = Number(inv.totalAmount || inv.amount) || 0;
      const netInvoiceAmount = totalAmount + lateFeeAmount - discountAmount;
      const computedDueAmount = Math.max(0, netInvoiceAmount - amountPaid);
      
      const isPastDue = new Date(inv.dueDate).getTime() < new Date().getTime();
      const isDeactive = student?.status === "Deactive" || student?.status === "Graduated";
      
      let computedStatus = "Upcoming";
      if (isDeactive && amountPaid === 0) {
        computedStatus = "Canceled";
      } else if ((netInvoiceAmount > 0 && amountPaid >= netInvoiceAmount) || (totalAmount > 0 && netInvoiceAmount <= 0)) {
        computedStatus = 'Paid';
      } else if (amountPaid > 0) {
        computedStatus = 'Partial';
      } else if (isPastDue) {
        computedStatus = 'Overdue';
      } else {
        computedStatus = 'Upcoming';
      }

      // Special cases for specific statuses from DB if they are explicitly set
      if (inv.status === "Canceled" || inv.status === "Refunded") {
        computedStatus = inv.status;
      }
      
      return { 
        ...inv, 
        computedStatus, 
        amountPaid, 
        computedDueAmount,
        discountAmount,
        lateFeeAmount,
        netInvoiceAmount
      };
    });
  }, [invoices, transactions, students]);

  const overdueInvoices = useMemo(() => computedInvoicesList.filter(i => {
    return i.computedStatus === 'Overdue' || i.computedStatus === 'Partial';
  }), [computedInvoicesList]);
  
  const upcomingInvoices = useMemo(() => computedInvoicesList.filter(i => {
    return i.computedStatus === 'Upcoming';
  }), [computedInvoicesList]);

  // Transaction-based collection list for real sync with receipts
  const collectedInvoices = useMemo(() => {
    // We map transactions back to invoice-like objects so the rest of the UI can render them
    // This ensures EVERY collected amount shows up with its own collection date
    return transactions
      .filter(tx => {
        const isSuccess = tx.status === 'Success' || tx.status === 'success' || !tx.status;
        const amt = Number(tx.amount || 0);
        const desc = (tx.description || '').toLowerCase();
        const isDiscount =
          tx.type === 'Discount' ||
          tx.category === 'Discount' ||
          desc.includes('discount') ||
          desc.includes('scholarship') ||
          amt < 0;
        const isLateFee =
          tx.type === 'Late Fee' ||
          desc.includes('late fee') ||
          desc.includes('penalty');
        const isExpense = tx.type === 'Expense' || tx.category === 'Expense';
        return isSuccess && amt > 0 && !isDiscount && !isLateFee && !isExpense;
      })
      .map(tx => {
        const invoice = invoices.find(i => i.id === tx.invoiceId);
        const student = students.find(s => 
          s.id === tx.studentId || 
          s.uuid === tx.studentId || 
          s.student_id === tx.studentId ||
          (invoice && (s.id === invoice.studentId || s.uuid === invoice.studentId || s.student_id === invoice.studentId))
        );
        
        return {
          id: tx.id,
          invoiceId: tx.invoiceId,
          studentId: tx.studentId || invoice?.studentId,
          studentName: student?.name || invoice?.studentName || 'Unknown Student',
          studentContact: student?.contact || invoice?.studentContact,
          studentWhatsapp: student?.parent1_whatsapp || invoice?.studentWhatsapp,
          studentStatus: student?.status || invoice?.studentStatus,
          title: tx.description || invoice?.title || 'Fee Payment',
          category: invoice?.category || 'Fees',
          amount: invoice?.amount || tx.amount,
          amountPaid: tx.amount,
          dueAmount: invoice?.dueAmount,
          dueDate: invoice?.dueDate || tx.date,
          status: 'Paid' as any,
          computedStatus: 'Paid',
          paymentMethod: tx.paymentMethod || tx.payment_method,
          paidDate: tx.date,
          batchIds: invoice?.batchIds || (student?.batch_id ? [student.batch_id] : [])
        } as Invoice;
      });
  }, [transactions, invoices, students]);

  const filteredCollectedInvoices = useMemo(() => {
    const filtered = collectedInvoices.filter(i => {
      const student = students.find(s => s.id === i.studentId);
      const matchesSearch = !search || 
        i.studentName?.toLowerCase().includes(search.toLowerCase()) ||
        i.studentId?.toLowerCase().includes(search.toLowerCase()) ||
        i.category?.toLowerCase().includes(search.toLowerCase()) ||
        i.amount.toString().includes(search) ||
        i.studentContact?.toLowerCase().includes(search.toLowerCase()) ||
        i.studentWhatsapp?.toLowerCase().includes(search.toLowerCase()) ||
        i.paymentMethod?.toLowerCase().includes(search.toLowerCase()) ||
        student?.parent1_name?.toLowerCase().includes(search.toLowerCase()) ||
        student?.parent2_name?.toLowerCase().includes(search.toLowerCase());
      
      const rawPaymentMethod = i.paymentMethod || "";
      let basePaymentMethod = rawPaymentMethod;
      if (rawPaymentMethod.includes(" (Ref:")) {
        basePaymentMethod = rawPaymentMethod.split(" (Ref:")[0].trim();
      }
      
      const matchesPaymentMode = paymentModeFilter === "All" || 
        basePaymentMethod === paymentModeFilter ||
        (paymentModeFilter === "Online" && (basePaymentMethod === "Online" || basePaymentMethod === "UPI"));
      const matchesBatch = batchFilter === "All" || (i.batchIds && i.batchIds.includes(batchFilter));
      
      let matchesDate = true;
      if (dateFilterType !== 'all') {
        // For collected transactions, we MUST use the transaction date
        const paidDateYMD = getPaidDateString(i.paidDate);
        
        if (dateFilterType === 'month' && dateFilterValue) {
          matchesDate = paidDateYMD?.startsWith(dateFilterValue) ?? false;
        } else if (dateFilterType === 'date' && dateFilterValue) {
          matchesDate = paidDateYMD === dateFilterValue;
        } else if (dateFilterType === 'range' && dateFilterStart && dateFilterEnd) {
          matchesDate = !!paidDateYMD && paidDateYMD >= dateFilterStart && paidDateYMD <= dateFilterEnd;
        }
      }
      
      return matchesSearch && matchesPaymentMode && matchesDate && matchesBatch;
    });

    return filtered.sort((a, b) => {
      const amtA = a.amountPaid ?? (a.status === 'Paid' ? a.amount : 0);
      const amtB = b.amountPaid ?? (b.status === 'Paid' ? b.amount : 0);
      if (sortBy === 'amount_asc') return amtA - amtB;
      if (sortBy === 'amount_desc') return amtB - amtA;
      if (sortBy === 'paidDate_asc') {
        const dateA = a.paidDate ? new Date(a.paidDate).getTime() : Infinity;
        const dateB = b.paidDate ? new Date(b.paidDate).getTime() : Infinity;
        return dateA - dateB;
      }
      if (sortBy === 'paidDate_desc') {
        const dateA = a.paidDate ? new Date(a.paidDate).getTime() : 0;
        const dateB = b.paidDate ? new Date(b.paidDate).getTime() : 0;
        return dateB - dateA;
      }
      if (sortBy === 'dueDate_asc') return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      if (sortBy === 'dueDate_desc') return new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime();
      return 0;
    });
  }, [collectedInvoices, search, paymentModeFilter, dateFilterType, dateFilterValue, dateFilterStart, dateFilterEnd, batchFilter, sortBy, students]);

  const filteredOverdueInvoices = useMemo(() => {
    const filtered = overdueInvoices.filter(i => {
      const student = students.find(s => s.id === i.studentId);
      const matchesSearch = !search || 
        i.studentName?.toLowerCase().includes(search.toLowerCase()) ||
        i.studentId?.toLowerCase().includes(search.toLowerCase()) ||
        i.category?.toLowerCase().includes(search.toLowerCase()) ||
        i.amount.toString().includes(search) ||
        i.studentContact?.toLowerCase().includes(search.toLowerCase()) ||
        i.studentWhatsapp?.toLowerCase().includes(search.toLowerCase()) ||
        i.paymentMethod?.toLowerCase().includes(search.toLowerCase()) ||
        student?.parent1_name?.toLowerCase().includes(search.toLowerCase()) ||
        student?.parent2_name?.toLowerCase().includes(search.toLowerCase());

      const rawPaymentMethod = i.paymentMethod || "";
      let basePaymentMethod = rawPaymentMethod;
      if (rawPaymentMethod.includes(" (Ref:")) {
        basePaymentMethod = rawPaymentMethod.split(" (Ref:")[0].trim();
      }

      const matchesPaymentMode = paymentModeFilter === "All" || 
        basePaymentMethod === paymentModeFilter ||
        (paymentModeFilter === "Online" && (basePaymentMethod === "Online" || basePaymentMethod === "UPI"));
      const matchesBatch = batchFilter === "All" || (i.batchIds && i.batchIds.includes(batchFilter));
      
      let matchesDate = true;
      if (dateFilterType === 'month' && dateFilterValue) {
        matchesDate = i.dueDate.startsWith(dateFilterValue);
      } else if (dateFilterType === 'date' && dateFilterValue) {
        matchesDate = i.dueDate.startsWith(dateFilterValue);
      } else if (dateFilterType === 'range' && dateFilterStart && dateFilterEnd) {
        matchesDate = i.dueDate >= dateFilterStart && i.dueDate <= dateFilterEnd;
      }
      
      return matchesSearch && matchesPaymentMode && matchesDate && matchesBatch;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'amount_asc') return (a.dueAmount ?? a.amount) - (b.dueAmount ?? b.amount);
      if (sortBy === 'amount_desc') return (b.dueAmount ?? b.amount) - (a.dueAmount ?? a.amount);
      if (sortBy === 'dueDate_asc') return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      return new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime(); // Default
    });
  }, [overdueInvoices, search, paymentModeFilter, dateFilterType, dateFilterValue, dateFilterStart, dateFilterEnd, batchFilter, sortBy, students]);

  const overdueStudents = useMemo(() => {
    const studentGroups: { [studentId: string]: { studentId: string; studentName: string; totalOverdue: number; categories: string[] } } = {};
    filteredOverdueInvoices.forEach(inv => {
      const sId = inv.studentId || "unknown";
      const sName = inv.studentName || "Unknown Student";
      const dueAmount = inv.dueAmount ?? (inv.amount - (inv.amountPaid || 0));
      if (dueAmount <= 0) return;
      if (studentGroups[sId]) {
        studentGroups[sId].totalOverdue += dueAmount;
        if (inv.category && !studentGroups[sId].categories.includes(inv.category)) {
          studentGroups[sId].categories.push(inv.category);
        }
      } else {
        studentGroups[sId] = {
          studentId: sId,
          studentName: sName,
          totalOverdue: dueAmount,
          categories: inv.category ? [inv.category] : []
        };
      }
    });
    return Object.values(studentGroups);
  }, [filteredOverdueInvoices]);

  const filteredUpcomingInvoices = useMemo(() => {
    const filtered = upcomingInvoices.filter(i => {
      const student = students.find(s => s.id === i.studentId);
      const matchesSearch = !search || 
        i.studentName?.toLowerCase().includes(search.toLowerCase()) ||
        i.studentId?.toLowerCase().includes(search.toLowerCase()) ||
        i.category?.toLowerCase().includes(search.toLowerCase()) ||
        i.amount.toString().includes(search) ||
        i.studentContact?.toLowerCase().includes(search.toLowerCase()) ||
        i.studentWhatsapp?.toLowerCase().includes(search.toLowerCase()) ||
        i.paymentMethod?.toLowerCase().includes(search.toLowerCase()) ||
        student?.parent1_name?.toLowerCase().includes(search.toLowerCase()) ||
        student?.parent2_name?.toLowerCase().includes(search.toLowerCase());

      const rawPaymentMethod = i.paymentMethod || "";
      let basePaymentMethod = rawPaymentMethod;
      if (rawPaymentMethod.includes(" (Ref:")) {
        basePaymentMethod = rawPaymentMethod.split(" (Ref:")[0].trim();
      }

      const matchesPaymentMode = paymentModeFilter === "All" || 
        basePaymentMethod === paymentModeFilter ||
        (paymentModeFilter === "Online" && (basePaymentMethod === "Online" || basePaymentMethod === "UPI"));
      const matchesBatch = batchFilter === "All" || (i.batchIds && i.batchIds.includes(batchFilter));
      
      let matchesDate = true;
      if (dateFilterType === 'month' && dateFilterValue) {
        matchesDate = i.dueDate.startsWith(dateFilterValue);
      } else if (dateFilterType === 'date' && dateFilterValue) {
        matchesDate = i.dueDate.startsWith(dateFilterValue);
      } else if (dateFilterType === 'range' && dateFilterStart && dateFilterEnd) {
        matchesDate = i.dueDate >= dateFilterStart && i.dueDate <= dateFilterEnd;
      }
      
      return matchesSearch && matchesPaymentMode && matchesDate && matchesBatch;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'amount_asc') return (a.dueAmount ?? a.amount) - (b.dueAmount ?? b.amount);
      if (sortBy === 'amount_desc') return (b.dueAmount ?? b.amount) - (a.dueAmount ?? a.amount);
      if (sortBy === 'dueDate_asc') return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      return new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime(); // Default
    });
  }, [upcomingInvoices, search, paymentModeFilter, dateFilterType, dateFilterValue, dateFilterStart, dateFilterEnd, batchFilter, sortBy, students]);

  // Analytics Calculations
  const metrics = useMemo(() => {
    const totalCollected = filteredCollectedInvoices.reduce((acc, curr) => acc + (curr.amountPaid ?? (curr.status === 'Paid' ? curr.amount : 0)), 0);
    const totalOverdue = filteredOverdueInvoices.reduce((acc, curr) => acc + (curr.dueAmount ?? curr.amount), 0);
    const totalUpcoming = filteredUpcomingInvoices.reduce((acc, curr) => acc + (curr.dueAmount ?? curr.amount), 0);

    const now = new Date();
    // MoM comparison for collected using paidDate (falling back to dueDate)
    const thisMonthCollected = filteredCollectedInvoices.filter(i => isSameMonth(new Date(i.paidDate || i.dueDate), now)).reduce((a,b) => a+(b.amountPaid ?? (b.status === 'Paid' ? b.amount : 0)), 0);
    const lastMonthCollected = filteredCollectedInvoices.filter(i => isSameMonth(new Date(i.paidDate || i.dueDate), subMonths(now, 1))).reduce((a,b) => a+(b.amountPaid ?? (b.status === 'Paid' ? b.amount : 0)), 0);
    
    let growthRate = 0;
    if (lastMonthCollected > 0) {
      growthRate = ((thisMonthCollected - lastMonthCollected) / lastMonthCollected) * 100;
    }

    return { totalCollected, totalOverdue, totalUpcoming, growthRate };
  }, [filteredCollectedInvoices, filteredOverdueInvoices, filteredUpcomingInvoices]);

  // Chart Calculations
  const chartData = useMemo(() => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const currentYear = new Date().getFullYear();
    const data = months.map(m => ({ name: m, collected: 0, overdue: 0 }));

    const uniqueInvoices = Array.from(new Map(
      [...filteredCollectedInvoices, ...filteredOverdueInvoices].map(i => [i.id, i])
    ).values());

    uniqueInvoices.forEach(inv => {
      const d = new Date(inv.dueDate);
      
      // Add collected portion based on paidDate
      const collectedAmt = inv.amountPaid ?? (inv.status === 'Paid' ? inv.amount : 0);
      if (collectedAmt > 0) {
        const payDate = inv.paidDate ? new Date(inv.paidDate) : d;
        if (payDate.getFullYear() === currentYear) {
          data[payDate.getMonth()].collected += collectedAmt;
        }
      }

      // Add overdue portion (if any) based on dueDate
      if (inv.status === 'Overdue' || (inv.status !== 'Paid' && d < new Date())) {
        if (d.getFullYear() === currentYear) {
          const overdueAmt = inv.dueAmount ?? (inv.status === 'Paid' ? 0 : inv.amount);
          data[d.getMonth()].overdue += overdueAmt;
        }
      }
    });
    return data;
  }, [filteredCollectedInvoices, filteredOverdueInvoices]);

  const groupedStudentData = useMemo(() => {
    const rawList = selectedList === 'collected' 
      ? filteredCollectedInvoices 
      : selectedList === 'upcoming' 
      ? filteredUpcomingInvoices 
      : filteredOverdueInvoices;

    // Group invoices by studentId
    const groups: { [studentId: string]: {
      studentId: string;
      studentName: string;
      studentContact?: string;
      studentWhatsapp?: string;
      batchIds: string[];
      categories: string[];
      paymentMethods: string[];
      totalAmount: number;
      totalDue: number;
      totalPaid: number;
      invoices: Invoice[];
      latestDueDate: string;
    }} = {};

    rawList.forEach(invoice => {
      const sId = invoice.studentId || "unknown";
      if (!groups[sId]) {
        groups[sId] = {
          studentId: sId,
          studentName: invoice.studentName || "Unknown Student",
          studentContact: invoice.studentContact,
          studentWhatsapp: invoice.studentWhatsapp,
          batchIds: invoice.batchIds || [],
          categories: [],
          paymentMethods: [],
          totalAmount: 0,
          totalDue: 0,
          totalPaid: 0,
          invoices: [],
          latestDueDate: invoice.dueDate
        };
      }

      const g = groups[sId];
      g.invoices.push(invoice);
      
      // Update batchIds
      if (invoice.batchIds) {
        invoice.batchIds.forEach(id => {
          if (!g.batchIds.includes(id)) g.batchIds.push(id);
        });
      }

      // Add category if not present
      if (invoice.category && !g.categories.includes(invoice.category)) {
        g.categories.push(invoice.category);
      }

      // Payment method
      if (selectedList === 'collected') {
        let pm = invoice.paymentMethod || "N/A";
        if (pm.includes(" (Ref:")) {
          pm = pm.split(" (Ref:")[0].trim();
        }
        if (pm && !g.paymentMethods.includes(pm)) {
          g.paymentMethods.push(pm);
        }
      }

      // Accumulate amounts
      g.totalAmount += invoice.amount;
      g.totalPaid += (invoice.amountPaid ?? (invoice.computedStatus === 'Paid' ? invoice.amount : 0));
      g.totalDue += (invoice.computedDueAmount ?? (invoice.computedStatus === 'Paid' ? 0 : invoice.amount));

      // Choose latest due date or most relevant
      if (new Date(invoice.dueDate) > new Date(g.latestDueDate)) {
        g.latestDueDate = invoice.dueDate;
      }
    });

    const groupList = Object.values(groups);
    
    // Sort groups similarly to how invoices are sorted
    return groupList.sort((a, b) => {
      if (sortBy === 'amount_asc') return a.totalAmount - b.totalAmount;
      if (sortBy === 'amount_desc') return b.totalAmount - a.totalAmount;
      
      const getLatestPaidDate = (g: any) => {
        const dates = g.invoices.map((i: any) => i.paidDate ? new Date(i.paidDate).getTime() : 0);
        return Math.max(0, ...dates);
      };

      const getLatestDueDate = (g: any) => {
        return new Date(g.latestDueDate).getTime();
      };

      if (sortBy === 'paidDate_asc') return getLatestPaidDate(a) - getLatestPaidDate(b);
      if (sortBy === 'paidDate_desc') return getLatestPaidDate(b) - getLatestPaidDate(a);
      if (sortBy === 'dueDate_asc') return getLatestDueDate(a) - getLatestDueDate(b);
      // default dueDate_desc
      return getLatestDueDate(b) - getLatestDueDate(a);
    });
  }, [selectedList, filteredCollectedInvoices, filteredUpcomingInvoices, filteredOverdueInvoices, sortBy]);

  const handleExportListPDF = () => {
    try {
      const currentList = selectedList === 'collected' 
        ? filteredCollectedInvoices 
        : selectedList === 'upcoming' 
        ? filteredUpcomingInvoices 
        : filteredOverdueInvoices;

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Determine theme color based on report type
      let primaryColor: [number, number, number] = [15, 23, 42]; // Slate 800 default
      let reportTitle = "Fees Report";
      let summaryLabel = "Total Amount";
      let totalSum = 0;

      if (selectedList === 'collected') {
        primaryColor = [4, 120, 87]; // Emerald 700
        reportTitle = "Collected Fees Report";
        summaryLabel = "Total Collected Amount";
        totalSum = currentList.reduce((acc, curr) => acc + (curr.amountPaid ?? (curr.status === 'Paid' ? curr.amount : 0)), 0);
      } else if (selectedList === 'upcoming') {
        primaryColor = [180, 83, 9]; // Amber 700
        reportTitle = "Upcoming Fees Report";
        summaryLabel = "Total Upcoming Amount";
        totalSum = currentList.reduce((acc, curr) => acc + (curr.dueAmount ?? curr.amount), 0);
      } else if (selectedList === 'overdue') {
        primaryColor = [185, 28, 28]; // Red 700
        reportTitle = "Overdue Fees Report";
        summaryLabel = "Total Overdue Amount";
        totalSum = currentList.reduce((acc, curr) => acc + (curr.dueAmount ?? curr.amount), 0);
      }

      // PDF Page Styling
      // 1. Title/Header Banner
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 35, 'F');

      const selectedBatchName = batchFilter === "All" ? "ALL BATCHES" : (batches.find(b => b.id === batchFilter)?.name || "N/A").toUpperCase();

      // Title text
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.setTextColor(255, 255, 255);
      doc.text(reportTitle.toUpperCase(), 15, 20);

      // Decorative subtitle
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(`TRIYUGA CLASSES  |  CLASS/BATCH: ${selectedBatchName}`, 15, 27);

      // Metadata Right-aligned
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      const currentDateStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      doc.text(`Generated: ${currentDateStr}`, 195, 28, { align: 'right' });

      // 2. Summary Infobox
      doc.setDrawColor(226, 232, 240); // Slate 200
      doc.setFillColor(248, 250, 252); // Slate 50
      doc.roundedRect(15, 39, 180, 24, 2, 2, 'FD');

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105); // Slate 600
      doc.text("SUMMARY OVERVIEW", 20, 45);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // Slate 500
      if (groupBy === 'student') {
        doc.text(`Class/Batch: ${selectedBatchName}  |  Total Students: ${groupedStudentData.length}`, 20, 51);
      } else {
        doc.text(`Class/Batch: ${selectedBatchName}  |  Total Records: ${currentList.length}`, 20, 51);
      }

      // Compute and append active filters text row
      const activeFiltersList: string[] = [];
      if (search.trim()) activeFiltersList.push(`Search: "${search.trim()}"`);
      if (paymentModeFilter !== "All") activeFiltersList.push(`Mode: ${paymentModeFilter}`);
      if (dateFilterType === 'month' && dateFilterValue) {
        activeFiltersList.push(`Month: ${dateFilterValue}`);
      } else if (dateFilterType === 'date' && dateFilterValue) {
        activeFiltersList.push(`Date: ${dateFilterValue}`);
      } else if (dateFilterType === 'range' && dateFilterStart && dateFilterEnd) {
        activeFiltersList.push(`Range: ${dateFilterStart} to ${dateFilterEnd}`);
      }
      if (sortBy) {
        let sortLabel = sortBy;
        if (sortBy === 'dueDate_desc') sortLabel = 'Due Date (Newest)';
        if (sortBy === 'dueDate_asc') sortLabel = 'Due Date (Oldest)';
        if (sortBy === 'amount_desc') sortLabel = 'Amount (High to Low)';
        if (sortBy === 'amount_asc') sortLabel = 'Amount (Low to High)';
        activeFiltersList.push(`Sort: ${sortLabel}`);
      }
      const filtersStr = activeFiltersList.length > 0 ? activeFiltersList.join(" | ") : "None";
      doc.text(`Filters Applied: ${filtersStr}`, 20, 57);
      
      doc.setFont("helvetica", "bold");
      doc.text(`${summaryLabel}: INR ${totalSum.toLocaleString('en-IN')}`, 190, 45, { align: 'right' });

      // 3. Setup Table Columns & Rows
      let tableHeaders = [];
      let tableRows = [];
      let columnStyles = {};

      if (groupBy === 'student') {
        tableHeaders = [
          'S.No',
          'Student Name / Guardian / Batch',
          'Categories Included',
          selectedList === 'collected' ? 'Due / Paid Dates' : 'Due Date(s)',
          selectedList === 'collected' ? 'Modes Used' : 'Pending Bills Count',
          selectedList === 'collected' ? 'Total Paid' : 'Total Due'
        ];

        tableRows = groupedStudentData.map((group, index) => {
          const student = students.find(s => s.id === group.studentId);
          const guardianInfo = student?.parent1_name || student?.parent2_name || "N/A";
          const allContacts = [
            student?.parent1_contact,
            student?.parent2_contact,
            student?.contact,
            student?.parent1_whatsapp
          ].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
          const guardianContact = allContacts.join(", ");
          let batchNameJoined = "";
          if (group.batchIds && group.batchIds.length > 0) {
            const invoiceBatches = batches.filter(b => group.batchIds?.includes(b.id));
            batchNameJoined = invoiceBatches.map(b => b.name).join(", ");
          }
          if (!batchNameJoined && student?.batch_id) {
            const bMatch = batches.find(b => b.id === student.batch_id);
            if (bMatch) batchNameJoined = bMatch.name;
          }
          if (!batchNameJoined && student?.batch_name) {
            batchNameJoined = student.batch_name;
          }

          const studentLines = [
            group.studentName,
            `Guardian: ${guardianInfo}${guardianContact ? ` (${guardianContact})` : ''}`,
            batchNameJoined ? `Batch: ${batchNameJoined}` : ''
          ].filter(Boolean).join('\n');

          const categoriesStr = group.categories.join(', ');

          const formatDateStr = (dateStr: string | undefined) => {
            if (!dateStr) return "N/A";
            const d = new Date(dateStr);
            return !isNaN(d.getTime()) 
              ? `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}` 
              : dateStr;
          };

          const invoiceDates = group.invoices.map(inv => {
            if (selectedList === 'collected') {
              return `Due: ${formatDateStr(inv.dueDate)} | Paid: ${formatDateStr(inv.paidDate)}`;
            } else {
              return formatDateStr(inv.dueDate);
            }
          }).join('\n');

          let middleCol = "";
          if (selectedList === 'collected') {
            middleCol = group.paymentMethods.join(', ') || "N/A";
          } else {
            middleCol = `${group.invoices.length} outstanding`;
          }

          const amountCol = selectedList === 'collected' ? group.totalPaid : group.totalDue;

          return [
            index + 1,
            studentLines,
            categoriesStr,
            invoiceDates,
            middleCol,
            `INR ${amountCol.toLocaleString('en-IN')}`
          ];
        });

        columnStyles = {
          0: { cellWidth: 10 },                 // S.No
          1: { cellWidth: 55 },                 // Student Info
          2: { cellWidth: 35 },                 // Categories
          3: { cellWidth: 40 },                 // Due / Paid Dates
          4: { cellWidth: 20 },                 // Modes or unpaid count
          5: { cellWidth: 20, halign: 'right' } // Total amount
        };
      } else {
        tableHeaders = [
          'S.No',
          'Student Name / Guardian / Batch',
          'Category',
          selectedList === 'collected' ? 'Due / Paid Date' : 'Due Date',
          'Status',
          selectedList === 'collected' ? 'Payment Mode' : 'Due/Total Amount'
        ];

        tableRows = currentList.map((invoice, index) => {
          const student = students.find(s => s.id === invoice.studentId);
          const guardianInfo = student?.parent1_name || student?.parent2_name || "N/A";
          const allContacts = [
            student?.parent1_contact,
            student?.parent2_contact,
            student?.contact,
            student?.parent1_whatsapp
          ].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
          const guardianContact = allContacts.join(", ");
          
          let batchNameJoined = "";
          if (invoice.batchIds && invoice.batchIds.length > 0) {
            const invoiceBatches = batches.filter(b => invoice.batchIds?.includes(b.id));
            batchNameJoined = invoiceBatches.map(b => b.name).join(", ");
          }
          if (!batchNameJoined && student?.batch_id) {
            const bMatch = batches.find(b => b.id === student.batch_id);
            if (bMatch) batchNameJoined = bMatch.name;
          }
          if (!batchNameJoined && student?.batch_name) {
            batchNameJoined = student.batch_name;
          }

          const studentLines = [
            invoice.studentName,
            `Guardian: ${guardianInfo}${guardianContact ? ` (${guardianContact})` : ''}`,
            batchNameJoined ? `Batch: ${batchNameJoined}` : ''
          ].filter(Boolean).join('\n');

          let lastCol = "";
          if (selectedList === 'collected') {
            const amt = invoice.amountPaid ?? (invoice.computedStatus === 'Paid' ? invoice.amount : 0);
            lastCol = `INR ${amt.toLocaleString('en-IN')}`;
          } else {
            const dueAmt = invoice.dueAmount ?? invoice.amount;
            const totalAmt = invoice.amount;
            lastCol = `INR ${dueAmt.toLocaleString('en-IN')} \n(of INR ${totalAmt.toLocaleString('en-IN')})`;
          }

          let payMode = invoice.paymentMethod || "N/A";

          // Formatting date strings for readability in PDF column
          const formatDateStr = (dateStr: string | undefined) => {
            if (!dateStr) return "N/A";
            const d = new Date(dateStr);
            return !isNaN(d.getTime()) 
              ? `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}` 
              : dateStr;
          };

          const dateCol = selectedList === 'collected' 
            ? `Due: ${formatDateStr(invoice.dueDate)}\nPaid: ${formatDateStr(invoice.paidDate)}`
            : formatDateStr(invoice.dueDate);

          return [
            index + 1,
            studentLines,
            invoice.category || "N/A",
            dateCol,
            invoice.computedStatus || "N/A",
            selectedList === 'collected' ? payMode : lastCol
          ];
        });

        columnStyles = {
          0: { cellWidth: 10 },                 // S.No
          1: { cellWidth: 55 },                 // Student Info (reduced slightly to gain space)
          2: { cellWidth: 35 },                 // Category
          3: { cellWidth: 32 },                 // Due / Paid Date (increased from 22 to 32)
          4: { cellWidth: 18 },                 // Status
          5: { cellWidth: 30, halign: 'right' } // Amount / PayMode
        };
      }

      // 4. Draw AutoTable
      autoTable(doc, {
        head: [tableHeaders],
        body: tableRows,
        startY: 68,
        theme: 'striped',
        headStyles: {
          fillColor: primaryColor,
          textColor: [255, 255, 255],
          fontSize: 9,
          fontStyle: 'bold',
          halign: 'left'
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [51, 65, 85], // Slate 700
          cellPadding: 3,
          valign: 'top'
        },
        columnStyles: columnStyles,
        didDrawPage: (data: any) => {
          // Footer decoration
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184); // Slate 400
          const pageCount = doc.getNumberOfPages();
          doc.text(`Page ${data.pageNumber} of ${pageCount}`, 195, 287, { align: 'right' });
          doc.text("CONFIDENTIAL - FOR INTERNAL USE ONLY. GENERATED VIA ACADEMY PORTAL.", 15, 287);
          doc.setLineWidth(0.1);
          doc.setDrawColor(226, 232, 240);
          doc.line(15, 283, 195, 283);
        },
        margin: { top: 40, bottom: 20, left: 15, right: 15 }
      });

      // 5. Download the PDF
      doc.save(`${selectedList || 'fees'}_report_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      console.error("Failed to generate PDF:", err);
      alert("Error generating PDF: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const handleBulkAutoSend = async () => {
    setIsSendingBulk(true);
    let successCount = 0;
    let failCount = 0;
    const details: { name: string; error?: string; status: 'success' | 'failed' }[] = [];

    for (const id of selectedForBulk) {
      const invoice = filteredOverdueInvoices.find(i => i.id === id);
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

  const handleStatusChange = async (id: string, newStatus: string) => {
    if (newStatus === "Paid") {
      const inv = invoices.find(i => i.id === id);
      if (inv) {
        setSelectedInvoiceForPayment(inv);
        setPaymentDialogOpen(true);
      }
      return;
    }

    try {
      if (newStatus === "Overdue" || newStatus === "Pending" || newStatus === "Upcoming") {
        await api.deleteTransactionsByInvoice(id);
        setTransactions(prev => prev.filter(tx => tx.invoiceId !== id && tx.invoice_id !== id));
      }
      await api.updateInvoiceStatus(id, newStatus);
      setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, status: newStatus as any } : inv));
    } catch (err) {
      console.error("Failed to update status", err);
    }
  };

  const handleDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    setIsDeletingInvoice(true);
    try {
      if (selectedList === 'collected') {
        // In collected view, invoiceToDelete.id is actually the transaction ID
        const res = await api.deleteTransaction(invoiceToDelete.id);
        if (res?.error) throw new Error(res.error.message || "Failed to delete transaction");
        
        // Remove from local state
        setTransactions(prev => prev.filter(tx => tx.id !== invoiceToDelete.id));
        // Also refresh invoices to update status if needed
        const updatedInvoices = await api.getInvoices();
        setInvoices(updatedInvoices);
      } else {
        // In other views, it's the real invoice ID
        const res = await api.deleteInvoice(invoiceToDelete.id);
        if (res?.error) throw new Error(res.error.message || "Failed to delete invoice");
        
        setInvoices(prev => prev.filter(inv => inv.id !== invoiceToDelete.id));
      }
      
      setDeleteConfirmDialogOpen(false);
      setInvoiceToDelete(null);
    } catch (err: any) {
      console.error("Failed to delete record", err);
      alert(err.message || "Failed to delete record");
    } finally {
      setIsDeletingInvoice(false);
    }
  };

  const processSecurePaymentForFee = async () => {
    if (!selectedInvoiceForPayment) return;
    setIsProcessingPayment(true);
    try {
      const finalRef = paymentRefInput || `SYS-${Date.now()}`;
      const finalPaymentMethod = paymentModeInput === "Cash" 
        ? "Cash" 
        : `${paymentModeInput} (Ref: ${finalRef})`;

      // Use the RPC if available, otherwise just use addTransaction
      const { supabase } = await import("../lib/supabase");
      if (supabase) {
        // Find if this is an installment invoice, or normal. process_installment_payment_v5 works for both
        const { error } = await supabase.rpc("process_installment_payment_v5", {
          p_invoice_id: selectedInvoiceForPayment.id,
          p_student_id: selectedInvoiceForPayment.studentId,
          p_amount: selectedInvoiceForPayment.dueAmount ?? selectedInvoiceForPayment.amount,
          p_payment_method: finalPaymentMethod,
          p_reference_id: finalRef,
          p_adjustment_amount: 0,
          p_adjustment_title: "0",
          p_payment_date: paymentDate || new Date().toISOString()
        });
        if (error) throw error;
        
        // Invalidate caches manually since we bypass api wrappers
        apiCache.delete('invoices');
        apiCache.delete('transactions');
      } else {
        await api.updateInvoiceStatus(selectedInvoiceForPayment.id, "Paid");
        await api.addTransaction({
           studentId: selectedInvoiceForPayment.studentId,
           invoiceId: selectedInvoiceForPayment.id,
           date: paymentDate || new Date().toISOString().split("T")[0],
           description: `Payment for ${selectedInvoiceForPayment.title || selectedInvoiceForPayment.category}`,
           type: "Payment",
           category: "Fees",
           amount: selectedInvoiceForPayment.dueAmount ?? selectedInvoiceForPayment.amount,
           status: "Success",
           paymentMethod: finalPaymentMethod,
           referenceId: finalRef
        });
      }
      setInvoices(prev => prev.map(inv => inv.id === selectedInvoiceForPayment.id ? { ...inv, status: "Paid", paymentMethod: paymentModeInput, referenceId: finalRef } : inv));
      
      const sessionUser = profile?.full_name || profile?.username || "System";
      await api.addActivityLog({
        action: `Received payment of ₹${selectedInvoiceForPayment.dueAmount ?? selectedInvoiceForPayment.amount} for invoice ${selectedInvoiceForPayment.id}`,
        module: "Fees",
        time: new Date().toISOString(),
        user: sessionUser
      }).catch(err => console.error("Logging failed", err));

      const paidInvoiceSnapshot = selectedInvoiceForPayment;
      const paidAmountSnapshot = Number(paidInvoiceSnapshot.dueAmount ?? paidInvoiceSnapshot.amount) || 0;
      const paidMethodSnapshot = paymentModeInput;
      const paidDateSnapshot = paymentDate || new Date().toISOString();

      setPaymentDialogOpen(false);
      setSelectedInvoiceForPayment(null);
      setPaymentRefInput("");

      // Trigger Premium Thermal Receipt Printer Animation with real dynamic payment data
      const matchedBatch = batches.find(b => paidInvoiceSnapshot.batchIds?.includes(b.id));
      const dynamicItems: ThermalInvoiceItem[] = [
        {
          id: paidInvoiceSnapshot.id,
          name: paidInvoiceSnapshot.title || paidInvoiceSnapshot.category || "Tuition Fee Payment",
          quantity: 1,
          unitPrice: paidAmountSnapshot,
        },
      ];
      setThermalInvoiceData({
        transactionId: finalRef,
        invoiceId: paidInvoiceSnapshot.id,
        date: paidDateSnapshot,
        status: "INVOICE PAID",
        currencySymbol: "₹",
        locale: "en-IN",
        instituteName: "TRIYUGA CLASSES",
        studentName: paidInvoiceSnapshot.studentName,
        studentId: paidInvoiceSnapshot.studentId,
        batchName: matchedBatch?.name,
        paymentMethod: paidMethodSnapshot,
        items: dynamicItems,
        taxRate: 0,
      });
      setShowThermalInvoice(true);
      
      // Force immediate reload to show the new transaction in the Collected list
      loadData();
    } catch (err) {
      console.error("Failed to process payment:", err);
      alert("Failed to process payment");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <LogoLoader className="w-16 h-16 text-slate-800" />
        <p className="mt-4 text-sm font-medium text-slate-500 animate-pulse">Loading fee records...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <motion.h2 variants={itemVariants} className="text-3xl font-bold tracking-tight">Fee Management</motion.h2>
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Triyuga Classes</p>
        </div>
        <Card className="border-destructive/20 bg-destructive/5">
          <CardContent className="p-12 flex flex-col items-center justify-center text-center space-y-4">
             <IndianRupee className="h-12 w-12 text-destructive opacity-80" />
             <div className="space-y-1">
               <p className="text-xl font-bold text-destructive">Database Connection Failure</p>
               <p className="text-sm text-muted-foreground max-w-md mx-auto">{error}</p>
             </div>
             <Button onClick={loadData} variant="outline" className="mt-4 border-destructive/30 text-destructive hover:bg-destructive/10">
               Retry Connection
             </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <motion.h2 variants={itemVariants} className="text-3xl font-bold tracking-tight">Fee Management</motion.h2>
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Triyuga Classes</p>
        </div>
        <motion.div variants={itemVariants} className="flex flex-wrap gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input 
              id="fees-search-input"
              placeholder="Search by ID, name, amount..." 
              className="pl-9 w-full sm:w-[250px] glass-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Button
            id="btn-schedule-reminders"
            variant="outline"
            className="h-9 px-4 rounded-full border-indigo-300/60 text-indigo-700 bg-indigo-500/10 hover:bg-indigo-500/18 flex items-center gap-1.5 font-bold"
            onClick={handleOpenScheduleDialog}
          >
            <Calendar className="w-4 h-4 text-indigo-600" />
            Schedule Reminders
          </Button>
          
          <select
            className="h-9 px-3 py-1 rounded-[12px] glass-input text-sm focus-visible:outline-none"
            value={dateFilterType}
            onChange={(e) => {
              setDateFilterType(e.target.value as any);
              setDateFilterValue('');
              setDateFilterStart('');
              setDateFilterEnd('');
            }}
          >
            <option value="all">All Time</option>
            <option value="month">By Month</option>
            <option value="date">By Date</option>
            <option value="range">By Range</option>
          </select>
          
          {dateFilterType === 'month' && (
            <Input
              type="month"
              className="h-9 w-[160px]"
              value={dateFilterValue}
              onChange={(e) => setDateFilterValue(e.target.value)}
            />
          )}

          {dateFilterType === 'date' && (
            <Input
              type="date"
              className="h-9 w-[160px]"
              value={dateFilterValue}
              onChange={(e) => setDateFilterValue(e.target.value)}
            />
          )}

          {dateFilterType === 'range' && (
            <div className="flex items-center gap-1">
              <Input
                type="date"
                className="h-9 w-[130px]"
                value={dateFilterStart}
                onChange={(e) => setDateFilterStart(e.target.value)}
                title="Start Date"
              />
              <span className="text-muted-foreground text-xs font-medium px-1">to</span>
              <Input
                type="date"
                className="h-9 w-[130px]"
                value={dateFilterEnd}
                onChange={(e) => setDateFilterEnd(e.target.value)}
                title="End Date"
              />
            </div>
          )}

          <select
            className="h-9 px-3 py-1 rounded-[12px] glass-input text-sm focus-visible:outline-none max-w-[200px] truncate"
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
          >
            <option value="All">All Batches</option>
            {batches.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          
          <select
            className="h-9 px-3 py-1 rounded-[12px] glass-input text-sm focus-visible:outline-none"
            value={paymentModeFilter}
            onChange={(e) => setPaymentModeFilter(e.target.value)}
          >
            <option value="All">All Modes</option>
            <option value="Cash">Cash</option>
            <option value="Online">Online</option>
          </select>

          <select
            className="h-9 px-3 py-1 rounded-[12px] glass-input text-sm focus-visible:outline-none"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="dueDate_desc">Due Date (New-Old)</option>
            <option value="dueDate_asc">Due Date (Old-New)</option>
            {selectedList === 'collected' && (
              <>
                <option value="paidDate_desc">Last Paid (Recent First)</option>
                <option value="paidDate_asc">Last Paid (Oldest First)</option>
              </>
            )}
            <option value="amount_desc">Amount (High-Low)</option>
            <option value="amount_asc">Amount (Low-High)</option>
          </select>
        </motion.div>
      </div>
      
      {/* Metrics Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <motion.div variants={itemVariants}>
          <Card 
            className={`glass-card-interactive cursor-pointer ${selectedList === 'collected' ? 'ring-2 ring-blue-500/70' : ''} h-full`}
            onClick={() => setSelectedList(prev => prev === 'collected' ? null : 'collected')}
          >
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-y-0 pb-2">
                <h3 className="text-sm font-medium tracking-tight text-slate-600">Total Collected</h3>
                <div className="bg-blue-500/15 border border-blue-300/50 p-2 rounded-full">
                  <IndianRupee className="h-4 w-4 text-amber-600" />
                </div>
              </div>
              <div className="text-3xl font-black text-slate-900 mt-2 tabular-nums">₹{metrics.totalCollected.toLocaleString()}</div>
              {metrics.growthRate !== 0 && (
                <p className={`text-xs mt-3 font-semibold ${metrics.growthRate > 0 ? 'text-amber-600' : 'text-red-500'}`}>
                  {metrics.growthRate > 0 ? '+' : ''}{metrics.growthRate.toFixed(1)}% from last month
                </p>
              )}
            </CardContent>
          </Card>
        </motion.div>
        
        <motion.div variants={itemVariants}>
          <Card 
            className={`glass-card-interactive cursor-pointer ${selectedList === 'overdue' ? 'ring-2 ring-red-500/70' : ''} h-full`}
            onClick={() => setSelectedList(prev => prev === 'overdue' ? null : 'overdue')}
          >
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-y-0 pb-2">
                <h3 className="text-sm font-medium tracking-tight text-slate-600">Total Overdue</h3>
                <div className="bg-red-500/15 border border-red-300/50 p-2 rounded-full">
                  <IndianRupee className="h-4 w-4 text-red-600" />
                </div>
              </div>
              <div className="text-3xl font-black text-slate-900 mt-2 tabular-nums">₹{metrics.totalOverdue.toLocaleString()}</div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card 
            className={`glass-card-interactive cursor-pointer ${selectedList === 'upcoming' ? 'ring-2 ring-amber-500/70' : ''} h-full`}
            onClick={() => setSelectedList(prev => prev === 'upcoming' ? null : 'upcoming')}
          >
            <CardContent className="p-6">
              <div className="flex items-center justify-between space-y-0 pb-2">
                <h3 className="text-sm font-medium tracking-tight text-slate-600">Total Upcoming</h3>
                <div className="bg-amber-500/15 border border-amber-300/50 p-2 rounded-full">
                  <IndianRupee className="h-4 w-4 text-amber-600" />
                </div>
              </div>
              <div className="text-3xl font-black text-slate-900 mt-2 tabular-nums">₹{metrics.totalUpcoming.toLocaleString()}</div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Selected List Breakdown */}
      <AnimatePresence>
        {selectedList && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -10 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <Card className={`border ${selectedList === 'collected' ? 'border-blue-200/70' : selectedList === 'upcoming' ? 'border-amber-200/70' : 'border-red-200/70'} overflow-hidden`}>
              <div className={`p-4 border-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${selectedList === 'collected' ? 'bg-blue-500/[0.06] border-blue-200/45' : selectedList === 'upcoming' ? 'bg-amber-500/[0.06] border-amber-200/45' : 'bg-red-500/[0.06] border-red-200/45'}`}>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <h3 className={`font-bold flex items-center gap-2 ${selectedList === 'collected' ? 'text-blue-800' : selectedList === 'upcoming' ? 'text-amber-800' : 'text-red-800'}`}>
                    {selectedList === 'collected' ? 'Collected Fees Breakdown' : selectedList === 'upcoming' ? 'Upcoming Fees Breakdown' : 'Overdue Fees Breakdown'} 
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/60 border border-white/80 font-bold opacity-85">
                      {groupBy === 'student' ? groupedStudentData.length : (selectedList === 'collected' ? filteredCollectedInvoices.length : selectedList === 'upcoming' ? filteredUpcomingInvoices.length : filteredOverdueInvoices.length)} {groupBy === 'student' ? 'students' : 'entries'}
                    </span>
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Toggle Mode Segmented Control */}
                  <div className="glass-trough rounded-full p-1 flex items-center gap-1">
                    <button
                      onClick={() => setGroupBy('student')}
                      className={`px-3 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                        groupBy === 'student' 
                          ? 'glass-trough-pill-active text-slate-900' 
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Student-wise
                    </button>
                    <button
                      onClick={() => setGroupBy('invoice')}
                      className={`px-3 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                        groupBy === 'invoice' 
                          ? 'glass-trough-pill-active text-slate-900' 
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Invoice-wise
                    </button>
                  </div>

                  <Button 
                    size="sm" 
                    variant="outline"
                    className={`h-7 text-xs px-3 rounded-full flex items-center gap-1.5 font-bold ${
                      selectedList === 'collected' 
                        ? 'text-blue-700' 
                        : selectedList === 'upcoming' 
                        ? 'text-amber-700' 
                        : 'text-red-700'
                    }`}
                    onClick={handleExportListPDF}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download List
                  </Button>
                  
                  {selectedList === 'overdue' && selectedForBulk.size > 0 && groupBy === 'invoice' && (
                    <Button 
                      size="sm" 
                      className="bg-amber-600 hover:bg-blue-700 text-white h-7 text-xs px-3 rounded-full flex items-center gap-1.5"
                      onClick={() => setBulkReminderDialogOpen(true)}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Bulk Notify ({selectedForBulk.size})
                    </Button>
                  )}
                  <button 
                    onClick={() => setSelectedList(null)} 
                    className={`p-1 rounded-full transition-colors cursor-pointer ${selectedList === 'collected' ? 'hover:bg-blue-200/60 text-blue-700' : selectedList === 'upcoming' ? 'hover:bg-amber-200/60 text-amber-700' : 'hover:bg-red-200/60 text-red-700'}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="max-h-[400px] overflow-y-auto px-3 py-2">
                <table className="w-full text-left glass-roster-table text-sm">
                  <thead className={`sticky top-0 bg-white/92 z-10 text-xs uppercase font-bold ${selectedList === 'collected' ? 'text-blue-700' : selectedList === 'upcoming' ? 'text-amber-700' : 'text-red-700'}`}>
                    <tr>
                      {groupBy === 'student' ? (
                        <>
                          <th className="px-4 py-3 w-28 whitespace-nowrap">Student ID</th>
                          <th className="px-4 py-3">Student Name</th>
                          <th className="px-4 py-3">Batch</th>
                          <th className="px-4 py-3">Categories Included</th>
                          <th className="px-4 py-3">{selectedList === 'collected' ? 'Due / Paid Dates' : 'Due Date(s)'}</th>
                          {selectedList === 'collected' ? (
                            <th className="px-4 py-3">Mode</th>
                          ) : (
                            <th className="px-4 py-3 text-center">Invoices Count</th>
                          )}
                          <th className="px-4 py-3 text-right">
                            {selectedList === 'collected' ? 'Total Paid' : 'Total Due'}
                          </th>
                          <th className="px-4 py-3 text-center w-28">Action</th>
                        </>
                      ) : (
                        <>
                          {selectedList === 'overdue' && (
                            <th className="px-4 py-3 w-10">
                              <input 
                                type="checkbox" 
                                className="rounded border-slate-300 text-amber-600 focus:ring-blue-500"
                                checked={filteredOverdueInvoices.length > 0 && selectedForBulk.size === filteredOverdueInvoices.length}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedForBulk(new Set(filteredOverdueInvoices.map(i => i.id)));
                                  } else {
                                    setSelectedForBulk(new Set());
                                  }
                                }}
                              />
                            </th>
                          )}
                          <th className="px-4 py-3 w-28 whitespace-nowrap">Student ID</th>
                          <th className="px-4 py-3">Student Name</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Mode</th>
                          <th className="px-4 py-3">{selectedList === 'collected' ? 'Due / Paid Date' : 'Due Date'}</th>
                          <th className="px-4 py-3 text-right">Amount</th>
                          <th className="px-4 py-3 text-center w-40">Action</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      if (groupBy === 'student') {
                        if (groupedStudentData.length === 0) {
                          return (
                            <tr>
                              <td colSpan={8} className="py-8 text-center text-slate-500 font-medium font-sans">
                                {search ? 'No students found matching your search.' : `No student fees recorded in this category.`}
                              </td>
                            </tr>
                          );
                        }

                        return groupedStudentData.map(group => {
                          const student = students.find(s => s.id === group.studentId || s.uuid === group.studentId || s.student_id === group.studentId);
                          const guardianInfo = student?.parent1_name || student?.parent2_name || "N/A";
                          const allContacts = [
                            student?.parent1_contact,
                            student?.parent2_contact,
                            student?.contact,
                            student?.parent1_whatsapp
                          ].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
                          const guardianContact = allContacts.join(", ");
                          const invoiceBatches = batches.filter(b => group.batchIds?.includes(b.id));
                          const batchNameJoined = invoiceBatches.map(b => b.name).join(", ");

                          return (
                            <tr key={group.studentId} className="glass-roster-row">
                              <td className="px-4 py-3 text-xs font-mono font-medium text-slate-500 whitespace-nowrap">
                                {group.studentId}
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-800">
                                <div className="flex items-center gap-2">
                                  <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="font-semibold">{group.studentName}</span>
                                </div>
                                <div className="text-[10px] text-slate-500 mt-1 ml-5 flex flex-col gap-0.5">
                                  <span>Guardian: {guardianInfo} {guardianContact ? `(${guardianContact})` : ''}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-slate-600 font-semibold text-xs whitespace-nowrap">
                                {batchNameJoined || <span className="text-slate-400 italic font-normal text-xs">No Batch</span>}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                <div className="flex flex-wrap gap-1">
                                  {group.categories.map((c, i) => (
                                    <span key={i} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-medium">
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                <div className="flex flex-col gap-1 text-slate-700">
                                  {group.invoices.map((inv, idx) => {
                                    const d = new Date(inv.dueDate);
                                    const formattedDue = !isNaN(d.getTime()) 
                                      ? `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}` 
                                      : inv.dueDate;

                                    if (selectedList === 'collected') {
                                      const pd = inv.paidDate ? new Date(inv.paidDate) : null;
                                      const formattedPaid = (pd && !isNaN(pd.getTime()))
                                        ? `${pd.getDate().toString().padStart(2, '0')}/${(pd.getMonth() + 1).toString().padStart(2, '0')}/${pd.getFullYear()}` 
                                        : inv.paidDate || "N/A";
                                      return (
                                        <div key={idx} className="flex flex-col border-b border-dashed border-slate-100 last:border-0 pb-1 last:pb-0 text-[11px]">
                                          <div className="flex items-center gap-1 text-slate-500">
                                            <span className="text-[9px] uppercase font-bold tracking-wider text-slate-400">Due:</span>
                                            <span>{formattedDue}</span>
                                          </div>
                                          <div className="flex items-center gap-1 text-amber-600 font-bold">
                                            <span className="text-[9px] uppercase font-bold tracking-wider text-blue-500">Paid:</span>
                                            <span>{formattedPaid}</span>
                                          </div>
                                        </div>
                                      );
                                    } else {
                                      return (
                                        <div key={idx} className="flex items-center gap-1.5 text-slate-600 text-[11px] py-0.5">
                                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                          <span className="font-semibold text-slate-700">{formattedDue}</span>
                                        </div>
                                      );
                                    }
                                  })}
                                </div>
                              </td>
                              {selectedList === 'collected' ? (
                                <td className="px-4 py-3 text-xs font-medium text-slate-600">
                                  <div className="flex flex-wrap gap-1">
                                    {group.paymentMethods.map((pm, i) => (
                                      <span key={i} className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200 uppercase tracking-wider">
                                        {pm}
                                      </span>
                                    ))}
                                    {group.paymentMethods.length === 0 && <span className="text-slate-400 italic">-</span>}
                                  </div>
                                </td>
                              ) : (
                                <td className="px-4 py-3 text-center text-xs font-semibold text-slate-700">
                                  {group.invoices.length} {group.invoices.length === 1 ? 'bill' : 'bills'}
                                </td>
                              )}
                              <td className="px-4 py-3 text-right font-bold text-slate-800">
                                ₹{(selectedList === 'collected' ? group.totalPaid : group.totalDue).toLocaleString()}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center justify-center gap-2">
                                  {selectedList !== 'collected' && (
                                    <button 
                                      className="text-blue-600 hover:text-amber-600 p-1.5 rounded-full transition-colors flex-shrink-0 glass-btn-crystal cursor-pointer" 
                                      title="Send Reminder" 
                                      onClick={() => {
                                        setSelectedInvoiceForReminder(group.invoices[0]);
                                        setReminderDialogOpen(true);
                                      }}
                                    >
                                      <Send className="w-4 h-4" />
                                    </button>
                                  )}
                                  <Link 
                                    to={`/students/${group.studentId}`}
                                    className="text-indigo-600 hover:text-indigo-700 p-1.5 rounded-full transition-colors glass-btn-crystal" 
                                    title="View Student Profile"
                                  >
                                    <User className="w-4 h-4" />
                                  </Link>
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      }

                      const listData = selectedList === 'collected' ? filteredCollectedInvoices : selectedList === 'upcoming' ? filteredUpcomingInvoices : filteredOverdueInvoices;
                      if (listData.length === 0) {
                        return (
                          <tr>
                            <td colSpan={selectedList === 'overdue' ? 8 : 7} className="py-8 text-center text-slate-500">
                              {search ? 'No fees found matching your search.' : `No ${selectedList} fees found.`}
                            </td>
                          </tr>
                        );
                      }
                      
                      return listData.map(invoice => (
                        <tr key={invoice.id} className="glass-roster-row">
                          {selectedList === 'overdue' && (
                            <td className="px-4 py-3">
                              <input 
                                type="checkbox" 
                                className="rounded border-slate-300 text-amber-600 focus:ring-blue-500"
                                checked={selectedForBulk.has(invoice.id)}
                                onChange={(e) => {
                                  const newSet = new Set(selectedForBulk);
                                  if (e.target.checked) newSet.add(invoice.id);
                                  else newSet.delete(invoice.id);
                                  setSelectedForBulk(newSet);
                                }}
                              />
                            </td>
                          )}
                          <td className="px-4 py-3 text-xs font-mono font-medium text-slate-500 whitespace-nowrap">
                            {invoice.studentId}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">
                            <div className="flex items-center gap-2">
                              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-semibold">{invoice.studentName}</span>
                            </div>
                            {(() => {
                              const st = students.find(s => s.id === invoice.studentId || s.uuid === invoice.studentId || s.student_id === invoice.studentId);
                              if (!st) return null;
                              const gName = st.parent1_name || st.parent2_name;
                              if (!gName) return null;
                              const allContacts = [
                                st.parent1_contact,
                                st.parent2_contact,
                                st.contact,
                                st.parent1_whatsapp
                              ].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
                              const gContact = allContacts.join(", ");
                              return (
                                <div className="text-[10px] text-slate-500 mt-1 ml-5 flex flex-col gap-0.5">
                                  <span>Guardian: {gName} {gContact ? `(${gContact})` : ''}</span>
                                </div>
                              );
                            })()}
                            {(() => {
                              if (!invoice.batchIds) return null;
                              const invoiceBatches = batches.filter(b => invoice.batchIds?.includes(b.id));
                              const batchNameJoined = invoiceBatches.map(b => b.name).join(", ");
                              if (!batchNameJoined) return null;
                              return (
                                <div className="text-[10px] text-amber-600 dark:text-blue-400 font-bold uppercase tracking-wider mt-1 ml-5">
                                  Batch: {batchNameJoined}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3 text-slate-600 font-medium">
                            {invoice.category}
                          </td>
                          <td className="px-4 py-3">
                            {(() => {
                              if (!invoice.paymentMethod) {
                                return <span className="text-slate-400 text-xs italic">-</span>;
                              }
                              let payMethod = invoice.paymentMethod;
                              let refId = "";
                              if (payMethod.includes("Ref:")) {
                                const match = payMethod.match(/\(Ref:\s*([^\)]+)\)/);
                                if (match && match[1]) {
                                  refId = match[1].trim();
                                  payMethod = payMethod.split("(")[0].trim();
                                }
                              }
                              return (
                                <div className="flex flex-col gap-0.5">
                                  <span className="inline-flex items-center w-fit px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 uppercase tracking-wider whitespace-nowrap">
                                    {payMethod}
                                  </span>
                                  {refId && (
                                    <span className="text-[10px] font-mono text-slate-400 block whitespace-nowrap" title={refId}>
                                      Receipt No.: {refId.length > 15 ? `${refId.substring(0, 15)}...` : refId}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            <div className="flex flex-col gap-1 text-xs">
                              <div className="flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider min-w-[28px]">Due:</span>
                                <span className="font-semibold text-slate-700">
                                  {(() => {
                                    const d = new Date(invoice.dueDate);
                                    return !isNaN(d.getTime()) 
                                      ? `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}` 
                                      : invoice.dueDate;
                                  })()}
                                </span>
                              </div>
                              {(invoice.computedStatus === 'Paid' || invoice.computedStatus === 'Partial') && invoice.paidDate && (
                                <div className="flex items-center gap-1.5 text-amber-600 font-bold">
                                  <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                  <span className="text-[10px] text-blue-500 font-bold uppercase tracking-wider min-w-[28px]">Paid:</span>
                                  <span>
                                    {(() => {
                                      const d = new Date(invoice.paidDate);
                                      return !isNaN(d.getTime()) 
                                        ? `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}` 
                                        : invoice.paidDate;
                                    })()}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-800">
                            {selectedList === 'collected' ? (
                              <>
                                {invoice.computedStatus === 'Partial' && invoice.amountPaid && invoice.amountPaid > 0 && (
                                  <span className="text-xs text-slate-500 font-normal mr-2">
                                    Collected (of ₹{invoice.amount.toLocaleString()}):
                                  </span>
                                )}
                                ₹{(invoice.amountPaid ?? (invoice.computedStatus === 'Paid' ? invoice.amount : 0)).toLocaleString()}
                              </>
                            ) : (
                              <>
                                {invoice.computedStatus === 'Partial' && invoice.amountPaid && invoice.amountPaid > 0 && (
                                  <span className="text-xs text-slate-500 font-normal mr-2">
                                    Due (from ₹{invoice.amount.toLocaleString()}):
                                  </span>
                                )}
                                ₹{(invoice.computedStatus === 'Paid' ? (invoice.amountPaid ?? invoice.amount) : (invoice.computedDueAmount ?? invoice.amount)).toLocaleString()}
                              </>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <select 
                                className={`text-xs font-medium border rounded-full px-2.5 py-1.5 cursor-pointer outline-none ${
                                  (invoice.computedStatus || invoice.status) === 'Paid' 
                                    ? 'bg-blue-50 text-blue-700 border-blue-200' 
                                    : (invoice.computedStatus || invoice.status) === 'Partial'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : (invoice.computedStatus || invoice.status) === 'Overdue' || ((invoice.computedStatus || invoice.status) !== 'Paid' && (invoice.computedStatus || invoice.status) !== 'Upcoming' && new Date(invoice.dueDate) < new Date())
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-amber-50/70 text-amber-800 border-amber-200/80'
                                }`}
                                value={
                                  selectedList === 'collected'
                                    ? 'Paid'
                                    : invoice.computedStatus === 'Upcoming'
                                    ? 'Upcoming'
                                    : invoice.computedStatus === 'Partial'
                                    ? 'Partial'
                                    : invoice.computedStatus === 'Overdue' || (invoice.computedStatus !== 'Paid' && new Date(invoice.dueDate) < new Date())
                                    ? 'Overdue'
                                    : (invoice.computedStatus || invoice.status || 'Upcoming')
                                }
                                onChange={(e) => handleStatusChange(selectedList === 'collected' ? (invoice.invoiceId || invoice.id) : invoice.id, e.target.value)}
                              >
                                <option value="Paid">Paid</option>
                                {invoice.computedStatus === 'Partial' && <option value="Partial" disabled>Partial</option>}
                                <option value="Overdue">Overdue</option>
                                <option value="Upcoming">Upcoming</option>
                              </select>
                              {selectedList !== 'collected' && (invoice.computedStatus || invoice.status) !== 'Paid' && (
                                <button className="text-blue-500 hover:bg-blue-50 p-1.5 rounded-full transition-colors flex-shrink-0" title="Send Reminder" onClick={() => {
                                  setSelectedInvoiceForReminder(invoice);
                                  setReminderDialogOpen(true);
                                }}>
                                  <Send className="w-4 h-4" />
                                </button>
                              )}
                              <button 
                                className="text-slate-600 hover:text-slate-900 p-1.5 rounded-full transition-colors flex-shrink-0 glass-btn-crystal cursor-pointer" 
                                title="View Document"
                                onClick={() => {
                                  setSelectedInvoiceToView(invoice);
                                  setViewInvoiceDialogOpen(true);
                                }}
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              <Link 
                                to={`/students/${invoice.studentId}`}
                                className="text-indigo-600 hover:text-indigo-700 p-1.5 rounded-full transition-colors glass-btn-crystal flex-shrink-0" 
                                title="View Student Profile"
                              >
                                <User className="w-4 h-4" />
                              </Link>
                              {userRole === "Admin" && (
                                <button
                                  className="text-rose-600 hover:text-rose-700 p-1.5 rounded-full transition-colors flex-shrink-0 glass-btn-crystal cursor-pointer"
                                  title="Delete Fee Invoice"
                                  onClick={() => {
                                    setInvoiceToDelete(invoice);
                                    setDeleteConfirmDialogOpen(true);
                                  }}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chart Card */}
      <motion.div variants={itemVariants}>
        <Card className="glass-card-interactive">
          <CardContent className="p-6">
            <h3 className="text-lg font-bold mb-6 tracking-tight text-slate-800">Collection vs. Overdue Breakdown ({new Date().getFullYear()})</h3>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: '#64748b', fontSize: 12, fontWeight: 500}} 
                    dy={10}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: '#64748b', fontSize: 12, fontWeight: 500}} 
                    tickFormatter={(value) => `₹${value >= 1000 ? (value / 1000) + 'k' : value}`} 
                    dx={-10}
                  />
                  <Tooltip 
                    cursor={{fill: '#f8fafc'}}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #f1f5f9', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)', padding: '12px' }}
                    formatter={(value: number) => [`₹${value.toLocaleString()}`, undefined]}
                  />
                  <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '13px', fontWeight: 600 }} />
                  <Bar dataKey="collected" name="Collected" fill="#234B8C" radius={[4, 4, 0, 0]} barSize={24} />
                  <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Payment Confirmation Dialog for Fees */}
      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <CheckCircle2 className="h-6 w-6 text-amber-600" />
              Confirm Payment Collection
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              Please enter the date this payment was actually received. This will generate a transaction in the student's ledger.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="flex justify-between border-b pb-2 text-sm">
              <span className="text-muted-foreground font-medium">Invoice Amount</span>
              <span className="font-bold text-lg text-amber-600">
                ₹{(selectedInvoiceForPayment?.dueAmount ?? selectedInvoiceForPayment?.amount)?.toLocaleString() || 0}
              </span>
            </div>
            <div className="flex justify-between border-b pb-2 text-sm">
              <span className="text-muted-foreground font-medium">Student</span>
              <span className="font-medium text-slate-700">
                {selectedInvoiceForPayment?.studentName} 
              </span>
            </div>
            
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 block">Payment Mode</label>
                <select
                  className="w-full h-10 px-3 py-2 rounded-md border border-input bg-background text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={paymentModeInput}
                  onChange={(e) => setPaymentModeInput(e.target.value)}
                >
                  <option value="Online">Online</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 block">Collection Date</label>
                <Input 
                  type="date"
                  value={paymentDate}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full font-mono mt-1"
                  required
                />
              </div>
            </div>

            {paymentModeInput !== "Cash" && (
              <div className="space-y-1.5 mt-3 pt-2">
                <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                  Receipt No. <span className="text-destructive">*</span>
                </label>
                <Input
                  value={paymentRefInput}
                  onChange={(e) => setPaymentRefInput(e.target.value)}
                  className="h-10 bg-card text-xs font-mono placeholder:text-muted-foreground/30 focus-visible:ring-primary/20"
                  placeholder="e.g. ONL-909281 / TXN-81203"
                  required
                />
              </div>
            )}
          </div>

          <DialogFooter className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setPaymentDialogOpen(false);
                setSelectedInvoiceForPayment(null);
              }}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              className="flex-1 bg-amber-600 text-white hover:bg-blue-700"
              onClick={processSecurePaymentForFee}
              disabled={
                !paymentDate || 
                isProcessingPayment || 
                (paymentModeInput !== "Cash" && !paymentRefInput.trim())
              }
            >
              {isProcessingPayment ? "Processing..." : "Confirm Collection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reminder Dialog */}
      <Dialog open={reminderDialogOpen} onOpenChange={setReminderDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <MessageCircle className="h-6 w-6 text-amber-600" />
              Send Reminder via WhatsApp
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              Select the contact number to send a fee reminder to {selectedInvoiceForReminder?.studentName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {(!selectedInvoiceForReminder?.studentContact && !selectedInvoiceForReminder?.studentWhatsapp) ? (
               <div className="text-red-500 text-sm">No contact numbers found for this student.</div>
            ) : (
               <div className="space-y-2">
                 {selectedInvoiceForReminder?.studentWhatsapp && (
                   <Button variant="outline" className="w-full justify-start text-left" onClick={() => {
                        const message = `Hello, this is a reminder from *Triyuga Classes* regarding the pending fee for student *${selectedInvoiceForReminder?.studentName || 'your child'}*'s *${selectedInvoiceForReminder?.category}* of *₹${selectedInvoiceForReminder?.dueAmount ?? selectedInvoiceForReminder?.amount}*. Please clear it at the earliest. Thank you!`;
                        window.open(`https://wa.me/${selectedInvoiceForReminder?.studentWhatsapp}?text=${encodeURIComponent(message)}`, '_blank');
                   }}>
                     <span className="font-bold mr-2">WhatsApp:</span> {selectedInvoiceForReminder.studentWhatsapp}
                   </Button>
                 )}
                 {selectedInvoiceForReminder?.studentContact && selectedInvoiceForReminder?.studentContact !== selectedInvoiceForReminder?.studentWhatsapp && (
                   <Button variant="outline" className="w-full justify-start text-left" onClick={() => {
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
              <MessageCircle className="h-6 w-6 text-amber-600" />
              Bulk Send WhatsApp Reminders
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              You have selected {selectedForBulk.size} overdue invoices.
              Click on each student below to sequentially open WhatsApp with a standardized reminder message.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4 max-h-[300px] overflow-y-auto pr-2">
            {Array.from(selectedForBulk).map(id => {
              const invoice = filteredOverdueInvoices.find(i => i.id === id);
              if (!invoice) return null;
                
              const phoneStr = invoice.studentWhatsapp || invoice.studentContact;
              const hasPhone = !!phoneStr;

              return (
                <div key={invoice.id} className="flex items-center justify-between p-3 border rounded-md">
                  <div className="flex flex-col">
                    <span className="font-semibold text-sm">{invoice.studentName}</span>
                    {(() => {
                      if (!invoice.batchIds) return null;
                      const invoiceBatches = batches.filter(b => invoice.batchIds?.includes(b.id));
                      const batchNameJoined = invoiceBatches.map(b => b.name).join(", ");
                      if (!batchNameJoined) return null;
                      return (
                        <span className="text-[10px] text-amber-600 dark:text-blue-450 font-extrabold uppercase mt-0.5">
                          Batch: {batchNameJoined}
                        </span>
                      );
                    })()}
                    <span className="text-xs text-slate-500">{invoice.category} - ₹{invoice.dueAmount ?? invoice.amount}</span>
                  </div>
                  {hasPhone ? (
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="border-blue-200 text-blue-700 hover:bg-blue-50 h-8"
                      onClick={() => {
                        const message = `Hello, this is a reminder from *Triyuga Classes* regarding the pending fee for student *${invoice.studentName || 'your child'}* - *${invoice.category}* of *₹${invoice.dueAmount ?? invoice.amount}*. Please clear it at the earliest. Thank you!`;
                        window.open(`https://wa.me/${phoneStr}?text=${encodeURIComponent(message)}`, '_blank');
                      }}
                    >
                      <Send className="w-3.5 h-3.5 mr-1" />
                      Send
                    </Button>
                  ) : (
                    <span className="text-xs text-red-500 font-medium">No Contact</span>
                  )}
                </div>
              );
            })}
          </div>
          <DialogFooter className="flex items-center justify-between sm:justify-between w-full">
             <Button 
               className="bg-green-600 hover:bg-green-700 text-white flex-1 mr-2" 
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
              {bulkSendResult?.failed === 0 ? <CheckCircle2 className="w-6 h-6 text-green-500" /> : <Activity className="w-6 h-6 text-amber-500" />}
              Send Results
            </DialogTitle>
            <DialogDescription>
              Successfully sent: {bulkSendResult?.success} | Failed: {bulkSendResult?.failed}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-2">
            {bulkSendResult?.details.map((detail, idx) => (
              <div key={idx} className="flex flex-col p-3 border rounded-md bg-slate-50 text-sm">
                <div className="flex items-center justify-between font-semibold">
                  <span>{detail.name}</span>
                  {detail.status === 'success' ? (
                    <span className="text-green-600 flex items-center text-xs"><CheckCircle2 className="w-3 h-3 mr-1"/> Sent</span>
                  ) : (
                    <span className="text-red-600 flex items-center text-xs"><X className="w-3 h-3 mr-1"/> Failed</span>
                  )}
                </div>
                {detail.error && (
                  <div className="text-red-500 text-xs mt-1 bg-red-50 p-1.5 rounded border border-red-100">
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

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteConfirmDialogOpen} onOpenChange={setDeleteConfirmDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-red-650">
              <Trash2 className="w-5 h-5 text-red-600" /> Confirm Delete Fee/Invoice
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              Are you sure you want to permanently delete the invoice/fee <span className="font-bold">"{invoiceToDelete?.title || invoiceToDelete?.category}"</span> of <span className="font-bold">₹{invoiceToDelete?.amount?.toLocaleString()}</span> for <span className="font-bold">{invoiceToDelete?.studentName}</span>?
              This action cannot be undone, and will permanently remove this record from the system.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteConfirmDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1 bg-red-600 hover:bg-red-700 text-white"
              onClick={handleDeleteInvoice}
              disabled={isDeletingInvoice}
            >
              {isDeletingInvoice ? "Deleting..." : "Permanently Delete"}
            </Button>
          </DialogFooter>
    </DialogContent>
      </Dialog>
      <Dialog open={viewInvoiceDialogOpen} onOpenChange={setViewInvoiceDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <FileText className="w-5 h-5 text-indigo-600" />
              Invoice {selectedInvoiceToView?.id}
            </DialogTitle>
            <DialogDescription className="text-sm pt-2">
              Detailed view of the specific document
            </DialogDescription>
          </DialogHeader>
          
          <div className="p-6 bg-slate-50 rounded-xl border border-slate-200 relative overflow-hidden" id="print-invoice-section">
            {/* Watermark in background of the invoice card */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-[0.04] scale-[2] rotate-[15deg] z-0">
              <div className="relative w-28 h-28 flex items-center justify-center rounded-full border-4 border-double border-[#443cce] bg-[#443cce]/5 text-center font-sans">
                <div className="absolute inset-1.5 rounded-full border border-dashed border-[#443cce]/60 flex flex-col items-center justify-center text-center p-1">
                  <span className="text-[7.5px] font-black uppercase text-[#443cce] leading-none">★ TRIYUGA ★</span>
                  <span className="text-[8.5px] font-black uppercase text-[#443cce] my-0.5 tracking-tighter">CLASSES</span>
                  <div className="w-12 border-t border-[#443cce]/40 my-0.5"></div>
                  <span className="text-[7.5px] font-bold uppercase text-[#443cce]/90">OFFICIAL RECEIPT</span>
                  <span className="text-[6.5px] font-black uppercase text-[#443cce]/80 tracking-widest leading-none font-mono mt-0.5">VERIFIED</span>
                  <div className="w-12 border-b border-[#443cce]/40 my-0.5"></div>
                  <span className="text-[7px] font-bold uppercase text-[#443cce]">STAMP SEAL</span>
                </div>
              </div>
            </div>
            <div className="text-center mb-6 relative z-10">
              <h2 className="text-2xl font-black text-slate-800 tracking-tight">TRIYUGA CLASSES</h2>
              <p className="text-sm text-slate-500 font-medium">Official Fee Receipt / Invoice</p>
            </div>
            
            <div className="flex justify-between items-start mb-8 text-sm">
              <div className="space-y-1">
                <p className="text-slate-500 font-semibold mb-2">Billed To:</p>
                <p className="font-bold text-slate-800 text-base">{selectedInvoiceToView?.studentName || "N/A"}</p>
                {(() => {
                  const mStu = students.find(s => s.id === selectedInvoiceToView?.studentId);
                  if (!mStu?.parent1_name) return null;
                  return (
                    <p className="text-xs text-slate-600 font-medium">
                      Guardian: <span className="text-slate-700 font-semibold">{mStu.parent1_name}</span>
                    </p>
                  );
                })()}
                {(() => {
                  if (!selectedInvoiceToView?.batchIds) return null;
                  const invoiceBatches = batches.filter(b => selectedInvoiceToView.batchIds?.includes(b.id));
                  const batchNameJoined = invoiceBatches.map(b => b.name).join(", ");
                  if (!batchNameJoined) return null;
                  return (
                    <p className="text-[10px] font-extrabold text-amber-600 dark:text-blue-400 uppercase tracking-widest bg-blue-500/10 px-1.5 py-0.5 rounded w-fit my-1">
                      Batch: {batchNameJoined}
                    </p>
                  );
                })()}
                <p className="text-slate-600">ID: {selectedInvoiceToView?.studentId}</p>
                <p className="text-slate-600">Contact: {selectedInvoiceToView?.studentContact || "N/A"}</p>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-slate-500 font-semibold mb-2">Invoice Details:</p>
                <p className="font-bold text-slate-800"><span className="text-slate-500 font-normal">No:</span> {selectedInvoiceToView?.id}</p>
                <p className="text-slate-600"><span className="text-slate-500">Date Due:</span> {selectedInvoiceToView ? formatDate(selectedInvoiceToView.dueDate) : ""}</p>
                {(selectedInvoiceToView?.status === 'Paid' || selectedInvoiceToView?.status === 'Partial') && selectedInvoiceToView?.paidDate && (
                  <p className="text-slate-600"><span className="text-slate-500 font-medium">Date Paid:</span> <span className="text-blue-700 font-bold">{formatDate(selectedInvoiceToView.paidDate)}</span></p>
                )}
                <p className="text-slate-600"><span className="text-slate-500">Status:</span> 
                  <span className={`ml-2 px-2 py-0.5 rounded text-xs font-bold ${
                    selectedInvoiceToView?.status === "Paid" ? "bg-blue-100 text-blue-700" :
                    selectedInvoiceToView?.status === "Overdue" ? "bg-red-100 text-red-700" :
                    "bg-amber-100 text-amber-700"
                  }`}>
                    {selectedInvoiceToView?.status?.toUpperCase()}
                  </span>
                </p>
              </div>
            </div>
            
            <table className="w-full mb-8">
              <thead>
                <tr className="border-b-2 border-slate-200">
                  <th className="py-2 text-left text-sm font-semibold text-slate-600">Item Description</th>
                  <th className="py-2 text-right text-sm font-semibold text-slate-600">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100">
                  <td className="py-3 text-sm text-slate-800 font-medium">{selectedInvoiceToView?.title || "Fee Collection"}</td>
                  <td className="py-3 text-right text-sm text-slate-800 font-bold">₹{selectedInvoiceToView?.amount?.toLocaleString()}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td className="py-3 text-right text-sm font-bold text-slate-800">Total Valid Amount:</td>
                  <td className="py-3 text-right text-lg font-black text-slate-900 tracking-tight">₹{selectedInvoiceToView?.amount?.toLocaleString()}</td>
                </tr>
                {(selectedInvoiceToView?.amountPaid ?? 0) > 0 && (
                  <tr>
                    <td className="py-2 text-right text-sm font-semibold text-slate-600">Amount Paid:</td>
                    <td className="py-2 text-right text-sm font-bold text-slate-700">₹{selectedInvoiceToView?.amountPaid?.toLocaleString()}</td>
                  </tr>
                )}
                {(selectedInvoiceToView?.status === 'Partial' || selectedInvoiceToView?.status === 'Unpaid' || selectedInvoiceToView?.status === 'Overdue') && (
                  <tr>
                    <td className="py-2 text-right text-sm font-semibold text-rose-600">Balance Due:</td>
                    <td className="py-2 text-right text-sm font-bold text-rose-600">₹{(selectedInvoiceToView?.dueAmount ?? selectedInvoiceToView?.amount)?.toLocaleString()}</td>
                  </tr>
                )}
                {selectedInvoiceToView?.status === 'Paid' && (
                  <>
                    <tr>
                      <td className="py-2 text-right text-sm font-semibold text-amber-600">Payment Processed Via:</td>
                      <td className="py-2 text-right text-sm font-bold text-blue-700">{selectedInvoiceToView?.paymentMethod || "Direct Payment"}</td>
                    </tr>
                    {selectedInvoiceToView?.paidDate && (
                      <tr>
                        <td className="py-2 text-right text-sm font-semibold text-amber-600">Date Paid:</td>
                        <td className="py-2 text-right text-sm font-bold text-blue-700">{formatDate(selectedInvoiceToView.paidDate)}</td>
                      </tr>
                    )}
                  </>
                )}
              </tfoot>
            </table>
            
            <div className="flex justify-between items-end pt-6 border-t border-slate-200 mt-6 relative z-10">
              <div className="space-y-1 max-w-sm text-left">
                <p className="text-xs text-slate-500 font-medium italic">This is a system generated document. For queries, contact administration.</p>
                <p className="text-[10px] text-slate-400 font-sans">Powered by Triyuga Classes • Verified Digital Seal</p>
              </div>
              <div className="relative signatory-container">
                {/* Official Digital Stamp */}
                <div className="absolute right-4 -top-16 pointer-events-none opacity-95 stamp-container">
                  <div className="relative w-24 h-24 flex items-center justify-center rounded-full border-2 border-double border-[#443cce] bg-white shadow-sm text-center font-sans inner-stamp-wrap">
                    <div className="absolute inset-1 rounded-full border border-dashed border-[#443cce]/60 flex flex-col items-center justify-center text-center p-0.5 stamp-inner-ring">
                      <span className="text-[6.5px] font-black uppercase text-[#443cce] leading-none">★ TRIYUGA ★</span>
                      <span className="text-[7.5px] font-black uppercase text-[#443cce] my-0.5 tracking-tighter scale-90 whitespace-nowrap">CLASSES</span>
                      <div className="w-10 border-t border-[#443cce]/40 my-0.5 inline-line"></div>
                      <span className="text-[6.5px] font-bold uppercase text-[#443cce]">PAID & INS</span>
                      <span className="text-[5.5px] font-black uppercase text-[#443cce]/80 tracking-widest leading-none mt-0.5 font-mono">APPROVED_SEAL</span>
                      <div className="w-10 border-b border-[#443cce]/40 my-0.5 inline-line"></div>
                      <span className="text-[6px] font-bold uppercase text-[#443cce]">OFFICIAL</span>
                    </div>
                  </div>
                </div>
                <div className="w-28 h-10 border-b border-dashed border-slate-300 mb-1 sign-line"></div>
                <p className="text-[9px] uppercase font-bold text-slate-500 text-center font-sans animate-pulse">Authorized Signatory</p>
              </div>
            </div>
          </div>
          
          <DialogFooter className="flex flex-wrap justify-between items-center gap-2 mt-2">
            <Button variant="outline" onClick={() => setViewInvoiceDialogOpen(false)}>Close</Button>
            <div className="flex items-center gap-2">
              {selectedInvoiceToView && (selectedInvoiceToView.status === "Paid" || (selectedInvoiceToView.amountPaid ?? 0) > 0) && (
                <Button
                  variant="outline"
                  className="border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                  onClick={() => {
                    const inv = selectedInvoiceToView;
                    const amt = Number(inv.amountPaid ?? inv.amount) || 0;
                    const matchedBatch = batches.find(b => inv.batchIds?.includes(b.id));
                    const rawPm = inv.paymentMethod || "Direct Payment";
                    let refId = inv.referenceId || inv.id || `TXN-${Date.now()}`;
                    let cleanMode = rawPm;
                    if (rawPm.includes("(Ref:")) {
                      const m = rawPm.match(/\(Ref:\s*([^)]+)\)/);
                      if (m && m[1]) refId = m[1].trim();
                      cleanMode = rawPm.split("(Ref:")[0].trim();
                    }
                    setViewInvoiceDialogOpen(false);
                    setThermalInvoiceData({
                      transactionId: refId,
                      invoiceId: inv.id,
                      date: inv.paidDate || inv.dueDate || new Date().toISOString(),
                      status: "INVOICE PAID",
                      currencySymbol: "₹",
                      locale: "en-IN",
                      instituteName: "TRIYUGA CLASSES",
                      studentName: inv.studentName,
                      studentId: inv.studentId,
                      batchName: matchedBatch?.name,
                      paymentMethod: cleanMode,
                      items: [
                        {
                          id: inv.id,
                          name: inv.title || inv.category || "Tuition Fee Payment",
                          quantity: 1,
                          unitPrice: amt,
                        },
                      ],
                      taxRate: 0,
                    });
                    setShowThermalInvoice(true);
                  }}
                >
                  Thermal Receipt
                </Button>
              )}
              <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => {
              const printContent = document.getElementById('print-invoice-section');
              const printWindow = window.open('', '', 'height=600,width=800');
              if (printWindow && printContent) {
                 printWindow.document.write('<html><head><title>Invoice Print</title>');
                 printWindow.document.write(`
                  <style>
                    body { font-family: sans-serif; padding: 25px; color: #1e293b; background-color: #ffffff; }
                    table { width: 100%; border-collapse: collapse; margin-top: 15px; margin-bottom: 25px; }
                    th, td { padding: 12px 10px; text-align: left; border-bottom: 1px solid #e2e8f0; }
                    th { border-bottom: 2px solid #0f172a; font-weight: 700; color: #334155; }
                    .text-right { text-align: right; }
                    .text-center { text-align: center; }
                    .flex { display: flex; }
                    .justify-between { justify-content: space-between; }
                    .items-end { align-items: flex-end; }
                    .pt-6 { padding-top: 1.5rem; }
                    .border-t { border-top: 1px solid #e2e8f0; }
                    .mt-6 { margin-top: 1.5rem; }
                    .relative { position: relative; }
                    
                    /* Digital Stamp Printing Classes */
                    .signatory-container { position: relative; display: inline-block; min-width: 112px; text-align: center; }
                    .stamp-container { position: absolute; right: 16px; top: -68px; pointer-events: none; opacity: 0.95; transform: rotate(-15deg) scale(0.9); width: 96px; height: 96px; z-index: 10; }
                    .inner-stamp-wrap { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 2px double #443cce; background-color: #ffffff; text-align: center; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
                    .stamp-inner-ring { position: absolute; top: 4px; right: 4px; bottom: 4px; left: 4px; border-radius: 50%; border: 1px dashed rgba(68, 60, 206, 0.6); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 2px; }
                    .inline-line { width: 40px; border-top: 1px solid rgba(68, 60, 206, 0.4); margin: 2px 0; }
                    .sign-line { width: 112px; height: 40px; border-bottom: 1px dashed #cbd5e1; margin-bottom: 4px; }
                    
                    /* Watermark */
                    .pointer-events-none { pointer-events: none; }
                    .opacity-\\[0\\.04\\] { opacity: 0.04; }
                    .scale-\\[2\\] { transform: scale(2) rotate(15deg) translate(-25%, -25%); }
                    .absolute { position: absolute; }
                    .top-1\\/2 { top: 50%; }
                    .left-1\\/2 { left: 50%; }
                    
                    .text-xs { font-size: 12px; }
                    .text-slate-500 { color: #64748b; }
                    .italic { font-style: italic; }
                    .text-\\[10px\\] { font-size: 10px; }
                    .text-slate-400 { color: #94a3b8; }
                    .text-\\[9px\\] { font-size: 9px; }
                    .text-orange-600 { color: #443cce; }
                    .text-orange-500 { color: #443cce; }
                    .text-orange-650 { color: #443cce; }
                    .font-mono { font-family: monospace; }
                    .font-bold { font-weight: 700; }
                    .font-black { font-weight: 900; }
                    .uppercase { text-transform: uppercase; }
                    .leading-none { line-height: 1; }
                    .my-0\\.5 { margin-top: 2px; margin-bottom: 2px; }
                    .tracking-tighter { letter-spacing: -0.05em; }
                    .whitespace-nowrap { white-space: nowrap; }
                  </style>
                 `);
                 printWindow.document.write('</head><body>');
                 printWindow.document.write(printContent.innerHTML);
                 printWindow.document.write('</body></html>');
                 printWindow.document.close();
                 setTimeout(() => {
                    printWindow.print();
                 }, 500);
              }
            }}>
              <FileText className="w-4 h-4 mr-2" />
              Print Receipt
            </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scheduler Settings Dialog */}
      <Dialog open={scheduleDialogOpen} onOpenChange={setScheduleDialogOpen}>
        <DialogContent className="max-w-md bg-white rounded-3xl border border-slate-100 p-6 shadow-2xl">
          <DialogHeader className="space-y-1">
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-950">
              <Calendar className="h-5 w-5 text-indigo-600" />
              Overdue Reminder Schedule
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Configure Automated Reminders via WhatsApp
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-4">
            {/* Active Schedule Status with Cancel Option */}
            {dbScheduleEnabled && (
              <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-between text-xs animate-in fade-in duration-200">
                <div className="flex flex-col gap-0.5">
                  <span className="font-bold text-indigo-900 flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    Schedule is Active
                  </span>
                  <span className="text-slate-600 text-[10px] font-semibold">
                    Runs on {scheduleDate} at {scheduleTime} (IST)
                  </span>
                  {scheduleSelectedStudentIds.length > 0 && (
                    <span className="text-[10px] text-indigo-700 font-bold">
                      Targeting {scheduleSelectedStudentIds.length} selected student(s)
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleCancelSchedule}
                  disabled={isCancellingSchedule}
                  className="h-8 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-100 bg-white"
                >
                  {isCancellingSchedule ? "Cancelling..." : "Cancel Schedule"}
                </Button>
              </div>
            )}

            {/* Enabled Toggle Switch */}
            <div className="flex items-center justify-between p-4 bg-slate-50/50 border border-slate-100 rounded-2xl">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-black uppercase text-slate-800 tracking-wider">Automated Alerts</span>
                <span className="text-[11px] text-slate-500 font-medium">Automatically dispatch overdue reminders</span>
              </div>
              <button
                onClick={() => setScheduleEnabled(!scheduleEnabled)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${scheduleEnabled ? 'bg-indigo-600' : 'bg-slate-300'}`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${scheduleEnabled ? 'translate-x-5' : 'translate-x-0'}`}
                />
              </button>
            </div>

            {scheduleEnabled && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div className="grid grid-cols-2 gap-3">
                  {/* Scheduled Date */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Scheduled Date</label>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-black focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    />
                  </div>

                  {/* Scheduled Time */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Time (IST)</label>
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-black font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Selected Students List */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                      Target Students ({scheduleSelectedStudentIds.length} selected)
                    </label>
                    {overdueStudents.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (scheduleSelectedStudentIds.length === overdueStudents.length) {
                            setScheduleSelectedStudentIds([]);
                          } else {
                            setScheduleSelectedStudentIds(overdueStudents.map(s => s.studentId));
                          }
                        }}
                        className="text-[10px] font-black uppercase tracking-wider text-indigo-600 hover:text-indigo-700"
                      >
                        {scheduleSelectedStudentIds.length === overdueStudents.length ? "Deselect All" : "Select All"}
                      </button>
                    )}
                  </div>

                  <div className="max-h-[140px] overflow-y-auto border border-slate-100 rounded-2xl divide-y divide-slate-100/60 p-2 bg-slate-50/50">
                    {overdueStudents.length === 0 ? (
                      <div className="text-center text-slate-500 text-xs py-6 font-semibold">
                        No students with overdue invoices.
                      </div>
                    ) : (
                      overdueStudents.map((student) => {
                        const isChecked = scheduleSelectedStudentIds.includes(student.studentId);
                        return (
                          <label key={student.studentId} className="flex items-center gap-3 p-2 hover:bg-white rounded-xl cursor-pointer text-xs transition-colors">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setScheduleSelectedStudentIds(prev => prev.filter(id => id !== student.studentId));
                                } else {
                                  setScheduleSelectedStudentIds(prev => [...prev, student.studentId]);
                                }
                              }}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-slate-800 truncate">{student.studentName}</div>
                              <div className="text-[9px] text-slate-500 font-semibold uppercase tracking-tight">
                                {student.categories.join(", ")} • Total Due: ₹{student.totalOverdue.toLocaleString()}
                              </div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Test Trigger / Run Now Tool */}
            <div className="pt-4 border-t border-slate-100 flex flex-col gap-2.5">
              <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">Manual Automation Run</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={triggerOverdueCheckNow}
                  disabled={isTriggeringNow}
                  className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs shadow-sm"
                >
                  {isTriggeringNow ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-slate-300" />
                  )}
                  {isTriggeringNow ? 'Processing Alerts...' : 'Trigger Overdue Check Now'}
                </Button>
              </div>

              {triggerResult && (
                <div className={`p-3 rounded-xl text-xs font-semibold mt-1 border ${triggerResult.success ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
                  <div className="flex items-center gap-1.5 font-bold uppercase text-[9px] mb-0.5 tracking-wider">
                    {triggerResult.success ? 'Success' : 'Error'}
                  </div>
                  {triggerResult.message}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setScheduleDialogOpen(false)}
              className="rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold h-10"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={saveScheduleSettings}
              disabled={isSavingSchedule || (scheduleEnabled && scheduleSelectedStudentIds.length === 0)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold h-10 rounded-xl text-xs shadow-md shadow-indigo-600/10 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSavingSchedule && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Configuration
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Premium Thermal Receipt Printer Invoice Generation Animation */}
      <ThermalInvoiceModal
        open={showThermalInvoice}
        data={thermalInvoiceData}
        onClose={() => setShowThermalInvoice(false)}
      />
    </motion.div>
  );
}
