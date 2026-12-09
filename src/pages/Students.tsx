import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Card, CardContent } from "../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Badge } from "../components/ui/badge";
import { Search, Plus, Edit, Eye, ChevronLeft, ChevronRight, UserPlus, Download, Upload, ArrowUpCircle, GraduationCap, Loader2, Bus, Trash2, Activity, AlertCircle, Calendar, X } from "lucide-react";
import { Skeleton } from "../components/ui/skeleton";
import { Checkbox } from "../components/ui/checkbox";
import { api, apiCache } from "../lib/api";
import { supabase } from "../lib/supabase";
import { Student } from "../types";
import Papa from "papaparse";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { motion } from "motion/react";
import { AddStudentWizard } from "../components/AddStudentWizard";
import { useAutoRefresh } from "../hooks/useAutoRefresh";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "../components/ui/dialog";
import { useAuth } from "../contexts/AuthContext";
import { LogoLoader } from "../components/ui/LogoLoader";

export function Students() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const userRole = profile?.role || "Admin";
  const [search, setSearch] = useState("");
  const [students, setStudents] = useState<Student[]>(() => {
    // If we have cached profiles and students, we could theoretically piece them together.
    // For simplicity, if they aren't fully resolved, we will just await it.
    // But we don't have synchronous getStudents().
    return [];
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  useEffect(() => {
    // Check if '?add=true' is present in URL
    if (location.search.includes("add=true")) {
      setIsWizardOpen(true);
      // Clean up the URL
      navigate("/students", { replace: true });
    }
  }, [location.search, navigate]);

  useEffect(() => {
    const handleOpenWizard = () => setIsWizardOpen(true);
    window.addEventListener("open-add-student-wizard", handleOpenWizard);
    return () => window.removeEventListener("open-add-student-wizard", handleOpenWizard);
  }, []);
  
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingStatusStudentId, setEditingStatusStudentId] = useState<string | null>(null);
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters & Sorting Option
  const [gradeFilter, setGradeFilter] = useState("All");
  const [genderFilter, setGenderFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [batchFilter, setBatchFilter] = useState("All");
  const [transportFilter, setTransportFilter] = useState("All");
  const [dateFilterMode, setDateFilterMode] = useState<"all" | "date" | "month" | "range">("all");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [dateRangeStart, setDateRangeStart] = useState("");
  const [dateRangeEnd, setDateRangeEnd] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "batch" | "newest">("newest");
  const [invoices, setInvoices] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);

  const getLocalDateString = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getLocalMonthString = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    return `${year}-${month}`;
  };

  const getStudentDateKey = (student: Student): string | null => {
    const raw = student.enrollment_date || student.created_at;
    if (!raw) return null;
    const str = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return str;
    }
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return null;
    return getLocalDateString(parsed);
  };

  const handleDateModeChange = (mode: "all" | "date" | "month" | "range") => {
    setDateFilterMode(mode);
    const now = new Date();
    if (mode === "date" && !selectedDate) {
      setSelectedDate(getLocalDateString(now));
    } else if (mode === "month" && !selectedMonth) {
      setSelectedMonth(getLocalMonthString(now));
    } else if (mode === "range" && !dateRangeStart && !dateRangeEnd) {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateRangeStart(getLocalDateString(startOfMonth));
      setDateRangeEnd(getLocalDateString(now));
    }
  };

  const resetDateFilter = () => {
    setDateFilterMode("all");
    setSelectedDate("");
    setSelectedMonth("");
    setDateRangeStart("");
    setDateRangeEnd("");
  };

  const formatDateLabel = (dateStr: string) => {
    if (!dateStr) return "";
    const parts = dateStr.split("-").map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }
    return dateStr;
  };

  const formatMonthLabel = (monthStr: string) => {
    if (!monthStr) return "";
    const parts = monthStr.split("-").map(Number);
    if (parts.length === 2 && !parts.some(Number.isNaN)) {
      const d = new Date(parts[0], parts[1] - 1, 1);
      return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    }
    return monthStr;
  };

  const activeDateFilterLabel = React.useMemo(() => {
    if (dateFilterMode === "date" && selectedDate) {
      return `Date: ${formatDateLabel(selectedDate)}`;
    }
    if (dateFilterMode === "month" && selectedMonth) {
      return `Month: ${formatMonthLabel(selectedMonth)}`;
    }
    if (dateFilterMode === "range" && (dateRangeStart || dateRangeEnd)) {
      if (dateRangeStart && dateRangeEnd) {
        const [from, to] = dateRangeStart <= dateRangeEnd ? [dateRangeStart, dateRangeEnd] : [dateRangeEnd, dateRangeStart];
        return `Range: ${formatDateLabel(from)} - ${formatDateLabel(to)}`;
      }
      if (dateRangeStart) return `From: ${formatDateLabel(dateRangeStart)}`;
      if (dateRangeEnd) return `Up to: ${formatDateLabel(dateRangeEnd)}`;
    }
    return "";
  }, [dateFilterMode, selectedDate, selectedMonth, dateRangeStart, dateRangeEnd]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const loadStudents = async () => {
    setLoading(true);
    setError(null);
    try {
      const [studentsData, batchesData, invoicesData] = await Promise.all([
        api.getStudents(),
        api.getBatches(),
        api.getInvoices()
      ]);
      setStudents(studentsData as Student[]);
      setBatches(batchesData as any[]);
      setInvoices(invoicesData as any[]);
    } catch (err: any) {
      console.error("Failed to load students:", err);
      setError(err.message || "Failed to load students from database.");
    } finally {
      // Add visual delay so Loader2 shows
      setTimeout(() => {
        setLoading(false);
      }, 600);
    }
  };

  const batchMap = React.useMemo(() => {
    const map = new Map<string, string>();
    batches.forEach(b => {
      if (b.id && b.name) map.set(b.id, b.name);
    });
    return map;
  }, [batches]);

  const overdueStudentIds = React.useMemo(() => {
    const ids = new Set<string>();
    invoices.forEach(i => {
      const studentIdMatch = i.studentId || (i as any).student_id;
      const isOverdue = i.status === 'Overdue' || i.status === 'Partial';
      if (isOverdue && studentIdMatch) {
        ids.add(studentIdMatch);
      }
    });
    return ids;
  }, [invoices]);

  useEffect(() => {
    loadStudents();
  }, []);

  useAutoRefresh(() => {
    loadStudents();
  }, ['students', 'student_profiles']);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05
      }
    }
  };


  // Advanced Filtering Logic
  const filteredStudents = students.filter(s => {
    if (!s) return false;
    const searchLower = (search || "").toLowerCase().trim();
    
    // Safely check search match by sanitizing properties to string
    const nameMatches = String(s.name || "").toLowerCase().includes(searchLower);
    const idVal = String(s.student_id || s.id || "");
    const idMatches = idVal.toLowerCase().includes(searchLower);
    const contactMatches = String(s.contact || "").toLowerCase().includes(searchLower);
    const parent1ContactMatches = String(s.parent1_contact || "").toLowerCase().includes(searchLower);
    const parent2ContactMatches = String(s.parent2_contact || "").toLowerCase().includes(searchLower);
    const parent1WhatsappMatches = String(s.parent1_whatsapp || "").toLowerCase().includes(searchLower);
    const parent1NameMatches = String(s.parent1_name || "").toLowerCase().includes(searchLower);
    const parent2NameMatches = String(s.parent2_name || "").toLowerCase().includes(searchLower);

    const matchesSearch = !searchLower || (nameMatches || idMatches || contactMatches || parent1ContactMatches || parent2ContactMatches || parent1WhatsappMatches || parent1NameMatches || parent2NameMatches);
    const matchesGrade = gradeFilter === "All" || s.grade === gradeFilter;
    const matchesStatus = statusFilter === "All" || s.status === statusFilter;
    const matchesBatch = batchFilter === "All" || s.batch_id === batchFilter;
    const matchesTransport = transportFilter === "All" || 
      (transportFilter === "Transport" ? s.transport_facilitated === true : !s.transport_facilitated);
    const matchesGender = genderFilter === "All" || (s.gender && typeof s.gender === 'string' && s.gender.toLowerCase() === genderFilter.toLowerCase());

    let matchesDate = true;
    if (dateFilterMode !== "all") {
      const studentDateKey = getStudentDateKey(s);
      if (dateFilterMode === "date" && selectedDate) {
        matchesDate = studentDateKey === selectedDate;
      } else if (dateFilterMode === "month" && selectedMonth) {
        matchesDate = !!studentDateKey && studentDateKey.startsWith(selectedMonth);
      } else if (dateFilterMode === "range" && (dateRangeStart || dateRangeEnd)) {
        if (!studentDateKey) {
          matchesDate = false;
        } else if (dateRangeStart && dateRangeEnd) {
          const [minDate, maxDate] =
            dateRangeStart <= dateRangeEnd
              ? [dateRangeStart, dateRangeEnd]
              : [dateRangeEnd, dateRangeStart];
          matchesDate = studentDateKey >= minDate && studentDateKey <= maxDate;
        } else if (dateRangeStart) {
          matchesDate = studentDateKey >= dateRangeStart;
        } else if (dateRangeEnd) {
          matchesDate = studentDateKey <= dateRangeEnd;
        }
      }
    }
    
    return matchesSearch && matchesGrade && matchesStatus && matchesBatch && matchesTransport && matchesGender && matchesDate;
  });

  const sortedStudents = React.useMemo(() => {
    return [...filteredStudents].sort((a, b) => {
      if (sortBy === "batch") {
        const batchA = batchMap.get(a.batch_id || "") || "";
        const batchB = batchMap.get(b.batch_id || "") || "";
        if (batchA === batchB) {
          return String(a.name || "").localeCompare(String(b.name || "")); // Secondary sort by name
        }
        if (!batchA) return 1; // Put "No Batch" at the bottom
        if (!batchB) return -1;
        return batchA.localeCompare(batchB);
      } else if (sortBy === "newest") {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        // If created_at is strictly identical (e.g., both 0 or equal date), fallback to name reversed or string comparison of ID
        if (dateB === dateA) {
          return String(b.id || "").localeCompare(String(a.id || ""));
        }
        return dateB - dateA;
      } else {
        return String(a.name || "").localeCompare(String(b.name || ""));
      }
    });
  }, [filteredStudents, sortBy, batchMap]);

  // Unique schools for filter
  const schools = ["All", ...new Set(students.map(s => s.grade).filter(Boolean))];
  const statuses = ["All", "Active", "Deactive"];

  // Pagination logic
  const totalItems = sortedStudents.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const paginatedStudents = sortedStudents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1); // Reset to first page when filtering
  }, [search, gradeFilter, statusFilter, batchFilter, transportFilter, genderFilter, dateFilterMode, selectedDate, selectedMonth, dateRangeStart, dateRangeEnd, sortBy]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedStudents(paginatedStudents.map(s => s.id));
    } else {
      setSelectedStudents([]);
    }
  };

  const handleSelectStudent = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedStudents(prev => [...prev, id]);
    } else {
      setSelectedStudents(prev => prev.filter(studentId => studentId !== id));
    }
  };

  const handleBatchPromote = () => {
    alert(`Promotion logic for ${selectedStudents.length} students would increment their grade in a production environment.`);
    setSelectedStudents([]);
  };

  const handleBatchGraduate = async () => {
    if (!selectedStudents.length || !supabase) return;
    
    setLoading(true);
    try {
      const uuids = selectedStudents.filter(id => /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id));
      
      const promises = [];
      if (uuids.length > 0) {
        promises.push(supabase.from('student_profiles').update({ status: 'Graduated' }).in('id', uuids));
      }
      promises.push(supabase.from('student_profiles').update({ status: 'Graduated' }).in('student_id', selectedStudents));
      promises.push(supabase.from('students').update({ status: 'Graduated' }).in('id', selectedStudents));

      await Promise.allSettled(promises);
      
      apiCache.clear();
      await loadStudents();
      setSelectedStudents([]);
    } catch (err) {
      console.error("Batch graduation failed:", err);
      alert("Failed to update status for some students.");
    } finally {
      setLoading(false);
    }
  };

  const toggleStudentStatus = async (student: Student) => {
    if (!supabase) return;
    const newStatus = student.status === 'Active' ? 'Graduated' : 'Active';
    
    try {
      const isUUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(student.id);

      const promises = [];
      if (isUUID) {
        promises.push(supabase.from('student_profiles').update({ status: newStatus }).eq('id', student.id));
      }
      promises.push(supabase.from('student_profiles').update({ status: newStatus }).eq('student_id', student.id));
      promises.push(supabase.from('students').update({ status: newStatus }).eq('id', student.id));

      const results = await Promise.allSettled(promises);
      
      const hasSuccess = results.some(r => r.status === 'fulfilled' && !r.value.error);
      
      if (hasSuccess) {
        const stateStatus = newStatus === 'Graduated' ? 'Deactive' : newStatus;
        setStudents(prev => prev.map(s => s.id === student.id ? { ...s, status: stateStatus } : s));
        apiCache.clear();
      }
    } catch (err) {
      console.error("Error toggling status:", err);
    }
  };

  const changeStudentStatus = async (studentId: string, newStatus: string) => {
    if (!supabase) return;
    const dbStatus = newStatus === 'Deactive' ? 'Graduated' : newStatus;
    
    try {
      const isUUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(studentId);

      const promises = [];
      if (isUUID) {
        promises.push(supabase.from('student_profiles').update({ status: dbStatus }).eq('id', studentId));
      }
      promises.push(supabase.from('student_profiles').update({ status: dbStatus }).eq('student_id', studentId));
      promises.push(supabase.from('students').update({ status: dbStatus }).eq('id', studentId));

      await Promise.allSettled(promises);
      
      setStudents(prev => prev.map(s => s.id === studentId ? { ...s, status: newStatus as any } : s));
      apiCache.clear();
      setEditingStatusStudentId(null);
    } catch (err) {
      console.error("Error changing status:", err);
    }
  };

  const handleToggleTransport = async (studentId: string, currentValue: boolean) => {
    try {
      await api.updateStudentTransport(studentId, !currentValue);
      setStudents(prev => prev.map(s => s.id === studentId ? { ...s, transport_facilitated: !currentValue } : s));
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteStudent = async () => {
    if (!studentToDelete) return;
    setIsDeleting(true);
    try {
      const res = await api.deleteStudent(studentToDelete.id);
      if (res && res.error) {
        throw new Error(res.error.message || JSON.stringify(res.error));
      }
      setStudentToDelete(null);
      await loadStudents();
    } catch (e: any) {
      console.error("Error deleting student:", e);
      alert("Failed to delete student: " + e.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedStudents.length === 0) return;
    setIsBulkDeleting(true);
    let errorCount = 0;
    try {
      for (const id of selectedStudents) {
        const res = await api.deleteStudent(id);
        if (res && res.error) {
          console.error("Failed to delete student:", id, res.error);
          errorCount++;
        }
      }
      if (errorCount > 0) {
        alert(`Failed to delete ${errorCount} students. Some records may still exist due to dependencies.`);
      }
      setSelectedStudents([]);
      setIsBulkDeleteDialogOpen(false);
      await loadStudents();
    } catch (e: any) {
      console.error("Error batch deleting students:", e);
      alert("Failed to perform bulk delete: " + e.message);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleExportCSV = () => {
    const csv = Papa.unparse(filteredStudents);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "students_export.csv";
    link.click();
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF('l', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
    const marginX = 14;

    const selectedBatchName = batchFilter === "All" ? "ALL BATCHES" : (batchMap.get(batchFilter) || "N/A").toUpperCase();

    // Index invoices by student identifier for fast, accurate per-student fee aggregation
    const invoicesByStudentKey = new Map<string, any[]>();
    invoices.forEach((inv) => {
      const key = inv?.studentId || inv?.student_id;
      if (!key) return;
      const list = invoicesByStudentKey.get(key) || [];
      list.push(inv);
      invoicesByStudentKey.set(key, list);
    });

    const getStudentFeeSummary = (student: Student) => {
      const candidateKeys = [student.id, (student as any).uuid, student.student_id].filter(Boolean) as string[];
      const seenInvoiceIds = new Set<string>();
      const matchedInvoices: any[] = [];

      candidateKeys.forEach((key) => {
        const list = invoicesByStudentKey.get(key);
        if (!list) return;
        list.forEach((inv) => {
          const uniqueId = String(inv.id || `${inv.title}-${inv.dueDate}-${inv.amount}`);
          if (!seenInvoiceIds.has(uniqueId)) {
            seenInvoiceIds.add(uniqueId);
            matchedInvoices.push(inv);
          }
        });
      });

      const isDeactive = student.status === "Deactive" || (student.status as string) === "Graduated";
      let totalFee = 0;
      let totalPaid = 0;
      let totalDue = 0;

      matchedInvoices.forEach((inv) => {
        const netAmt = Number(inv.netAmount ?? inv.amount ?? 0);
        const paidAmt = Number(inv.amountPaid ?? (inv.status === "Paid" ? netAmt : 0));
        const isInactiveInvoice = inv.status === "Canceled" || inv.status === "Refunded";
        const dueAmt =
          isDeactive || isInactiveInvoice
            ? 0
            : Number(inv.dueAmount ?? Math.max(0, netAmt - paidAmt));

        totalFee += netAmt;
        totalPaid += paidAmt;
        totalDue += dueAmt;
      });

      return { totalFee, totalPaid, totalDue };
    };

    const formatINR = (amount: number) =>
      `INR ${Math.round(amount).toLocaleString("en-IN")}`;

    let grandTotalFee = 0;
    let grandTotalPaid = 0;
    let grandTotalDue = 0;

    const exportStudents = sortedStudents;

    const studentRowsMeta: { dueAmount: number }[] = [];
    const tableData = exportStudents.map((s, i) => {
      const { totalFee, totalPaid, totalDue } = getStudentFeeSummary(s);
      grandTotalFee += totalFee;
      grandTotalPaid += totalPaid;
      grandTotalDue += totalDue;
      studentRowsMeta.push({ dueAmount: totalDue });

      const contactList = [s.contact, s.parent1_contact, s.parent1_whatsapp]
        .filter((c) => c && c !== "N/A")
        .filter((v, idx, arr) => arr.indexOf(v) === idx);
      const primaryContact = contactList[0] || "N/A";

      return [
        i + 1,
        s.student_id || (s.id ? String(s.id).slice(0, 8) : ""),
        s.name || "N/A",
        s.parent1_name || s.parent2_name || "N/A",
        s.batch_name || batchMap.get(s.batch_id || "") || "N/A",
        s.grade || "N/A",
        primaryContact,
        s.status || "N/A",
        formatINR(totalFee),
        formatINR(totalPaid),
        formatINR(totalDue),
      ];
    });

    // Branded Header Banner
    doc.setFillColor(35, 75, 140); // Brand Blue #234B8C
    doc.rect(0, 0, pageWidth, 26, 'F');

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.text("TRIYUGA CLASSES — STUDENTS & FEE LIST", marginX, 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(226, 232, 240);
    doc.text(
      `CLASS / BATCH: ${selectedBatchName}   |   STATUS: ${statusFilter.toUpperCase()}${gradeFilter !== "All" ? `   |   SCHOOL: ${gradeFilter}` : ""}${activeDateFilterLabel ? `   |   ${activeDateFilterLabel.toUpperCase()}` : ""}`,
      marginX,
      20
    );

    const reportDateStr = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    doc.setFontSize(8.5);
    doc.text(`Generated: ${reportDateStr}`, pageWidth - marginX, 20, { align: "right" });

    // Summary KPI Bar
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(marginX, 30, pageWidth - marginX * 2, 13, 2, 2, 'FD');

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(`Total Students: ${exportStudents.length}`, marginX + 4, 38);

    doc.setTextColor(35, 75, 140);
    doc.text(`Total Fee: ${formatINR(grandTotalFee)}`, marginX + 68, 38);

    doc.setTextColor(4, 120, 87);
    doc.text(`Total Paid: ${formatINR(grandTotalPaid)}`, marginX + 142, 38);

    doc.setTextColor(185, 28, 28);
    doc.text(`Total Due: ${formatINR(grandTotalDue)}`, pageWidth - marginX - 4, 38, { align: "right" });

    autoTable(doc, {
      startY: 47,
      margin: { left: marginX, right: marginX },
      head: [[
        'S.No',
        'Student ID',
        'Full Name',
        'Guardian Name',
        'Batch',
        'School / Grade',
        'Contact',
        'Status',
        'Total Fee',
        'Total Paid',
        'Total Due',
      ]],
      body: tableData,
      foot: [[
        '',
        '',
        'GRAND TOTAL',
        '',
        '',
        '',
        '',
        `${exportStudents.length} Students`,
        formatINR(grandTotalFee),
        formatINR(grandTotalPaid),
        formatINR(grandTotalDue),
      ]],
      theme: 'grid',
      headStyles: {
        fillColor: [35, 75, 140],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        halign: 'left',
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8,
      },
      styles: {
        fontSize: 7.8,
        cellPadding: 2.2,
        valign: 'middle',
        overflow: 'linebreak',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 23 },
        2: { cellWidth: 36, fontStyle: 'bold' },
        3: { cellWidth: 32 },
        4: { cellWidth: 32 },
        5: { cellWidth: 28 },
        6: { cellWidth: 27 },
        7: { cellWidth: 16, halign: 'center' },
        8: { cellWidth: 22, halign: 'right' },
        9: { cellWidth: 21, halign: 'right' },
        10: { cellWidth: 22, halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 8) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'foot' && data.column.index >= 8) {
          data.cell.styles.halign = 'right';
          if (data.column.index === 10 && grandTotalDue > 0) {
            data.cell.styles.textColor = [185, 28, 28];
          }
        }
        if (data.section === 'body' && data.column.index === 10) {
          const rowMeta = studentRowsMeta[data.row.index];
          if (rowMeta && rowMeta.dueAmount > 0) {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.textColor = [4, 120, 87];
          }
        }
      },
      didDrawPage: (data) => {
        const pageCount = doc.getNumberOfPages();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        const pageSize = doc.internal.pageSize;
        const pageHeight = pageSize.height ? pageSize.height : pageSize.getHeight();
        doc.text(`Page ${data.pageNumber} of ${pageCount}`, data.settings.margin.left, pageHeight - 8);
        doc.text("Triyuga Classes — Confidential Fee Directory", pageWidth - marginX, pageHeight - 8, { align: "right" });
      },
    });

    doc.save(`student_list_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      Papa.parse(file, {
        header: true,
        complete: async (results) => {
          alert(`Successfully parsed ${results.data.length} rows from CSV.`);
          // In a real app, you would batch insert these into Supabase here
        }
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const TableSkeleton = () => (
    <TableRow>
      <TableCell colSpan={9} className="py-24 text-center">
        <motion.div
           initial={{ opacity: 0, scale: 0.8 }}
           animate={{ opacity: 1, scale: 1 }}
           transition={{ duration: 0.3 }}
           className="flex flex-col items-center justify-center space-y-4"
        >
           <LogoLoader className="w-16 h-16 text-slate-800" />
           <p className="text-sm text-muted-foreground font-medium animate-pulse">
             Loading students...
           </p>
        </motion.div>
      </TableCell>
    </TableRow>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-primary">Students</h2>
          <p className="text-muted-foreground">Manage your student roster and information</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input 
            type="file" 
            accept=".csv" 
            className="hidden" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
          />
          <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" /> Import CSV
          </Button>
          <Button variant="outline" onClick={handleDownloadPDF} className="border-indigo-200 text-indigo-700 hover:bg-indigo-50">
            <Download className="mr-2 h-4 w-4" /> Download PDF List
          </Button>
          <Button variant="outline" onClick={handleExportCSV}>
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>

          <Button className="shadow-lg shadow-primary/20" onClick={() => setIsWizardOpen(true)} title="Shortcut: Alt + A">
            <Plus className="mr-2 h-4 w-4" /> Add New Student
            <kbd className="ml-2 hidden sm:inline-flex items-center gap-1 bg-white/20 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium">
              <span className="text-[10px]">Alt</span>A
            </kbd>
          </Button>
          
          <AddStudentWizard 
            open={isWizardOpen} 
            onOpenChange={setIsWizardOpen} 
            onSuccess={() => {
              setIsWizardOpen(false);
              loadStudents();
            }} 
          />

          {/* Single Delete Confirmation Dialog */}
          <Dialog open={!!studentToDelete} onOpenChange={(open) => !open && setStudentToDelete(null)}>
            <DialogContent className="sm:max-w-[420px] p-6">
              <DialogHeader className="space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100/80">
                  <Trash2 className="h-6 w-6 text-red-600" aria-hidden="true" />
                </div>
                <DialogTitle className="text-center text-xl font-bold text-slate-900">
                  Delete Student Profile?
                </DialogTitle>
                <DialogDescription className="text-center text-sm text-slate-500 leading-relaxed">
                  Are you sure you want to delete <strong className="text-slate-800 font-semibold">{studentToDelete?.name}</strong>? This action will permanently remove all associated schedules, batches, invoices, and payments. This cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-center gap-2">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="w-full sm:w-auto font-medium rounded-lg">
                    Cancel
                  </Button>
                </DialogClose>
                <Button 
                  type="button" 
                  variant="destructive" 
                  className="w-full sm:w-auto font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-1.5"
                  disabled={isDeleting}
                  onClick={handleDeleteStudent}
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    "Delete Permanently"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Bulk Delete Confirmation Dialog */}
          <Dialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
            <DialogContent className="sm:max-w-[420px] p-6">
              <DialogHeader className="space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100/80">
                  <Trash2 className="h-6 w-6 text-red-600" aria-hidden="true" />
                </div>
                <DialogTitle className="text-center text-xl font-bold text-slate-900">
                  Delete {selectedStudents.length} Students?
                </DialogTitle>
                <DialogDescription className="text-center text-sm text-slate-500 leading-relaxed">
                  Are you sure you want to permanently delete <strong className="text-slate-800 font-semibold">{selectedStudents.length} selected student(s)</strong>? All schedules, batches, unpaid bills, and records will be deleted with no way to restore them.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-center gap-2">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="w-full sm:w-auto font-medium rounded-lg">
                    Cancel
                  </Button>
                </DialogClose>
                <Button 
                  type="button" 
                  variant="destructive" 
                  className="w-full sm:w-auto font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-1.5"
                  disabled={isBulkDeleting}
                  onClick={handleBulkDelete}
                >
                  {isBulkDeleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    `Delete ${selectedStudents.length} Students`
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {selectedStudents.length > 0 && (
        <Card className="bg-primary/5 border-primary/20 mb-4 animate-in fade-in slide-in-from-top-2">
          <CardContent className="flex items-center justify-between py-3 px-4">
            <div className="text-sm font-medium text-primary">
              {selectedStudents.length} student(s) selected
            </div>
            <div className="flex space-x-2">
              <Button size="sm" variant="outline" onClick={handleBatchGraduate}>
                <GraduationCap className="mr-2 h-4 w-4 text-blue-500" />
                Mark as Deactive
              </Button>
              {userRole === 'Admin' && (
                <Button 
                  size="sm" 
                  variant="destructive" 
                  className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-sm"
                  onClick={() => setIsBulkDeleteDialogOpen(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete Selected
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter & Sort Control Bar (z-30 above z-10 roster) */}
      <div className="glass-card rounded-[18px] p-3.5 relative z-30 flex flex-col gap-3">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <Input 
              placeholder="Search by name, student ID, guardian, mobile or WhatsApp no..." 
              className="pl-9 h-10 w-full rounded-[10px] glass-input text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-[130px]">
              <select 
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="w-full h-10 pl-3 pr-7 glass-input rounded-[10px] text-xs font-semibold text-slate-700 appearance-none cursor-pointer"
              >
                {schools.map(sch => <option key={sch} value={sch}>{sch === "All" ? "All Schools" : sch}</option>)}
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">▼</span>
            </div>

            <div className="relative flex-1 sm:flex-initial min-w-[125px]">
              <select 
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-10 pl-3 pr-7 glass-input rounded-[10px] text-xs font-semibold text-slate-700 appearance-none cursor-pointer"
              >
                {statuses.map(s => <option key={s} value={s}>{s === "All" ? "All Statuses" : s}</option>)}
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">▼</span>
            </div>

            <div className="relative flex-1 sm:flex-initial min-w-[130px]">
              <select 
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="w-full h-10 pl-3 pr-7 glass-input rounded-[10px] text-xs font-semibold text-slate-700 appearance-none cursor-pointer"
              >
                <option value="All">All Batches</option>
                {batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">▼</span>
            </div>

            <div className="relative flex-1 sm:flex-initial min-w-[130px]">
              <select 
                value={transportFilter}
                onChange={(e) => setTransportFilter(e.target.value)}
                className="w-full h-10 pl-3 pr-7 glass-input rounded-[10px] text-xs font-semibold text-slate-700 appearance-none cursor-pointer"
              >
                <option value="All">All Transport</option>
                <option value="Transport">Using Transport</option>
                <option value="No Transport">No Transport</option>
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">▼</span>
            </div>

            <div className="relative flex-1 sm:flex-initial min-w-[120px]">
              <select 
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                className="w-full h-10 pl-3 pr-7 glass-input rounded-[10px] text-xs font-semibold text-slate-700 appearance-none cursor-pointer"
              >
                <option value="All">All Genders</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">▼</span>
            </div>

            <div className="relative flex-1 sm:flex-initial min-w-[145px]">
              <Calendar className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#234B8C]" />
              <select
                value={dateFilterMode}
                onChange={(e) => handleDateModeChange(e.target.value as "all" | "date" | "month" | "range")}
                aria-label="Filter students by date"
                className={`w-full h-10 pl-8 pr-7 glass-input rounded-[10px] text-xs font-bold appearance-none cursor-pointer transition-colors ${
                  dateFilterMode !== "all"
                    ? "bg-[#234B8C]/10 border-[#234B8C]/30 text-[#1D3E7A]"
                    : "text-slate-700"
                }`}
              >
                <option value="all">All Dates</option>
                <option value="date">Particular Date</option>
                <option value="month">Particular Month</option>
                <option value="range">Date Range</option>
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">▼</span>
            </div>

            <div className="relative shrink-0 min-w-max">
              <select 
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "name" | "batch" | "newest")}
                style={{ whiteSpace: "nowrap", minWidth: "max-content" }}
                className="h-10 pl-3.5 pr-8 glass-input bg-[#234B8C]/10 hover:bg-[#234B8C]/15 border-[#234B8C]/25 rounded-[10px] text-xs font-bold text-[#1D3E7A] whitespace-nowrap min-w-max appearance-none cursor-pointer transition-all"
              >
                <option value="newest">Sort: Newest First 🕒</option>
                <option value="name">Sort: Name (A-Z)</option>
                <option value="batch">Sort: Batch Wise 🗂️</option>
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1D3E7A] text-[10px]">▼</span>
            </div>
          </div>
        </div>

        {/* Dynamic Date / Month / Range Picker Strip */}
        {dateFilterMode !== "all" && (
          <div className="app-fade-in pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {dateFilterMode === "date" && (
                <>
                  <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#234B8C]" />
                    Select Date:
                  </span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="h-9 px-3 glass-input rounded-[10px] text-xs font-bold text-slate-800 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate(getLocalDateString(new Date()))}
                    className="h-9 px-3 rounded-[10px] text-xs font-bold text-[#1D3E7A] bg-[#234B8C]/10 hover:bg-[#234B8C]/15 border border-[#234B8C]/20 transition-colors cursor-pointer"
                  >
                    Today
                  </button>
                </>
              )}

              {dateFilterMode === "month" && (
                <>
                  <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#234B8C]" />
                    Select Month:
                  </span>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="h-9 px-3 glass-input rounded-[10px] text-xs font-bold text-slate-800 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(getLocalMonthString(new Date()))}
                    className="h-9 px-3 rounded-[10px] text-xs font-bold text-[#1D3E7A] bg-[#234B8C]/10 hover:bg-[#234B8C]/15 border border-[#234B8C]/20 transition-colors cursor-pointer"
                  >
                    This Month
                  </button>
                </>
              )}

              {dateFilterMode === "range" && (
                <>
                  <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#234B8C]" />
                    From:
                  </span>
                  <input
                    type="date"
                    value={dateRangeStart}
                    onChange={(e) => setDateRangeStart(e.target.value)}
                    className="h-9 px-3 glass-input rounded-[10px] text-xs font-bold text-slate-800 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-500">To:</span>
                  <input
                    type="date"
                    value={dateRangeEnd}
                    onChange={(e) => setDateRangeEnd(e.target.value)}
                    className="h-9 px-3 glass-input rounded-[10px] text-xs font-bold text-slate-800 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const sevenDaysAgo = new Date(now);
                      sevenDaysAgo.setDate(now.getDate() - 6);
                      setDateRangeStart(getLocalDateString(sevenDaysAgo));
                      setDateRangeEnd(getLocalDateString(now));
                    }}
                    className="h-9 px-3 rounded-[10px] text-xs font-bold text-[#1D3E7A] bg-[#234B8C]/10 hover:bg-[#234B8C]/15 border border-[#234B8C]/20 transition-colors cursor-pointer"
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                      setDateRangeStart(getLocalDateString(startOfMonth));
                      setDateRangeEnd(getLocalDateString(now));
                    }}
                    className="h-9 px-3 rounded-[10px] text-xs font-bold text-[#1D3E7A] bg-[#234B8C]/10 hover:bg-[#234B8C]/15 border border-[#234B8C]/20 transition-colors cursor-pointer"
                  >
                    This Month
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#1D3E7A] bg-[#234B8C]/10 border border-[#234B8C]/20 px-2.5 py-1.5 rounded-[10px]">
                {filteredStudents.length} {filteredStudents.length === 1 ? "student" : "students"} found
              </span>
              <button
                type="button"
                onClick={resetDateFilter}
                className="h-8 px-2.5 rounded-[10px] text-xs font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50/80 border border-slate-200/80 flex items-center gap-1 transition-colors cursor-pointer"
                title="Clear date filter"
              >
                <X className="h-3.5 w-3.5" />
                Clear Date
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Spatial Glass Student Roster */}
      <Card className="rounded-[24px] glass-card relative z-10 overflow-hidden">
        <CardContent className="p-2 sm:p-4">
          <Table className="glass-roster-table">
            <TableHeader>
              <TableRow className="bg-transparent shadow-none hover:translate-y-0 hover:scale-100">
                <TableHead className="w-[44px]">
                  <Checkbox 
                    checked={paginatedStudents.length > 0 && selectedStudents.length === paginatedStudents.length}
                    onCheckedChange={handleSelectAll}
                  />
                </TableHead>
                <TableHead className="w-[120px]">Student ID</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Guardian</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead>School Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right pr-5">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                  <TableSkeleton />
                ) : error ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-64 text-center">
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex flex-col items-center justify-center space-y-4"
                      >
                        <Activity className="h-10 w-10 text-destructive mb-2" />
                        <p className="text-lg font-bold text-destructive">Error Loading Data</p>
                        <p className="text-sm text-muted-foreground max-w-md mx-auto">{error}</p>
                        <Button onClick={() => loadStudents()} variant="outline" className="mt-4">
                          Try Again
                        </Button>
                      </motion.div>
                    </TableCell>
                  </TableRow>
                ) : paginatedStudents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-64 text-center">
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex flex-col items-center justify-center space-y-2 opacity-50"
                      >
                        <UserPlus className="h-10 w-10 mb-2" />
                        <p className="text-lg font-medium">No results found</p>
                        <p className="text-sm">Try adjusting your filters or search terms</p>
                        <Button variant="link" onClick={() => { setSearch(""); setGradeFilter("All"); setGenderFilter("All"); setStatusFilter("All"); setBatchFilter("All"); setTransportFilter("All"); resetDateFilter(); setSortBy("newest"); }}>
                          Clear all filters
                        </Button>
                      </motion.div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedStudents.map((student) => (
                    <tr
                      key={student.id}
                      className="glass-roster-row group"
                    >
                      <TableCell>
                        <Checkbox 
                          checked={selectedStudents.includes(student.id)}
                          onCheckedChange={(c) => handleSelectStudent(student.id, c as boolean)}
                        />
                      </TableCell>
                      <TableCell
                        className="font-mono text-xs font-semibold text-slate-600 tabular-nums-metric"
                        title={(() => {
                          const key = getStudentDateKey(student);
                          return key ? `Admission Date: ${formatDateLabel(key)}` : undefined;
                        })()}
                      >
                        {student.student_id || (student.id ? String(student.id).slice(0, 8) : "")}
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => navigate(`/students/${student.id}`)}
                            className="hover:text-[#234B8C] transition-colors hover:underline cursor-pointer text-left font-semibold"
                          >
                            {student.name}
                          </button>
                          {overdueStudentIds.has(student.id) && (
                            <span title="Past Due Payment" className="flex shrink-0 items-center justify-center bg-rose-500/15 text-rose-700 border border-rose-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] rounded-full px-2 py-0.5 text-[9px] font-extrabold tracking-wider uppercase">
                              OVERDUE
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-slate-600 font-medium">
                        {student.parent1_name || student.parent2_name || "-"}
                      </TableCell>
                      <TableCell>
                        {student.batch_id ? (
                          <Badge variant="info" className="rounded-full font-semibold text-[11px] px-2.5 py-0.5 max-w-[170px] truncate inline-block text-center">
                            {batchMap.get(student.batch_id) || "Loading..."}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400 italic">No Batch Assigned</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-slate-700 font-medium">{student.grade}</TableCell>
                      <TableCell className="text-xs font-mono font-semibold text-slate-600 tabular-nums-metric">{student.contact}</TableCell>
                      <TableCell>
                        {editingStatusStudentId === student.id ? (
                          <select
                            value={student.status}
                            onChange={(e) => changeStudentStatus(student.id, e.target.value)}
                            onBlur={() => setEditingStatusStudentId(null)}
                            autoFocus
                            className="glass-input rounded-[10px] px-2 py-1 text-xs text-slate-800 font-semibold cursor-pointer"
                          >
                            <option value="Active">Active</option>
                            <option value="Deactive">Deactive</option>
                          </select>
                        ) : (
                          <Badge 
                            variant={student.status === "Active" ? "success" : "warning"}
                            className="rounded-full px-2.5 py-0.5 cursor-pointer transition-all select-none hover:scale-105"
                            onClick={() => setEditingStatusStudentId(student.id)}
                            title="Click to change status"
                          >
                            {student.status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 opacity-85 group-hover:opacity-100 transition-opacity duration-200">
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className={`h-8 w-8 rounded-full border transition-all duration-200 hover:scale-105 active:scale-95 ${
                              student.transport_facilitated 
                                ? "text-amber-700 bg-amber-500/18 border-amber-400/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]" 
                                : "glass-btn-crystal text-slate-600"
                            }`}
                            onClick={() => handleToggleTransport(student.id, student.transport_facilitated || false)}
                            title={student.transport_facilitated ? "Using Transport" : "No Transport"}
                          >
                            <Bus className="h-3.5 w-3.5" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-8 w-8 rounded-full text-sky-700 bg-sky-500/14 border border-sky-300/50 hover:bg-sky-500/24 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-all duration-200 hover:scale-105 active:scale-95"
                            onClick={() => toggleStudentStatus(student)}
                            title={student.status === 'Active' ? "Mark as Deactive" : "Re-activate"}
                          >
                            {student.status === 'Active' ? <GraduationCap className="h-3.5 w-3.5" /> : <ArrowUpCircle className="h-3.5 w-3.5" />}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full glass-btn-crystal text-slate-700 transition-all duration-200 hover:scale-105 active:scale-95"
                            onClick={() => navigate(`/students/${student.id}`)}
                            title="View Profile"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full text-[#234B8C] bg-[#234B8C]/12 border border-[#234B8C]/25 hover:bg-[#234B8C]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-all duration-200 hover:scale-105 active:scale-95"
                            onClick={() => navigate(`/students/${student.id}?edit=true`)}
                            title="Edit Student"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          {userRole === 'Admin' && (
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 rounded-full text-rose-600 bg-rose-500/12 border border-rose-300/50 hover:bg-rose-500/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-all duration-200 hover:scale-105 active:scale-95"
                              onClick={() => setStudentToDelete(student)}
                              title="Delete Student"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </tr>
                  ))
                )}
            </TableBody>
          </Table>
          
          {!loading && filteredStudents.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 mt-2 rounded-[16px] glass-row">
              <p className="text-xs text-slate-600 uppercase tracking-wider font-bold tabular-nums-metric">
                Showing {Math.min(filteredStudents.length, itemsPerPage)} of {totalItems} Students
              </p>
              <div className="flex items-center space-x-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="rounded-full"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" /> Prev
                </Button>
                <div className="flex items-center space-x-1 tabular-nums-metric">
                  {[...Array(totalPages)].map((_, i) => (
                    <Button 
                      key={i} 
                      variant={currentPage === i + 1 ? "default" : "ghost"}
                      size="sm"
                      className="h-8 w-8 p-0 rounded-full tabular-nums-metric"
                      onClick={() => setCurrentPage(i + 1)}
                    >
                      {i + 1}
                    </Button>
                  ))}
                </div>
                <Button 
                  variant="outline" 
                  size="sm"
                  className="rounded-full"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  Next <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

