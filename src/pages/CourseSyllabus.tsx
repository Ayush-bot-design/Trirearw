import React, { useState, useEffect } from "react";
import { 
  GraduationCap, 
  Plus, 
  Search, 
  Trash2, 
  BookOpen, 
  Loader2, 
  X, 
  AlertCircle, 
  CheckCircle2,
  FolderOpen,
  Info,
  Layers,
  ArrowRight,
  ChevronLeft,
  Book,
  FileText,
  Pencil
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  DialogFooter 
} from "../components/ui/dialog";
import { api } from "../lib/api";
import { formatDate } from "../lib/utils";
import { LogoLoader } from "../components/ui/LogoLoader";

interface GradeType {
  id: string;
  name: string;
  description?: string;
  created_at?: string;
}

interface SubjectType {
  id: string;
  name: string;
  description?: string;
  grade_id: string;
  created_at?: string;
}

interface SyllabusChapterType {
  id: string;
  subject_id: string;
  name: string;
  assignment_done: boolean;
  objective_test_done: boolean;
  subjective_test_done: boolean;
  oral_test_done: boolean;
  completed: boolean;
  start_date?: string;
  end_date?: string;
  created_at?: string;
}

export function CourseSyllabus() {
  const [classes, setClasses] = useState<GradeType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Create Class Modal States
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [newClassDesc, setNewClassDesc] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete Class Modal States
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [targetClass, setTargetClass] = useState<GradeType | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Active Selected Class (to manage subjects)
  const [selectedClass, setSelectedClass] = useState<GradeType | null>(null);
  
  // Subjects States
  const [subjects, setSubjects] = useState<SubjectType[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [subjectsSearchQuery, setSubjectsSearchQuery] = useState("");

  // Create Subject Modal States
  const [addSubjectDialogOpen, setAddSubjectDialogOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectDesc, setNewSubjectDesc] = useState("");
  const [isSavingSubject, setIsSavingSubject] = useState(false);
  const [subjectFormError, setSubjectFormError] = useState<string | null>(null);

  // Delete Subject Modal States
  const [deleteSubjectConfirmOpen, setDeleteSubjectConfirmOpen] = useState(false);
  const [targetSubject, setTargetSubject] = useState<SubjectType | null>(null);
  const [isDeletingSubject, setIsDeletingSubject] = useState(false);

  // Active Selected Subject (to manage chapters)
  const [selectedSubject, setSelectedSubject] = useState<SubjectType | null>(null);

  // Chapters States
  const [chapters, setChapters] = useState<SyllabusChapterType[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chapterSortOrder, setChapterSortOrder] = useState<'oldest' | 'latest'>('oldest');

  // Create Chapter States
  const [addChapterDialogOpen, setAddChapterDialogOpen] = useState(false);
  const [newChapterName, setNewChapterName] = useState("");
  const [newChapterStartDate, setNewChapterStartDate] = useState("");
  const [newChapterEndDate, setNewChapterEndDate] = useState("");
  const [isSavingChapter, setIsSavingChapter] = useState(false);
  const [chapterFormError, setChapterFormError] = useState<string | null>(null);

  // Edit Chapter States
  const [editChapterDialogOpen, setEditChapterDialogOpen] = useState(false);
  const [editChapterId, setEditChapterId] = useState("");
  const [editChapterName, setEditChapterName] = useState("");
  const [editChapterStartDate, setEditChapterStartDate] = useState("");
  const [editChapterEndDate, setEditChapterEndDate] = useState("");
  const [isUpdatingChapter, setIsUpdatingChapter] = useState(false);
  const [editChapterFormError, setEditChapterFormError] = useState<string | null>(null);

  // Delete Chapter Modal States
  const [deleteChapterConfirmOpen, setDeleteChapterConfirmOpen] = useState(false);
  const [targetChapter, setTargetChapter] = useState<SyllabusChapterType | null>(null);
  const [isDeletingChapter, setIsDeletingChapter] = useState(false);

  useEffect(() => {
    fetchClasses();
  }, []);

  useEffect(() => {
    if (selectedClass) {
      fetchSubjects();
    }
  }, [selectedClass]);

  useEffect(() => {
    if (selectedSubject) {
      fetchChapters();
    }
  }, [selectedSubject]);

  const fetchClasses = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getGrades();
      setClasses(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error("Failed to fetch classes:", err);
      setError(err.message || "Failed to connect to curriculum database.");
    } finally {
      setLoading(false);
    }
  };

  const fetchSubjects = async () => {
    try {
      setSubjectsLoading(true);
      const data = await api.getSubjects();
      setSubjects(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to fetch subjects:", error);
    } finally {
      setSubjectsLoading(false);
    }
  };

  const fetchChapters = async () => {
    try {
      setChaptersLoading(true);
      const data = await api.getSyllabusChapters();
      setChapters(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to fetch chapters:", error);
    } finally {
      setChaptersLoading(false);
    }
  };

  const handleAddClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = newClassName.trim();
    if (!trimmedName) {
      setFormError("Class name is required.");
      return;
    }

    // Check if duplicate class name exists (case-insensitive)
    const duplicate = classes.some(
      (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      setFormError(`A class named "${trimmedName}" already exists!`);
      return;
    }

    try {
      setIsSaving(true);
      const newGrade = {
        name: trimmedName,
        description: newClassDesc.trim() || undefined,
      };

      const result = await api.addGrade(newGrade);
      if (result && 'error' in result && result.error) {
        throw result.error;
      }

      await fetchClasses();
      setNewClassName("");
      setNewClassDesc("");
      setAddDialogOpen(false);
    } catch (err: any) {
      console.error("Failed to save class:", err);
      setFormError(err.message || "An error occurred while creating the class.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!targetClass) return;

    try {
      setIsDeleting(true);
      const result = await api.deleteGrade(targetClass.id);
      if (result && 'error' in result && result.error) {
        throw result.error;
      }

      if (selectedClass?.id === targetClass.id) {
        setSelectedClass(null);
      }

      await fetchClasses();
      setDeleteConfirmOpen(false);
      setTargetClass(null);
    } catch (err: any) {
      console.error("Failed to delete class:", err);
      alert(err.message || "An error occurred while deleting the class.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAddSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubjectFormError(null);

    const trimmedSubName = newSubjectName.trim();
    if (!trimmedSubName) {
      setSubjectFormError("Subject name is required.");
      return;
    }
    if (!selectedClass) return;

    // Check duplicate subject name within the selected class
    const duplicate = subjects.some(
      (s) => s.grade_id === selectedClass.id && s.name.toLowerCase() === trimmedSubName.toLowerCase()
    );
    if (duplicate) {
      setSubjectFormError(`A subject named "${trimmedSubName}" already exists for this class!`);
      return;
    }

    try {
      setIsSavingSubject(true);
      const newSubPayload = {
        name: trimmedSubName,
        description: newSubjectDesc.trim() || undefined,
        grade_id: selectedClass.id
      };

      const result = await api.addSubject(newSubPayload);
      if (result && 'error' in result && result.error) {
        throw result.error;
      }

      await fetchSubjects();
      setNewSubjectName("");
      setNewSubjectDesc("");
      setAddSubjectDialogOpen(false);
    } catch (err: any) {
      console.error("Failed to save subject:", err);
      setSubjectFormError(err.message || "An error occurred while creating the subject.");
    } finally {
      setIsSavingSubject(false);
    }
  };

  const handleDeleteSubjectConfirm = async () => {
    if (!targetSubject) return;

    try {
      setIsDeletingSubject(true);
      const result = await api.deleteSubject(targetSubject.id);
      if (result && 'error' in result && result.error) {
        throw result.error;
      }
      
      if (selectedSubject?.id === targetSubject.id) {
        setSelectedSubject(null);
      }

      await fetchSubjects();
      setDeleteSubjectConfirmOpen(false);
      setTargetSubject(null);
    } catch (err: any) {
      console.error("Failed to delete subject:", err);
      alert(err.message || "An error occurred while deleting the subject.");
    } finally {
      setIsDeletingSubject(false);
    }
  };

  const handleAddChapterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChapterFormError(null);

    const trimmedChapterName = newChapterName.trim();
    if (!trimmedChapterName) {
      setChapterFormError("Chapter name is required.");
      return;
    }
    if (!selectedSubject) return;

    try {
      setIsSavingChapter(true);
      const result = await api.addSyllabusChapter({
        name: trimmedChapterName,
        subject_id: selectedSubject.id,
        start_date: newChapterStartDate || undefined,
        end_date: newChapterEndDate || undefined
      });
      if (result && 'error' in result && result.error) {
        throw result.error;
      }

      await fetchChapters();
      setNewChapterName("");
      setNewChapterStartDate("");
      setNewChapterEndDate("");
      setAddChapterDialogOpen(false);
    } catch (err: any) {
      console.error("Failed to save chapter:", err);
      setChapterFormError(err.message || "An error occurred while creating the chapter.");
    } finally {
      setIsSavingChapter(false);
    }
  };

  const openEditChapterDialog = (chapter: SyllabusChapterType) => {
    setEditChapterId(chapter.id);
    setEditChapterName(chapter.name);
    setEditChapterStartDate(chapter.start_date ? new Date(chapter.start_date).toISOString().split('T')[0] : '');
    setEditChapterEndDate(chapter.end_date ? new Date(chapter.end_date).toISOString().split('T')[0] : '');
    setEditChapterFormError(null);
    setEditChapterDialogOpen(true);
  };

  const handleEditChapterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditChapterFormError(null);

    const trimmedChapterName = editChapterName.trim();
    if (!trimmedChapterName) {
      setEditChapterFormError("Chapter name is required.");
      return;
    }

    try {
      setIsUpdatingChapter(true);
      const result = await api.updateSyllabusChapter(editChapterId, {
        name: trimmedChapterName,
        start_date: editChapterStartDate || null,
        end_date: editChapterEndDate || null
      });
      if (result && 'error' in result && result.error) {
        throw result.error;
      }

      await fetchChapters();
      setEditChapterDialogOpen(false);
    } catch (err: any) {
      console.error("Failed to update chapter:", err);
      setEditChapterFormError(err.message || "An error occurred while updating the chapter.");
    } finally {
      setIsUpdatingChapter(false);
    }
  };

  const handleToggleChapterStatus = async (
    chapterId: string, 
    field: 'assignment_done' | 'objective_test_done' | 'subjective_test_done' | 'oral_test_done' | 'completed',
    currentValue: boolean
  ) => {
    try {
      // Optimistically update UI
      setChapters(prev => prev.map(ch => 
        ch.id === chapterId ? { ...ch, [field]: !currentValue } : ch
      ));

      const result = await api.updateSyllabusChapter(chapterId, { [field]: !currentValue });
      if (result && 'error' in result && result.error) {
        throw result.error;
      }
    } catch (err: any) {
      console.error("Failed to update status:", err);
      // Revert optimism if failed
      await fetchChapters();
    }
  };

  const handleDeleteChapterConfirm = async () => {
    if (!targetChapter) return;
    try {
      setIsDeletingChapter(true);
      const result = await api.deleteSyllabusChapter(targetChapter.id);
      if (result && 'error' in result && result.error) {
        throw result.error;
      }
      await fetchChapters();
      setDeleteChapterConfirmOpen(false);
      setTargetChapter(null);
    } catch (err: any) {
      console.error("Failed to delete chapter:", err);
      alert(err.message || "An error occurred while deleting the chapter.");
    } finally {
      setIsDeletingChapter(false);
    }
  };

  const filteredClasses = classes.filter((cls) => {
    const matchesSearch = 
      cls.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cls.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const currentClassSubjects = subjects.filter((s) => selectedClass && s.grade_id === selectedClass.id);
  
  const filteredSubjects = currentClassSubjects.filter((sub) => {
    const matchesSubSearch = 
      sub.name.toLowerCase().includes(subjectsSearchQuery.toLowerCase()) ||
      (sub.description || "").toLowerCase().includes(subjectsSearchQuery.toLowerCase());
    return matchesSubSearch;
  });

  const currentSubjectChapters = chapters
    .filter((c) => selectedSubject && c.subject_id === selectedSubject.id)
    .sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return chapterSortOrder === 'latest' ? dateB - dateA : dateA - dateB;
    });

  return (
    <div id="course-syllabus-page" className="min-h-[calc(100vh-4rem)] p-6 sm:p-8">
      {!selectedClass ? (
          // VIEW 1: Classes Grid View
          <div className="space-y-6">
            {/* Decorative Top Segment */}
            <div className="max-w-7xl mx-auto">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
                
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider bg-primary/5 px-2.5 py-1 rounded-full w-fit">
                    <Layers className="w-3.5 h-3.5" />
                    Academic Curriculum
                  </div>
                  <h1 className="desktop-page-title">
                    Course & Syllabus Management
                  </h1>
                  <p className="text-slate-500 text-sm max-w-xl font-medium">
                    Easily configure educational grades/classes and manage your academic syllabus outlines efficiently.
                  </p>
                </div>

                <div className="flex items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl shrink-0 min-w-[200px]">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/10">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <div>
                    <div id="class-count-indicator" className="text-2xl font-black text-slate-900">{classes.length}</div>
                    <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Active Classes</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Main Action Bar */}
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row gap-4 justify-between items-center glass-card p-4 rounded-2xl">
              <div className="relative w-full sm:max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  id="class-search-input"
                  type="search"
                  placeholder="Search classes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 h-11 bg-white border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium text-slate-700"
                />
              </div>

              <Button
                id="add-class-button"
                onClick={() => setAddDialogOpen(true)}
                className="w-full sm:w-auto h-11 bg-primary hover:bg-primary/95 text-white font-bold rounded-xl shadow-lg shadow-primary/10 gap-2 flex items-center justify-center shrink-0 px-6"
              >
                <Plus className="w-4 h-4" />
                Add New Class
              </Button>
            </div>

            {/* Classes Grid Layout - Medium-sized rectangular cards */}
            <div className="max-w-7xl mx-auto">
              {error && (
                <div className="mb-8 p-12 rounded-3xl bg-destructive/5 border border-destructive/10 flex flex-col items-center justify-center text-center space-y-4">
                  <AlertCircle className="h-12 w-12 text-destructive opacity-80" />
                  <div className="space-y-1">
                    <p className="text-xl font-bold text-destructive">Database Connection Failure</p>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">{error}</p>
                  </div>
                  <Button onClick={fetchClasses} variant="outline" className="mt-4 border-destructive/30 text-destructive hover:bg-destructive/10">
                    Retry Connection
                  </Button>
                </div>
              )}
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white border border-slate-100 rounded-3xl">
                  <LogoLoader className="w-16 h-16 text-slate-800" />
                  <p className="text-slate-400 text-sm font-semibold mt-4">Loading active class configurations...</p>
                </div>
              ) : filteredClasses.length === 0 ? (
                <div className="text-center py-16 px-6 bg-white border border-slate-100 rounded-3xl flex flex-col items-center max-w-lg mx-auto">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-4">
                    <FolderOpen className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800">No Classes Found</h3>
                  <p className="text-slate-500 text-sm font-medium mt-1">
                    {searchQuery ? "No classes match your keyword search. Try searching for another class." : "Get started by adding your first academic class card to begin setting up syllabi."}
                  </p>
                  {!searchQuery && (
                    <Button 
                      onClick={() => setAddDialogOpen(true)} 
                      className="mt-5 h-9 bg-primary/10 text-primary hover:bg-primary/15 font-bold rounded-lg text-xs"
                    >
                      Create Class Now
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {filteredClasses.map((cls, idx) => {
                    // Custom colors based on class index for visual charm
                    const colorSchemes = [
                      { bg: "bg-blue-50/60 border-blue-100 text-blue-600 font-bold" },
                      { bg: "bg-indigo-50/60 border-indigo-100 text-indigo-600 font-bold" },
                      { bg: "bg-violet-50/60 border-violet-100 text-violet-600 font-bold" },
                      { bg: "bg-blue-50/60 border-blue-100 text-amber-600 font-bold" },
                      { bg: "bg-rose-50/60 border-rose-100 text-rose-600 font-bold" },
                      { bg: "bg-amber-50/60 border-amber-100 text-amber-600 font-bold" },
                    ];
                    const scheme = colorSchemes[idx % colorSchemes.length];

                    return (
                      <div
                        id={`class-card-${cls.id}`}
                        key={cls.id}
                        onClick={() => setSelectedClass(cls)}
                        className="glass-card glass-card-interactive apple-pressable rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[140px] cursor-pointer relative group"
                      >
                        <div className="flex gap-4 items-start">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${scheme.bg}`}>
                            <GraduationCap className="w-5.5 h-5.5" />
                          </div>
                          <div className="space-y-1 min-w-0 pr-6">
                            <h3 className="font-bold text-slate-800 text-base tracking-tight leading-snug truncate group-hover:text-primary transition-colors">
                              {cls.name}
                            </h3>
                            <p className="text-xs text-slate-500 font-medium line-clamp-2 leading-relaxed">
                              {cls.description || "No class description configured yet."}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between">
                          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 bg-slate-50 px-2 py-0.5 rounded">
                            <FolderOpen className="w-3 h-3" />
                            Open Folder
                          </div>

                          <button
                            type="button"
                            id={`delete-class-btn-${cls.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setTargetClass(cls);
                              setDeleteConfirmOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title={`Delete "${cls.name}"`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : !selectedSubject ? (
          // VIEW 2: Dynamic Subjects View for Selected Class
          <div className="space-y-6">
            {/* Back action breadcrumb */}
            <div className="max-w-7xl mx-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedClass(null)}
                className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-primary bg-white border border-slate-200/80 hover:border-primary/20 px-3 py-1.5 rounded-xl transition-colors apple-pressable shadow-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Back to Classes
              </button>
              <span className="text-slate-400 font-medium text-xs">/</span>
              <span className="text-slate-800 font-bold text-xs bg-slate-100 px-2.5 py-1 rounded-lg">{selectedClass.name} Subjects</span>
            </div>

            {/* Selected Class Highlight */}
            <div className="max-w-7xl mx-auto">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
                
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider bg-primary/5 px-2.5 py-1 rounded-full w-fit">
                    <BookOpen className="w-3.5 h-3.5" />
                    Subjects Overview
                  </div>
                  <h1 className="desktop-page-title flex items-center gap-2">
                    {selectedClass.name}
                  </h1>
                  <p className="text-slate-500 text-sm max-w-xl font-medium">
                    {selectedClass.description || "Manage course curricula, textbooks, and interactive syllabus for this grade level."}
                  </p>
                </div>

                <div className="flex items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl shrink-0 min-w-[200px]">
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center border border-orange-500/10">
                    <Book className="w-5 h-5" />
                  </div>
                  <div>
                    <div id="subject-count-indicator" className="text-2xl font-black text-slate-900">{currentClassSubjects.length}</div>
                    <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Total Subjects</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Main Subject Action Bar */}
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row gap-4 justify-between items-center glass-card p-4 rounded-2xl">
              <div className="relative w-full sm:max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  id="subject-search-input"
                  type="search"
                  placeholder={`Search subjects in ${selectedClass.name}...`}
                  value={subjectsSearchQuery}
                  onChange={(e) => setSubjectsSearchQuery(e.target.value)}
                  className="pl-10 h-11 bg-white border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium text-slate-700"
                />
              </div>

              <Button
                id="add-subject-button"
                onClick={() => setAddSubjectDialogOpen(true)}
                className="w-full sm:w-auto h-11 bg-primary hover:bg-primary/95 text-white font-bold rounded-xl shadow-lg shadow-primary/10 gap-2 flex items-center justify-center shrink-0 px-6"
              >
                <Plus className="w-4 h-4" />
                Create Subject
              </Button>
            </div>

            {/* Subjects Grid Layout - Elegant Medium Cards */}
            <div className="max-w-7xl mx-auto">
              {subjectsLoading ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white border border-slate-100 rounded-3xl">
                  <LogoLoader className="w-16 h-16 text-slate-800" />
                  <p className="text-slate-400 text-sm font-semibold mt-4">Loading active subject curricula...</p>
                </div>
              ) : filteredSubjects.length === 0 ? (
                <div className="text-center py-16 px-6 bg-white border border-slate-100 rounded-3xl flex flex-col items-center max-w-lg mx-auto">
                  <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-500 mb-4">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800">No Subjects Configured</h3>
                  <p className="text-slate-500 text-sm font-medium mt-1">
                    {subjectsSearchQuery ? "No subjects match your keyword search." : `Get started by creating the first subject for ${selectedClass.name}.`}
                  </p>
                  {!subjectsSearchQuery && (
                    <Button 
                      onClick={() => setAddSubjectDialogOpen(true)} 
                      className="mt-5 h-9 bg-primary/10 text-primary hover:bg-primary/15 font-bold rounded-lg text-xs"
                    >
                      Create Subject Now
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {filteredSubjects.map((sub, idx) => {
                    const subjectSkins = [
                      { bg: "bg-blue-50/65 border-blue-100/80 text-amber-600 font-bold" },
                      { bg: "bg-amber-50/65 border-amber-100/80 text-amber-600 font-bold" },
                      { bg: "bg-sky-50/65 border-sky-100/80 text-sky-600 font-bold" },
                      { bg: "bg-rose-50/65 border-rose-100/80 text-rose-600 font-bold" },
                      { bg: "bg-purple-50/65 border-purple-100/80 text-purple-600 font-bold" },
                      { bg: "bg-cyan-50/65 border-cyan-100/80 text-cyan-600 font-bold" },
                    ];
                    const skin = subjectSkins[idx % subjectSkins.length];

                    return (
                      <div
                        id={`subject-card-${sub.id}`}
                        key={sub.id}
                        onClick={() => setSelectedSubject(sub)}
                        className="glass-card glass-card-interactive apple-pressable rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[140px] cursor-pointer relative class-subject-card group"
                      >
                        <div className="flex gap-4 items-start">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${skin.bg}`}>
                            <Book className="w-5.5 h-5.5" />
                          </div>
                          <div className="space-y-1 min-w-0 pr-6">
                            <h3 className="font-bold text-slate-800 text-sm tracking-tight leading-snug truncate group-hover:text-primary transition-colors">
                              {sub.name}
                            </h3>
                            <p className="text-xs text-slate-500 font-medium line-clamp-2 leading-relaxed">
                              {sub.description || "No course outline or textbook details added yet."}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between">
                          <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider flex items-center gap-1.5 bg-slate-50 px-2 py-0.5 rounded">
                            <FolderOpen className="w-3 h-3 text-slate-400" />
                            <span>Open Chapters</span>
                          </div>

                          <button
                            type="button"
                            id={`delete-subject-btn-${sub.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setTargetSubject(sub);
                              setDeleteSubjectConfirmOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title={`Delete Subject "${sub.name}"`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          // VIEW 3: Chapters & Syllabus List for Selected Subject
          <div className="space-y-6">
            {/* Back action breadcrumb */}
            <div className="max-w-7xl mx-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedClass(null)}
                className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-primary bg-white border border-slate-200/80 hover:border-primary/20 px-3 py-1.5 rounded-xl transition-colors apple-pressable shadow-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Classes
              </button>
              <span className="text-slate-400 font-medium text-xs">/</span>
              <button
                type="button"
                onClick={() => setSelectedSubject(null)}
                className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-primary bg-white border border-slate-200/80 hover:border-primary/20 px-3 py-1.5 rounded-xl transition-colors apple-pressable shadow-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                {selectedClass.name}
              </button>
              <span className="text-slate-400 font-medium text-xs">/</span>
              <span className="text-slate-800 font-bold text-xs bg-slate-100 px-2.5 py-1 rounded-lg">{selectedSubject.name} Chapters</span>
            </div>

            {/* Selected Subject Highlight */}
            <div className="max-w-7xl mx-auto">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white border border-slate-100 rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -mr-6 -mt-6 pointer-events-none" />
                
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider bg-primary/5 px-2.5 py-1 rounded-full w-fit">
                    <FileText className="w-3.5 h-3.5" />
                    Syllabus Chapters
                  </div>
                  <h1 className="desktop-page-title flex items-center gap-2">
                    {selectedSubject.name}
                  </h1>
                  <p className="text-slate-500 text-sm max-w-xl font-medium">
                    Manage the syllabus track and track the status of assignments, objective tests, subjective tests, and oral tests.
                  </p>
                </div>

                <div className="flex items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl shrink-0 min-w-[200px]">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center border border-purple-500/10">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <div id="chapter-count-indicator" className="text-2xl font-black text-slate-900">{currentSubjectChapters.length}</div>
                    <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Total Chapters</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Chapters Action Bar */}
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4 glass-card p-4 rounded-2xl">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Sort Chapters:</span>
                <select
                  value={chapterSortOrder}
                  onChange={(e) => setChapterSortOrder(e.target.value as 'oldest' | 'latest')}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-primary transition-colors cursor-pointer h-10 w-full sm:w-44"
                >
                  <option value="oldest">Oldest Added First</option>
                  <option value="latest">Latest Added First</option>
                </select>
              </div>

              <Button
                id="add-chapter-button"
                onClick={() => setAddChapterDialogOpen(true)}
                className="w-full sm:w-auto h-11 bg-primary hover:bg-primary/95 text-white font-bold rounded-xl shadow-lg shadow-primary/10 gap-2 flex items-center justify-center shrink-0 px-6"
              >
                <Plus className="w-4 h-4" />
                Add New Chapter
              </Button>
            </div>

            {/* Chapters List Layout */}
            <div className="max-w-7xl mx-auto pb-12">
              {chaptersLoading ? (
                <div className="flex flex-col items-center justify-center py-20 bg-white border border-slate-100 rounded-3xl">
                  <LogoLoader className="w-16 h-16 text-slate-800" />
                  <p className="text-slate-400 text-sm font-semibold mt-4">Loading chapter progression...</p>
                </div>
              ) : currentSubjectChapters.length === 0 ? (
                <div className="text-center py-16 px-6 bg-white border border-slate-100 rounded-3xl flex flex-col items-center max-w-lg mx-auto">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 mb-4">
                    <FileText className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800">No Chapters Yet</h3>
                  <p className="text-slate-500 text-sm font-medium mt-1">
                    Get started by adding syllabus chapters for {selectedSubject.name}.
                  </p>
                  <Button 
                    onClick={() => setAddChapterDialogOpen(true)} 
                    className="mt-5 h-9 bg-primary/10 text-primary hover:bg-primary/15 font-bold rounded-lg text-xs"
                  >
                    Add Chapter Now
                  </Button>
                </div>
              ) : (
                <div className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/50 border-b border-slate-100">
                          <th className="py-3 px-3 font-bold text-xs text-slate-500 uppercase tracking-wider text-left">Chapter Name</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Start Date</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">End Date</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Days</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Assignment</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Objective Test</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Subjective Test</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Oral Test</th>
                          <th className="py-3 px-2 font-bold text-xs text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Completed</th>
                          <th className="py-3 px-3 font-bold text-xs text-slate-500 uppercase tracking-wider text-right whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100/80">
                        {currentSubjectChapters.map((chapter) => {
                          let daysDifference = null;
                          if (chapter.start_date && chapter.end_date) {
                            const start = new Date(chapter.start_date);
                            const end = new Date(chapter.end_date);
                            const diffTime = Math.abs(end.getTime() - start.getTime());
                            daysDifference = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                          }
                          return (
                          <tr key={chapter.id} className="hover:bg-slate-50/50 transition-colors group">
                            <td className="py-3 px-3">
                              <div className="font-bold text-slate-800 text-sm">{chapter.name}</div>
                              <div className="font-mono text-[9px] text-slate-400 uppercase tracking-wide">{chapter.id.substring(0,8)}</div>
                            </td>
                            <td className="py-3 px-2 text-center text-xs font-medium text-slate-600 whitespace-nowrap">
                              {chapter.start_date ? formatDate(chapter.start_date) : '-'}
                            </td>
                            <td className="py-3 px-2 text-center text-xs font-medium text-slate-600 whitespace-nowrap">
                              {chapter.end_date ? formatDate(chapter.end_date) : '-'}
                            </td>
                            <td className="py-3 px-2 text-center text-xs font-bold text-primary">
                              {daysDifference !== null ? daysDifference : '-'}
                            </td>
                            <td className="py-3 px-2 text-center">
                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChapterStatus(chapter.id, 'assignment_done', chapter.assignment_done)}
                                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors apple-pressable ${chapter.assignment_done ? 'bg-primary border-primary text-white' : 'border-slate-300 bg-white text-transparent hover:border-primary/50'}`}
                                >
                                  <CheckCircle2 className={`w-3.5 h-3.5 ${chapter.assignment_done ? 'opacity-100 text-white' : 'opacity-0'}`} />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-2 text-center">
                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChapterStatus(chapter.id, 'objective_test_done', chapter.objective_test_done)}
                                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors apple-pressable ${chapter.objective_test_done ? 'bg-indigo-500 border-indigo-500 text-white' : 'border-slate-300 bg-white text-transparent hover:border-indigo-500/50'}`}
                                >
                                  <CheckCircle2 className={`w-3.5 h-3.5 ${chapter.objective_test_done ? 'opacity-100 text-white' : 'opacity-0'}`} />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-2 text-center">
                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChapterStatus(chapter.id, 'subjective_test_done', chapter.subjective_test_done)}
                                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors apple-pressable ${chapter.subjective_test_done ? 'bg-rose-500 border-rose-500 text-white' : 'border-slate-300 bg-white text-transparent hover:border-rose-500/50'}`}
                                >
                                  <CheckCircle2 className={`w-3.5 h-3.5 ${chapter.subjective_test_done ? 'opacity-100 text-white' : 'opacity-0'}`} />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-2 text-center">
                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChapterStatus(chapter.id, 'oral_test_done', chapter.oral_test_done)}
                                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors apple-pressable ${chapter.oral_test_done ? 'bg-green-500 border-green-500 text-white' : 'border-slate-300 bg-white text-transparent hover:border-green-500/50'}`}
                                >
                                  <CheckCircle2 className={`w-3.5 h-3.5 ${chapter.oral_test_done ? 'opacity-100 text-white' : 'opacity-0'}`} />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-2 text-center">
                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChapterStatus(chapter.id, 'completed', chapter.completed || false)}
                                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors apple-pressable ${chapter.completed ? 'bg-amber-500 border-amber-500 text-white' : 'border-slate-300 bg-white text-transparent hover:border-amber-500/50'}`}
                                >
                                  <CheckCircle2 className={`w-3.5 h-3.5 ${chapter.completed ? 'opacity-100 text-white' : 'opacity-0'}`} />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditChapterDialog(chapter)}
                                  className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors cursor-pointer"
                                  title="Edit Chapter"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTargetChapter(chapter);
                                    setDeleteChapterConfirmOpen(true);
                                  }}
                                  className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  title="Delete Chapter"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      {/* Add Class Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setAddDialogOpen(false);
          setFormError(null);
        }
      }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <GraduationCap className="w-5.5 h-5.5 text-primary" />
              Add New Class
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm">
              Create a new academic division or class level to support curriculum syllabus planning.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddClassSubmit} className="space-y-4 py-3">
            {formError && (
              <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs font-bold text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="className-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Class / Grade Name *
              </label>
              <Input
                id="className-input"
                type="text"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="e.g., Seventh Grade (or Class 7)"
                maxLength={45}
                required
                className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="classDesc-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Description (Optional)
              </label>
              <Input
                id="classDesc-input"
                type="text"
                value={newClassDesc}
                onChange={(e) => setNewClassDesc(e.target.value)}
                placeholder="e.g., Science & Mathematics syllabus track"
                maxLength={90}
                className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium"
              />
            </div>

            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAddDialogOpen(false);
                  setFormError(null);
                }}
                disabled={isSaving}
                className="rounded-xl border-slate-200 h-10 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="bg-primary hover:bg-primary/95 text-white font-bold rounded-xl h-10 shadow-md shadow-primary/10 gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Create Class"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Class Confirmation Dialog */}
      <Dialog open={deleteConfirmOpen} onOpenChange={(open) => {
        if (!open && !isDeleting) {
          setDeleteConfirmOpen(false);
          setTargetClass(null);
        }
      }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-red-600">
              <AlertCircle className="w-5.5 h-5.5" />
              Delete Class Configuration
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm pt-1.5">
              Are you sure you want to delete <span className="font-bold text-slate-800">"{targetClass?.name}"</span>? 
              This action cannot be undone. Its linked subjects and batch resources will be deleted or reallocated.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-4 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteConfirmOpen(false);
                setTargetClass(null);
              }}
              disabled={isDeleting}
              className="rounded-xl font-bold border-slate-200"
            >
              Cancel
            </Button>
            <Button
              type="button"
              holdToConfirm
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl gap-2"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Confirm Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Subject Dialog */}
      <Dialog open={addSubjectDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setAddSubjectDialogOpen(false);
          setSubjectFormError(null);
        }
      }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <BookOpen className="w-5.5 h-5.5 text-primary" />
              Create New Subject
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm">
              Add a core subject or elective syllabus outline for <span className="font-bold text-slate-800">{selectedClass?.name}</span>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddSubjectSubmit} className="space-y-4 py-3">
            {subjectFormError && (
              <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs font-bold text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{subjectFormError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="subjectName-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Subject Name *
              </label>
              <Input
                id="subjectName-input"
                type="text"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="e.g., Theoretical Physics (or History)"
                maxLength={45}
                required
                className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="subjectDesc-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Brief Description / Syllabus Overview
              </label>
              <Input
                id="subjectDesc-input"
                type="text"
                value={newSubjectDesc}
                onChange={(e) => setNewSubjectDesc(e.target.value)}
                placeholder="e.g., Textbook details, key exam topics"
                maxLength={100}
                className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium"
              />
            </div>

            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAddSubjectDialogOpen(false);
                  setSubjectFormError(null);
                }}
                disabled={isSavingSubject}
                className="rounded-xl border-slate-200 h-10 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingSubject}
                className="bg-primary hover:bg-primary/95 text-white font-bold rounded-xl h-10 shadow-md shadow-primary/10 gap-2"
              >
                {isSavingSubject ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Subject"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Subject Confirmation Dialog */}
      <Dialog open={deleteSubjectConfirmOpen} onOpenChange={(open) => {
        if (!open && !isDeletingSubject) {
          setDeleteSubjectConfirmOpen(false);
          setTargetSubject(null);
        }
      }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-red-600">
              <AlertCircle className="w-5.5 h-5.5" />
              Delete Subject
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm pt-1.5">
              Are you sure you want to delete the subject <span className="font-bold text-slate-800">"{targetSubject?.name}"</span>? 
              This action operates dynamically and will clear its custom records permanently.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-4 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteSubjectConfirmOpen(false);
                setTargetSubject(null);
              }}
              disabled={isDeletingSubject}
              className="rounded-xl font-bold border-slate-200"
            >
              Cancel
            </Button>
            <Button
              type="button"
              holdToConfirm
              onClick={handleDeleteSubjectConfirm}
              disabled={isDeletingSubject}
              className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl gap-2"
            >
              {isDeletingSubject ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete Subject"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Add Chapter Dialog */}
      <Dialog open={addChapterDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setAddChapterDialogOpen(false);
          setChapterFormError(null);
        }
      }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <FileText className="w-5.5 h-5.5 text-primary" />
              Add New Chapter
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm">
              Add a new syllabus chapter to <span className="font-bold text-slate-800">{selectedSubject?.name}</span> to track progression.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddChapterSubmit} className="space-y-4 py-3">
            {chapterFormError && (
              <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs font-bold text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{chapterFormError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="chapterName-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Chapter Name *
              </label>
              <Input
                id="chapterName-input"
                type="text"
                value={newChapterName}
                onChange={(e) => setNewChapterName(e.target.value)}
                placeholder="e.g., Introduction to Motion"
                maxLength={90}
                required
                className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="chapterStart-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Start Date
                </label>
                <Input
                  id="chapterStart-input"
                  type="date"
                  value={newChapterStartDate}
                  onChange={(e) => setNewChapterStartDate(e.target.value)}
                  className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium text-slate-700"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chapterEnd-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  End Date
                </label>
                <Input
                  id="chapterEnd-input"
                  type="date"
                  value={newChapterEndDate}
                  onChange={(e) => setNewChapterEndDate(e.target.value)}
                  min={newChapterStartDate || undefined}
                  className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium text-slate-700"
                />
              </div>
            </div>

            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAddChapterDialogOpen(false);
                  setChapterFormError(null);
                }}
                disabled={isSavingChapter}
                className="rounded-xl border-slate-200 h-10 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingChapter}
                className="bg-primary hover:bg-primary/95 text-white font-bold rounded-xl h-10 shadow-md shadow-primary/10 gap-2"
              >
                {isSavingChapter ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Adding...
                  </>
                ) : (
                  "Add Chapter"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Chapter Dialog */}
      <Dialog open={editChapterDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setEditChapterDialogOpen(false);
          setEditChapterFormError(null);
        }
      }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <Pencil className="w-5.5 h-5.5 text-primary" />
              Edit Chapter
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm">
              Update the name and date range for this chapter.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditChapterSubmit} className="space-y-4 py-3">
            {editChapterFormError && (
              <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs font-bold text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editChapterFormError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="editChapterName-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Chapter Name *
              </label>
              <Input
                id="editChapterName-input"
                type="text"
                value={editChapterName}
                onChange={(e) => setEditChapterName(e.target.value)}
                placeholder="e.g., Introduction to Motion"
                maxLength={90}
                required
                className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="editChapterStart-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Start Date
                </label>
                <Input
                  id="editChapterStart-input"
                  type="date"
                  value={editChapterStartDate}
                  onChange={(e) => setEditChapterStartDate(e.target.value)}
                  className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium text-slate-700"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="editChapterEnd-input" className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  End Date
                </label>
                <Input
                  id="editChapterEnd-input"
                  type="date"
                  value={editChapterEndDate}
                  onChange={(e) => setEditChapterEndDate(e.target.value)}
                  min={editChapterStartDate || undefined}
                  className="h-10 border-slate-200 focus-visible:ring-primary/25 rounded-xl font-medium text-slate-700"
                />
              </div>
            </div>

            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditChapterDialogOpen(false);
                  setEditChapterFormError(null);
                }}
                disabled={isUpdatingChapter}
                className="rounded-xl border-slate-200 h-10 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isUpdatingChapter}
                className="bg-primary hover:bg-primary/95 text-white font-bold rounded-xl h-10 shadow-md shadow-primary/10 gap-2"
              >
                {isUpdatingChapter ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Chapter Confirmation Dialog */}
      <Dialog open={deleteChapterConfirmOpen} onOpenChange={(open) => {
        if (!open && !isDeletingChapter) {
          setDeleteChapterConfirmOpen(false);
          setTargetChapter(null);
        }
      }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-red-600">
              <AlertCircle className="w-5.5 h-5.5" />
              Delete Chapter
            </DialogTitle>
            <DialogDescription className="text-slate-500 text-sm pt-1.5">
              Are you sure you want to delete <span className="font-bold text-slate-800">"{targetChapter?.name}"</span>? 
              This action cannot be undone. All completion statuses will be lost.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-4 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteChapterConfirmOpen(false);
                setTargetChapter(null);
              }}
              disabled={isDeletingChapter}
              className="rounded-xl font-bold border-slate-200"
            >
              Cancel
            </Button>
            <Button
              type="button"
              holdToConfirm
              onClick={handleDeleteChapterConfirm}
              disabled={isDeletingChapter}
              className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl gap-2"
            >
              {isDeletingChapter ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete Chapter"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default CourseSyllabus;
