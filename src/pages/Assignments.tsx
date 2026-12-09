import React, { useState, useEffect, useRef } from "react";
import { 
  Library, Plus, Search, FileText, Trash2, Calendar, 
  Upload, X, CheckCircle2, Download, AlertCircle, File, 
  FolderPlus, Tag, Filter, Loader2
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { 
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter
} from "../components/ui/dialog";
import { api } from "../lib/api";
import { Assignment } from "../types";
import { format } from "date-fns";
import { formatDate } from "../lib/utils";
import { useAuth } from "../contexts/AuthContext";
import { LogoLoader } from "../components/ui/LogoLoader";
import { compressDocument } from "../lib/compression";
import { googleSignIn } from "../lib/firebase";

export default function Assignments() {
  const { profile } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Category States
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [newFileCategory, setNewFileCategory] = useState("General");

  // Create Category States
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Delete Category States
  const [deleteCategoryName, setDeleteCategoryName] = useState<string | null>(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);

  // Google Drive Authentication
  const [driveToken, setDriveToken] = useState<string | null>(null);

  const loginToDrive = async () => {
    try {
      setErrorMessage(null);
      const result = await googleSignIn();
      if (result?.accessToken) {
        setDriveToken(result.accessToken);
      }
    } catch (err) {
      setErrorMessage("Google Drive authorization failed.");
      console.error(err);
    }
  };

  // Custom categories fetched from Supabase
  const [dbCategories, setDbCategories] = useState<{ id: string; name: string }[]>([]);

  // Upload States
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Selected File Item structure for multiple uploads
  interface SelectedFileItem {
    id: string;
    original: File;
    compressed: File | null;
    title: string;
    progress: number;
    status: 'pending' | 'compressing' | 'ready' | 'uploading' | 'success' | 'error';
    errorMessage?: string;
    savings: { original: number; compressed: number; percent: number } | null;
  }

  // Multiple Selected Files State
  const [selectedFiles, setSelectedFiles] = useState<SelectedFileItem[]>([]);

  // Compression States
  const [compressionPreset, setCompressionPreset] = useState<"high" | "balanced" | "low">("balanced");
  const [autoCompress, setAutoCompress] = useState(true);

  // Derived compression state helpers for backward-compatibility with UI
  const isCompressing = selectedFiles.some(f => f.status === 'compressing');
  const originalFile = selectedFiles.length > 0 ? selectedFiles[0].original : null;
  const newFile = selectedFiles.length > 0 ? (selectedFiles[0].compressed || selectedFiles[0].original) : null;
  const compressionSavings = selectedFiles.length > 0 ? selectedFiles[0].savings : null;

  const runCompressionForItem = async (item: SelectedFileItem, level: "high" | "balanced" | "low" = compressionPreset) => {
    setSelectedFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'compressing', progress: 0 } : f));
    try {
      const result = await compressDocument(item.original, level, (p) => {
        setSelectedFiles(prev => prev.map(f => f.id === item.id ? { ...f, progress: p } : f));
      });
      setSelectedFiles(prev => prev.map(f => f.id === item.id ? { 
        ...f, 
        compressed: result.file, 
        status: 'ready', 
        progress: 100,
        savings: {
          original: result.originalSize,
          compressed: result.compressedSize,
          percent: result.savingsPercent
        }
      } : f));
    } catch (err: any) {
      console.error("Compression error:", err);
      setSelectedFiles(prev => prev.map(f => f.id === item.id ? { 
        ...f, 
        compressed: item.original, 
        status: 'ready', 
        progress: 100,
        savings: null,
        errorMessage: "Compression bypassed"
      } : f));
    }
  };

  const handlePresetChange = (preset: "high" | "balanced" | "low") => {
    setCompressionPreset(preset);
    selectedFiles.forEach(item => {
      if (autoCompress && item.status !== 'success') {
        runCompressionForItem(item, preset);
      }
    });
  };

  const handleAutoCompressToggle = (enabled: boolean) => {
    setAutoCompress(enabled);
    setSelectedFiles(prev => prev.map(item => {
      if (item.status === 'success') return item;
      if (enabled) {
        setTimeout(() => runCompressionForItem(item, compressionPreset), 0);
        return { ...item, status: 'compressing', progress: 0 };
      } else {
        return { ...item, compressed: null, savings: null, status: 'ready', progress: 0 };
      }
    }));
  };

  // Delete Confirmation States
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load assignments on mount
  useEffect(() => {
    loadAssignments();
    loadCategories();
  }, []);

  // Sync Categories dynamically
  useEffect(() => {
    const dbCategoryNames = dbCategories.map((c) => c.name);
    const activeCategories = assignments
      .map((a) => a.category)
      .filter((c): c is string => !!c);
    
    // Merge all unique categories from DB and active assignments, always ensuring "General" is present
    const merged = Array.from(new Set(["General", ...dbCategoryNames, ...activeCategories]));
    setCategories(merged);

    // Default to a sensible default if categories are available
    if (!merged.includes(newFileCategory)) {
      setNewFileCategory("General");
    }
  }, [assignments, dbCategories, newFileCategory]);

  const loadCategories = async () => {
    try {
      const data = await api.getAssignmentCategories();
      setDbCategories(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load categories from Supabase", error);
    }
  };

  const loadAssignments = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getAssignments();
      setAssignments(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error("Failed to load assignments", error);
      setError(error.message || "Failed to connect to assignment database.");
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) {
      setCategoryError("Please enter a category name");
      return;
    }
    
    setIsCreatingCategory(true);
    setCategoryError(null);
    
    try {
      // Simulate minimal delay for sleek premium UX
      await new Promise((resolve) => setTimeout(resolve, 600));
      
      const newCat = newCategoryName.trim();
      const dbCategoryNames = dbCategories.map((c) => c.name);
      
      if (dbCategoryNames.map((c: string) => c.toLowerCase()).includes(newCat.toLowerCase())) {
        setCategoryError("This category already exists!");
        setIsCreatingCategory(false);
        return;
      }
      
      // Store in Supabase
      await api.addAssignmentCategory({ name: newCat });
      
      // Sync fresh categories state from Supabase
      await loadCategories();
      
      setNewFileCategory(newCat); // Set newly created category as default
      setNewCategoryName("");
      setCategoryDialogOpen(false);
    } catch (err) {
      console.error(err);
      setCategoryError("Failed to save category.");
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleDeleteCategorySubmit = async () => {
    if (!deleteCategoryName) return;
    try {
      setIsDeletingCategory(true);
      
      // Delete from Supabase
      await api.deleteAssignmentCategory(deleteCategoryName);

      // Sync fresh categories state from Supabase
      await loadCategories();
      
      // Reset selected/file categories if they match deleted one
      if (selectedCategory === deleteCategoryName) {
        setSelectedCategory("All");
      }
      
    } catch (err) {
      console.error("Failed to delete category", err);
    } finally {
      setIsDeletingCategory(false);
      setDeleteCategoryName(null);
    }
  };

  const addFiles = (files: File[]) => {
    const newItems: SelectedFileItem[] = [];
    const invalidFiles: string[] = [];

    files.forEach(file => {
      const isPdf = file.type === "application/pdf" || file.name.endsWith(".pdf");
      const isImage = file.type.startsWith("image/");

      if (isPdf || isImage) {
        const id = `item-${Math.random().toString(36).substring(2, 9)}`;
        const title = file.name.replace(/\.[^/.]+$/, "");
        const item: SelectedFileItem = {
          id,
          original: file,
          compressed: null,
          title,
          progress: 0,
          status: autoCompress ? 'compressing' : 'ready',
          savings: null
        };
        newItems.push(item);
      } else {
        invalidFiles.push(file.name);
      }
    });

    if (invalidFiles.length > 0) {
      setErrorMessage(`Skipped unsupported files: ${invalidFiles.join(", ")}. Please upload PDF or image files only.`);
    }

    if (newItems.length > 0) {
      setSelectedFiles(prev => [...prev, ...newItems]);
      
      newItems.forEach(item => {
        if (autoCompress) {
          runCompressionForItem(item, compressionPreset);
        }
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    if (e.target.files && e.target.files.length > 0) {
      const filesArray: File[] = [];
      for (let i = 0; i < e.target.files.length; i++) {
        const f = e.target.files.item(i);
        if (f) filesArray.push(f);
      }
      addFiles(filesArray);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (isUploading) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const filesArray: File[] = [];
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const f = e.dataTransfer.files.item(i);
        if (f) filesArray.push(f);
      }
      addFiles(filesArray);
    }
  };

  const uploadSingleItem = async (item: SelectedFileItem, token: string): Promise<boolean> => {
    const fileToUpload = item.compressed || item.original;
    
    let url = "#";
    let uploadSuccess = false;

    try {
      const metadata = {
        name: fileToUpload.name,
        mimeType: fileToUpload.type,
      };

      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
      form.append('file', fileToUpload);

      const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: form
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Drive upload failed: ${errorText}`);
      }

      const data = await response.json();
      if (data.webViewLink) {
        url = data.webViewLink;
        uploadSuccess = true;
      } else {
        throw new Error("No webViewLink returned from Drive API");
      }
    } catch (err) {
      console.error(`Google Drive upload failed for ${item.original.name}`, err);
      return false; // Stop here if upload fails
    }

    try {
      const username = profile?.full_name || profile?.username || "Admin";
      await api.addAssignment({
        title: item.title.trim(),
        url: url,
        uploaded_by: username,
        created_at: new Date().toISOString(),
        category: newFileCategory
      });
      return true;
    } catch (err) {
      console.error(`Failed to record metadata for ${item.original.name}`, err);
      return false;
    }
  };

  const handleUploadSubmit = async () => {
    if (!driveToken) {
      setErrorMessage("Please authorize Google Drive first.");
      return;
    }

    const pendingFiles = selectedFiles.filter(f => f.status !== 'success');
    if (pendingFiles.length === 0) {
      setErrorMessage("No pending files to upload.");
      return;
    }

    // Verify all pending files have a valid non-empty title
    const missingTitles = pendingFiles.some(f => !f.title.trim());
    if (missingTitles) {
      setErrorMessage("Please ensure all files have a valid title.");
      return;
    }

    try {
      setIsUploading(true);
      setErrorMessage(null);
      setUploadProgress(10);

      let completedCount = 0;
      
      for (let i = 0; i < pendingFiles.length; i++) {
        const item = pendingFiles[i];
        
        // Update state to uploading
        setSelectedFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'uploading', progress: 30 } : f));
        
        const success = await uploadSingleItem(item, driveToken);
        
        if (success) {
          setSelectedFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'success', progress: 100 } : f));
        } else {
          setSelectedFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'error', progress: 100, errorMessage: 'Upload failed' } : f));
        }

        completedCount++;
        setUploadProgress(Math.round((completedCount / pendingFiles.length) * 100));
      }

      const updatedFiles = await api.getAssignments();
      setAssignments(Array.isArray(updatedFiles) ? updatedFiles : []);

      // Delay slightly for smooth completion state visual
      setTimeout(() => {
        setSelectedFiles(prev => {
          const stillFailed = prev.filter(f => f.status === 'error');
          if (stillFailed.length === 0) {
            setUploadDialogOpen(false);
            return [];
          } else {
            setErrorMessage(`Successfully uploaded ${prev.length - stillFailed.length} files. ${stillFailed.length} files failed.`);
            return stillFailed;
          }
        });
        setIsUploading(false);
        setUploadProgress(0);
      }, 1000);

    } catch (error: any) {
      console.error("Upload process encountered an error", error);
      setErrorMessage("Upload process encountered an error. Some files may not have uploaded.");
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteConfirmId) return;
    try {
      setIsDeleting(true);
      await api.deleteAssignment(deleteConfirmId);
      await loadAssignments();
    } catch (err) {
      console.error("Failed to delete", err);
    } finally {
      setIsDeleting(false);
      setDeleteConfirmId(null);
    }
  };

  // Safe robust date formatting to prevent crash
  const safeFormatDate = (dateStr: any): string => {
    return formatDate(dateStr) || "N/A";
  };

  // Consistent color mapping function for category tags
  const getCategoryColor = (cat?: string): string => {
    if (!cat) return "bg-slate-50 text-slate-600 border-slate-100";
    const cleanCat = cat.trim();
    // Deterministic hash based on category string
    const hash = cleanCat.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const colors = [
      "bg-blue-50 text-blue-600 border-blue-100/60",
      "bg-blue-50 text-amber-600 border-blue-100/60",
      "bg-amber-50 text-amber-600 border-amber-100/60",
      "bg-violet-50 text-violet-600 border-violet-100/60",
      "bg-rose-50 text-rose-600 border-rose-100/60",
      "bg-teal-50 text-teal-600 border-teal-100/60",
      "bg-cyan-50 text-cyan-600 border-cyan-100/60",
      "bg-indigo-50 text-indigo-600 border-indigo-100/60",
    ];
    return colors[hash % colors.length];
  };

  const filteredAssignments = (assignments || []).filter((hw) => {
    if (!hw || typeof hw !== 'object') return false;
    const matchesSearch = (hw.title || "").toLowerCase().includes((searchQuery || "").toLowerCase());
    const matchesCategory = selectedCategory === "All" || (hw.category || "General") === selectedCategory;
    return matchesSearch && matchesCategory;
  }).sort((a, b) => {
    const timeA = a && a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b && b.created_at ? new Date(b.created_at).getTime() : 0;
    return (isNaN(timeB) ? 0 : timeB) - (isFinite(timeA) ? timeA : 0);
  });

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="desktop-page-title flex items-center gap-3">
            <Library className="h-7 w-7 text-primary" />
            Assignments
          </h1>
          <p className="text-slate-500 mt-2 font-medium">
            Manage, categorize, and share assignment PDFs for students
          </p>
        </div>
        <Button 
          onClick={() => {
            setUploadDialogOpen(true);
            setErrorMessage(null);
            setSelectedFiles([]);
            setUploadProgress(0);
          }}
          className="bg-primary hover:bg-primary/90 text-white font-semibold py-2 px-6 rounded-xl shadow-lg hover:shadow-xl h-12"
        >
          <Plus className="w-5 h-5 mr-2" />
          Upload Assignment
        </Button>
      </div>

      {/* Categories Filter list - Capsule Tabs layout */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest">
            <Tag className="w-4 h-4 text-slate-400" />
            Filter by Category
          </div>
          <button
            type="button"
            onClick={() => setCategoryDialogOpen(true)}
            className="text-xs font-bold text-primary hover:text-primary/80 flex items-center gap-1.5 bg-primary/5 hover:bg-primary/10 px-2.5 py-1 rounded-lg transition-colors apple-pressable"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            + Add Category
          </button>
        </div>
        <div className="flex flex-wrap gap-2 pb-1 overflow-x-auto select-none no-scrollbar">
          <button
            onClick={() => setSelectedCategory("All")}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors apple-pressable flex items-center gap-2 shrink-0 ${
              selectedCategory === "All"
                ? "bg-primary text-white shadow-md shadow-primary/20"
                : "bg-white hover:bg-slate-50 text-slate-600 border border-slate-100 shadow-sm"
            }`}
          >
            All
            <span 
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition-colors ${
                selectedCategory === "All" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              {assignments.length}
            </span>
          </button>
          
          {categories.map((cat) => {
            const count = assignments.filter((a) => (a.category || "General") === cat).length;
            const isSelected = selectedCategory === cat;
            return (
              <div key={cat} className="relative flex items-center shrink-0 group">
                <button
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`pl-4 pr-10 py-2.5 rounded-xl text-sm font-semibold transition-colors apple-pressable flex items-center gap-2 shrink-0 ${
                    isSelected
                      ? "bg-primary text-white shadow-md shadow-primary/20"
                      : "bg-white hover:bg-slate-50 text-slate-600 border border-slate-100 shadow-sm"
                  }`}
                >
                  <span>{cat}</span>
                  <span 
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition-colors ${
                      isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteCategoryName(cat);
                  }}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md transition-colors ${
                    isSelected 
                      ? "text-white/70 hover:text-white hover:bg-white/15" 
                      : "text-slate-400 hover:text-red-500 hover:bg-red-50"
                  }`}
                  title={`Delete category "${cat}"`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input 
            placeholder="Search assignments by name..." 
            className="pl-9 h-11 bg-slate-50 border-transparent focus:bg-white transition-colors rounded-xl w-full text-sm font-medium"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500 bg-slate-50/50 px-3.5 py-1.5 rounded-xl border border-slate-100">
          <FileText className="w-4 h-4 text-primary" />
          {filteredAssignments.length} Assignment{filteredAssignments.length !== 1 ? 's' : ''} in {selectedCategory}
        </div>
      </div>

      {/* Assignments list */}
      {error && (
        <div className="mb-8 p-12 rounded-3xl bg-destructive/5 border border-destructive/10 flex flex-col items-center justify-center text-center space-y-4">
          <AlertCircle className="h-12 w-12 text-destructive opacity-80" />
          <div className="space-y-1">
            <p className="text-xl font-bold text-destructive">Library Connection Error</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">{error}</p>
          </div>
          <Button onClick={loadAssignments} variant="outline" className="mt-4 border-destructive/30 text-destructive hover:bg-destructive/10">
            Retry Connection
          </Button>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[40vh]">
          <LogoLoader className="w-16 h-16 text-slate-800" />
          <p className="mt-4 text-sm font-medium text-slate-500 animate-pulse">Loading assignments...</p>
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center text-center px-4 bg-white rounded-3xl border border-slate-100 border-dashed shadow-sm">
          <div className="w-20 h-20 bg-primary/5 rounded-full flex items-center justify-center mb-6">
            <Library className="w-10 h-10 text-primary/40" />
          </div>
          <h3 className="text-xl font-bold text-slate-800 mb-2">No assignments found</h3>
          <p className="text-slate-500 max-w-sm text-sm font-medium leading-relaxed">
            {searchQuery 
              ? "We couldn't find any assignments matching your search. Try different keywords or select another category."
              : `You haven't uploaded any assignments under category "${selectedCategory}" yet. Click upload to get started.`}
          </p>
          {(searchQuery || selectedCategory !== "All") && (
            <Button 
              variant="outline" 
              className="mt-6 rounded-xl border-slate-200 hover:bg-slate-50" 
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("All");
              }}
            >
              Reset Filters
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAssignments.map((hw, idx) => (
            <div
              key={hw.id || `item-${idx}`}
              onClick={() => hw.url && hw.url !== "#" && window.open(hw.url, '_blank')}
              className="group relative glass-card glass-card-interactive apple-pressable rounded-2xl p-5 cursor-pointer flex flex-col items-start gap-4"
            >
              {/* Delete button positioned nicely */}
              <div className="absolute top-4 right-4" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => setDeleteConfirmId(hw.id)}
                  className="p-2 bg-slate-50 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100 md:opacity-0 group-hover:opacity-100 focus:opacity-100"
                  title="Delete Assignment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              
              {/* Icon & Category Badge */}
              <div className="w-full flex items-center justify-between">
                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center border border-indigo-100 shrink-0 text-indigo-500">
                  <FileText className="w-6 h-6" />
                </div>
                <span className={`px-2.5 py-1 text-xs font-bold rounded-lg border ml-auto mr-1 ${getCategoryColor(hw.category || "General")}`}>
                  {hw.category || "General"}
                </span>
              </div>
              
              {/* Title */}
              <div className="w-full">
                <h3 className="font-bold text-slate-800 text-lg mb-1 line-clamp-2 pr-8">{hw.title || "Untitled Assignment"}</h3>
              </div>

              <div className="w-full flex justify-between items-center text-xs mt-auto">
                <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {safeFormatDate(hw.created_at)}
                </div>
              </div>

              <div className="w-full flex justify-between items-center text-xs mt-2 border-t border-slate-100 pt-3">
                <span className="text-slate-500 font-semibold">By {hw.uploaded_by || "Instructor"}</span>
                <Button variant="ghost" size="sm" className="h-7 text-primary hover:text-primary hover:bg-primary/5 rounded-lg text-xs font-bold">
                  <Download className="w-3.5 h-3.5 mr-1" /> View / Download
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog open={uploadDialogOpen} onOpenChange={(open) => {
        if (!isUploading) {
          setUploadDialogOpen(open);
          if (!open) {
            setSelectedFiles([]);
            setErrorMessage(null);
          }
        }
      }}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <Upload className="w-5 h-5 text-primary" />
              Upload Assignments
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm">
              Add assignments under a specified category with smart client-side document size reduction.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-100 text-red-600 rounded-xl text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Category Dropdown and Create Button Trigger */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Target Category</label>
                <button 
                  type="button"
                  onClick={() => setCategoryDialogOpen(true)}
                  className="text-primary hover:text-primary/85 text-xs font-bold flex items-center gap-1 transition-colors"
                >
                  <FolderPlus className="w-4 h-4" />
                  + Create Category
                </button>
              </div>
              <select
                value={newFileCategory}
                onChange={(e) => setNewFileCategory(e.target.value)}
                disabled={isUploading}
                className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60 cursor-pointer font-medium text-slate-700"
              >
                {categories.length === 0 ? (
                  <option value="General">General (Default)</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))
                )}
              </select>
            </div>

            {/* Selected Files List & Add More Controls */}
            {selectedFiles.length > 0 ? (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Selected files ({selectedFiles.length})
                  </label>
                  {!isUploading && (
                    <button 
                      onClick={() => setSelectedFiles([])}
                      className="text-[10px] font-black uppercase text-slate-400 hover:text-red-500 transition-colors tracking-wider"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                <div className="max-h-64 overflow-y-auto pr-1 space-y-2 border border-slate-100 bg-slate-50/50 p-2.5 rounded-2xl custom-scrollbar">
                  {selectedFiles.map((item) => (
                    <div 
                      key={item.id}
                      className="flex items-start gap-3 p-3 bg-white border border-slate-100 rounded-xl relative hover:border-slate-200 transition-colors shadow-sm"
                    >
                      <div className="w-9 h-9 bg-indigo-50 text-indigo-500 rounded-lg flex items-center justify-center border border-indigo-100 shrink-0 mt-0.5">
                        <FileText className="w-5 h-5" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 truncate font-semibold block max-w-[220px]" title={item.original.name}>
                            {item.original.name}
                          </span>
                          {!isUploading && (
                            <button
                              type="button"
                              onClick={() => setSelectedFiles(prev => prev.filter(f => f.id !== item.id))}
                              className="text-slate-400 hover:text-red-500 p-1 hover:bg-slate-50 rounded transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Editable Title Input */}
                        <div className="space-y-1">
                          <Input
                            placeholder="Assign a title..."
                            value={item.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelectedFiles(prev => prev.map(f => f.id === item.id ? { ...f, title: val } : f));
                            }}
                            disabled={isUploading}
                            className="h-8 rounded-lg text-xs"
                          />
                        </div>

                        {/* File metrics & individual status details */}
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                          <span>Orig: {(item.original.size / 1024 / 1024).toFixed(2)} MB</span>
                          
                          {item.status === 'compressing' && (
                            <span className="text-amber-500 font-bold flex items-center gap-1">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> Compress ({item.progress}%)
                            </span>
                          )}
                          {item.status === 'ready' && item.savings && (
                            <span className="text-emerald-500 font-bold">
                              Comp: {(item.compressed ? item.compressed.size / 1024 / 1024 : item.original.size / 1024 / 1024).toFixed(2)} MB ({item.savings.percent}% saved)
                            </span>
                          )}
                          {item.status === 'ready' && !item.savings && (
                            <span className="text-slate-500 font-semibold">Ready (Original Size)</span>
                          )}
                          {item.status === 'uploading' && (
                            <span className="text-blue-500 font-bold flex items-center gap-1 animate-pulse">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> Uploading ({item.progress}%)
                            </span>
                          )}
                          {item.status === 'success' && (
                            <span className="text-emerald-600 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Done
                            </span>
                          )}
                          {item.status === 'error' && (
                            <span className="text-red-500 font-bold">{item.errorMessage || "Error"}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {!isUploading && (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-10 border-dashed border-2 border-slate-200/80 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-600 hover:text-primary transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add More Files
                  </Button>
                )}
              </div>
            ) : (
              /* Drag and Drop Box */
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Document or Image Files</label>
                <div 
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onClick={() => !isUploading && fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 rounded-2xl p-8 flex flex-col items-center justify-center transition-colors cursor-pointer group"
                >
                  <input 
                    type="file" 
                    multiple
                    accept="application/pdf,image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden" 
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    disabled={isUploading}
                  />
                  
                  <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm mb-3 text-slate-400 border border-slate-100">
                      <Upload className="w-6 h-6 text-slate-400" />
                    </div>
                    <p className="font-bold text-slate-700 text-sm">Click to select PDF/Image files or drag & drop</p>
                    <p className="text-xs text-slate-400 mt-1">Supports PDF, PNG, JPG, WebP up to 12MB (Supports multi-select)</p>
                  </div>
                </div>
              </div>
            )}

            {/* Premium Document Optimizer Panel */}
            {selectedFiles.length > 0 && (
              <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <div className={`w-2 h-2 rounded-full ${isCompressing ? "bg-amber-500 animate-pulse" : "bg-emerald-500"}`} />
                    <span className="text-[10px] font-black uppercase text-slate-700 tracking-wider font-sans">Document Size Reducer</span>
                  </div>
                  
                  {/* Auto-compress Toggle */}
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input 
                      type="checkbox"
                      checked={autoCompress}
                      onChange={(e) => handleAutoCompressToggle(e.target.checked)}
                      disabled={isCompressing || isUploading}
                      className="rounded border-slate-300 text-primary focus:ring-primary/20 h-3.5 w-3.5"
                    />
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Compress</span>
                  </label>
                </div>

                {autoCompress && (
                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    {(["low", "balanced", "high"] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        disabled={isCompressing || isUploading}
                        onClick={() => handlePresetChange(level)}
                        className={`py-1.5 px-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-colors apple-pressable cursor-pointer ${
                          compressionPreset === level
                            ? "bg-primary text-white border-primary shadow-sm"
                            : "bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50"
                        }`}
                      >
                        {level === "low" && "Super Sharp"}
                        {level === "balanced" && "Balanced HD"}
                        {level === "high" && "Eco Detail"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Combined global progress bar while batch uploading */}
            {isUploading && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs font-bold text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    Uploading documents...
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div 
                    className="h-1.5 bg-primary rounded-full transition-[width] duration-300" 
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => {
                setUploadDialogOpen(false);
                setSelectedFiles([]);
              }} 
              disabled={isUploading}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            {!driveToken ? (
              <Button 
                onClick={() => loginToDrive()} 
                disabled={isUploading || isCompressing || selectedFiles.length === 0 || selectedFiles.some(f => !f.title.trim())} 
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl h-11 px-6 shadow-md text-xs cursor-pointer"
              >
                Authorize Google Drive
              </Button>
            ) : (
              <Button 
                onClick={handleUploadSubmit} 
                disabled={isUploading || isCompressing || selectedFiles.length === 0 || selectedFiles.some(f => !f.title.trim())} 
                className="bg-primary hover:bg-primary/95 text-white font-bold rounded-xl h-11 px-6 shadow-md text-xs cursor-pointer"
              >
                {isUploading ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Uploading...
                  </div>
                ) : `Save Assignments (${selectedFiles.length})`}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Primary Category Creation Dialog */}
      <Dialog open={categoryDialogOpen} onOpenChange={(open) => {
        if (!isCreatingCategory) {
          setCategoryDialogOpen(open);
        }
      }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <FolderPlus className="w-5 h-5 text-primary" />
              Create Category
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm">
              Add a custom category tag to group assignments.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {categoryError && (
              <div className="p-3 bg-red-50 border border-red-100 text-red-600 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{categoryError}</span>
              </div>
            )}
            
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Category Name</label>
              <Input
                placeholder="E.g., Class Notes, Lab Work"
                value={newCategoryName}
                onChange={(e) => {
                  setCategoryError(null);
                  setNewCategoryName(e.target.value);
                }}
                disabled={isCreatingCategory}
                className="h-11 rounded-xl"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleCreateCategory();
                  }
                }}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => setCategoryDialogOpen(false)} 
              disabled={isCreatingCategory}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleCreateCategory} 
              disabled={isCreatingCategory || !newCategoryName.trim()} 
              className="bg-primary hover:bg-primary/95 text-white font-bold rounded-xl"
            >
              {isCreatingCategory ? (
                <div className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                </div>
              ) : "Create Category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Robust custom dialog delete confirmation instead of window.confirm */}
      <Dialog open={!!deleteConfirmId} onOpenChange={(open) => {
        if (!open && !isDeleting) setDeleteConfirmId(null);
      }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-red-600">
              <Trash2 className="w-5 h-5" />
              Delete Assignment
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm pt-2">
              Are you sure you want to permanently delete this assignment? Students will no longer see or download it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4 gap-2">
            <Button 
              variant="outline" 
              onClick={() => setDeleteConfirmId(null)} 
              disabled={isDeleting}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button 
              holdToConfirm
              onClick={handleDeleteSubmit} 
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl"
            >
              {isDeleting ? "Deleting..." : "Delete Permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Category Confirmation Dialog */}
      <Dialog open={!!deleteCategoryName} onOpenChange={(open) => {
        if (!open && !isDeletingCategory) setDeleteCategoryName(null);
      }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-red-600">
              <Trash2 className="w-5 h-5" />
              Delete Category
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm pt-2">
              Are you sure you want to delete the category <span className="font-bold text-slate-800">"{deleteCategoryName}"</span>? 
              Any assignments under this category will fallback to being displayed under <span className="font-semibold">"General"</span>.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4 gap-2">
            <Button 
              variant="outline" 
              onClick={() => setDeleteCategoryName(null)} 
              disabled={isDeletingCategory}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button 
              holdToConfirm
              onClick={handleDeleteCategorySubmit} 
              disabled={isDeletingCategory}
              className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl"
            >
              {isDeletingCategory ? "Deleting..." : "Delete Category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
