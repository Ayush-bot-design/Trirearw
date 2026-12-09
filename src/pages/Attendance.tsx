import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ChevronLeft, ChevronRight, Search, PartyPopper, Activity, Bus, X, Clock, ArrowUpRight, ArrowDownLeft, Calendar, UserCheck, Info, BookOpen, FileText, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { api, apiCache } from "../lib/api";
import { supabase } from "../lib/supabase";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { motion, AnimatePresence } from "motion/react";
import { EASE_OUT_BEZIER } from "../lib/motion";
import { useAutoRefresh } from "../hooks/useAutoRefresh";
import { LogoLoader } from "../components/ui/LogoLoader";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useTheme } from "../contexts/ThemeContext";
import { cn } from "../lib/utils";

export function Attendance() {
  const [studentList, setStudentList] = useState<any[]>([]);
  const [fullStaffList, setFullStaffList] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [staffAttendanceRecords, setStaffAttendanceRecords] = useState<any[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState<boolean>(false);
  const [staffAttendanceLoading, setStaffAttendanceLoading] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [smsStatusMap, setSmsStatusMap] = useState<Record<string, { status: 'sending' | 'success' | 'error', message?: string }>>({});

  // Filter States
  const [attendanceSearch, setAttendanceSearch] = useState<string>("");
  const [selectedStudentPopup, setSelectedStudentPopup] = useState<any | null>(null);
  const [studentStatusFilter, setStudentStatusFilter] = useState<string>("All");
  const [studentTransportFilter, setStudentTransportFilter] = useState<string>("All");
  const [studentBatchFilter, setStudentBatchFilter] = useState<string>("All");
  const [studentSmsFilter, setStudentSmsFilter] = useState<string>("All");
  const [studentSort, setStudentSort] = useState<string>("Default");
  const [staffAttendanceSearch, setStaffAttendanceSearch] = useState<string>("");
  const [staffStatusFilter, setStaffStatusFilter] = useState<string>("All");
  const [holidays, setHolidays] = useState<any[]>([]);
  const [batches, setBatches] = useState<{ id: string; name: string }[]>([]);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(true);
  const [isAlertsToggling, setIsAlertsToggling] = useState<boolean>(false);
  const [autoAbsentHour, setAutoAbsentHour] = useState<number>(20);
  const [isHourUpdating, setIsHourUpdating] = useState<boolean>(false);
  const [overduePhoneId, setOverduePhoneId] = useState<string>("");
  const [isPhoneIdUpdating, setIsPhoneIdUpdating] = useState<boolean>(false);

  // Attendance Report States
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [reportFromDate, setReportFromDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(1); // Default to 1st of current month
    return d.toISOString().split('T')[0];
  });
  const [reportToDate, setReportToDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [reportBatchId, setReportBatchId] = useState<string>("All");
  const [reportTransport, setReportTransport] = useState<string>("All");
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Individual Student Attendance Report States
  const [isSingleReportModalOpen, setIsSingleReportModalOpen] = useState<boolean>(false);
  const [singleReportStudent, setSingleReportStudent] = useState<any | null>(null);
  const [isGeneratingSingleReport, setIsGeneratingSingleReport] = useState<boolean>(false);
  const [singleReportError, setSingleReportError] = useState<string | null>(null);

  // Bulk Reports Selection States
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [isBulkReportModalOpen, setIsBulkReportModalOpen] = useState<boolean>(false);
  const [isGeneratingBulkReport, setIsGeneratingBulkReport] = useState<boolean>(false);
  const [bulkReportError, setBulkReportError] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number; studentName: string } | null>(null);

  // Popup Dynamic Fetching States for selected student on selected popupDate
  const [popupDate, setPopupDate] = useState<string>("");
  const [popupCheckInRec, setPopupCheckInRec] = useState<any | null>(null);
  const [popupCheckOutRec, setPopupCheckOutRec] = useState<any | null>(null);
  const [popupStatus, setPopupStatus] = useState<string>("Unmarked");
  const [isPopupLoading, setIsPopupLoading] = useState<boolean>(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Sync selected student popup starting values when it is first opened
  useEffect(() => {
    if (selectedStudentPopup) {
      setPopupDate(selectedStudentPopup.date);
      setPopupCheckInRec(selectedStudentPopup.checkInRec || null);
      setPopupCheckOutRec(selectedStudentPopup.checkOutRec || null);
      setPopupStatus(selectedStudentPopup.status || "Unmarked");
    } else {
      setPopupDate("");
      setPopupCheckInRec(null);
      setPopupCheckOutRec(null);
      setPopupStatus("Unmarked");
    }
  }, [selectedStudentPopup]);

  // Handle dynamic loading of student biometric logs when popupDate changes
  useEffect(() => {
    if (!selectedStudentPopup || !popupDate || !supabase) return;

    let active = true;
    const fetchPopupData = async () => {
      setIsPopupLoading(true);
      try {
        const { data, error } = await supabase
          .from('student_attendance')
          .select('*')
          .eq('student_id', selectedStudentPopup.student.id)
          .eq('date', popupDate);

        if (error) throw error;
        if (!active) return;

        const records = data || [];
        const checkIn = records.find(r => r.subject === 'Check In' || r.subject === 'General' || !r.subject);
        const checkOut = records.find(r => r.subject === 'Check Out');
        
        let status = "Unmarked";
        if (checkIn) {
          status = checkIn.status || "Present";
        } else if (checkOut) {
          status = checkOut.status || "Present";
        }

        setPopupCheckInRec(checkIn || null);
        setPopupCheckOutRec(checkOut || null);
        setPopupStatus(status);
      } catch (err) {
        console.error("Error fetching popup date data:", err);
      } finally {
        if (active) {
          setIsPopupLoading(false);
        }
      }
    };

    fetchPopupData();
    return () => {
      active = false;
    };
  }, [popupDate, selectedStudentPopup?.student?.id, supabase]);

  const loadHolidays = async () => {
    if (!supabase) return;
    const { data } = await supabase.from('holidays').select('*');
    if (data) setHolidays(data);
  };

  const currentHoliday = useMemo(() => {
    return holidays.find(h => h.date === selectedDate);
  }, [holidays, selectedDate]);

  const parseSmsStatusMapFromRecords = (data: any[]) => {
    const loadedSmsMap: Record<string, { status: 'sending' | 'success' | 'error', message?: string }> = {};
    if (!Array.isArray(data)) return loadedSmsMap;
    data.forEach((rec: any) => {
      if (rec.topics) {
        try {
          const parsed = typeof rec.topics === 'string' ? JSON.parse(rec.topics) : rec.topics;
          if (parsed && parsed.sms_status) {
            if (parsed.sms_status === 'success' || parsed.sms_status === 'sent') {
              loadedSmsMap[rec.student_id] = { status: 'success' };
            } else if (parsed.sms_status === 'error' || parsed.sms_status === 'failed') {
              loadedSmsMap[rec.student_id] = { status: 'error', message: parsed.error_reason || parsed.message };
            } else if (parsed.sms_status === 'sending') {
              loadedSmsMap[rec.student_id] = { status: 'sending' };
            }
          }
        } catch (e) {
          if (typeof rec.topics === 'string') {
            if (rec.topics.includes('sms_success') || rec.topics.includes('success')) {
              loadedSmsMap[rec.student_id] = { status: 'success' };
            } else if (rec.topics.includes('sms_failed') || rec.topics.includes('error')) {
              loadedSmsMap[rec.student_id] = { status: 'error' };
            }
          }
        }
      }
    });
    return loadedSmsMap;
  };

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
        setSmsStatusMap(parseSmsStatusMapFromRecords(data));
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
      if (actionStatus === 'Unmarked') {
        await supabase
          .from('student_attendance')
          .delete()
          .eq('student_id', studentId)
          .eq('date', selectedDate);

        setSmsStatusMap(prev => {
          const next = { ...prev };
          delete next[studentId];
          return next;
        });
      } else {
        const student = studentList.find(s => s.id === studentId);
        const hasContact = student && student.contact;
        const initialSmsStatus = hasContact ? 'sending' : undefined;

        await supabase
          .from('student_attendance')
          .upsert({
            student_id: studentId,
            date: selectedDate,
            status: actionStatus,
            subject: 'Check In',
            topics: initialSmsStatus ? JSON.stringify({ sms_status: initialSmsStatus }) : null,
            marked_by: 'Attendance Register Quick Action',
            created_at: new Date().toISOString()
          }, { onConflict: 'student_id,date,subject' });
          
        if (hasContact) {
          setSmsStatusMap(prev => ({ ...prev, [studentId]: { status: 'sending' } }));

          fetch('/api/sms/send-attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentName: student.name,
              contact: student.contact,
              eventMode: 'Check In',
              status: actionStatus,
              date: selectedDate
            })
          })
          .then(res => res.json())
          .then(async data => {
            const finalStatus: 'success' | 'error' = data.success ? 'success' : 'error';
            const errorMsg = data.error || undefined;
            setSmsStatusMap(prev => ({ ...prev, [studentId]: { status: finalStatus, message: errorMsg } }));

            await supabase
              .from('student_attendance')
              .update({
                topics: JSON.stringify({ sms_status: finalStatus, error_reason: errorMsg, updated_at: new Date().toISOString() })
              })
              .eq('student_id', studentId)
              .eq('date', selectedDate);
          })
          .catch(async err => {
            console.error("Error triggering SMS:", err);
            const errMsg = err.message || "Unknown error";
            setSmsStatusMap(prev => ({ ...prev, [studentId]: { status: 'error', message: errMsg } }));

            await supabase
              .from('student_attendance')
              .update({
                topics: JSON.stringify({ sms_status: 'error', error_reason: errMsg, updated_at: new Date().toISOString() })
              })
              .eq('student_id', studentId)
              .eq('date', selectedDate);
          });
        }
      }
      
      await loadDailyAttendance(selectedDate);
    } catch (e) {
      console.error(e);
    }
  };

  const handleResendSms = async (student: any, statusVal: string, checkInRec: any) => {
    if (!supabase || !student.contact) return;
    
    setSmsStatusMap(prev => ({ ...prev, [student.id]: { status: 'sending' } }));

    let timeStr: string | undefined = undefined;
    if (checkInRec) {
      const timestamp = checkInRec.scanned_at || checkInRec.created_at;
      if (timestamp) {
        try {
          timeStr = new Date(timestamp).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit'
          });
        } catch (e) {
          console.error("Error formatting check-in time", e);
        }
      }
    }

    try {
      const response = await fetch('/api/sms/send-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.name,
          contact: student.contact,
          eventMode: checkInRec?.subject === 'Check Out' ? 'Check Out' : 'Check In',
          status: statusVal,
          date: selectedDate,
          time: timeStr
        })
      });

      const data = await response.json();
      const finalStatus: 'success' | 'error' = data.success ? 'success' : 'error';
      const errorMsg = data.error || undefined;
      
      setSmsStatusMap(prev => ({ ...prev, [student.id]: { status: finalStatus, message: errorMsg } }));

      await supabase
        .from('student_attendance')
        .update({
          topics: JSON.stringify({ sms_status: finalStatus, error_reason: errorMsg, updated_at: new Date().toISOString() })
        })
        .eq('student_id', student.id)
        .eq('date', selectedDate);
    } catch (err: any) {
      console.error("Error resending SMS:", err);
      const errMsg = err.message || "Unknown error";
      setSmsStatusMap(prev => ({ ...prev, [student.id]: { status: 'error', message: errMsg } }));

      await supabase
        .from('student_attendance')
        .update({
          topics: JSON.stringify({ sms_status: 'error', error_reason: errMsg, updated_at: new Date().toISOString() })
        })
        .eq('student_id', student.id)
        .eq('date', selectedDate);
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
      if (actionStatus === 'Unmarked') {
        await supabase
          .from('staff_attendance')
          .delete()
          .eq('staff_id', staffId)
          .eq('date', selectedDate);
      } else {
        await supabase
          .from('staff_attendance')
          .upsert({
            staff_id: staffId,
            date: selectedDate,
            status: actionStatus,
            created_at: new Date().toISOString()
          }, { onConflict: 'staff_id,date' });
      }
      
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

  const handleGenerateReport = async () => {
    if (!supabase) return;
    setIsGeneratingReport(true);
    setReportError(null);

    try {
      // 1. Fetch attendance records in date range
      const { data: records, error: recordsErr } = await supabase
        .from('student_attendance')
        .select('*')
        .gte('date', reportFromDate)
        .lte('date', reportToDate);

      if (recordsErr) throw recordsErr;

      // 2. Fetch student profiles & details
      let currentStudents = studentList;
      if (!currentStudents || currentStudents.length === 0) {
        currentStudents = await api.getStudents();
        setStudentList(currentStudents);
      }

      let targetStudents = [...currentStudents].filter(s => {
        const status = (s.status || '').toLowerCase();
        return status !== 'deactive' && status !== 'graduated';
      });

      // Filter by Batch
      if (reportBatchId !== 'All') {
        targetStudents = targetStudents.filter(s => s.batch_id === reportBatchId);
      }

      // Filter by Transport
      if (reportTransport !== 'All') {
        targetStudents = targetStudents.filter(s => 
          reportTransport === 'Transport' ? s.transport_facilitated === true : !s.transport_facilitated
        );
      }

      if (targetStudents.length === 0) {
        throw new Error("No active students found matching the selected filters.");
      }

      // Map batch IDs to names
      let currentBatches = batches;
      if (!currentBatches || currentBatches.length === 0) {
        const loadedBatches = await api.getBatches();
        currentBatches = (loadedBatches as any[] || []);
        setBatches(currentBatches);
      }
      const batchMap = new Map(currentBatches.map(b => [b.id, b.name]));

      // 3. Process records
      const studentRecordsMap: Record<string, any[]> = {};
      (records || []).forEach(r => {
        if (!studentRecordsMap[r.student_id]) {
          studentRecordsMap[r.student_id] = [];
        }
        studentRecordsMap[r.student_id].push(r);
      });

      // Helper function to format date strings compactly as DD/MM without timezone issues
      const formatDateCompact = (dateStr: string) => {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          return `${parts[2]}/${parts[1]}`;
        }
        return dateStr;
      };

      // Calculate stats per student
      const processedRows = targetStudents.map((student, idx) => {
        const sRecords = studentRecordsMap[student.id] || [];
        
        let presents = 0;
        let absents = 0;
        let lates = 0;
        let excused = 0;
        const presentDates: string[] = [];
        const absentDates: string[] = [];

        // Sort student records chronologically by date
        const sortedSRecords = [...sRecords].sort((a, b) => (a.date || '').localeCompare(b.date || ''));

        sortedSRecords.forEach(r => {
          if (r.subject === 'Check Out') return;
          
          const compactDate = formatDateCompact(r.date);
          if (r.status === 'Present') {
            presents++;
            if (compactDate) presentDates.push(compactDate);
          } else if (r.status === 'Absent') {
            absents++;
            if (compactDate) absentDates.push(compactDate);
          } else if (r.status === 'Late') {
            lates++;
            if (compactDate) presentDates.push(compactDate + '(L)');
          } else if (r.status === 'Excused') {
            excused++;
          }
        });

        const totalMarked = presents + absents + lates + excused;
        const presentsWeight = presents + lates;
        const rate = totalMarked > 0 ? (presentsWeight / totalMarked) * 100 : 100;

        // Deduplicate dates to prevent duplicates from multiple session logs on the same day
        const uniquePresentDates = Array.from(new Set(presentDates));
        const uniqueAbsentDates = Array.from(new Set(absentDates));

        return {
          rank: idx + 1,
          id: student.id,
          name: student.name || "N/A",
          batch: batchMap.get(student.batch_id) || student.grade || "General",
          presents,
          absents,
          lates,
          excused,
          totalMarked,
          rate: Math.round(rate),
          presentDates: uniquePresentDates,
          absentDates: uniqueAbsentDates
        };
      });

      // Sort by attendance rate desc
      processedRows.sort((a, b) => {
        if (b.rate !== a.rate) return b.rate - a.rate;
        return a.name.localeCompare(b.name);
      });

      processedRows.forEach((row, i) => {
        row.rank = i + 1;
      });

      // Aggregate statistics
      const totalStudents = processedRows.length;
      const totalPresents = processedRows.reduce((sum, r) => sum + r.presents, 0);
      const totalAbsents = processedRows.reduce((sum, r) => sum + r.absents, 0);
      const totalLates = processedRows.reduce((sum, r) => sum + r.lates, 0);
      const totalExcused = processedRows.reduce((sum, r) => sum + r.excused, 0);
      const overallRate = totalStudents > 0 
        ? processedRows.reduce((sum, r) => sum + r.rate, 0) / totalStudents 
        : 0;

      // 4. Generate PDF with jsPDF
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      const primaryColor = [30, 41, 59];
      const secondaryColor = [79, 70, 229];
      const lightBg = [248, 250, 252];
      const borderTheme = [226, 232, 240];

      // Header line
      doc.setDrawColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.setLineWidth(1.5);
      doc.line(14, 15, 196, 15);

      // Title
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(18);
      doc.text("TRIYUGA OPERATIONS CONTROL", 14, 24);

      // Subtitle
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(100, 116, 139);
      doc.text("STUDENT ATTENDANCE PERFORMANCE REPORT", 14, 30);

      // Metadata
      doc.setFontSize(9);
      doc.setFont("Helvetica", "normal");
      doc.text(`Date Range: ${reportFromDate} to ${reportToDate}`, 14, 37);
      
      const genTimeStr = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'medium'
      }).format(new Date()) + " IST";
      doc.text(`Generated: ${genTimeStr}`, 14, 42);

      const activeBatchName = reportBatchId === "All" ? "All Batches" : (batchMap.get(reportBatchId) || reportBatchId);
      const activeTransportName = reportTransport === "All" ? "All Students" : reportTransport;
      doc.text(`Filters applied: Batch: ${activeBatchName} | Transport: ${activeTransportName}`, 14, 47);

      // Summary Card
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.setDrawColor(borderTheme[0], borderTheme[1], borderTheme[2]);
      doc.setLineWidth(0.5);
      doc.roundedRect(14, 52, 182, 22, 3, 3, "FD");

      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(10);
      doc.text("REPORT SUMMARY STATS", 18, 58);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.text(`Total Students: ${totalStudents}`, 18, 64);
      doc.text(`Total Presents: ${totalPresents}`, 18, 69);
      doc.text(`Total Absents: ${totalAbsents}`, 75, 64);
      doc.text(`Total Lates / Excused: ${totalLates} / ${totalExcused}`, 75, 69);

      // Attendance Rate Badge
      doc.setFillColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.roundedRect(145, 56, 45, 14, 2, 2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`${Math.round(overallRate)}%`, 167.5, 63, { align: "center" });
      doc.setFontSize(7);
      doc.text("AVG ATTENDANCE RATE", 167.5, 67, { align: "center" });

      // Table
      const tableHeaders = [["Rank", "Student ID", "Name", "Batch", "Presents", "Absents", "Lates", "Excused", "Present Dates", "Absent Dates", "Rate"]];
      const tableData = processedRows.map(r => [
        r.rank,
        r.id,
        r.name,
        r.batch,
        r.presents,
        r.absents,
        r.lates,
        r.excused,
        r.presentDates.length > 0 ? r.presentDates.join(', ') : '-',
        r.absentDates.length > 0 ? r.absentDates.join(', ') : '-',
        `${r.rate}%`
      ]);

      autoTable(doc, {
        startY: 79,
        head: tableHeaders,
        body: tableData,
        theme: "striped",
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          fontStyle: "bold",
          halign: "center"
        },
        columnStyles: {
          0: { halign: "center", cellWidth: 10 },
          1: { halign: "center", cellWidth: 20 },
          2: { halign: "left", fontStyle: "bold", cellWidth: 28 },
          3: { halign: "center", cellWidth: 22 },
          4: { halign: "center", textColor: [16, 185, 129], cellWidth: 12 },
          5: { halign: "center", textColor: [239, 68, 68], cellWidth: 12 },
          6: { halign: "center", textColor: [245, 158, 11], cellWidth: 10 },
          7: { halign: "center", textColor: [100, 116, 139], cellWidth: 11 },
          8: { halign: "left", fontSize: 6.5, textColor: [16, 185, 129] },
          9: { halign: "left", fontSize: 6.5, textColor: [239, 68, 68] },
          10: { halign: "center", fontStyle: "bold", textColor: [79, 70, 229], cellWidth: 12 }
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2.5
        },
        alternateRowStyles: {
          fillColor: [250, 250, 250]
        },
        didDrawPage: (data) => {
          const pageCount = doc.getNumberOfPages();
          doc.setFont("Helvetica", "normal");
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          
          const footerStr = `Page ${data.pageNumber} of ${pageCount}`;
          doc.text(footerStr, 196, 287, { align: "right" });
          doc.text("Triyuga Education Management System • Attendance Registry System", 14, 287);
        }
      });

      const filename = `Attendance_Report_${reportFromDate}_to_${reportToDate}.pdf`;
      doc.save(filename);
      setIsReportModalOpen(false);

    } catch (err: any) {
      console.error("Report Generation Error:", err);
      setReportError(err.message || "Failed to generate report.");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleGenerateSingleReport = async () => {
    if (!supabase || !singleReportStudent) return;
    setIsGeneratingSingleReport(true);
    setSingleReportError(null);

    try {
      // 1. Fetch attendance records in date range for this particular student
      const { data: records, error: recordsErr } = await supabase
        .from('student_attendance')
        .select('*')
        .eq('student_id', singleReportStudent.id)
        .gte('date', reportFromDate)
        .lte('date', reportToDate);

      if (recordsErr) throw recordsErr;

      // Filter out Check Out logs from general count but keep track of check-in and check-out logs for day-by-day table
      const dailyMap: Record<string, { checkIn: any; checkOut: any; mainRecord: any }> = {};

      (records || []).forEach(r => {
        const dateKey = r.date;
        if (!dailyMap[dateKey]) {
          dailyMap[dateKey] = { checkIn: null, checkOut: null, mainRecord: null };
        }
        
        if (r.subject === 'Check Out') {
          dailyMap[dateKey].checkOut = r;
        } else {
          // Check-in or general status record (e.g. Present, Absent, Late, Excused)
          dailyMap[dateKey].checkIn = r;
          dailyMap[dateKey].mainRecord = r;
        }
      });

      // chronological list of dates within the range
      const sortedDates = Object.keys(dailyMap).sort();

      let presents = 0;
      let absents = 0;
      let lates = 0;
      let excused = 0;

      sortedDates.forEach(date => {
        const dayData = dailyMap[date];
        const status = dayData.mainRecord?.status || 'Unmarked';
        if (status === 'Present') presents++;
        else if (status === 'Absent') absents++;
        else if (status === 'Late') lates++;
        else if (status === 'Excused') excused++;
      });

      const totalMarked = presents + absents + lates + excused;
      const presentsWeight = presents + lates;
      const rate = totalMarked > 0 ? (presentsWeight / totalMarked) * 100 : 100;

      // 2. Generate PDF with jsPDF and autoTable
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      const primaryColor = [30, 41, 59];
      const secondaryColor = [79, 70, 229];
      const lightBg = [248, 250, 252];
      const borderTheme = [226, 232, 240];

      // Header line
      doc.setDrawColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.setLineWidth(1.5);
      doc.line(14, 15, 196, 15);

      // Title
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(18);
      doc.text("TRIYUGA OPERATIONS CONTROL", 14, 24);

      // Subtitle
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(100, 116, 139);
      doc.text("INDIVIDUAL STUDENT ATTENDANCE REPORT", 14, 30);

      // Metadata / Student Information Card
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.setDrawColor(borderTheme[0], borderTheme[1], borderTheme[2]);
      doc.setLineWidth(0.5);
      doc.roundedRect(14, 35, 182, 32, 3, 3, "FD");

      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.text(singleReportStudent.name || "N/A", 18, 43);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Student ID: ${singleReportStudent.id}`, 18, 49);
      
      const batchName = batches.find(b => b.id === singleReportStudent.batch_id)?.name || singleReportStudent.grade || "General";
      doc.text(`Batch/Class: ${batchName}`, 18, 54);
      doc.text(`Transport: ${singleReportStudent.transport_facilitated ? 'School Bus Facilitated' : 'Private'}`, 18, 59);

      // Report Period & Generation info
      doc.text(`Date Range: ${reportFromDate} to ${reportToDate}`, 95, 43);
      const genTimeStr = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'medium'
      }).format(new Date()) + " IST";
      doc.text(`Generated: ${genTimeStr}`, 95, 49);
      doc.text("Recipient: Parents/Guardians Copy", 95, 54);

      // Scorecard summary boxes
      // Total Marked
      doc.setFillColor(243, 244, 246);
      doc.roundedRect(14, 71, 32, 16, 2, 2, "F");
      doc.setTextColor(55, 65, 81);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`${totalMarked}`, 30, 78, { align: "center" });
      doc.setFontSize(7);
      doc.text("TOTAL DAYS", 30, 83, { align: "center" });

      // Presents
      doc.setFillColor(240, 253, 244);
      doc.roundedRect(50, 71, 32, 16, 2, 2, "F");
      doc.setTextColor(22, 101, 52);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`${presents}`, 66, 78, { align: "center" });
      doc.setFontSize(7);
      doc.text("PRESENTS", 66, 83, { align: "center" });

      // Absents
      doc.setFillColor(254, 242, 242);
      doc.roundedRect(86, 71, 32, 16, 2, 2, "F");
      doc.setTextColor(153, 27, 27);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`${absents}`, 102, 78, { align: "center" });
      doc.setFontSize(7);
      doc.text("ABSENCES", 102, 83, { align: "center" });

      // Lates / Excused
      doc.setFillColor(255, 251, 235);
      doc.roundedRect(122, 71, 32, 16, 2, 2, "F");
      doc.setTextColor(146, 64, 14);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`${lates} / ${excused}`, 138, 78, { align: "center" });
      doc.setFontSize(7);
      doc.text("LATE / EXCUSED", 138, 83, { align: "center" });

      // Attendance Rate
      doc.setFillColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.roundedRect(158, 71, 38, 16, 2, 2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`${Math.round(rate)}%`, 177, 78, { align: "center" });
      doc.setFontSize(7);
      doc.text("RATE", 177, 83, { align: "center" });

      // Table
      const tableHeaders = [["Date", "Status", "Check In Time", "Check Out Time", "Marked By"]];
      const tableData = sortedDates.map(d => {
        const dayData = dailyMap[d];
        const status = dayData.mainRecord?.status || 'Unmarked';
        
        let inTime = "-";
        if (dayData.checkIn) {
          inTime = new Date(dayData.checkIn.scanned_at || dayData.checkIn.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
        
        let outTime = "-";
        if (dayData.checkOut) {
          outTime = new Date(dayData.checkOut.scanned_at || dayData.checkOut.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }

        const markedBy = dayData.mainRecord?.marked_by || dayData.checkIn?.marked_by || "-";

        return [
          new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
          status,
          inTime,
          outTime,
          markedBy
        ];
      });

      autoTable(doc, {
        startY: 94,
        head: tableHeaders,
        body: tableData.length > 0 ? tableData : [["No attendance recorded during this period.", "", "", "", ""]],
        theme: "striped",
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 9,
          fontStyle: "bold",
          halign: "center"
        },
        columnStyles: {
          0: { halign: "left", fontStyle: "bold", cellWidth: 45 },
          1: { halign: "center", fontStyle: "bold", cellWidth: 28 },
          2: { halign: "center", cellWidth: 32 },
          3: { halign: "center", cellWidth: 32 },
          4: { halign: "center" }
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2.5
        },
        alternateRowStyles: {
          fillColor: [250, 250, 250]
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 1) {
            const val = data.cell.raw;
            if (val === 'Present') {
              data.cell.styles.textColor = [16, 185, 129];
            } else if (val === 'Absent') {
              data.cell.styles.textColor = [239, 68, 68];
            } else if (val === 'Late') {
              data.cell.styles.textColor = [245, 158, 11];
            } else if (val === 'Excused') {
              data.cell.styles.textColor = [100, 116, 139];
            }
          }
        },
        didDrawPage: (data) => {
          const pageCount = doc.getNumberOfPages();
          doc.setFont("Helvetica", "normal");
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          
          const footerStr = `Page ${data.pageNumber} of ${pageCount}`;
          doc.text(footerStr, 196, 287, { align: "right" });
          doc.text(`Triyuga Education Management System • ${singleReportStudent.name || 'Student'} Attendance Performance`, 14, 287);
        }
      });

      // Use the exact student name in file download name! No renaming required!
      const formattedName = (singleReportStudent.name || "Student").trim().replace(/[^a-zA-Z0-9]/g, "_");
      const filename = `${formattedName}_Attendance_Report_${reportFromDate}_to_${reportToDate}.pdf`;
      doc.save(filename);
      setIsSingleReportModalOpen(false);

    } catch (err: any) {
      console.error("Single Student Report Generation Error:", err);
      setSingleReportError(err.message || "Failed to generate student report.");
    } finally {
      setIsGeneratingSingleReport(false);
    }
  };

  const handleGenerateBulkReports = async () => {
    if (!supabase || selectedStudentIds.length === 0) return;
    setIsGeneratingBulkReport(true);
    setBulkReportError(null);

    const selectedStudents = studentList.filter(s => selectedStudentIds.includes(s.id));
    const totalCount = selectedStudents.length;

    try {
      for (let i = 0; i < totalCount; i++) {
        const student = selectedStudents[i];
        setBulkProgress({ current: i + 1, total: totalCount, studentName: student.name || "Student" });

        // 1. Fetch attendance records in date range for this particular student
        const { data: records, error: recordsErr } = await supabase
          .from('student_attendance')
          .select('*')
          .eq('student_id', student.id)
          .gte('date', reportFromDate)
          .lte('date', reportToDate);

        if (recordsErr) throw recordsErr;

        const dailyMap: Record<string, { checkIn: any; checkOut: any; mainRecord: any }> = {};

        (records || []).forEach(r => {
          const dateKey = r.date;
          if (!dailyMap[dateKey]) {
            dailyMap[dateKey] = { checkIn: null, checkOut: null, mainRecord: null };
          }
          
          if (r.subject === 'Check Out') {
            dailyMap[dateKey].checkOut = r;
          } else {
            dailyMap[dateKey].checkIn = r;
            dailyMap[dateKey].mainRecord = r;
          }
        });

        const sortedDates = Object.keys(dailyMap).sort();

        let presents = 0;
        let absents = 0;
        let lates = 0;
        let excused = 0;

        sortedDates.forEach(date => {
          const dayData = dailyMap[date];
          const status = dayData.mainRecord?.status || 'Unmarked';
          if (status === 'Present') presents++;
          else if (status === 'Absent') absents++;
          else if (status === 'Late') lates++;
          else if (status === 'Excused') excused++;
        });

        const totalMarked = presents + absents + lates + excused;
        const presentsWeight = presents + lates;
        const rate = totalMarked > 0 ? (presentsWeight / totalMarked) * 100 : 100;

        // 2. Generate PDF with jsPDF and autoTable
        const doc = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: "a4"
        });

        const primaryColor = [30, 41, 59];
        const secondaryColor = [79, 70, 229];
        const lightBg = [248, 250, 252];
        const borderTheme = [226, 232, 240];

        // Header line
        doc.setDrawColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
        doc.setLineWidth(1.5);
        doc.line(14, 15, 196, 15);

        // Title
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(18);
        doc.text("TRIYUGA OPERATIONS CONTROL", 14, 24);

        // Subtitle
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(11);
        doc.setTextColor(100, 116, 139);
        doc.text("INDIVIDUAL STUDENT ATTENDANCE REPORT", 14, 30);

        // Metadata / Student Information Card
        doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
        doc.setDrawColor(borderTheme[0], borderTheme[1], borderTheme[2]);
        doc.setLineWidth(0.5);
        doc.roundedRect(14, 35, 182, 32, 3, 3, "FD");

        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(12);
        doc.text(student.name || "N/A", 18, 43);

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text(`Student ID: ${student.id}`, 18, 49);
        
        const batchName = batches.find(b => b.id === student.batch_id)?.name || student.grade || "General";
        doc.text(`Batch/Class: ${batchName}`, 18, 54);
        doc.text(`Transport: ${student.transport_facilitated ? 'School Bus Facilitated' : 'Private'}`, 18, 59);

        // Report Period & Generation info
        doc.text(`Date Range: ${reportFromDate} to ${reportToDate}`, 95, 43);
        const genTimeStr = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'medium'
        }).format(new Date()) + " IST";
        doc.text(`Generated: ${genTimeStr}`, 95, 49);
        doc.text("Recipient: Parents/Guardians Copy", 95, 54);

        // Scorecard summary boxes
        // Total Marked
        doc.setFillColor(243, 244, 246);
        doc.roundedRect(14, 71, 32, 16, 2, 2, "F");
        doc.setTextColor(55, 65, 81);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(11);
        doc.text(`${totalMarked}`, 30, 78, { align: "center" });
        doc.setFontSize(7);
        doc.text("TOTAL DAYS", 30, 83, { align: "center" });

        // Presents
        doc.setFillColor(240, 253, 244);
        doc.roundedRect(50, 71, 32, 16, 2, 2, "F");
        doc.setTextColor(22, 101, 52);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(11);
        doc.text(`${presents}`, 66, 78, { align: "center" });
        doc.setFontSize(7);
        doc.text("PRESENTS", 66, 83, { align: "center" });

        // Absents
        doc.setFillColor(254, 242, 242);
        doc.roundedRect(86, 71, 32, 16, 2, 2, "F");
        doc.setTextColor(153, 27, 27);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(11);
        doc.text(`${absents}`, 102, 78, { align: "center" });
        doc.setFontSize(7);
        doc.text("ABSENCES", 102, 83, { align: "center" });

        // Lates / Excused
        doc.setFillColor(255, 251, 235);
        doc.roundedRect(122, 71, 32, 16, 2, 2, "F");
        doc.setTextColor(146, 64, 14);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(11);
        doc.text(`${lates} / ${excused}`, 138, 78, { align: "center" });
        doc.setFontSize(7);
        doc.text("LATE / EXCUSED", 138, 83, { align: "center" });

        // Attendance Rate
        doc.setFillColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
        doc.roundedRect(158, 71, 38, 16, 2, 2, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(11);
        doc.text(`${Math.round(rate)}%`, 177, 78, { align: "center" });
        doc.setFontSize(7);
        doc.text("RATE", 177, 83, { align: "center" });

        // Table
        const tableHeaders = [["Date", "Status", "Check In Time", "Check Out Time", "Marked By"]];
        const tableData = sortedDates.map(d => {
          const dayData = dailyMap[d];
          const status = dayData.mainRecord?.status || 'Unmarked';
          
          let inTime = "-";
          if (dayData.checkIn) {
            inTime = new Date(dayData.checkIn.scanned_at || dayData.checkIn.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          }
          
          let outTime = "-";
          if (dayData.checkOut) {
            outTime = new Date(dayData.checkOut.scanned_at || dayData.checkOut.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          }

          const markedBy = dayData.mainRecord?.marked_by || dayData.checkIn?.marked_by || "-";

          return [
            new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
            status,
            inTime,
            outTime,
            markedBy
          ];
        });

        autoTable(doc, {
          startY: 94,
          head: tableHeaders,
          body: tableData.length > 0 ? tableData : [["No attendance recorded during this period.", "", "", "", ""]],
          theme: "striped",
          headStyles: {
            fillColor: [30, 41, 59],
            textColor: [255, 255, 255],
            fontSize: 9,
            fontStyle: "bold",
            halign: "center"
          },
          columnStyles: {
            0: { halign: "left", fontStyle: "bold", cellWidth: 45 },
            1: { halign: "center", fontStyle: "bold", cellWidth: 28 },
            2: { halign: "center", cellWidth: 32 },
            3: { halign: "center", cellWidth: 32 },
            4: { halign: "center" }
          },
          styles: {
            fontSize: 8.5,
            cellPadding: 2.5
          },
          alternateRowStyles: {
            fillColor: [250, 250, 250]
          },
          didParseCell: (data) => {
            if (data.section === 'body' && data.column.index === 1) {
              const val = data.cell.raw;
              if (val === 'Present') {
                data.cell.styles.textColor = [16, 185, 129];
              } else if (val === 'Absent') {
                data.cell.styles.textColor = [239, 68, 68];
              } else if (val === 'Late') {
                data.cell.styles.textColor = [245, 158, 11];
              } else if (val === 'Excused') {
                data.cell.styles.textColor = [100, 116, 139];
              }
            }
          },
          didDrawPage: (data) => {
            const pageCount = doc.getNumberOfPages();
            doc.setFont("Helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(148, 163, 184);
            
            const footerStr = `Page ${data.pageNumber} of ${pageCount}`;
            doc.text(footerStr, 196, 287, { align: "right" });
            doc.text(`Triyuga Education Management System • ${student.name || 'Student'} Attendance Performance`, 14, 287);
          }
        });

        const formattedName = (student.name || "Student").trim().replace(/[^a-zA-Z0-9]/g, "_");
        const filename = `${formattedName}_Attendance_Report_${reportFromDate}_to_${reportToDate}.pdf`;
        doc.save(filename);

        // tiny wait to allow smooth browser downloads
        await new Promise(resolve => setTimeout(resolve, 250));
      }

      setIsBulkReportModalOpen(false);
      setSelectedStudentIds([]);
    } catch (err: any) {
      console.error("Bulk Student Report Generation Error:", err);
      setBulkReportError(err.message || "Failed to generate bulk reports.");
    } finally {
      setIsGeneratingBulkReport(false);
      setBulkProgress(null);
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
    const timeMap: Record<string, string> = {};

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
      timeMap[r.student_id] = r.scanned_at || r.created_at;
    });

    const present = generalRecords.filter(r => r.status === 'Present').length;
    const absent = generalRecords.filter(r => r.status === 'Absent').length;
    const late = generalRecords.filter(r => r.status === 'Late').length;
    const excused = generalRecords.filter(r => r.status === 'Excused').length;
    const markedCount = present + absent + late + excused;
    const unmarked = Math.max(0, total - markedCount);
    const rate = total > 0 ? (present / total) * 100 : 0;

    return { total, present, absent, late, excused, unmarked, rate, recordsMap, checkOutMap, timeMap };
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

  const smsCounts = useMemo(() => {
    let sent = 0;
    let failed = 0;
    let sending = 0;
    (Object.values(smsStatusMap) as any[]).forEach(item => {
      if (item && item.status === 'success') sent++;
      else if (item && item.status === 'error') failed++;
      else if (item && item.status === 'sending') sending++;
    });
    return { sent, failed, sending };
  }, [smsStatusMap]);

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

    if (studentSmsFilter !== "All") {
      filtered = filtered.filter((s: any) => {
        const smsInfo = smsStatusMap[s.id];
        if (studentSmsFilter === "Sent") return smsInfo?.status === 'success';
        if (studentSmsFilter === "Failed") return smsInfo?.status === 'error';
        if (studentSmsFilter === "Sending") return smsInfo?.status === 'sending';
        if (studentSmsFilter === "No SMS") return !smsInfo;
        return true;
      });
    }

    const searchLower = attendanceSearch.toLowerCase().trim();
    if (searchLower !== '') {
      filtered = filtered.filter((s: any) => 
        (s.name?.toLowerCase() || "").includes(searchLower) ||
        (s.id?.toLowerCase() || "").includes(searchLower)
      );
    }
    
    if (studentSort === "Latest First") {
      filtered.sort((a: any, b: any) => {
        const timeA = attendanceBreakdown.timeMap[a.id] || "0";
        const timeB = attendanceBreakdown.timeMap[b.id] || "0";
        return new Date(timeB).getTime() - new Date(timeA).getTime();
      });
    }

    return filtered;
  }, [studentList, attendanceSearch, studentStatusFilter, studentTransportFilter, studentBatchFilter, studentSmsFilter, smsStatusMap, attendanceBreakdown, studentSort]);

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

  const loadAttendanceData = async (dateStr: string) => {
    if (!supabase) return;
    setAttendanceLoading(true);
    setStaffAttendanceLoading(true);
    setError(null);

    try {
      const [
        students, 
        staff, 
        holidaysData,
        studentAtt,
        staffAtt,
        batchesData
      ] = await Promise.all([
        api.getStudents(),
        api.getStaff(),
        supabase.from('holidays').select('*'),
        supabase.from('student_attendance').select('*').eq('date', dateStr),
        supabase.from('staff_attendance').select('*').eq('date', dateStr),
        api.getBatches()
      ]);

      setHolidays(holidaysData.data || []);
      const loadedStudentAtt = studentAtt.data || [];
      setAttendanceRecords(loadedStudentAtt);
      setSmsStatusMap(parseSmsStatusMapFromRecords(loadedStudentAtt));
      setStaffAttendanceRecords(staffAtt.data || []);
      setStudentList(students);
      setFullStaffList(staff);
      setBatches(batchesData as any[] || []);
    } catch (err: any) {
      console.error("Attendance Load Error:", err);
      setError(err.message || "Failed to load attendance directory.");
    } finally {
      setLoading(false);
      setAttendanceLoading(false);
      setStaffAttendanceLoading(false);
    }
  };

  useEffect(() => {
    loadAttendanceData(selectedDate);
    loadHolidays();
    loadAlertSettings();
  }, [selectedDate]);

  const loadAlertSettings = async () => {
    try {
      const val = await api.getSettings('sms_alerts_enabled');
      setAlertsEnabled(val !== false); // default to true

      const hourVal = await api.getSettings('attendance_auto_absent_hour');
      if (hourVal !== null && hourVal !== undefined) {
        setAutoAbsentHour(parseInt(hourVal, 10));
      } else {
        setAutoAbsentHour(20); // default to 8:00 PM (20:00)
      }

      const phoneIdVal = await api.getSettings('whatsapp_overdue_phone_number_id');
      if (phoneIdVal !== null && phoneIdVal !== undefined) {
        setOverduePhoneId(phoneIdVal);
      }
    } catch (err) {
      console.error("Failed to load alert settings", err);
    }
  };

  const toggleAlerts = async () => {
    setIsAlertsToggling(true);
    try {
      const newValue = !alertsEnabled;
      await api.saveSettings('sms_alerts_enabled', newValue);
      setAlertsEnabled(newValue);
    } catch (err) {
      console.error("Failed to toggle alerts", err);
    } finally {
      setIsAlertsToggling(false);
    }
  };

  const updateAutoAbsentHour = async (newHour: number) => {
    setIsHourUpdating(true);
    try {
      await api.saveSettings('attendance_auto_absent_hour', newHour);
      setAutoAbsentHour(newHour);
    } catch (err) {
      console.error("Failed to update auto-absent hour", err);
    } finally {
      setIsHourUpdating(false);
    }
  };

  const updateOverduePhoneId = async (newVal: string) => {
    setIsPhoneIdUpdating(true);
    try {
      await api.saveSettings('whatsapp_overdue_phone_number_id', newVal);
      setOverduePhoneId(newVal);
    } catch (err) {
      console.error("Failed to update overdue phone number ID", err);
    } finally {
      setIsPhoneIdUpdating(false);
    }
  };

  useAutoRefresh(() => {
    loadAttendanceData(selectedDate);
  }, ['students', 'student_profiles']);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center bg-transparent">
        <div className="glass-card rounded-[24px] px-10 py-8 flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div className="absolute h-16 w-16 rounded-full border-3 border-[#234B8C]/15 border-t-[#234B8C] animate-spin" />
            <LogoLoader className="w-9 h-9 animate-pulse text-[#234B8C]" />
          </div>
          <span className="text-xs font-semibold tracking-wider uppercase mt-6 text-slate-600">Loading Attendance Register...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="desktop-page-title">Attendance</h1>
          <p className="text-sm text-slate-500 mt-1">Daily biometric logs, SMS alerts, and performance reports</p>
        </div>
      </div>

      {/* Apple Desktop Operations Control Bar */}
      <div className="relative z-30 rounded-[16px] p-4 sm:p-5 glass-card overflow-hidden">
        <div className="relative flex flex-wrap items-center justify-center xl:justify-between gap-3.5">
          {/* Live Clock Display (IST Focus) */}
          <div className="flex items-center gap-3 px-4 py-2.5 bg-white/60 border border-white/85 rounded-[14px] shadow-[inset_0_1px_0_#ffffff]">
            <Clock className="h-4 w-4 text-[#234B8C] shrink-0" />
            <div className="flex flex-col">
              <span className="text-[9px] font-semibold uppercase text-slate-500 tracking-wider">Live System Time</span>
              <span className="text-sm font-mono font-bold text-slate-900 tabular-nums-metric">
                {new Intl.DateTimeFormat('en-US', {
                  timeZone: 'Asia/Kolkata',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true
                }).format(currentTime)} <span className="text-[9px] font-semibold text-[#234B8C] uppercase ml-1">IST</span>
              </span>
            </div>
          </div>

          {/* Date Capsule Switcher */}
          <div className="flex items-center gap-1.5 bg-white/60 border border-white/85 rounded-[14px] p-1.5 shadow-[inset_0_1px_0_#ffffff]">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => adjustDate(-1)} 
              className="h-8 w-8 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-[10px]"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            
            <div className="flex items-center gap-2 font-mono font-semibold text-xs text-slate-800 px-2 tabular-nums-metric">
              <input 
                type="date" 
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent border-none text-xs font-bold font-mono focus:outline-none focus:ring-0 text-slate-900 cursor-pointer p-0 w-[115px] hover:text-[#234B8C] transition-colors tabular-nums-metric"
              />
              {isToday && (
                <span className="bg-[#234B8C]/15 text-[#234B8C] border border-[#234B8C]/30 text-[9px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                  Today
                </span>
              )}
            </div>

            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => adjustDate(1)} 
              className="h-8 w-8 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-[10px]"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* SMS Alerts Toggle */}
          <div className="flex items-center gap-3 px-4 py-2 bg-white/60 border border-white/85 rounded-[14px] shadow-[inset_0_1px_0_#ffffff]">
            <div className="flex flex-col">
              <span className="text-[9px] font-semibold uppercase text-slate-500 tracking-wider">SMS Alerts</span>
              <span className={`text-xs font-bold tracking-tight ${alertsEnabled ? 'text-[#047857]' : 'text-[#be123c]'}`}>
                {alertsEnabled ? 'Active' : 'Disabled'}
              </span>
            </div>
            <button
              onClick={toggleAlerts}
              disabled={isAlertsToggling}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border border-white/60 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] focus:outline-none focus:ring-2 focus:ring-[#234B8C]/30 active:scale-[0.95] active:duration-100 ${alertsEnabled ? 'bg-emerald-500 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]' : 'bg-slate-300/80'}`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${alertsEnabled ? 'translate-x-5' : 'translate-x-0'}`}
              />
            </button>
          </div>

          {/* Auto Absent Time Selector */}
          <div className="flex items-center gap-3 px-4 py-2 bg-white/60 border border-white/85 rounded-[14px] shadow-[inset_0_1px_0_#ffffff]">
            <div className="flex flex-col">
              <span className="text-[9px] font-semibold uppercase text-slate-500 tracking-wider font-sans">Auto-Absent Mark Time</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <select
                  value={autoAbsentHour}
                  onChange={(e) => updateAutoAbsentHour(parseInt(e.target.value, 10))}
                  disabled={isHourUpdating}
                  className="bg-transparent border-none text-xs font-bold text-slate-900 p-0 pr-5 focus:outline-none focus:ring-0 cursor-pointer hover:text-[#234B8C] transition-colors tabular-nums-metric"
                >
                  <option value={8}>08:00 AM</option>
                  <option value={9}>09:00 AM</option>
                  <option value={10}>10:00 AM</option>
                  <option value={11}>11:00 AM</option>
                  <option value={12}>12:00 PM</option>
                  <option value={13}>01:00 PM</option>
                  <option value={14}>02:00 PM</option>
                  <option value={15}>03:00 PM</option>
                  <option value={16}>04:00 PM</option>
                  <option value={17}>05:00 PM</option>
                  <option value={18}>06:00 PM</option>
                  <option value={19}>07:00 PM</option>
                  <option value={20}>08:00 PM</option>
                  <option value={21}>09:00 PM</option>
                  <option value={22}>10:00 PM</option>
                  <option value={23}>11:00 PM</option>
                </select>
                <span className="text-[9px] font-semibold text-[#234B8C] bg-[#234B8C]/10 px-1.5 py-0.5 rounded-full">IST</span>
              </div>
            </div>
          </div>

          {/* Overdue WA Phone ID Input */}
          <div className="flex items-center gap-3 px-4 py-2 bg-white/60 border border-white/85 rounded-[14px] shadow-[inset_0_1px_0_#ffffff]">
            <div className="flex flex-col">
              <span className="text-[9px] font-semibold uppercase text-slate-500 tracking-wider font-sans">Overdue WA Phone ID</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <input
                  type="text"
                  placeholder="System Default"
                  value={overduePhoneId}
                  onChange={(e) => updateOverduePhoneId(e.target.value)}
                  disabled={isPhoneIdUpdating}
                  className="bg-transparent border-none text-xs font-mono font-bold text-slate-900 p-0 focus:outline-none focus:ring-0 cursor-text w-28 hover:text-[#234B8C] focus:text-[#234B8C] transition-colors tabular-nums-metric"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Spatial Glass Attendance Container */}
      <div className="w-full relative z-10">
        <Card className="rounded-[24px] overflow-hidden glass-card flex flex-col">
            <Tabs defaultValue="students" className="w-full">
              {/* Top Segmented Trough Bar (z-30 so controls stay elevated) */}
              <div className="relative z-30 bg-slate-50/90 border-b border-slate-200/75 px-6 py-4 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
                <TabsList className="glass-trough flex self-start gap-1">
                  <TabsTrigger 
                    value="students" 
                    className="glass-trough-pill text-xs font-semibold px-5 py-2 uppercase tracking-wider whitespace-nowrap shrink-0"
                  >
                    Student Roster
                  </TabsTrigger>
                  <TabsTrigger 
                    value="staff" 
                    className="glass-trough-pill text-xs font-semibold px-5 py-2 uppercase tracking-wider whitespace-nowrap shrink-0"
                  >
                    Staff Directory
                  </TabsTrigger>
                </TabsList>

                {/* Performance Rate Gauge & Report Button Group */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 self-stretch sm:self-auto">
                  {/* Attendance Report Button */}
                  <Button
                    onClick={() => setIsReportModalOpen(true)}
                    className="rounded-full px-5 py-2.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer self-stretch sm:self-auto whitespace-nowrap shrink-0"
                  >
                    <FileText className="h-4 w-4" />
                    Attendance Report
                  </Button>

                  {/* Performance Rate Gauge */}
                  <div className="flex items-center gap-3 bg-white/65 border border-white/85 rounded-[14px] px-4 py-2 shadow-[inset_0_1px_0_#ffffff] self-stretch sm:self-auto">
                    <div className="relative h-9 w-9 flex items-center justify-center">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                        <path
                          className="text-slate-200/80"
                          strokeWidth="3"
                          stroke="currentColor"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                        <path
                          className="text-[#234B8C] transition-[stroke-dasharray] duration-500"
                          strokeDasharray={`${attendanceBreakdown.rate}, 100`}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          stroke="currentColor"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                      </svg>
                      <span className="absolute text-[10px] font-bold text-slate-900 tabular-nums-metric">{Math.round(attendanceBreakdown.rate)}%</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] font-semibold uppercase text-slate-500 tracking-wider">Present Rate</span>
                      <span className="text-xs font-semibold text-slate-800">Roster Health Index</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Student Tab Content */}
              <TabsContent value="students" className="p-0 m-0">
                <CardContent className="p-6">
                  
                  {/* 6-Column Interactive Spatial Glass KPI Grid (z-10) */}
                  <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 mb-6">
                    {[
                      { label: "Admitted", value: attendanceBreakdown.total, textClass: "text-[#234B8C]", filter: "All" },
                      { label: "Present", value: attendanceBreakdown.present, textClass: "text-[#047857]", filter: "Present" },
                      { label: "Absent", value: attendanceBreakdown.absent, textClass: "text-[#be123c]", filter: "Absent" },
                      { label: "Late Arrival", value: attendanceBreakdown.late, textClass: "text-[#b45309]", filter: "Late" },
                      { label: "Excused", value: attendanceBreakdown.excused, textClass: "text-[#0369a1]", filter: "Excused" },
                      { label: "Unmarked", value: attendanceBreakdown.unmarked, textClass: "text-slate-600", filter: "Unmarked" },
                    ].map((item) => {
                      const isActive = studentStatusFilter === item.filter;
                      return (
                        <div 
                          key={item.label} 
                          onClick={() => setStudentStatusFilter(item.filter)}
                          className={cn(
                            "group relative rounded-[16px] p-4 flex flex-col justify-between cursor-pointer glass-card glass-card-interactive select-none",
                            isActive && "ring-2 ring-[#234B8C] bg-white"
                          )}
                        >
                          <span className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider leading-none">{item.label}</span>
                          <div className="flex items-baseline justify-between mt-4">
                            <span className={cn("text-2xl font-bold tabular-nums-metric", item.textClass)}>{item.value}</span>
                            <span className="text-[9.5px] font-medium text-slate-400 opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 transition-opacity duration-150">Filter →</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Interactive Student Log Container */}
                  <div className="rounded-[24px] overflow-hidden bg-slate-50/60 border border-slate-200/75">
                    {/* Sticky / Elevated Filter Bar (z-30 Guardrail) */}
                    <div className="relative z-30 p-5 border-b border-slate-200/75 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-slate-50/95">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Interactive Student Log</span>
                        {currentHoliday && (
                          <Badge variant="warning" className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
                            <PartyPopper className="h-3.5 w-3.5 mr-1" /> {currentHoliday.reason || 'HOLIDAY'}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
                        <select 
                          value={studentBatchFilter} 
                          onChange={(e) => setStudentBatchFilter(e.target.value)}
                          className="text-xs h-9 px-3 rounded-[10px] glass-input font-semibold text-slate-700 max-w-[160px] truncate cursor-pointer"
                        >
                          <option value="All">All Batches</option>
                          {batches.map(b => (
                            <option key={b.id} value={b.id}>{b.name}</option>
                          ))}
                        </select>
                        <select 
                          value={studentTransportFilter} 
                          onChange={(e) => setStudentTransportFilter(e.target.value)}
                          className="text-xs h-9 px-3 rounded-[10px] glass-input font-semibold text-slate-700 max-w-[160px] truncate cursor-pointer"
                        >
                          <option value="All">All Transport</option>
                          <option value="Transport">Using Transport</option>
                          <option value="No Transport">No Transport</option>
                        </select>
                        <select 
                          value={studentSmsFilter} 
                          onChange={(e) => setStudentSmsFilter(e.target.value)}
                          className={cn(
                            "text-xs h-9 px-3 rounded-[10px] glass-input font-semibold max-w-[185px] truncate cursor-pointer tabular-nums-metric",
                            studentSmsFilter === "Sent" ? "text-[#047857]" :
                            studentSmsFilter === "Failed" ? "text-[#be123c]" :
                            studentSmsFilter === "Sending" ? "text-[#0369a1]" :
                            "text-slate-700"
                          )}
                        >
                          <option value="All">All SMS Status</option>
                          <option value="Sent">SMS Sent ({smsCounts.sent})</option>
                          <option value="Failed">SMS Failed ({smsCounts.failed})</option>
                          <option value="Sending">Sending SMS ({smsCounts.sending})</option>
                          <option value="No SMS">No SMS Dispatched</option>
                        </select>
                        <select 
                          value={studentSort} 
                          onChange={(e) => setStudentSort(e.target.value)}
                          className="text-xs h-9 px-3 rounded-[10px] glass-input font-semibold text-slate-700 max-w-[160px] truncate cursor-pointer"
                        >
                          <option value="Default">Default Order</option>
                          <option value="Latest First">Latest First</option>
                        </select>
                        {filteredAttendanceStudents.length > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              const visibleIds = filteredAttendanceStudents.map(s => s.id);
                              const allSelected = visibleIds.every(id => selectedStudentIds.includes(id));
                              if (allSelected) {
                                setSelectedStudentIds(prev => prev.filter(id => !visibleIds.includes(id)));
                              } else {
                                setSelectedStudentIds(prev => {
                                  const newIds = [...prev];
                                  visibleIds.forEach(id => {
                                    if (!newIds.includes(id)) newIds.push(id);
                                  });
                                  return newIds;
                                });
                              }
                            }}
                            className="text-[11px] font-semibold h-9 px-3.5 rounded-[10px] glass-input text-slate-700 hover:text-slate-900 cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            {filteredAttendanceStudents.every(s => selectedStudentIds.includes(s.id)) ? "Deselect All" : "Select All"}
                          </Button>
                        )}
                        
                        <div className="relative flex-1 sm:flex-initial sm:w-64">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="Search by name or ID..."
                            value={attendanceSearch}
                            onChange={(e) => setAttendanceSearch(e.target.value)}
                            className="w-full text-xs h-9 pl-9 pr-3 rounded-[10px] glass-input font-medium text-slate-900 placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bulk Actions Banner */}
                    {selectedStudentIds.length > 0 && (
                      <div 
                        data-edge="top"
                        className="apple-toast bg-[#234B8C]/10 border-b border-slate-200/75 px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 overflow-hidden"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="h-5 w-5 bg-[#234B8C] rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-xs tabular-nums-metric">
                            {selectedStudentIds.length}
                          </div>
                          <span className="text-xs font-semibold text-slate-800">
                            Students selected for bulk individual reports
                          </span>
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentIds([])}
                            className="apple-pressable flex-1 sm:flex-none text-slate-600 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/80 text-xs font-semibold rounded-full h-8 px-4 transition-colors duration-150 cursor-pointer"
                          >
                            Clear
                          </button>
                          <Button
                            size="sm"
                            onClick={() => setIsBulkReportModalOpen(true)}
                            className="flex-1 sm:flex-none rounded-full h-8 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Generate Bulk PDF Reports
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Student Roster Rows */}
                    <div className="relative z-10 max-h-[580px] overflow-y-auto p-3.5 space-y-2">
                      {attendanceLoading ? (
                        <div className="p-16 text-center text-slate-500 animate-pulse text-xs font-semibold uppercase tracking-wider">Synchronizing Roster...</div>
                      ) : filteredAttendanceStudents.length === 0 ? (
                        <div className="p-16 text-center text-slate-500 text-xs font-semibold uppercase tracking-wider">No matching active students found.</div>
                      ) : filteredAttendanceStudents.map((student) => {
                        const status = attendanceBreakdown.recordsMap[student.id] || 'Unmarked';
                        const studentRecords = attendanceRecords.filter(r => r.student_id === student.id);
                        const checkInRec = studentRecords.find(r => r.subject === 'Check In' || r.subject === 'General' || !r.subject);
                        const checkOutRec = studentRecords.find(r => r.subject === 'Check Out');

                        let badgeVariant: any = "secondary";
                        if (status === "Present") badgeVariant = "success";
                        else if (status === "Absent") badgeVariant = "destructive";
                        else if (status === "Late") badgeVariant = "warning";
                        else if (status === "Excused") badgeVariant = "info";

                        return (
                          <div 
                            key={student.id} 
                            className="glass-row p-3.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                          >
                            {/* Profile details & Info */}
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              <input 
                                type="checkbox"
                                checked={selectedStudentIds.includes(student.id)}
                                onChange={(e) => {
                                  const isChecked = e.target.checked;
                                  setSelectedStudentIds(prev => 
                                    isChecked 
                                      ? [...prev, student.id] 
                                      : prev.filter(id => id !== student.id)
                                  );
                                }}
                                className="h-4.5 w-4.5 rounded-[6px] border-slate-300 text-[#234B8C] focus:ring-[#234B8C] cursor-pointer shrink-0 transition-colors accent-[#234B8C]"
                              />
                              <div className="relative h-10 w-10 rounded-[12px] bg-white/80 border border-white flex items-center justify-center font-bold text-xs text-[#234B8C] shrink-0 shadow-xs overflow-hidden">
                                {student.photo_url && student.photo_url !== "" && student.photo_url !== "null" && student.photo_url !== "undefined" ? (
                                  <img 
                                    src={student.photo_url} 
                                    alt={student.name || "Student"} 
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  student.name ? student.name.split(' ').map((n: string) => n[0]).join('').substring(0,2) : 'S'
                                )}
                              </div>
                              
                              <div className="min-w-0 flex flex-col justify-center gap-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <button
                                    onClick={() => setSelectedStudentPopup({ student, checkInRec, checkOutRec, status, date: selectedDate })}
                                    className="text-[13px] font-semibold text-slate-900 hover:text-[#234B8C] text-left leading-tight focus:outline-none flex items-center gap-2 transition-colors cursor-pointer"
                                    title="Click to view detailed biometric log details"
                                  >
                                    <span>{student.name}</span>
                                    <span className="text-[10px] font-semibold text-[#234B8C] bg-[#234B8C]/10 hover:bg-[#234B8C]/18 px-2 py-0.5 rounded-full flex items-center gap-1 border border-[#234B8C]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-colors">
                                      <Info className="h-2.5 w-2.5 shrink-0" /> Log
                                    </span>
                                  </button>
                                  {smsStatusMap[student.id] && (
                                    <div 
                                      className="flex items-center gap-1 text-[10px] font-medium text-slate-500"
                                      title={smsStatusMap[student.id].message || undefined}
                                    >
                                      <span aria-hidden="true">·</span>
                                      {smsStatusMap[student.id].status === 'sending' && (
                                        <><Send className="h-2.5 w-2.5 text-[#0369a1] animate-pulse" /><span className="text-[#0369a1]">Sending...</span></>
                                      )}
                                      {smsStatusMap[student.id].status === 'success' && (
                                        <><CheckCircle2 className="h-2.5 w-2.5 text-[#047857]" /><span className="text-[#047857]">SMS Sent</span></>
                                      )}
                                      {smsStatusMap[student.id].status === 'error' && (
                                        <><AlertCircle className="h-2.5 w-2.5 text-[#be123c]" /><span className="text-[#be123c]">SMS Failed</span></>
                                      )}
                                    </div>
                                  )}
                                  {student.contact && status !== 'Unmarked' && smsStatusMap[student.id]?.status !== 'sending' && (
                                    <button
                                      onClick={() => handleResendSms(student, status, checkInRec)}
                                      className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/80 hover:bg-white text-[#234B8C] border border-slate-200/80 transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap apple-pressable"
                                      title="Resend Attendance Message (shows actual check-in time)"
                                    >
                                      <Send className="h-2.5 w-2.5 shrink-0" />
                                      <span>Resend SMS</span>
                                    </button>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-500 font-mono font-medium tabular-nums-metric block leading-none">{student.id}</span>
                              </div>
                            </div>

                            {/* Actions Controls (Status buttons & Logistics) */}
                            <div className="flex items-center justify-between md:justify-end gap-3.5 shrink-0">
                              {/* Transport Facilitation Capsule widget */}
                              <button
                                onClick={() => handleToggleTransport(student.id, student.transport_facilitated || false)}
                                title={student.transport_facilitated ? "Using School Bus Transport" : "Self/Private Transport"}
                                className={cn(
                                  "h-8 px-3 rounded-full border flex items-center gap-1.5 transition-colors text-xs font-semibold cursor-pointer apple-pressable",
                                  student.transport_facilitated 
                                    ? "glass-toggle-l" 
                                    : "bg-white/60 text-slate-400 border-slate-200/80 hover:text-slate-600 hover:bg-white"
                                )}
                              >
                                <Bus className="h-3.5 w-3.5" />
                                <span className="text-[10px] uppercase font-semibold tracking-wider hidden sm:inline">Bus</span>
                              </button>

                              {/* Selected Status Indicator badge & checkout timestamp */}
                              <div className="flex flex-col items-end justify-center gap-1 min-w-[74px]">
                                <Badge variant={badgeVariant} className="text-[10px] font-semibold uppercase px-2.5 py-0.5 w-[72px] justify-center shrink-0">
                                  {status}
                                </Badge>
                                {checkOutRec && (
                                  <span className="text-[9.5px] text-slate-500 font-mono font-medium whitespace-nowrap tabular-nums-metric">
                                    Out {new Date(checkOutRec.scanned_at || checkOutRec.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                )}
                              </div>

                              {/* Semantic Translucent Glass Toggles (P / A / L / E / X) */}
                              <div className={`flex gap-1.5 shrink-0 ${currentHoliday ? 'opacity-30 grayscale pointer-events-none' : ''}`}>
                                {[
                                  { letter: 'P', statusVal: 'Present', activeClass: 'glass-toggle-p', hoverClass: 'hover:border-emerald-300 hover:text-[#047857] hover:bg-emerald-50/60' },
                                  { letter: 'A', statusVal: 'Absent', activeClass: 'glass-toggle-a', hoverClass: 'hover:border-rose-300 hover:text-[#be123c] hover:bg-rose-50/60' },
                                  { letter: 'L', statusVal: 'Late', activeClass: 'glass-toggle-l', hoverClass: 'hover:border-amber-300 hover:text-[#b45309] hover:bg-amber-50/60' },
                                  { letter: 'E', statusVal: 'Excused', activeClass: 'glass-toggle-e', hoverClass: 'hover:border-sky-300 hover:text-[#0369a1] hover:bg-sky-50/60' }
                                ].map((btn) => {
                                  const isSelected = status === btn.statusVal;
                                  return (
                                    <button
                                      key={btn.statusVal}
                                      disabled={!!currentHoliday}
                                      onClick={() => handleToggleAttendance(student.id, btn.statusVal)}
                                      title={`Mark as ${btn.statusVal}`}
                                      className={cn(
                                        "h-8 w-8 glass-status-btn border text-xs font-bold cursor-pointer flex items-center justify-center",
                                        isSelected 
                                          ? btn.activeClass 
                                          : `bg-white/75 text-slate-500 border-slate-200/85 shadow-[inset_0_1px_0_#ffffff] ${btn.hoverClass}`
                                      )}
                                    >
                                      {btn.letter}
                                    </button>
                                  );
                                })}
                                {status !== 'Unmarked' && (
                                  <button
                                    disabled={!!currentHoliday}
                                    onClick={() => handleToggleAttendance(student.id, 'Unmarked')}
                                    title="Reset to Unmarked"
                                    className="h-8 w-8 glass-status-btn glass-toggle-x flex items-center justify-center cursor-pointer font-bold text-xs"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </TabsContent>

              {/* Staff Tab Content */}
              <TabsContent value="staff" className="p-0 m-0">
                <CardContent className="p-6">
                  
                  {/* Staff 4-Column Interactive Spatial Glass KPI Row (z-10) */}
                  <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3.5 mb-6">
                    {[
                      { label: "Total Staff", value: staffAttendanceBreakdown.total, textClass: "text-[#234B8C]", filter: "All" },
                      { label: "Present", value: staffAttendanceBreakdown.present, textClass: "text-[#047857]", filter: "Present" },
                      { label: "Absent", value: staffAttendanceBreakdown.absent, textClass: "text-[#be123c]", filter: "Absent" },
                      { label: "Late Logins", value: staffAttendanceBreakdown.late, textClass: "text-[#b45309]", filter: "Late" },
                    ].map((item) => {
                      const isActive = staffStatusFilter === item.filter;
                      return (
                        <div 
                          key={item.label} 
                          onClick={() => setStaffStatusFilter(item.filter)}
                          className={cn(
                            "rounded-[16px] p-4 flex flex-col justify-between cursor-pointer glass-card glass-card-interactive select-none",
                            isActive && "ring-2 ring-[#234B8C] bg-white"
                          )}
                        >
                          <span className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider leading-none">{item.label}</span>
                          <span className={cn("text-2xl font-bold mt-4 leading-none tabular-nums-metric", item.textClass)}>{item.value}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Staff Interactive controls & list */}
                  <div className="rounded-[24px] overflow-hidden bg-slate-50/60 border border-slate-200/75">
                    <div className="relative z-30 p-5 border-b border-slate-200/75 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-50/95">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider">Staff Daily Register</span>
                      </div>
                      
                      <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Search personnel..."
                          value={staffAttendanceSearch}
                          onChange={(e) => setStaffAttendanceSearch(e.target.value)}
                          className="w-full text-xs h-9 pl-9 pr-3 rounded-[10px] glass-input font-medium text-slate-900 placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    {/* Staff Glass Rows */}
                    <div className="relative z-10 max-h-[580px] overflow-y-auto p-3.5 space-y-2">
                      {staffAttendanceLoading ? (
                        <div className="p-16 text-center text-slate-500 animate-pulse text-xs font-semibold uppercase tracking-wider">Synchronizing Directory...</div>
                      ) : filteredAttendanceStaff.length === 0 ? (
                        <div className="p-16 text-center text-slate-500 text-xs font-semibold uppercase tracking-wider">No staff members found.</div>
                      ) : filteredAttendanceStaff.map((staff) => {
                        const status = staffAttendanceBreakdown.recordsMap[staff.id] || 'Unmarked';
                        
                        let badgeVariant: any = "secondary";
                        if (status === "Present") badgeVariant = "success";
                        else if (status === "Absent") badgeVariant = "destructive";
                        else if (status === "Late") badgeVariant = "warning";

                        return (
                          <div 
                            key={staff.id} 
                            className="glass-row p-3.5 sm:px-4 flex items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              <div className="h-10 w-10 rounded-[12px] bg-white/80 border border-white flex items-center justify-center font-bold text-xs text-[#234B8C] shrink-0 shadow-xs">
                                {staff.first_name[0]}{staff.last_name[0]}
                              </div>
                              <div className="min-w-0">
                                <span className="text-[13px] font-semibold text-slate-900 block leading-tight truncate">{staff.first_name} {staff.last_name}</span>
                                <span className="text-[11px] text-slate-500 font-mono font-medium uppercase tabular-nums-metric block mt-0.5">{staff.id}</span>
                              </div>
                            </div>

                            {/* Staff Actions */}
                            <div className="flex items-center gap-3.5 shrink-0">
                              <Badge variant={badgeVariant} className="text-[10px] font-semibold uppercase px-2.5 py-0.5 w-[72px] justify-center shrink-0">
                                {status}
                              </Badge>

                              <div className={`flex gap-1.5 shrink-0 ${currentHoliday ? 'opacity-30 grayscale pointer-events-none' : ''}`}>
                                {[
                                  { letter: 'P', statusVal: 'Present', activeClass: 'glass-toggle-p', hoverClass: 'hover:border-emerald-300 hover:text-[#047857] hover:bg-emerald-50/60' },
                                  { letter: 'A', statusVal: 'Absent', activeClass: 'glass-toggle-a', hoverClass: 'hover:border-rose-300 hover:text-[#be123c] hover:bg-rose-50/60' },
                                  { letter: 'L', statusVal: 'Late', activeClass: 'glass-toggle-l', hoverClass: 'hover:border-amber-300 hover:text-[#b45309] hover:bg-amber-50/60' }
                                ].map((btn) => {
                                  const isSelected = status === btn.statusVal;
                                  return (
                                    <button
                                      key={btn.statusVal}
                                      disabled={!!currentHoliday}
                                      onClick={() => handleToggleStaffAttendance(staff.id, btn.statusVal)}
                                      title={`Mark as ${btn.statusVal}`}
                                      className={cn(
                                        "h-8 w-8 glass-status-btn border text-xs font-bold cursor-pointer flex items-center justify-center",
                                        isSelected 
                                          ? btn.activeClass 
                                          : `bg-white/75 text-slate-500 border-slate-200/85 shadow-[inset_0_1px_0_#ffffff] ${btn.hoverClass}`
                                      )}
                                    >
                                      {btn.letter}
                                    </button>
                                  );
                                })}
                                {status !== 'Unmarked' && (
                                  <button
                                    disabled={!!currentHoliday}
                                    onClick={() => handleToggleStaffAttendance(staff.id, 'Unmarked')}
                                    title="Reset to Unmarked"
                                    className="h-8 w-8 glass-status-btn glass-toggle-x flex items-center justify-center cursor-pointer font-bold text-xs"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </TabsContent>
            </Tabs>
          </Card>
      </div>

      {/* Biometric Timeline Telemetry Modal (z-50, Blur+Scale Spring Entrance) */}
      <AnimatePresence>
        {selectedStudentPopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              onClick={() => setSelectedStudentPopup(null)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
              id="dialog-backdrop"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="relative w-full max-w-[420px] glass-modal rounded-[24px] overflow-hidden z-10 flex flex-col"
              id="dialog-container"
            >
              {/* Obsidian Glass Cover Banner */}
              <div className="relative h-28 glass-sidebar overflow-hidden shrink-0">
                <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-sky-500/20 blur-2xl pointer-events-none" />
                <div className="absolute -bottom-6 left-12 w-24 h-24 rounded-full bg-emerald-500/15 blur-xl pointer-events-none" />
                
                <button 
                  onClick={() => setSelectedStudentPopup(null)}
                  className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/25 text-white/80 hover:text-white backdrop-blur-md transition-colors z-20 cursor-pointer apple-pressable"
                  title="Close panel"
                  id="dialog-close-btn"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="absolute bottom-4 left-6 flex items-center gap-1.5 bg-white/10 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/15">
                  <span className="text-[9px] font-semibold uppercase text-slate-200 tracking-widest font-mono">Biometric Log</span>
                </div>
              </div>

              {/* Overlapping Profile Info block */}
              <div className="px-6 -mt-10 relative z-10 flex flex-col items-start">
                <div className="flex items-end gap-3.5 w-full">
                  <div className="h-20 w-20 rounded-[18px] bg-white p-1.5 shadow-lg shrink-0 overflow-hidden border border-white">
                    {selectedStudentPopup.student.photo_url && selectedStudentPopup.student.photo_url !== "" && selectedStudentPopup.student.photo_url !== "null" && selectedStudentPopup.student.photo_url !== "undefined" ? (
                      <img 
                        src={selectedStudentPopup.student.photo_url} 
                        alt={selectedStudentPopup.student.name || "Student"} 
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover rounded-[14px]"
                      />
                    ) : (
                      <div className="h-full w-full rounded-[14px] bg-gradient-to-br from-[#2E5CB8] to-[#1D3E7A] text-white flex items-center justify-center font-bold text-2xl tracking-tight">
                        {selectedStudentPopup.student.name ? selectedStudentPopup.student.name.split(' ').map((n: string) => n[0]).join('').substring(0,2) : 'S'}
                      </div>
                    )}
                  </div>

                  <div className="mb-1 ml-auto">
                    <Badge 
                      variant={
                        popupStatus === "Present" ? "success" : 
                        popupStatus === "Absent" ? "destructive" : 
                        popupStatus === "Late" ? "warning" :
                        popupStatus === "Excused" ? "info" : 
                        "secondary"
                      } 
                      className="text-[10px] font-semibold uppercase px-3 py-1 tracking-wider rounded-full"
                    >
                      {popupStatus}
                    </Badge>
                  </div>
                </div>

                <div className="mt-4 w-full">
                  <h3 className="text-xl font-bold text-slate-900 tracking-tight leading-tight">{selectedStudentPopup.student.name}</h3>
                  <div className="flex items-center gap-1.5 mt-1 text-slate-500">
                    <span className="text-[11px] font-mono font-medium tabular-nums-metric uppercase leading-none">{selectedStudentPopup.student.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[11px] font-medium capitalize">{batches.find(b => b.id === selectedStudentPopup.student.batch_id)?.name || selectedStudentPopup.student.batch_id || 'Classroom Roster'}</span>
                  </div>
                </div>
              </div>

              {/* Main Content Scroll Area */}
              <div className="p-6 space-y-5 overflow-y-auto max-h-[380px] scrollbar-thin relative">
                {isPopupLoading && (
                  <div className="absolute inset-0 bg-white/95 z-20 flex items-center justify-center">
                    <div className="flex flex-col items-center gap-1.5">
                      <span className="animate-spin h-5 w-5 border-2 border-[#234B8C] border-t-transparent rounded-full" />
                      <span className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">Syncing Log...</span>
                    </div>
                  </div>
                )}

                {/* Date Header Display with Interactive Switchers */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-white/70 border border-white/90 rounded-[14px] text-xs font-semibold text-slate-700 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                    <span>Log Date</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(popupDate);
                        d.setDate(d.getDate() - 1);
                        setPopupDate(d.toISOString().split('T')[0]);
                      }}
                      className="p-1 hover:bg-slate-200/50 rounded-[8px] text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                      title="Previous day"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    
                    <input 
                      type="date"
                      value={popupDate}
                      onChange={(e) => e.target.value && setPopupDate(e.target.value)}
                      className="bg-white/90 px-2 py-0.5 text-xs font-bold font-mono text-[#234B8C] rounded-[8px] border border-slate-200/80 focus:outline-none cursor-pointer w-[125px] text-center tabular-nums-metric"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(popupDate);
                        d.setDate(d.getDate() + 1);
                        setPopupDate(d.toISOString().split('T')[0]);
                      }}
                      className="p-1 hover:bg-slate-200/50 rounded-[8px] text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                      title="Next day"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Biometric Timeline */}
                <div className="space-y-3">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider block ml-1">Biometric Scan Timeline</span>
                  
                  <div className="relative pl-6 space-y-3.5">
                    <div className="absolute left-2.5 top-2.5 bottom-2.5 w-[2px] bg-gradient-to-b from-emerald-400 to-amber-400" />

                    {/* Timeline Node - Check In */}
                    <div className="relative flex items-start gap-3">
                      <span className="absolute -left-[19px] top-1.5 flex h-3 w-3 items-center justify-center">
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-white"></span>
                      </span>

                      <div className="flex-1 p-3.5 rounded-[14px] glass-row">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                            <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                            Check In Log
                          </span>
                          {popupCheckInRec && (
                            <span className="text-[9px] font-semibold text-[#047857]">
                              {popupCheckInRec.marked_by || 'Verified'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-slate-600">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="text-xs font-mono font-semibold tabular-nums-metric">
                            {popupCheckInRec ? (
                              new Date(popupCheckInRec.scanned_at || popupCheckInRec.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                            ) : (
                              <span className="text-slate-400 font-sans italic font-normal">Pending scan record</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Timeline Node - Check Out */}
                    <div className="relative flex items-start gap-3">
                      <span className="absolute -left-[19px] top-1.5 flex h-3 w-3 items-center justify-center">
                        <span className={`relative inline-flex rounded-full h-2.5 w-2.5 border border-white ${popupCheckOutRec ? 'bg-amber-500' : 'bg-slate-300'}`}></span>
                      </span>

                      <div className="flex-1 p-3.5 rounded-[14px] glass-row">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                            <ArrowUpRight className="h-3.5 w-3.5 text-amber-600" />
                            Check Out Log
                          </span>
                          {popupCheckOutRec && (
                            <span className="text-[9px] font-semibold text-[#b45309]">
                              {popupCheckOutRec.marked_by || 'Verified'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-slate-600">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="text-xs font-mono font-semibold tabular-nums-metric">
                            {popupCheckOutRec ? (
                              new Date(popupCheckOutRec.scanned_at || popupCheckOutRec.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                            ) : (
                              <span className="text-slate-400 font-sans italic font-normal">No check-out recorded</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Logistics Info */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3.5 rounded-[14px] bg-white/65 border border-white/85 flex items-center gap-3">
                    <div className="h-8 w-8 rounded-[10px] bg-amber-500/15 text-[#b45309] flex items-center justify-center shrink-0">
                      <Bus className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex flex-col">
                      <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider leading-none">Transport</span>
                      <span className="text-xs font-semibold text-slate-800 truncate mt-1">
                        {selectedStudentPopup.student.transport_facilitated ? 'School Bus' : 'Private'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-white/65 border border-white/85 flex items-center gap-3">
                    <div className="h-8 w-8 rounded-[10px] bg-[#234B8C]/12 text-[#234B8C] flex items-center justify-center shrink-0">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex flex-col">
                      <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider leading-none">Register ID</span>
                      <span className="text-xs font-mono font-semibold text-slate-800 truncate mt-1 tabular-nums-metric">
                        {selectedStudentPopup.student.id.split('-')[1] || selectedStudentPopup.student.id}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions footer */}
              <div className="p-6 pt-0 mt-auto shrink-0">
                <div className="flex gap-3">
                  <Button 
                    onClick={() => {
                      setSingleReportStudent(selectedStudentPopup.student);
                      setIsSingleReportModalOpen(true);
                      setSelectedStudentPopup(null);
                    }}
                    className="flex-1 rounded-full py-2.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <FileText className="h-4 w-4" />
                    Report PDF
                  </Button>
                  <Button 
                    onClick={() => setSelectedStudentPopup(null)}
                    variant="outline"
                    className="flex-1 rounded-full py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    id="dialog-dismiss-btn"
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Attendance Range Report Modal (z-50, Blur+Scale Spring Entrance) */}
      <AnimatePresence>
        {isReportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              onClick={() => !isGeneratingReport && setIsReportModalOpen(false)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="relative w-full max-w-md glass-modal rounded-[24px] overflow-hidden flex flex-col z-10"
            >
              <div className="glass-sidebar p-6 text-white relative shrink-0">
                <button
                  onClick={() => !isGeneratingReport && setIsReportModalOpen(false)}
                  className="absolute top-5 right-5 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors focus:outline-none cursor-pointer"
                  disabled={isGeneratingReport}
                >
                  <X className="h-4 w-4" />
                </button>
                <span className="text-[10px] font-semibold tracking-widest uppercase text-sky-300 block mb-1.5">Report Generator</span>
                <h3 className="text-xl font-bold tracking-tight leading-tight">Attendance Summary</h3>
                <p className="text-xs text-slate-300 font-normal mt-1 leading-snug">
                  Select a custom date range and filters to compile a formatted PDF performance ledger.
                </p>
              </div>

              <div className="p-6 space-y-4">
                {reportError && (
                  <div className="p-3 rounded-[14px] glass-toggle-a text-xs font-semibold flex items-start gap-2.5">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{reportError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">From Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        value={reportFromDate}
                        onChange={(e) => setReportFromDate(e.target.value)}
                        className="w-full glass-input rounded-[10px] py-2.5 pl-9 pr-3 text-xs font-mono font-semibold text-slate-900 tabular-nums-metric"
                        disabled={isGeneratingReport}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">To Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        value={reportToDate}
                        onChange={(e) => setReportToDate(e.target.value)}
                        className="w-full glass-input rounded-[10px] py-2.5 pl-9 pr-3 text-xs font-mono font-semibold text-slate-900 tabular-nums-metric"
                        disabled={isGeneratingReport}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">Filter by Batch</label>
                  <select
                    value={reportBatchId}
                    onChange={(e) => setReportBatchId(e.target.value)}
                    className="w-full glass-input rounded-[10px] py-2.5 px-3 text-xs font-semibold text-slate-800"
                    disabled={isGeneratingReport}
                  >
                    <option value="All">All Batches</option>
                    {batches.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">Filter by Transport</label>
                  <select
                    value={reportTransport}
                    onChange={(e) => setReportTransport(e.target.value)}
                    className="w-full glass-input rounded-[10px] py-2.5 px-3 text-xs font-semibold text-slate-800"
                    disabled={isGeneratingReport}
                  >
                    <option value="All">All Students</option>
                    <option value="Transport">School Bus Transport Facilitated Only</option>
                    <option value="No Transport">Private/No Transport Only</option>
                  </select>
                </div>
              </div>

              <div className="p-6 pt-0 flex items-center gap-3">
                <Button
                  onClick={() => setIsReportModalOpen(false)}
                  variant="outline"
                  className="flex-1 text-xs font-semibold uppercase tracking-wider rounded-full py-2.5"
                  disabled={isGeneratingReport}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleGenerateReport}
                  className="flex-1 text-xs font-semibold uppercase tracking-wider rounded-full py-2.5 flex items-center justify-center gap-2"
                  disabled={isGeneratingReport}
                >
                  {isGeneratingReport ? (
                    <>
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      Compiling...
                    </>
                  ) : (
                    <>
                      <FileText className="h-4 w-4" />
                      Generate PDF
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Individual Student Attendance Report Modal (z-50, Blur+Scale Spring Entrance) */}
      <AnimatePresence>
        {isSingleReportModalOpen && singleReportStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              onClick={() => !isGeneratingSingleReport && setIsSingleReportModalOpen(false)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="relative w-full max-w-md glass-modal rounded-[24px] overflow-hidden flex flex-col z-10"
            >
              <div className="glass-sidebar p-6 text-white relative shrink-0">
                <button
                  onClick={() => !isGeneratingSingleReport && setIsSingleReportModalOpen(false)}
                  className="absolute top-5 right-5 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors focus:outline-none cursor-pointer"
                  disabled={isGeneratingSingleReport}
                >
                  <X className="h-4 w-4" />
                </button>
                <span className="text-[10px] font-semibold tracking-widest uppercase text-sky-300 block mb-1.5">Student Record Card</span>
                <h3 className="text-xl font-bold tracking-tight leading-tight">{singleReportStudent.name}</h3>
                <p className="text-xs text-slate-300 font-normal mt-1 leading-snug">
                  Generate a customized attendance ledger with full check-in and check-out logs.
                </p>
              </div>

              <div className="p-6 space-y-4">
                {singleReportError && (
                  <div className="p-3 rounded-[14px] glass-toggle-a text-xs font-semibold flex items-start gap-2.5">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{singleReportError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">Quick Preset (Month)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "July", start: "2026-07-01", end: "2026-07-31" },
                      { label: "August", start: "2026-08-01", end: "2026-08-31" },
                      { label: "Sept", start: "2026-09-01", end: "2026-09-30" }
                    ].map((m) => (
                      <button
                        key={m.label}
                        type="button"
                        onClick={() => {
                          setReportFromDate(m.start);
                          setReportToDate(m.end);
                        }}
                        className="glass-input rounded-[10px] py-2 px-3 text-xs font-semibold text-slate-700 hover:text-[#234B8C] transition-[transform,border-color,color] duration-150 cursor-pointer text-center active:scale-[0.97] active:duration-100 active:ease-out"
                        disabled={isGeneratingSingleReport}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">From Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        value={reportFromDate}
                        onChange={(e) => setReportFromDate(e.target.value)}
                        className="w-full glass-input rounded-[10px] py-2.5 pl-9 pr-3 text-xs font-mono font-semibold text-slate-900 tabular-nums-metric"
                        disabled={isGeneratingSingleReport}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">To Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        value={reportToDate}
                        onChange={(e) => setReportToDate(e.target.value)}
                        className="w-full glass-input rounded-[10px] py-2.5 pl-9 pr-3 text-xs font-mono font-semibold text-slate-900 tabular-nums-metric"
                        disabled={isGeneratingSingleReport}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-[14px] bg-white/65 border border-white/85 text-[11px] text-slate-500 space-y-1">
                  <p className="font-semibold text-slate-600 uppercase tracking-wider text-[9px]">Output File Name</p>
                  <p className="font-mono text-xs text-[#234B8C] truncate font-semibold">
                    {(singleReportStudent.name || "Student").trim().replace(/[^a-zA-Z0-9]/g, "_")}_Attendance_Report_{reportFromDate}_to_{reportToDate}.pdf
                  </p>
                </div>
              </div>

              <div className="p-6 pt-0 flex items-center gap-3">
                <Button
                  onClick={() => setIsSingleReportModalOpen(false)}
                  variant="outline"
                  className="flex-1 text-xs font-semibold uppercase tracking-wider rounded-full py-2.5"
                  disabled={isGeneratingSingleReport}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleGenerateSingleReport}
                  className="flex-1 text-xs font-semibold uppercase tracking-wider rounded-full py-2.5 flex items-center justify-center gap-2"
                  disabled={isGeneratingSingleReport}
                >
                  {isGeneratingSingleReport ? (
                    <>
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      Compiling...
                    </>
                  ) : (
                    <>
                      <FileText className="h-4 w-4" />
                      Download PDF
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Students Attendance Report Modal (z-50, Blur+Scale Spring Entrance) */}
      <AnimatePresence>
        {isBulkReportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              onClick={() => !isGeneratingBulkReport && setIsBulkReportModalOpen(false)}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="relative w-full max-w-md glass-modal rounded-[24px] overflow-hidden flex flex-col z-10"
            >
              <div className="glass-sidebar p-6 text-white relative shrink-0">
                <button
                  onClick={() => !isGeneratingBulkReport && setIsBulkReportModalOpen(false)}
                  className="absolute top-5 right-5 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors focus:outline-none cursor-pointer"
                  disabled={isGeneratingBulkReport}
                >
                  <X className="h-4 w-4" />
                </button>
                <span className="text-[10px] font-semibold tracking-widest uppercase text-sky-300 block mb-1.5">Bulk Ledger Compile</span>
                <h3 className="text-xl font-bold tracking-tight leading-tight">Bulk Student Reports</h3>
                <p className="text-xs text-slate-300 font-normal mt-1 leading-snug">
                  Compiling attendance ledgers for <span className="font-bold text-white tabular-nums-metric">{selectedStudentIds.length}</span> selected students.
                </p>
              </div>

              <div className="p-6 space-y-4">
                {bulkReportError && (
                  <div className="p-3 rounded-[14px] glass-toggle-a text-xs font-semibold flex items-start gap-2.5">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{bulkReportError}</span>
                  </div>
                )}

                {isGeneratingBulkReport && bulkProgress && (
                  <div className="p-4 rounded-[14px] bg-[#234B8C]/10 border border-[#234B8C]/20 space-y-2.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-semibold uppercase text-[#234B8C] tracking-wider">Processing batch</span>
                      <span className="text-xs font-mono font-bold text-slate-900 tabular-nums-metric">{bulkProgress.current} / {bulkProgress.total}</span>
                    </div>
                    
                    <div className="w-full bg-white/80 rounded-full h-2 overflow-hidden">
                      <div 
                        className="bg-[#234B8C] h-full transition-[width] duration-300"
                        style={{ width: `${(bulkProgress.current / bulkProgress.total) * 100}%` }}
                      />
                    </div>

                    <p className="text-xs font-semibold text-slate-700">
                      Compiling: <span className="text-[#234B8C] font-bold">{bulkProgress.studentName}</span>
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">Quick Preset (Month)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "July", start: "2026-07-01", end: "2026-07-31" },
                      { label: "August", start: "2026-08-01", end: "2026-08-31" },
                      { label: "Sept", start: "2026-09-01", end: "2026-09-30" }
                    ].map((m) => (
                      <button
                        key={m.label}
                        type="button"
                        onClick={() => {
                          setReportFromDate(m.start);
                          setReportToDate(m.end);
                        }}
                        className="glass-input rounded-[10px] py-2 px-3 text-xs font-semibold text-slate-700 hover:text-[#234B8C] transition-[transform,border-color,color] duration-150 cursor-pointer text-center active:scale-[0.97] active:duration-100 active:ease-out"
                        disabled={isGeneratingBulkReport}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">From Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        value={reportFromDate}
                        onChange={(e) => setReportFromDate(e.target.value)}
                        className="w-full glass-input rounded-[10px] py-2.5 pl-9 pr-3 text-xs font-mono font-semibold text-slate-900 tabular-nums-metric"
                        disabled={isGeneratingBulkReport}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wider">To Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        value={reportToDate}
                        onChange={(e) => setReportToDate(e.target.value)}
                        className="w-full glass-input rounded-[10px] py-2.5 pl-9 pr-3 text-xs font-mono font-semibold text-slate-900 tabular-nums-metric"
                        disabled={isGeneratingBulkReport}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-[14px] bg-white/65 border border-white/85 text-[11px] text-slate-500 space-y-1">
                  <p className="font-semibold text-slate-600 uppercase tracking-wider text-[9px]">File Compilation Info</p>
                  <p className="font-medium text-xs text-slate-600 leading-snug">
                    Each selected student's report will download as a separate PDF: <code className="font-mono text-[#234B8C] font-semibold">[Student_Name]_Attendance_Report_...pdf</code>.
                  </p>
                </div>
              </div>

              <div className="p-6 pt-0 flex items-center gap-3">
                <Button
                  onClick={() => setIsBulkReportModalOpen(false)}
                  variant="outline"
                  className="flex-1 text-xs font-semibold uppercase tracking-wider rounded-full py-2.5"
                  disabled={isGeneratingBulkReport}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleGenerateBulkReports}
                  className="flex-1 text-xs font-semibold uppercase tracking-wider rounded-full py-2.5 flex items-center justify-center gap-2"
                  disabled={isGeneratingBulkReport}
                >
                  {isGeneratingBulkReport ? (
                    <>
                      <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      Compiling...
                    </>
                  ) : (
                    <>
                      <FileText className="h-4 w-4" />
                      Download Reports
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Attendance;
