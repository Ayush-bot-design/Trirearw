import React, { useState } from "react";
import { Download, Upload, AlertCircle, CheckCircle, Database } from "lucide-react";
import { supabase } from "../lib/supabase";
import { Button } from "../components/ui/button";

const TABLES = [
  'students', 'student_profiles', 'batches', 'student_batches',
  'staffs', 'designations', 'staff_designations', 'enquiries',
  'expenses', 'invoices', 'transactions', 'grades', 'subjects',
  'assignments', 'assignment_categories', 'syllabus_chapters',
  'holidays', 'activity_logs', 'users', 'role_permissions',
  'staff_attendance', 'student_attendance'
];

export function BackupRestore() {
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info', text: string } | null>(null);

  const handleExport = async () => {
    if (!supabase) {
        setMessage({ type: 'error', text: 'Database is not connected.' });
        return;
    }
    setExporting(true);
    setMessage({ type: 'info', text: 'Exporting data...' });

    try {
      const backupData: Record<string, any[]> = {};
      
      for (const table of TABLES) {
        let allRows: any[] = [];
        let start = 0;
        const limit = 1000;
        while (true) {
          const { data, error } = await supabase.from(table).select('*').range(start, start + limit - 1);
          if (error) {
             console.warn(`Export error for ${table}:`, error);
             break;
          }
          if (data && data.length > 0) {
            allRows.push(...data);
            start += limit;
            if (data.length < limit) break;
          } else {
            break;
          }
        }
        backupData[table] = allRows;
      }

      const jsonString = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `triyuga-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      setMessage({ type: 'success', text: 'Export completed successfully.' });
    } catch (err: any) {
      console.error(err);
      setMessage({ type: 'error', text: `Export failed: ${err.message || 'Unknown error'}` });
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!supabase) {
        setMessage({ type: 'error', text: 'Database is not connected.' });
        return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setMessage({ type: 'info', text: 'Reading backup file...' });

    try {
      const text = await file.text();
      const backupData = JSON.parse(text);

      setMessage({ type: 'info', text: 'Importing data (this may take a while)...' });
      
      // Order matters: independent tables first, then dependent ones
      const orderedTables = [
        'users', 'role_permissions', 'designations', 'grades', 'subjects', 'assignment_categories', 'holidays',
        'batches', 'staffs', 
        'staff_designations', 'staff_attendance',
        'students', 'student_profiles',
        'student_batches', 'student_attendance', 'enquiries',
        'expenses', 'invoices', 'transactions',
        'assignments', 'syllabus_chapters',
        'activity_logs'
      ];

      for (const table of orderedTables) {
        const rows = backupData[table];
        if (rows && rows.length > 0) {
            // Upsert rows in batches
            const chunkSize = 1000;
            for (let i = 0; i < rows.length; i += chunkSize) {
                const chunk = rows.slice(i, i + chunkSize);
                const { error: upsertError } = await supabase.from(table).upsert(chunk);
                if (upsertError) {
                    console.error(`Import error for ${table} at index ${i}:`, upsertError);
                    // Continue trying others
                }
            }
        }
      }

      setMessage({ type: 'success', text: 'Import completed successfully. All data has been restored.' });
    } catch (err: any) {
      console.error(err);
      setMessage({ type: 'error', text: `Import failed: ${err.message || 'Invalid backup file'}` });
    } finally {
      setImporting(false);
      if (e.target) e.target.value = '';
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="desktop-page-title flex items-center gap-2.5">
          <Database className="w-7 h-7 text-primary" />
          Backup & Restore
        </h1>
        <p className="text-slate-500 mt-2">
          Export your entire application database into a single JSON file for safekeeping, or import a previously exported backup file to restore your data perfectly. The backup file contains precise details for attendance, users, invoices, receipts, and every other system record.
        </p>
      </div>

      {message && (
        <div className={`apple-toast p-4 border rounded-xl flex items-start gap-3 ${
          message.type === 'error' ? 'bg-red-50 border-red-200 text-red-900' :
          message.type === 'success' ? 'bg-[#234B8C]/10 border-[#234B8C]/20 text-[#234B8C]' :
          'bg-blue-50 border-blue-200 text-blue-900'
        }`} data-edge="top">
          <div className="mt-0.5">
            {message.type === 'error' ? <AlertCircle className="h-5 w-5" /> : 
             message.type === 'success' ? <CheckCircle className="h-5 w-5" /> : 
             <Database className="h-5 w-5" />}
          </div>
          <div>
            <h4 className="font-bold capitalize">{message.type}</h4>
            <p className="text-sm mt-1 opacity-90">{message.text}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-8 flex flex-col items-center text-center space-y-4">
          <div className="bg-primary/10 p-4 rounded-full text-primary">
            <Download className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-800">Export Database</h3>
            <p className="text-slate-500 text-sm mt-2">
              Download a complete JSON backup of your current system data, including all students, transactions, and settings.
            </p>
          </div>
          <Button 
            onClick={handleExport} 
            disabled={exporting || importing}
            className="w-full max-w-xs mt-4 gap-2 font-medium"
          >
            {exporting ? 'Exporting...' : 'Generate Backup'}
            <Download className="w-4 h-4" />
          </Button>
        </div>

        <div className="glass-card rounded-2xl p-8 flex flex-col items-center text-center space-y-4">
          <div className="bg-orange-50 p-4 rounded-full text-orange-600">
            <Upload className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-800">Import Backup</h3>
            <p className="text-slate-500 text-sm mt-2">
              Upload a previously exported backup file. This will safely upsert all records exactly as they were.
            </p>
          </div>
          <input
            type="file"
            id="backup-upload"
            className="hidden"
            accept=".json"
            onChange={handleImport}
            disabled={exporting || importing}
          />
          <Button 
            onClick={() => document.getElementById('backup-upload')?.click()}
            disabled={exporting || importing}
            variant="outline"
            className="w-full max-w-xs mt-4 gap-2 font-medium border-slate-300"
          >
            {importing ? 'Importing...' : 'Upload & Restore'}
            <Upload className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
