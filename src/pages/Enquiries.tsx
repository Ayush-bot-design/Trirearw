import React, { useState, useEffect, useRef } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { MessageSquareText, Search, Plus, Trash2, CheckCircle2, UserPlus, Clock, Loader2, Download, Upload, Edit, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { APPLE_SPRING_PANEL, APPLE_SPRING_SNAPPY, EASE_OUT_BEZIER } from "../lib/motion";
import { api, apiCache } from "../lib/api";
import Papa from "papaparse";
import { useAutoRefresh } from "../hooks/useAutoRefresh";
import { formatDate } from "../lib/utils";
import { LogoLoader } from "../components/ui/LogoLoader";
import { SegmentedControl } from "../components/ui/segmented-control";

type EnquiryStatus = "New" | "Follow-up" | "Converted" | "Dropped";

interface Enquiry {
  id: string;
  name: string;
  contact: string;
  whatsapp?: string;
  address?: string;
  current_class?: string;
  status: EnquiryStatus;
  notes?: string;
  created_at: string;
}

export function Enquiries() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>(() => {
    return (apiCache.get('enquiries')?.data || []) as Enquiry[];
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [isAdding, setIsAdding] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [viewingEnquiry, setViewingEnquiry] = useState<Enquiry | null>(null);
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);
  const [keepIds, setKeepIds] = useState<Record<string, string>>({});
  const [resolvingBulk, setResolvingBulk] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Sorting state
  const [sortField, setSortField] = useState<'name' | 'current_class' | 'status' | 'created_at'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const toggleSort = (field: 'name' | 'current_class' | 'status' | 'created_at') => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const renderSortHeader = (field: 'name' | 'current_class' | 'status' | 'created_at', label: string) => {
    const isSorted = sortField === field;
    return (
      <button
        type="button"
        onClick={() => toggleSort(field)}
        className="flex items-center gap-1 hover:text-slate-700 transition-colors uppercase font-black tracking-widest text-[10px]"
      >
        <span>{label}</span>
        {isSorted ? (
          sortOrder === 'asc' ? (
            <ArrowUp className="w-3.5 h-3.5 text-primary" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-primary" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-400" />
        )}
      </button>
    );
  };
  
  const [newEnquiry, setNewEnquiry] = useState({
    name: "",
    contact: "",
    whatsapp: "",
    address: "",
    current_class: "",
    notes: "",
    status: "New" as EnquiryStatus
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleExportCSV = () => {
    const csv = Papa.unparse(filteredEnquiries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "enquiries_export.csv";
    link.click();
  };

  const handleDownloadTemplate = () => {
    const templateData = [
      {
        "Student Name": "John Doe",
        "Phone Number": "+91 98765 00001",
        "WhatsApp Number": "+91 98765 00001",
        "Current Class": "Class 10",
        "Address": "123 Main Street, New Delhi",
        "Status": "New",
        "Notes": "Looking for evening coaching batches."
      },
      {
        "Student Name": "Jane Smith",
        "Phone Number": "+91 98765 00002",
        "WhatsApp Number": "+91 98765 00002",
        "Current Class": "Class 12",
        "Address": "456 Oak Avenue, Mumbai",
        "Status": "Follow-up",
        "Notes": "Scheduled demo class on next Monday."
      }
    ];
    const csv = Papa.unparse(templateData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "enquiries_import_template.csv";
    link.click();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setInitialLoading(true);
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: async (results) => {
          const parsedRows = results.data as any[];
          if (!parsedRows || parsedRows.length === 0) {
            setSyncWarning("No valid data rows found in the uploaded CSV file.");
            setInitialLoading(false);
            return;
          }

          let successCount = 0;
          let updatedCount = 0;
          let failCount = 0;

          // Align parsed keys with potential column synonymous headers
          const enquiriesToInsert = parsedRows.map((row: any) => {
            const findValue = (keys: string[]) => {
              const csvKey = Object.keys(row).find(k => 
                keys.some(key => k.toLowerCase().trim() === key.toLowerCase() || k.toLowerCase().trim().includes(key.toLowerCase()))
              );
              return csvKey ? row[csvKey]?.toString()?.trim() : "";
            };

            const name = findValue(["student name", "name", "candidate", "full name", "first name"]);
            const contact = findValue(["phone number", "phone", "contact", "contact number", "mobile", "tel"]);
            const whatsapp = findValue(["whatsapp", "whatsapp number", "wa"]) || contact;
            const current_class = findValue(["current class", "class", "grade", "standard", "admission class"]);
            const address = findValue(["address", "location", "city", "residence"]);
            const notes = findValue(["notes", "remarks", "comment", "enquiry details", "about"]);
            
            const statusRaw = findValue(["status", "enquiry status", "stage"])?.toLowerCase();
            let status: EnquiryStatus = "New";
            if (statusRaw && ["new", "follow-up", "followup", "converted", "dropped"].includes(statusRaw)) {
              if (statusRaw === "followup" || statusRaw === "follow-up") {
                status = "Follow-up";
              } else {
                status = (statusRaw.charAt(0).toUpperCase() + statusRaw.slice(1)) as EnquiryStatus;
              }
            }

            return {
              name,
              contact,
              whatsapp,
              current_class,
              address,
              notes,
              status
            };
          }).filter((enq: any) => enq.name && enq.contact); // require name and contact numbers

          if (enquiriesToInsert.length === 0) {
            alert("No valid entries could be imported. Make sure your CSV has 'Student Name' and 'Phone Number' columns.");
            setInitialLoading(false);
            return;
          }

          const cleanPhone = (num: string) => num.replace(/\D/g, "");

          for (const item of enquiriesToInsert) {
            try {
              const cleanItemContact = cleanPhone(item.contact);
              const existing = enquiries.find(e => {
                const cleanEContact = cleanPhone(e.contact);
                return (cleanItemContact && cleanEContact && cleanItemContact === cleanEContact) || 
                       (e.name.toLowerCase().trim() === item.name.toLowerCase().trim() && e.contact.trim() === item.contact.trim());
              });

              if (existing) {
                // Update existing record with the new details
                const res = await api.updateEnquiry(existing.id, item);
                if (res && res.success) {
                  updatedCount++;
                } else {
                  failCount++;
                }
              } else {
                // Create a brand new record
                const res = await api.addEnquiry({
                  ...item,
                  created_at: new Date().toISOString()
                });
                if (res && res.success) {
                  successCount++;
                } else {
                  failCount++;
                }
              }
            } catch (err) {
              console.error("Bulk upload import single row exception:", err);
              failCount++;
            }
          }

          setSuccessMsg(`Bulk Import Completed! Added ${successCount} new and updated ${updatedCount} existing enquiries.`);
          setTimeout(() => {
            setSuccessMsg(null);
          }, 6000);

          await fetchEnquiries();
        }
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  useEffect(() => {
    fetchEnquiries();
  }, []);

  useAutoRefresh(() => {
    fetchEnquiries();
  }, ['enquiries']);

  // Reset to first page when filtering
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter]);

  // Keyboard shortcut listener for Alt + N
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'n') {
        const activeElem = document.activeElement;
        // Don't trigger if user is active inside form fields
        if (activeElem && (
          activeElem.tagName === "INPUT" ||
          activeElem.tagName === "TEXTAREA" ||
          activeElem.tagName === "SELECT" ||
          activeElem.getAttribute("contenteditable") === "true"
        )) {
          return;
        }
        e.preventDefault();
        setIsAdding(prev => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fetchEnquiries = async () => {
    setInitialLoading(true);
    setError(null);
    try {
      const data = await api.getEnquiries();
      if (data) {
        setEnquiries(data as Enquiry[]);
      }
    } catch (err: any) {
      console.error("Enquiries Page Load Error:", err);
      setError(err.message || "Failed to load enquiries directory.");
    } finally {
      setTimeout(() => {
        setInitialLoading(false);
      }, 600);
    }
  };

  const handleAdd = async () => {
    if (!newEnquiry.name || !newEnquiry.contact) return;
    
    // Create new enquiry object with dynamic unique id and local timestamp
    const tempId = crypto.randomUUID();
    const newEnqObj: Enquiry = {
      id: tempId,
      name: newEnquiry.name,
      contact: newEnquiry.contact,
      whatsapp: newEnquiry.whatsapp || "",
      address: newEnquiry.address || "",
      current_class: newEnquiry.current_class || "",
      notes: newEnquiry.notes || "",
      status: "New" as EnquiryStatus,
      created_at: new Date().toISOString()
    };

    // Optimistically update the enquiries list instantly
    setEnquiries(prev => [newEnqObj, ...prev]);

    // Keep the form open but clear fields immediately for seamless next-entry experience
    setNewEnquiry({
      name: "",
      contact: "",
      whatsapp: "",
      address: "",
      current_class: "",
      notes: "",
      status: "New"
    });

    // Automatically focus the student name field for the next entry
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);

    // Provide immediate visual success cues
    setSuccessMsg(`Enquiry for "${newEnqObj.name}" saved successfully!`);
    setTimeout(() => {
      setSuccessMsg(null);
    }, 4000);

    // Perform database syncing in the background so there's zero UI freeze or delay
    api.addEnquiry(newEnqObj).then((result) => {
      if (result && result.success) {
        if ((result as any).dbSynced === false) {
          setSyncWarning("We successfully saved the entry locally in your browser. However, we could not sync it to your remote Supabase database. This usually means the public.enquiries table has not been created yet in Supabase SQL editor!");
        } else {
          setSyncWarning(null);
        }
      }
    }).catch(err => {
      console.error("Error in background database sync:", err);
    });
  };

  const handleStatusChange = async (id: string, newStatus: EnquiryStatus) => {
    const result = await api.updateEnquiry(id, { status: newStatus });
    if (result.success) {
      if ((result as any).dbSynced === false) {
        setSyncWarning("We saved the changes locally, but could not connect to sync with your remote database. Please ensure your Supabase tables are created and connected.");
      } else {
        setSyncWarning(null);
      }
      setEnquiries(prev => prev.map(e => e.id === id ? { ...e, status: newStatus } : e));
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this enquiry?")) {
      const result = await api.deleteEnquiry(id);
      if (result.success) {
        if ((result as any).dbSynced === false) {
          setSyncWarning("We removed the item locally, but could not synchronize the deletion with Supabase. Please verify table presence in your dashboard.");
        } else {
          setSyncWarning(null);
        }
        setEnquiries(prev => prev.filter(e => e.id !== id));
      }
    }
  };

  const handleResolveGroup = async (groupIdx: number, group: Enquiry[]) => {
    const keepId = keepIds[groupIdx];
    if (!keepId) return;

    const toDelete = group.filter(enq => enq.id !== keepId).map(enq => enq.id);
    if (toDelete.length === 0) return;

    setLoading(true);
    try {
      const results = await Promise.all(toDelete.map(id => api.deleteEnquiry(id)));
      const cleanSucceeded = results.every(res => res.success);
      if (!cleanSucceeded) {
        setSyncWarning("Some records were deleted locally but could not sync to remote. Check Supabase connection.");
      }
      setEnquiries(prev => prev.filter(enq => !toDelete.includes(enq.id)));
      setSuccessMsg(`Successfully resolved this duplicate group! Deleted ${toDelete.length} copies.`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      console.error("Error resolving duplicate group:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveAll = async () => {
    if (duplicateGroups.length === 0) return;
    if (!confirm(`Are you sure you want to resolve all ${duplicateGroups.length} duplicate groups? This will bulk delete all redundant duplicate records.`)) {
      return;
    }

    setResolvingBulk(true);
    const allDeleteIds: string[] = [];

    duplicateGroups.forEach((group, idx) => {
      const keepId = keepIds[idx] || group[0].id;
      group.forEach(enq => {
        if (enq.id !== keepId) {
          allDeleteIds.push(enq.id);
        }
      });
    });

    if (allDeleteIds.length === 0) {
      setResolvingBulk(false);
      return;
    }

    try {
      const results = await Promise.all(allDeleteIds.map(id => api.deleteEnquiry(id)));
      const hasFailure = results.some(res => !res.success);
      if (hasFailure) {
        setSyncWarning("Some duplicates were not updated in remote database successfully.");
      }
      setEnquiries(prev => prev.filter(enq => !allDeleteIds.includes(enq.id)));
      setSuccessMsg(`Successfully resolved all duplicate groups. Bulk deleted ${allDeleteIds.length} enquiries!`);
      setShowDuplicatesModal(false);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      console.error("Bulk resolve error:", err);
    } finally {
      setResolvingBulk(false);
    }
  };

  const handleBulkStatusChange = async (newStatus: EnquiryStatus) => {
    if (selectedIds.length === 0) return;
    setBulkUpdating(true);
    
    // Store previous enquiries for rollback
    const previousEnquiries = [...enquiries];
    
    // Optimistically update locally
    setEnquiries(prev => prev.map(e => selectedIds.includes(e.id) ? { ...e, status: newStatus } : e));
    
    try {
      const results = await Promise.all(
        selectedIds.map(id => api.updateEnquiry(id, { status: newStatus }))
      );
      
      const success = results.every(r => r && r.success);
      const isDbSynced = results.every(r => (r as any).dbSynced !== false);
      
      if (success) {
        if (!isDbSynced) {
          setSyncWarning("We saved the changes locally, but could not connect to sync with your remote database.");
        } else {
          setSyncWarning(null);
        }
        setSuccessMsg(`Successfully updated ${selectedIds.length} enquiries to "${newStatus}"!`);
        setTimeout(() => setSuccessMsg(null), 4000);
        setSelectedIds([]);
      } else {
        setEnquiries(previousEnquiries);
        setSyncWarning("Some entries failed to update on the server.");
      }
    } catch (err) {
      console.error("Bulk status change error:", err);
      setEnquiries(previousEnquiries);
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkUpdating(true);
    
    const previousEnquiries = [...enquiries];
    setEnquiries(prev => prev.filter(e => !selectedIds.includes(e.id)));
    
    try {
      const results = await Promise.all(
        selectedIds.map(id => api.deleteEnquiry(id))
      );
      
      const success = results.every(r => r && r.success);
      const isDbSynced = results.every(r => (r as any).dbSynced !== false);
      
      if (success) {
        if (!isDbSynced) {
          setSyncWarning("We saved the changes locally, but could not connect to sync with your remote database.");
        } else {
          setSyncWarning(null);
        }
        setSuccessMsg(`Successfully deleted ${selectedIds.length} enquiries!`);
        setTimeout(() => setSuccessMsg(null), 4000);
        setSelectedIds([]);
      } else {
        setEnquiries(previousEnquiries);
        setSyncWarning("Some entries failed to delete on the server.");
      }
    } catch (err) {
      console.error("Bulk delete error:", err);
      setEnquiries(previousEnquiries);
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleUpdate = async () => {
    if (!editingEnquiry || !editingEnquiry.name || !editingEnquiry.contact) return;

    const previousEnquiries = [...enquiries];

    // Optimistically update local state
    setEnquiries(prev => prev.map(e => e.id === editingEnquiry.id ? editingEnquiry : e));
    const updatedObj = { ...editingEnquiry };
    setEditingEnquiry(null);

    setSuccessMsg(`Enquiry for "${updatedObj.name}" updated successfully!`);
    setTimeout(() => {
      setSuccessMsg(null);
    }, 4000);

    // Sync changes to the remote database
    api.updateEnquiry(updatedObj.id, {
      name: updatedObj.name,
      contact: updatedObj.contact,
      whatsapp: updatedObj.whatsapp,
      address: updatedObj.address,
      current_class: updatedObj.current_class,
      notes: updatedObj.notes,
      status: updatedObj.status
    }).then(result => {
      if (result && result.success) {
        if ((result as any).dbSynced === false) {
          setSyncWarning("We saved the changes locally, but could not connect to sync with your remote database. Please ensure your Supabase tables are created and connected.");
        } else {
          setSyncWarning(null);
        }
      } else {
        setEnquiries(previousEnquiries);
        setSyncWarning("Failed to save updates to the database.");
      }
    }).catch(err => {
      console.error("Error updating enquiry:", err);
      setEnquiries(previousEnquiries);
    });
  };

  const filteredEnquiries = enquiries.filter(enq => {
    const matchesSearch = 
      enq.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      enq.contact.includes(searchTerm) || 
      (enq.whatsapp && enq.whatsapp.includes(searchTerm)) ||
      (enq.address && enq.address.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (enq.current_class && enq.current_class.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (enq.notes && enq.notes.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesStatus = statusFilter === "All" || enq.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Pagination logic
  const sortedEnquiries = React.useMemo(() => {
    const sorted = [...filteredEnquiries];
    sorted.sort((a, b) => {
      let valA = a[sortField] || "";
      let valB = b[sortField] || "";
      
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredEnquiries, sortField, sortOrder]);

  const duplicateGroups = React.useMemo(() => {
    const groups: { [key: string]: Enquiry[] } = {};
    const cleanPhone = (num: string) => num ? num.replace(/\D/g, "") : "";

    enquiries.forEach(enq => {
      const phone = cleanPhone(enq.contact);
      const nameKey = enq.name.toLowerCase().trim();
      
      let key = "";
      if (phone && phone.length >= 7) {
        // use last 10 characters to normalize various country code patterns
        const last10 = phone.slice(-10);
        key = `phone-${last10}`;
      } else {
        key = `name-${nameKey}`;
      }
      
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(enq);
    });

    return Object.values(groups).filter(g => g.length > 1);
  }, [enquiries]);

  // Track which record ID to keep for each duplicate group
  useEffect(() => {
    if (showDuplicatesModal) {
      const initialKeepIds: Record<string, string> = {};
      duplicateGroups.forEach((group, idx) => {
        // Sort group by created_at ascending (oldest first)
        const sortedGroup = [...group].sort((a, b) => 
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
        initialKeepIds[idx] = sortedGroup[0].id;
      });
      setKeepIds(initialKeepIds);
    }
  }, [duplicateGroups, showDuplicatesModal]);

  const totalResults = filteredEnquiries.length;
  const totalPages = Math.ceil(totalResults / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedEnquiries = sortedEnquiries.slice(startIndex, startIndex + itemsPerPage);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "New": return "bg-blue-100 text-blue-800";
      case "Follow-up": return "bg-orange-100 text-orange-800";
      case "Converted": return "bg-green-100 text-green-800";
      case "Dropped": return "bg-red-100 text-red-800";
      default: return "bg-slate-100 text-slate-800";
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 rounded-[22px]">
        <div>
          <h1 className="desktop-page-title flex items-center gap-2.5">
            <MessageSquareText className="h-6 w-6 text-primary" /> Admissions & Enquiries
          </h1>
          <p className="text-sm text-slate-500 mt-1">Manage prospective students, follow-ups, and conversions.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input 
            type="file" 
            accept=".csv" 
            className="hidden" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
          />
          <Button variant="outline" onClick={handleDownloadTemplate} className="rounded-full shadow-sm text-sm text-slate-600 hover:text-slate-900">
            <Download className="mr-2 h-4 w-4 text-amber-600" /> CSV Template
          </Button>
          <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="rounded-full shadow-sm text-sm">
            <Upload className="mr-2 h-4 w-4 text-primary" /> Import CSV
          </Button>
          <Button variant="outline" onClick={handleExportCSV} className="rounded-full shadow-sm text-sm">
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>
          <Button 
            variant="outline" 
            onClick={() => setShowDuplicatesModal(true)} 
            className={`rounded-full shadow-sm text-sm font-bold transition-colors ${
              duplicateGroups.length > 0 
                ? "bg-red-50/80 hover:bg-red-100/90 text-red-600 border-red-200 hover:border-red-300 shadow-sm" 
                : "text-slate-600 border-slate-200 hover:text-slate-900"
            }`}
          >
            <Trash2 className={`mr-2 h-4 w-4 ${duplicateGroups.length > 0 ? "text-red-500 font-black" : "text-slate-400"}`} /> 
            {duplicateGroups.length > 0 ? `Duplicates (${duplicateGroups.length})` : "Duplicates"}
          </Button>
          <Button 
            onClick={() => setIsAdding(!isAdding)}
            className="bg-primary hover:bg-primary/90 text-white rounded-full font-bold shadow-md px-6 cursor-pointer flex items-center gap-2.5 group/btn"
          >
            {isAdding ? (
              <span>Cancel</span>
            ) : (
              <span className="flex items-center gap-2">
                <Plus className="w-4 h-4" /> New Enquiry
              </span>
            )}
            <kbd className="hidden sm:inline-flex items-center h-5 px-1.5 font-mono text-[9px] font-black bg-white/20 text-white rounded border border-white/10 uppercase tracking-wider select-none shrink-0">
              Alt + N
            </kbd>
          </Button>
        </div>
      </div>

      {syncWarning && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-6 py-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm text-xs">
          <div className="space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-amber-800 text-sm">
              💡 Database Synchronization Notice
            </p>
            <p className="text-amber-700 font-medium">
              We successfully saved the enquiry locally in this browser (it will show up in your list below right away!). However, we couldn't sync it with Supabase because the <code className="bg-amber-100/80 px-1 rounded font-mono">public.enquiries</code> table has not been created yet in your Supabase SQL editor.
            </p>
          </div>
          <div className="flex gap-2 shrink-0 self-start md:self-center">
            <Button
              onClick={() => {
                alert(`Please run the following SQL script in your Supabase SQL Editor to sync your live database:\n\nCREATE TABLE IF NOT EXISTS public.enquiries (\n    id TEXT PRIMARY KEY DEFAULT uuid_generate_v4(),\n    name TEXT NOT NULL,\n    contact TEXT NOT NULL,\n    whatsapp TEXT,\n    address TEXT,\n    current_class TEXT,\n    status TEXT NOT NULL DEFAULT 'New',\n    notes TEXT,\n    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL\n);\n\nALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;\n\nCREATE POLICY "Enable all for anon" ON public.enquiries FOR ALL USING (true);\n\nGRANT ALL ON TABLE public.enquiries TO anon, authenticated, service_role;\n\n-- Crucial: Enable real-time updates so tabs sync instantly across devices\nALTER PUBLICATION supabase_realtime ADD TABLE public.enquiries;`);
              }}
              variant="outline"
              className="bg-white hover:bg-slate-50 text-amber-900 border-amber-300 font-bold px-3 py-1.5 text-xs rounded-full h-8 cursor-pointer shadow-sm"
            >
              Get SQL Script
            </Button>
            <Button
              onClick={() => setSyncWarning(null)}
              variant="ghost"
              className="hover:bg-amber-100/50 text-amber-800 font-bold px-3 py-1.5 text-xs rounded-full h-8 cursor-pointer"
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {isAdding && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <Card className="border border-primary/20 shadow-sm bg-primary/5">
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Student Name <span className="text-red-500">*</span></Label>
                    <Input 
                      ref={nameInputRef}
                      placeholder="e.g. John Doe" 
                      value={newEnquiry.name} 
                      onChange={(e) => setNewEnquiry({...newEnquiry, name: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Phone Number <span className="text-red-500">*</span></Label>
                    <Input 
                      placeholder="e.g. +91 98765 43210" 
                      value={newEnquiry.contact} 
                      onChange={(e) => setNewEnquiry({...newEnquiry, contact: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="text-xs font-bold text-slate-700">WhatsApp Number</Label>
                      <button 
                        type="button" 
                        onClick={() => setNewEnquiry(prev => ({ ...prev, whatsapp: prev.contact }))}
                        className="text-[10px] text-primary font-bold hover:underline cursor-pointer"
                      >
                        Same as Phone
                      </button>
                    </div>
                    <Input 
                      placeholder="e.g. +91 98765 43210" 
                      value={newEnquiry.whatsapp} 
                      onChange={(e) => setNewEnquiry({...newEnquiry, whatsapp: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Current Class</Label>
                    <Input 
                      placeholder="e.g. Class 10" 
                      value={newEnquiry.current_class} 
                      onChange={(e) => setNewEnquiry({...newEnquiry, current_class: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Address</Label>
                    <Input 
                      placeholder="e.g. Floor 2, block C, New Delhi" 
                      value={newEnquiry.address} 
                      onChange={(e) => setNewEnquiry({...newEnquiry, address: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2 lg:col-span-3">
                    <Label className="text-xs font-bold text-slate-700">Notes (Optional)</Label>
                    <Input 
                      placeholder="Additional details..." 
                      value={newEnquiry.notes} 
                      onChange={(e) => setNewEnquiry({...newEnquiry, notes: e.target.value})}
                    />
                  </div>
                </div>
                <div className="flex justify-between items-center mt-4 gap-4">
                  <div className="flex-1">
                    {successMsg && (
                      <span
                        className="apple-toast text-xs font-bold text-[#234B8C] bg-blue-50/80 px-3 py-1.5 rounded-full border border-blue-100 inline-block"
                        data-edge="top"
                      >
                        ✓ {successMsg}
                      </span>
                    )}
                  </div>
                  <Button 
                    onClick={handleAdd} 
                    disabled={loading || !newEnquiry.name || !newEnquiry.contact}
                    className="bg-[#234B8C] hover:bg-[#234B8C]/90 rounded-full font-bold cursor-pointer shrink-0"
                  >
                    {loading ? "Saving..." : "Save Enquiry"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-white/70 bg-white/30 pb-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input 
                  placeholder="Search enquiries..." 
                  className="pl-10 rounded-full"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="text-xs font-bold text-slate-600 whitespace-nowrap glass-control px-3 py-1.5 rounded-full">
                  Showing <span className="text-primary">{totalResults}</span> {totalResults === 1 ? 'Result' : 'Results'}
                </div>
                <select
                  value={`${sortField}-${sortOrder}`}
                  onChange={(e) => {
                    const [field, order] = e.target.value.split('-') as [any, any];
                    setSortField(field);
                    setSortOrder(order);
                  }}
                  className="text-xs font-bold glass-control rounded-full px-3 py-1.5 text-slate-700 cursor-pointer outline-none h-8 flex items-center"
                >
                  <option value="created_at-desc">Sort: Latest First</option>
                  <option value="created_at-asc">Sort: Oldest First</option>
                  <option value="name-asc">Sort: Name (A-Z)</option>
                  <option value="name-desc">Sort: Name (Z-A)</option>
                  <option value="current_class-asc">Sort: Class (Asc)</option>
                  <option value="current_class-desc">Sort: Class (Desc)</option>
                  <option value="status-asc">Sort: Status (Asc)</option>
                  <option value="status-desc">Sort: Status (Desc)</option>
                </select>
              </div>
            </div>
            <SegmentedControl
              options={[
                { value: "All", label: "All" },
                { value: "New", label: "New" },
                { value: "Follow-up", label: "Follow-up" },
                { value: "Converted", label: "Converted" },
                { value: "Dropped", label: "Dropped" },
              ]}
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-full md:w-auto"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/50 text-[10px] uppercase font-black text-slate-400 tracking-widest border-b border-slate-100">
                <tr>
                  <th className="px-6 py-4 w-12 text-center">
                    <input 
                      type="checkbox"
                      checked={paginatedEnquiries.length > 0 && paginatedEnquiries.every(e => selectedIds.includes(e.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          const pageIds = paginatedEnquiries.map(enq => enq.id);
                          setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
                        } else {
                          const pageIds = paginatedEnquiries.map(enq => enq.id);
                          setSelectedIds(prev => prev.filter(id => !pageIds.includes(id)));
                        }
                      }}
                      className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4 cursor-pointer accent-primary"
                    />
                  </th>
                  <th className="px-6 py-4">{renderSortHeader('name', 'Student Info')}</th>
                  <th className="px-6 py-4">Contact & WhatsApp</th>
                  <th className="px-6 py-4">{renderSortHeader('current_class', 'Current Class')}</th>
                  <th className="px-6 py-4">Address</th>
                  <th className="px-6 py-4">{renderSortHeader('status', 'Status & Notes')}</th>
                  <th className="px-6 py-4">{renderSortHeader('created_at', 'Date')}</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {initialLoading ? (
                  <tr>
                    <td colSpan={8} className="py-24 text-center">
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.3 }}
                        className="flex flex-col items-center justify-center space-y-4"
                      >
                        <LogoLoader className="w-16 h-16 text-slate-800" />
                        <p className="text-sm text-muted-foreground font-medium animate-pulse">
                          Loading enquiries...
                        </p>
                      </motion.div>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={8} className="py-24 text-center text-slate-500 text-sm">
                       <motion.div
                         initial={{ opacity: 0, scale: 0.8 }}
                         animate={{ opacity: 1, scale: 1 }}
                         className="flex flex-col items-center justify-center space-y-4"
                       >
                         <MessageSquareText className="h-10 w-10 text-destructive mb-2" />
                         <p className="text-lg font-bold text-destructive">Database Connection Error</p>
                         <p className="text-sm text-muted-foreground max-w-sm mx-auto">{error}</p>
                         <Button onClick={() => fetchEnquiries()} variant="outline" className="mt-4">
                           Retry Connection
                         </Button>
                       </motion.div>
                    </td>
                  </tr>
                ) : paginatedEnquiries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500 text-sm">
                      No enquiries found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedEnquiries.map((enq) => (
                    <tr key={enq.id} className={`hover:bg-slate-50/50 transition-colors group ${selectedIds.includes(enq.id) ? "bg-slate-50/80" : ""}`}>
                      <td className="px-6 py-4 w-12 text-center">
                        <input 
                          type="checkbox"
                          checked={selectedIds.includes(enq.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(prev => [...prev, enq.id]);
                            } else {
                              setSelectedIds(prev => prev.filter(id => id !== enq.id));
                            }
                          }}
                          className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4 cursor-pointer accent-primary"
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div 
                          className="flex items-center gap-3 cursor-pointer group/name"
                          onClick={() => setViewingEnquiry(enq)}
                        >
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shadow-sm ${getStatusColor(enq.status)}`}>
                            {enq.name.charAt(0)}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900 group-hover/name:text-primary transition-colors">{enq.name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-slate-700">📞 {enq.contact}</p>
                          {enq.whatsapp && (
                            <p className="text-xs text-[#234B8C] font-medium">💬 {enq.whatsapp}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          {enq.current_class ? (
                            <span className="text-[10px] font-bold text-purple-700 bg-purple-50 border border-purple-100 px-1.5 py-0.5 rounded">
                              Class: {enq.current_class}
                            </span>
                          ) : "—"}
                        </div>
                      </td>
                      <td className="px-6 py-4 max-w-[160px] truncate">
                        <span className="text-xs text-slate-600" title={enq.address}>
                          {enq.address ? `📍 ${enq.address}` : "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4 space-y-1.5">
                        <select 
                          className={`text-xs font-bold px-2.5 py-1 rounded-full border-none cursor-pointer outline-none appearance-none ${getStatusColor(enq.status)}`}
                          value={enq.status}
                          onChange={(e) => handleStatusChange(enq.id, e.target.value as EnquiryStatus)}
                        >
                          <option value="New">● New</option>
                          <option value="Follow-up">● Follow-up</option>
                          <option value="Converted">● Converted</option>
                          <option value="Dropped">● Dropped</option>
                        </select>
                        {enq.notes && (
                          <p className="text-xs text-slate-500 line-clamp-1" title={enq.notes}>
                            📝 {enq.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> 
                          {formatDate(enq.created_at)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right flex justify-end gap-1">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="rounded-full text-slate-400 hover:text-primary hover:bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          onClick={() => setEditingEnquiry(enq)}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="rounded-full text-slate-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          onClick={() => handleDelete(enq.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="px-6 py-4 bg-slate-50/30 border-t border-slate-100 flex items-center justify-between">
              <p className="text-xs font-bold text-slate-500">
                Page <span className="text-slate-900">{currentPage}</span> of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="rounded-full h-8 text-xs font-black cursor-pointer border-slate-200"
                >
                  Previous
                </Button>
                <div className="flex items-center gap-1">
                  {[...Array(totalPages)].map((_, i) => {
                    const page = i + 1;
                    // Show dots if too many pages, but let's keep it simple for now as per user intent
                    // Simple range check
                    if (totalPages <= 5 || page === 1 || page === totalPages || (page >= currentPage - 1 && page <= currentPage + 1)) {
                      return (
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`w-8 h-8 rounded-full text-[10px] font-black transition-colors apple-pressable ${
                            currentPage === page 
                              ? "bg-slate-900 text-white shadow-sm" 
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                        >
                          {page}
                        </button>
                      );
                    } else if (page === currentPage - 2 || page === currentPage + 2) {
                      return <span key={page} className="text-slate-300 text-[10px]">•••</span>;
                    }
                    return null;
                  })}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="rounded-full h-8 text-xs font-black cursor-pointer border-slate-200"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AnimatePresence>
        {viewingEnquiry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={APPLE_SPRING_SNAPPY}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="glass-modal rounded-3xl w-full max-w-lg overflow-hidden"
            >
              <div className={`h-24 flex items-end px-8 pb-4 relative ${getStatusColor(viewingEnquiry.status)}`}>
                <button 
                  onClick={() => setViewingEnquiry(null)}
                  className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/40 transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5 rotate-45 text-white" />
                </button>
                <div className="bg-white p-1 rounded-full shadow-lg translate-y-8">
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-black ${getStatusColor(viewingEnquiry.status)}`}>
                    {viewingEnquiry.name.charAt(0)}
                  </div>
                </div>
              </div>

              <div className="px-8 pt-12 pb-8 space-y-6">
                <div>
                  <h2 className="text-2xl font-black text-slate-900">{viewingEnquiry.name}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${getStatusColor(viewingEnquiry.status)}`}>
                      {viewingEnquiry.status}
                    </span>
                    <span className="text-xs text-slate-400 font-medium tracking-tight">
                      Enquired on {formatDate(viewingEnquiry.created_at)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Phone Number</p>
                    <p className="text-sm font-bold text-slate-700 select-all">{viewingEnquiry.contact}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">WhatsApp</p>
                    <p className="text-sm font-bold text-[#234B8C] select-all">{viewingEnquiry.whatsapp || "Not provided"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Current Class</p>
                    <p className="text-sm font-bold text-purple-700 bg-purple-50 inline-block px-2 py-0.5 rounded border border-purple-100 italic">
                      {viewingEnquiry.current_class || "Not provided"}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 pt-2">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Full Address</p>
                  <p className="text-sm font-medium text-slate-600 leading-relaxed italic">
                    {viewingEnquiry.address ? `📍 ${viewingEnquiry.address}` : "No address details provided."}
                  </p>
                </div>

                {viewingEnquiry.notes && (
                  <div className="space-y-2 pt-2 bg-slate-50 p-4 rounded-2xl border border-slate-100 italic">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Special Notes</p>
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                      "{viewingEnquiry.notes}"
                    </p>
                  </div>
                )}

                <div className="pt-4 flex gap-3">
                  <Button 
                    onClick={() => {
                      setEditingEnquiry(viewingEnquiry);
                      setViewingEnquiry(null);
                    }}
                    variant="outline"
                    className="flex-1 rounded-full font-bold h-11 cursor-pointer"
                  >
                    Edit Details
                  </Button>
                  <Button 
                    onClick={() => setViewingEnquiry(null)}
                    className="flex-1 bg-slate-900 text-white rounded-full font-bold h-11 hover:bg-slate-800 cursor-pointer"
                  >
                    Close View
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        {editingEnquiry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={APPLE_SPRING_SNAPPY}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="glass-modal rounded-3xl w-full max-w-xl overflow-hidden"
            >
              <div className="h-20 bg-slate-50 flex items-center justify-between px-8 border-b border-slate-100">
                <h2 className="text-xl font-black text-slate-800 flex items-center gap-2">
                  <Edit className="w-5 h-5 text-primary" /> Edit Enquiry Details
                </h2>
                <button 
                  onClick={() => setEditingEnquiry(null)}
                  className="p-2 rounded-full hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5 rotate-45 text-slate-500" />
                </button>
              </div>

              <div className="px-8 py-6 space-y-4 max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Student Name <span className="text-red-500">*</span></Label>
                    <Input 
                      placeholder="e.g. John Doe" 
                      value={editingEnquiry.name} 
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, name: e.target.value})}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Phone Number <span className="text-red-500">*</span></Label>
                    <Input 
                      placeholder="e.g. +91 98765 43210" 
                      value={editingEnquiry.contact} 
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, contact: e.target.value})}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="text-xs font-bold text-slate-700">WhatsApp Number</Label>
                      <button 
                        type="button" 
                        onClick={() => setEditingEnquiry(prev => prev ? ({ ...prev, whatsapp: prev.contact }) : null)}
                        className="text-[10px] text-primary font-bold hover:underline cursor-pointer"
                      >
                        Same as Phone
                      </button>
                    </div>
                    <Input 
                      placeholder="e.g. +91 98765 43210" 
                      value={editingEnquiry.whatsapp || ""} 
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, whatsapp: e.target.value})}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Current Class</Label>
                    <Input 
                      placeholder="e.g. Class 10" 
                      value={editingEnquiry.current_class || ""} 
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, current_class: e.target.value})}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Status</Label>
                    <select 
                      className="w-full text-sm font-semibold p-2.5 rounded-lg border border-slate-200 bg-white"
                      value={editingEnquiry.status}
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, status: e.target.value as EnquiryStatus})}
                    >
                      <option value="New">New</option>
                      <option value="Follow-up">Follow-up</option>
                      <option value="Converted">Converted</option>
                      <option value="Dropped">Dropped</option>
                    </select>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Address</Label>
                    <Input 
                      placeholder="e.g. Floor 2, block C, New Delhi" 
                      value={editingEnquiry.address || ""} 
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, address: e.target.value})}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Notes</Label>
                    <textarea 
                      placeholder="Additional details..." 
                      value={editingEnquiry.notes || ""} 
                      onChange={(e) => setEditingEnquiry({...editingEnquiry, notes: e.target.value})}
                      className="w-full min-h-[100px] text-sm p-3 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                <div className="pt-4 flex gap-3 border-t border-slate-100">
                  <Button 
                    onClick={() => setEditingEnquiry(null)}
                    variant="outline"
                    className="flex-1 rounded-full font-bold h-11 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button 
                    onClick={handleUpdate}
                    disabled={!editingEnquiry.name || !editingEnquiry.contact}
                    className="flex-1 bg-[#234B8C] hover:bg-[#234B8C]/90 text-white rounded-full font-bold h-11 cursor-pointer"
                  >
                    Save Changes
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        {showDuplicatesModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={APPLE_SPRING_SNAPPY}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25, ease: EASE_OUT_BEZIER }}
              className="glass-modal rounded-3xl w-full max-w-3xl overflow-hidden"
            >
              <div className="h-20 bg-slate-50 flex items-center justify-between px-8 border-b border-slate-100">
                <h2 className="text-xl font-black text-slate-800 flex items-center gap-2">
                  <Trash2 className="w-5 h-5 text-red-500" /> Duplicate Finder & Bulk-Delete
                </h2>
                <button 
                  onClick={() => setShowDuplicatesModal(false)}
                  className="p-2 rounded-full hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5 rotate-45 text-slate-500" />
                </button>
              </div>

              <div className="px-8 py-6 space-y-4 max-h-[65vh] overflow-y-auto">
                <p className="text-sm text-slate-500">
                  We automatically analyze student database profiles to detect duplicate records containing identical names or phone numbers. Select which record to keep for each group and click resolve to bulk-delete redundant entries.
                </p>

                {duplicateGroups.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <div className="text-4xl">🎉</div>
                    <h3 className="font-bold text-slate-800">Clear Records</h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                      Excellent! No duplicate student enquiries were found with matching names or contact details.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center bg-red-50/50 p-4 rounded-2xl border border-red-100">
                      <div>
                        <p className="text-sm font-bold text-red-800">{duplicateGroups.length} Duplicate Groups Found</p>
                        <p className="text-xs text-red-600">Select the primary record you want to keep in each group.</p>
                      </div>
                      <Button
                        onClick={handleResolveAll}
                        disabled={resolvingBulk}
                        className="bg-red-600 hover:bg-red-700 text-white rounded-full font-bold text-xs h-9 cursor-pointer shadow-md"
                      >
                        {resolvingBulk ? "Resolving Duplicates..." : "Resolve All & Bulk Delete"}
                      </Button>
                    </div>

                    <div className="space-y-4">
                      {duplicateGroups.map((group, groupIdx) => {
                        const sampleEnq = group[0];
                        const count = group.length;
                        
                        // Detect duplication reason
                        const cleanPhone = (num: string) => num ? num.replace(/\D/g, "") : "";
                        const sharesPhone = group.every((e, _, arr) => cleanPhone(e.contact) && cleanPhone(e.contact) === cleanPhone(arr[0].contact));
                        const groupTypeLabel = sharesPhone 
                          ? `Identical Number: ${sampleEnq.contact}`
                          : `Identical Name: ${sampleEnq.name}`;

                        return (
                          <div key={groupIdx} className="border border-slate-100 rounded-2xl bg-slate-50/30 overflow-hidden shadow-sm">
                            <div className="bg-slate-100/50 px-5 py-3 border-b border-slate-100 flex justify-between items-center">
                              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500" />
                                {groupTypeLabel} ({count} copies)
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleResolveGroup(groupIdx, group)}
                                className="text-xs rounded-full border-red-200 hover:bg-red-50 text-red-600 hover:text-red-700 h-7"
                              >
                                Clean Group
                              </Button>
                            </div>
                            <div className="divide-y divide-slate-100/60 bg-white">
                              {group.map((enq) => {
                                const isSelectedToKeep = keepIds[groupIdx] === enq.id;
                                return (
                                  <label 
                                    key={enq.id}
                                    onClick={() => setKeepIds(prev => ({ ...prev, [groupIdx]: enq.id }))}
                                    className={`px-5 py-3.5 flex items-start gap-4 hover:bg-slate-50/55 transition-colors text-left cursor-pointer ${
                                      isSelectedToKeep ? "bg-blue-50/10" : ""
                                    }`}
                                  >
                                    <input 
                                      type="radio"
                                      name={`dup-keep-${groupIdx}`}
                                      checked={isSelectedToKeep}
                                      onChange={() => {}}
                                      className="mt-1 accent-amber-600 cursor-pointer h-4 w-4"
                                    />
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <div className="flex items-center gap-2">
                                        <p className="text-sm font-semibold text-slate-800">{enq.name}</p>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getStatusColor(enq.status)}`}>
                                          {enq.status}
                                        </span>
                                        {isSelectedToKeep && (
                                          <span className="text-[10px] bg-blue-50 text-blue-700 font-extrabold px-2 py-0.5 rounded border border-blue-100">
                                            KEEP PRIMARY
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex flex-wrap text-xs text-slate-400 gap-x-4">
                                        <span>Phone: {enq.contact}</span>
                                        {enq.current_class && <span>Class: {enq.current_class}</span>}
                                        <span>Added: {formatDate(enq.created_at)}</span>
                                      </div>
                                      {enq.notes && (
                                        <p className="text-xs text-slate-500 italic truncate max-w-md">"{enq.notes}"</p>
                                      )}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="h-20 bg-slate-50 border-t border-slate-100 px-8 flex items-center justify-end">
                <Button 
                  onClick={() => setShowDuplicatesModal(false)}
                  className="bg-slate-900 hover:bg-slate-800 text-white rounded-full font-bold px-6 h-11 cursor-pointer"
                >
                  Close Manager
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24, x: "-50%", scale: 0.97 }}
            animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: 24, x: "-50%", scale: 0.97 }}
            transition={APPLE_SPRING_PANEL}
            className="fixed bottom-6 left-1/2 z-40 bg-slate-900/90 border border-slate-700/70 text-white px-6 py-4 rounded-3xl sm:rounded-full shadow-2xl flex flex-col sm:flex-row items-center gap-4 sm:gap-6 backdrop-blur-xl max-w-[95vw] sm:max-w-none"
          >
            <div className="flex items-center gap-3">
              <span className="text-xs font-black text-slate-300 tracking-wider uppercase whitespace-nowrap">
                <span className="text-blue-400 font-extrabold text-sm bg-white/10 px-2.5 py-1 rounded-full mr-1.5">{selectedIds.length}</span> Selected
              </span>
              <div className="hidden sm:block h-4 w-[1px] bg-white/20" />
            </div>
            
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              <span className="text-[10px] uppercase font-black tracking-widest text-slate-400 mr-1 sm:mr-2">Mark:</span>
              <Button
                size="sm"
                variant="ghost"
                disabled={bulkUpdating}
                onClick={() => handleBulkStatusChange("New")}
                className="text-xs hover:bg-white/10 text-white rounded-full h-8 px-2.5 font-bold hover:text-blue-400 transition-colors cursor-pointer"
              >
                ● New
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={bulkUpdating}
                onClick={() => handleBulkStatusChange("Follow-up")}
                className="text-xs hover:bg-white/10 text-white rounded-full h-8 px-2.5 font-bold hover:text-orange-400 transition-colors cursor-pointer"
              >
                ● Follow-up
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={bulkUpdating}
                onClick={() => handleBulkStatusChange("Converted")}
                className="text-xs hover:bg-white/10 text-white rounded-full h-8 px-2.5 font-bold hover:text-blue-400 transition-colors cursor-pointer"
              >
                ● Converted
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={bulkUpdating}
                onClick={() => handleBulkStatusChange("Dropped")}
                className="text-xs hover:bg-white/10 text-white rounded-full h-8 px-2.5 font-bold hover:text-red-400 transition-colors cursor-pointer"
              >
                ● Dropped
              </Button>
            </div>

            <div className="hidden sm:block h-4 w-[1px] bg-white/20" />
            
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={bulkUpdating}
                onClick={() => {
                  if (confirm(`Are you sure you want to bulk-delete these ${selectedIds.length} selected enquiries?`)) {
                    handleBulkDelete();
                  }
                }}
                className="text-xs hover:bg-red-500/20 text-red-400 hover:text-red-300 rounded-full h-8 px-3 font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds([])}
                className="text-xs hover:bg-white/10 text-slate-300 rounded-full h-8 px-3 transition-colors cursor-pointer"
              >
                Deselect
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
