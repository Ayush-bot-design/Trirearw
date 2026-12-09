import { supabase } from './supabase'
import { createClient } from '@supabase/supabase-js'
import { Student, Staff, LedgerInvoice, LedgerTransaction, Expense, ActivityLog, Assignment, Invoice } from '../types'
import { getComputedInvoiceStatus } from './invoiceUtils'

// Setup short-lived in-memory lookup cache to provide lightning fast dashboard and profile transitions
export const apiCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 60000; // 60 seconds memory cache for repeated views

export function invalidateApiCache(table?: string) {
  if (table) {
    apiCache.delete(table);
    // Suppress dispatch if running in a non-browser environment
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('triyuga_db_update', { detail: { table } }));
    }
  } else {
    apiCache.clear();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('triyuga_db_update', { detail: { table: '*' } }));
    }
  }
}

// Database generic fetcher with intelligent cache lookup
export async function fetchFromSupabase(table: string) {
  const bypassCache = table === 'students' || table === 'student_profiles' || table === 'invoices' || table === 'transactions';

  // Check cache first for passive loads if it's not a bypassed table
  if (!bypassCache) {
    const cached = apiCache.get(table);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  if (supabase) {
    const allData: any[] = [];
    const seenIds = new Set<string>();
    let from = 0;
    const pageSize = 1000;
    let useOrderById = true;

    while (true) {
      let query = supabase.from(table).select('*', { count: 'exact' });
      if (useOrderById) {
        query = query.order('id', { ascending: true });
      }
      const { data, error, count } = await query.range(from, from + pageSize - 1);

      // Fallback cleanly if a table does not have an `id` column
      if (error && useOrderById && error.message && error.message.toLowerCase().includes('id')) {
        useOrderById = false;
        continue;
      }

      if (error) {
        console.error(`Error fetching from ${table}:`, error);
        throw error;
      }

      if (data && data.length > 0) {
        for (const row of data) {
          if (row && row.id !== undefined && row.id !== null) {
            const key = String(row.id);
            if (!seenIds.has(key)) {
              seenIds.add(key);
              allData.push(row);
            }
          } else {
            allData.push(row);
          }
        }

        from += data.length;

        // Stop as soon as we have fetched all rows according to exact count
        if (count !== null && from >= count) {
          break;
        }
        // Fallback stop when count is unavailable
        if (count === null && data.length < pageSize) {
          break;
        }
      } else {
        break; // No more data
      }
    }

    if (!bypassCache) {
      apiCache.set(table, { data: allData, timestamp: Date.now() });
    }
    return allData;
  }
  throw new Error('Supabase client not initialized');
}

// Database generic inserter
async function insertToSupabase(table: string, payload: any) {
  invalidateApiCache(table);
  // Clear related caches
  if (table === 'students' || table === 'student_profiles') {
    if (table !== 'students') invalidateApiCache('students');
    if (table !== 'student_profiles') invalidateApiCache('student_profiles');
  }
  if (supabase) {
    const { data, error } = await supabase.from(table).insert([payload]).select()
    if (error) {
      // Handle gracefully if table is syllabus_chapters and error includes end_date or start_date
      if (error.message && (error.message.includes('start_date') || error.message.includes('end_date')) && table === 'syllabus_chapters') {
        console.warn("Got error with start_date/end_date column in remote Supabase table. Retrying with sanitized payload for insert...", error.message);
        const { start_date, end_date, ...sanitized } = payload;
        const retryResult = await supabase.from(table).insert([sanitized]).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }

      // Handle missing column for receipt_url gracefully
      if (error.message && error.message.includes('receipt_url') && table === 'expenses') {
        console.warn("Got error with receipt_url column in remote Supabase table. Retrying with sanitized payload...", error.message);
        const { receipt_url, ...sanitized } = payload;
        const retryResult = await supabase.from(table).insert([sanitized]).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }

      // Handle missing column for category gracefully
      if (error.message && error.message.includes('category') && table === 'assignments') {
        console.warn("Got error with category column in remote Supabase table. Retrying with encoded title...", error.message);
        const { category, title, ...sanitized } = payload;
        const encodedTitle = category ? `${title} [CAT:${category}]` : title;
        const retryResult = await supabase.from(table).insert([{ ...sanitized, title: encodedTitle }]).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }

      // Handle missing enrollment_date column gracefully if SQL migration hasn't been run yet
      if (error.message && error.message.includes('enrollment_date') && table === 'student_profiles') {
        console.warn("Got error with enrollment_date column in student_profiles. Retrying without enrollment_date...", error.message);
        const { enrollment_date, ...sanitized } = payload;
        const retryResult = await supabase.from(table).insert([sanitized]).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }
      throw error;
    }
    return { data, error: null }
  }
  throw new Error('Supabase client not initialized');
}

// Database generic updater
async function updateInSupabase(table: string, id: string, payload: any) {
  invalidateApiCache(table);
  if (table === 'students' || table === 'student_profiles') {
    if (table !== 'students') invalidateApiCache('students');
    if (table !== 'student_profiles') invalidateApiCache('student_profiles');
  }
  if (supabase) {
    const { data, error } = await supabase.from(table).update(payload).eq('id', id).select()
    if (error) {
      // Handle gracefully if table is syllabus_chapters and error includes end_date or start_date
      if (error.message && (error.message.includes('start_date') || error.message.includes('end_date')) && table === 'syllabus_chapters') {
        console.warn("Got error with start_date/end_date column in remote Supabase table. Retrying with sanitized payload for update...", error.message);
        const { start_date, end_date, ...sanitized } = payload;
        const retryResult = await supabase.from(table).update(sanitized).eq('id', id).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }
      
      // Handle gracefully if table is assignments and error includes category
      if (error.message && error.message.includes('category') && table === 'assignments') {
        console.warn("Got error with category column in remote Supabase table. Retrying with encoded title for update...", error.message);
        const { category, title, ...sanitized } = payload;
        const encodedTitle = category ? `${title} [CAT:${category}]` : title;
        const retryResult = await supabase.from(table).update({ ...sanitized, title: encodedTitle }).eq('id', id).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }

      if (error.message && error.message.includes('enrollment_date') && table === 'student_profiles') {
        console.warn("Got error with enrollment_date column in student_profiles update. Retrying without enrollment_date...", error.message);
        const { enrollment_date, ...sanitized } = payload;
        const retryResult = await supabase.from(table).update(sanitized).eq('id', id).select();
        if (retryResult.error) throw retryResult.error;
        return { data: retryResult.data, error: null };
      }
      
      throw error;
    }
    return { data, error: null }
  }
  throw new Error('Supabase client not initialized');
}

// Services
export const api = {
  getStudents: async () => {
    const [profiles, oldStudents, studentBatches] = await Promise.all([
      fetchFromSupabase('student_profiles'),
      fetchFromSupabase('students'),
      fetchFromSupabase('student_batches')
    ]);
    
    const studentBatchMap = new Map<string, string>();
    if (studentBatches && studentBatches.length > 0) {
      studentBatches.forEach((sb: any) => {
        if (sb.student_id && sb.batch_id) {
          studentBatchMap.set(sb.student_id, sb.batch_id);
        }
      });
    }
    
    let mappedProfiles: any[] = [];
    const profileIds = new Set();
    const profileStudentIds = new Set();
    
    if (profiles && profiles.length > 0) {
      mappedProfiles = profiles
      .filter((p: any) => p.first_name !== '__DELETED__')
      .map((p: any) => {
        if (p.id) profileIds.add(p.id);
        if (p.student_id) profileStudentIds.add(p.student_id);
        
        const sId = p.student_id || p.id;
        const name = `${p.first_name || ""} ${p.last_name || ""}`.trim();
        return {
          id: sId,
          uuid: p.id,
          student_id: p.student_id,
          created_at: p.created_at,
          enrollment_date: p.enrollment_date,
          name: name,
          grade: p.grade,
          contact: p.parent1_contact || 'N/A',
          parent1_contact: p.parent1_contact,
          parent2_contact: p.parent2_contact,
          parent1_whatsapp: p.parent1_whatsapp,
          parent1_name: p.parent1_name,
          parent2_name: p.parent2_name,
          status: p.status === 'Graduated' ? 'Deactive' : p.status, // Use actual status mapped if graduated
          photo_url: p.photo_url || undefined,
          transport_facilitated: p.transport_facilitated,
          gender: p.gender,
          batch_id: p.batch_id || studentBatchMap.get(sId) || studentBatchMap.get(p.id)
        };
      });
    }
    
    const filteredOldStudents = (oldStudents || []).map((s: any) => ({
      ...s,
      status: s.status === 'Graduated' ? 'Deactive' : s.status,
      batch_id: s.batch_id || studentBatchMap.get(s.id)
    })).filter((s: any) => {
      if (profileIds.has(s.id) || profileStudentIds.has(s.id)) return false;
      if (profileIds.has(s.student_id) || profileStudentIds.has(s.student_id)) return false;
      return true;
    });
    
    return [...mappedProfiles, ...filteredOldStudents];
  },
  addStudent: (student: Omit<Student, 'id'>) => {
    const defaultId = `STU-${Math.floor(Math.random() * 10000)}`
    return insertToSupabase('students', { ...student, id: defaultId })
  },
  updateStudentTransport: async (id: string, transport_facilitated: boolean) => {
    invalidateApiCache('students');
    invalidateApiCache('student_profiles');
    
    if (supabase) {
      const { error } = await supabase.from('student_profiles').update({ transport_facilitated }).eq('student_id', id);
      await supabase.from('student_profiles').update({ transport_facilitated }).eq('id', id);
      const res = await supabase.from('students').update({ transport_facilitated }).eq('id', id);
      
      if (res.error) {
         throw res.error;
      }
      return { success: true, dbSynced: true, error: null }
    }
    throw new Error('Supabase client not initialized');
  },

  deleteStudent: async (studentId: string) => {
    invalidateApiCache('students');
    invalidateApiCache('student_profiles');
    invalidateApiCache('student_batches');
    invalidateApiCache('invoices');
    invalidateApiCache('transactions');

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(studentId);
    let studentTextId = studentId;

    if (supabase) {
      let dbStudentTextId = studentTextId;
      if (isUuid) {
        // Double-check remote DB if we can fetch the companion student_id
        const { data: profile } = await supabase
          .from('student_profiles')
          .select('student_id')
          .eq('id', studentId)
          .maybeSingle();
        if (profile && profile.student_id) {
          dbStudentTextId = profile.student_id;
        }
      }

      // Query database to get all invoices for this student
      const { data: dbInvoices } = await supabase
        .from('invoices')
        .select('id')
        .or(`student_id.eq.${studentId},student_id.eq.${dbStudentTextId}`);

      const dbInvoiceIds = dbInvoices ? dbInvoices.map((i: any) => i.id) : [];

      // Delete transactions referencing invoices of this student
      if (dbInvoiceIds.length > 0) {
        await supabase.from('transactions').delete().in('invoice_id', dbInvoiceIds);
      }

      // Delete auxiliary records
      await supabase.from('student_attendance').delete().eq('student_id', studentId);
      if (dbStudentTextId !== studentId) {
        await supabase.from('student_attendance').delete().eq('student_id', dbStudentTextId);
      }
      await supabase.from('student_tag_assignments').delete().eq('student_id', studentId);
      if (dbStudentTextId !== studentId) {
        await supabase.from('student_tag_assignments').delete().eq('student_id', dbStudentTextId);
      }

      // Delete invoices
      await supabase.from('invoices').delete().eq('student_id', studentId);
      if (dbStudentTextId !== studentId) {
        await supabase.from('invoices').delete().eq('student_id', dbStudentTextId);
      }

      // Clean up documents in storage
      try {
        const { data: files } = await supabase.storage.from('student-documents').list(studentId);
        if (files && files.length > 0) {
          const filePaths = files.map(f => `${studentId}/${f.name}`);
          await supabase.storage.from('student-documents').remove(filePaths);
        }
      } catch (storageErr) {
        console.warn("Storage cleanup failed: ", storageErr);
      }

      // Delete student_batches
      await supabase.from('student_batches').delete().eq('student_id', studentId);
      if (dbStudentTextId !== studentId) {
        await supabase.from('student_batches').delete().eq('student_id', dbStudentTextId);
      }

      // Delete student_profiles
      await supabase.from('student_profiles').delete().eq('student_id', studentId);
      if (dbStudentTextId !== studentId) {
        await supabase.from('student_profiles').delete().eq('student_id', dbStudentTextId);
      }
      if (isUuid) {
        await supabase.from('student_profiles').delete().eq('id', studentId);
      }

      // Fallback for missing RLS DELETE permissions on student_profiles
      await supabase.from('student_profiles').update({ first_name: '__DELETED__', status: 'Inactive' }).eq('student_id', studentId);
      if (dbStudentTextId !== studentId) {
        await supabase.from('student_profiles').update({ first_name: '__DELETED__', status: 'Inactive' }).eq('student_id', dbStudentTextId);
      }
      if (isUuid) {
        await supabase.from('student_profiles').update({ first_name: '__DELETED__', status: 'Inactive' }).eq('id', studentId);
      }

      // Delete students
      let error = null;
      const res1 = await supabase.from('students').delete().eq('id', studentId);
      if (res1.error) error = res1.error;

      if (dbStudentTextId !== studentId) {
        const res3 = await supabase.from('students').delete().eq('id', dbStudentTextId);
        if (res3.error) error = res3.error || error;
      }

      if (error) throw error;
      return { success: true, dbSynced: true, error: null };
    }
    throw new Error('Supabase client not initialized');
  },
  
  getStaff: () => fetchFromSupabase('staffs'),
  
  getDesignations: () => fetchFromSupabase('designations'),
  getStaffDesignations: () => fetchFromSupabase('staff_designations'),
  getHolidays: () => fetchFromSupabase('holidays'),
  
  getBatches: () => fetchFromSupabase('batches'),
  getInvoices: async () => {
    const [data, profiles, students, transactions, studentBatches] = await Promise.all([
      fetchFromSupabase('invoices'),
      fetchFromSupabase('student_profiles'),
      fetchFromSupabase('students'),
      fetchFromSupabase('transactions'),
      fetchFromSupabase('student_batches')
    ]);

    const studentDataMap = new Map();
    if (profiles) {
      profiles.forEach((p: any) => {
        const studentStatus = p.status === 'Graduated' ? 'Deactive' : p.status;
        const name = `${p.first_name || ""} ${p.last_name || ""}`.trim();
        if (p.id) {
          studentDataMap.set(p.id, {
            name,
            contact: p.parent1_contact || p.parent2_contact,
            whatsapp: p.parent1_whatsapp,
            status: studentStatus
          });
        }
        if (p.student_id) {
          studentDataMap.set(p.student_id, {
            name,
            contact: p.parent1_contact || p.parent2_contact,
            whatsapp: p.parent1_whatsapp,
            status: studentStatus
          });
        }
      });
    }

    if (students) {
      students.forEach((s: any) => {
        const studentStatus = s.status === 'Graduated' ? 'Deactive' : s.status;
        if (s.id && !studentDataMap.has(s.id)) {
          studentDataMap.set(s.id, {
            name: s.name,
            contact: s.contact,
            status: studentStatus
          });
        }
        if (s.student_id && !studentDataMap.has(s.student_id)) {
          studentDataMap.set(s.student_id, {
            name: s.name,
            contact: s.contact,
            status: studentStatus
          });
        }
      });
    }

    const transactionMap = new Map();
    const paidAmountMap = new Map();
    const discountAmountMap = new Map();
    const lateFeeAmountMap = new Map();
    const paymentDateMap = new Map();
    if (transactions) {
      transactions.forEach((tx: any) => {
        if (tx.invoice_id) {
          transactionMap.set(tx.invoice_id, tx.payment_method || tx.paymentMethod);
          if (tx.status === 'Success' || tx.status === 'success' || !tx.status) {
            const amount = Number(tx.amount || 0);
            
            // Categorize transaction
            const isDiscount = tx.type === "Discount" || 
                              tx.category === "Discount" || 
                              tx.description?.toLowerCase().includes("discount") ||
                              tx.description?.toLowerCase().includes("scholarship") ||
                              amount < 0;
            
            const isLateFee = tx.type === "Late Fee" || 
                             tx.description?.toLowerCase().includes("late fee") ||
                             tx.description?.toLowerCase().includes("penalty");

            if (isDiscount) {
              const current = discountAmountMap.get(tx.invoice_id) || 0;
              discountAmountMap.set(tx.invoice_id, current + Math.abs(amount));
            } else if (isLateFee) {
              const current = lateFeeAmountMap.get(tx.invoice_id) || 0;
              lateFeeAmountMap.set(tx.invoice_id, current + amount);
            } else {
              const current = paidAmountMap.get(tx.invoice_id) || 0;
              paidAmountMap.set(tx.invoice_id, current + amount);
            }
            
            // Date tracking
            const txDateStr = tx.date || tx.payment_collected_date;
            if (txDateStr) {
              const existingDate = paymentDateMap.get(tx.invoice_id);
              if (!existingDate || new Date(txDateStr) > new Date(existingDate)) {
                paymentDateMap.set(tx.invoice_id, txDateStr);
              }
            }
          }
        }
      });
    }

    const studentBatchMap = new Map();
    if (studentBatches) {
      studentBatches.forEach((sb: any) => {
        if (!studentBatchMap.has(sb.student_id)) {
          studentBatchMap.set(sb.student_id, []);
        }
        studentBatchMap.get(sb.student_id).push(sb.batch_id);
      });
    }

    return (data || []).map((inv: any) => {
      const studentInfo = studentDataMap.get(inv.student_id) || {};
      const amountPaid = paidAmountMap.get(inv.id) || 0;
      const discountAmount = discountAmountMap.get(inv.id) || 0;
      const lateFeeAmount = lateFeeAmountMap.get(inv.id) || 0;
      
      const originalAmount = Number(inv.amount || inv.total_amount || 0);
      const netAmount = originalAmount + lateFeeAmount - discountAmount;
      const dueAmount = Math.max(0, netAmount - amountPaid);
      
      const mappedInvoice: Invoice = {
        id: inv.id,
        studentId: inv.student_id,
        studentName: inv.student_name || studentInfo.name || 'Unknown Student',
        studentContact: studentInfo.contact,
        studentWhatsapp: studentInfo.whatsapp,
        studentStatus: studentInfo.status,
        title: inv.title || inv.category || 'Invoice',
        category: inv.category,
        amount: originalAmount, // Keep original amount here
        originalAmount: originalAmount,
        netAmount: netAmount,
        amountPaid: amountPaid,
        dueAmount: dueAmount,
        dueDate: inv.due_date,
        status: inv.status,
        paymentMethod: transactionMap.get(inv.id) || null,
        paidDate: paymentDateMap.get(inv.id) || null,
        batchIds: studentBatchMap.get(inv.student_id) || []
      };

      // Apply computed status for UI consistency
      const computedStatus = getComputedInvoiceStatus(mappedInvoice, studentInfo.status);
      return {
        ...mappedInvoice,
        status: computedStatus as any // Update the status to the computed one for the frontend
      };
    });
  },
  updateInvoiceStatus: (id: string, status: string) => updateInSupabase('invoices', id, { status }),
  updateInvoice: async (id: string, updates: any) => {
    invalidateApiCache('invoices');
    return updateInSupabase('invoices', id, updates);
  },
  deleteInvoice: async (id: string) => {
    invalidateApiCache('invoices');
    invalidateApiCache('transactions');

    if (supabase) {
      await supabase.from('transactions').delete().eq('invoice_id', id);
      const { error } = await supabase.from('invoices').delete().eq('id', id);
      return { error };
    }
    throw new Error('Supabase client not initialized');
  },
  deleteTransaction: async (id: string) => {
    invalidateApiCache('transactions');
    invalidateApiCache('invoices');
    if (supabase) {
      console.log('Deleting transaction:', id);
      // 1. Get transaction info first to know which invoice to update
      const { data: txData, error: fetchTxError } = await supabase.from('transactions')
        .select('invoice_id')
        .eq('id', id)
        .single();
      
      if (fetchTxError) {
        console.error('Error fetching transaction info before delete:', fetchTxError);
      }
      
      const invoiceId = txData?.invoice_id;

      // 2. Delete the transaction
      const { error: deleteError } = await supabase.from('transactions').delete().eq('id', id);
      if (deleteError) {
        console.error('Error deleting transaction:', deleteError);
        return { error: deleteError };
      }

      // 3. If there was an associated invoice, recalculate its status
      if (invoiceId) {
        console.log('Recalculating status for invoice:', invoiceId);
        // Get all remaining successful transactions for this invoice
        const { data: remainingTx, error: fetchRemainingError } = await supabase.from('transactions')
          .select('amount, status')
          .eq('invoice_id', invoiceId);
        
        if (fetchRemainingError) {
          console.error('Error fetching remaining transactions:', fetchRemainingError);
        }

        // Get the invoice details
        const { data: invoice, error: fetchInvError } = await supabase.from('invoices')
          .select('amount, due_date')
          .eq('id', invoiceId)
          .single();

        if (fetchInvError) {
          console.error('Error fetching invoice info:', fetchInvError);
        }

        if (invoice) {
          // Filter successful transactions in JS for better reliability
          const successfulTx = (remainingTx || []).filter(t => 
            t.status === 'Success' || t.status === 'success' || !t.status
          );
          
          const totalPaid = successfulTx.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
          const totalAmount = Number(invoice.amount) || 0;
          const isPastDue = new Date(invoice.due_date).getTime() < new Date().getTime();
          
          let newStatus = 'Upcoming';
          if (totalPaid >= totalAmount && totalAmount > 0) {
            newStatus = 'Paid';
          } else if (totalPaid > 0) {
            newStatus = 'Partial';
          } else if (isPastDue) {
            newStatus = 'Overdue';
          } else {
            newStatus = 'Upcoming';
          }
          
          console.log(`Updating invoice ${invoiceId} status to ${newStatus}. Total Paid: ${totalPaid}, Total Amount: ${totalAmount}, Due Date: ${invoice.due_date}`);
          const { error: updateError } = await supabase.from('invoices').update({ status: newStatus }).eq('id', invoiceId);
          if (updateError) {
            console.error('Error updating invoice status:', updateError);
          }
        }
      }

      return { error: null };
    }
    throw new Error('Supabase client not initialized');
  },

  
  getTransactions: async () => {
    const data = await fetchFromSupabase('transactions');
    return (data || []).map((tx: any) => ({
      ...tx,
      studentId: tx.student_id || tx.studentId,
      invoiceId: tx.invoice_id || tx.invoiceId,
      paymentMethod: tx.payment_method || tx.paymentMethod,
      referenceId: tx.reference_id || tx.referenceId,
      paymentDate: tx.date || tx.payment_collected_date || tx.paymentDate
    }));
  },
  addTransaction: (transaction: Omit<LedgerTransaction, 'id'>) => {
    const { studentId, invoiceId, paymentMethod, referenceId, ...rest } = transaction as any;
    const payload = {
      ...rest,
      student_id: studentId,
      invoice_id: invoiceId,
      payment_method: paymentMethod,
      reference_id: referenceId
    };
    const defaultId = `TXN-${Math.floor(Math.random() * 10000)}`
    return insertToSupabase('transactions', { ...payload, id: defaultId })
  },
  deleteTransactionsByInvoice: async (invoiceId: string) => {
    invalidateApiCache('transactions');
    invalidateApiCache('invoices');
    if (supabase) {
      // 1. Get invoice info to know the due date
      const { data: invData } = await supabase.from('invoices').select('due_date').eq('id', invoiceId).single();
      
      // 2. Delete transactions
      const { error } = await supabase.from('transactions').delete().eq('invoice_id', invoiceId);
      
      // 3. Update status based on due date
      const isPastDue = invData?.due_date ? new Date(invData.due_date).getTime() < new Date().getTime() : false;
      const newStatus = isPastDue ? 'Overdue' : 'Upcoming';
      
      await supabase.from('invoices').update({ status: newStatus }).eq('id', invoiceId);
      return { error };
    }
    throw new Error('Supabase client not initialized');
  },
  
  getExpenses: () => fetchFromSupabase('expenses'),
  addExpense: (expense: any) => {
    const id = expense.id || `EXP-${Math.floor(Math.random() * 10000)}`;
    return insertToSupabase('expenses', { ...expense, id });
  },
  updateExpenseStatus: (id: string, status: string) => updateInSupabase('expenses', id, { status }),
  deleteExpense: async (id: string) => {
    invalidateApiCache('expenses');
    
    if (supabase) {
      const { error } = await supabase.from('expenses').delete().eq('id', id);
      return { error };
    }
    throw new Error('Supabase client not initialized');
  },
  
  getGrades: () => fetchFromSupabase('grades'),
  addGrade: async (grade: any) => {
    const id = grade.id || `GRD-${Math.floor(Math.random() * 10000)}`;
    return insertToSupabase('grades', { ...grade, id });
  },
  updateGrade: (id: string, grade: any) => updateInSupabase('grades', id, grade),
  deleteGrade: async (id: string) => {
    invalidateApiCache('grades');
    if (supabase) {
      const { error } = await supabase.from('grades').delete().eq('id', id);
      return { success: !error, error };
    }
    throw new Error('Supabase client not initialized');
  },

  getAssignments: async () => {
    const data = await fetchFromSupabase('assignments');
    if (Array.isArray(data)) {
      return data.map((hw: any) => {
        if (!hw.category && hw.title && hw.title.includes(' [CAT:')) {
          const match = hw.title.match(/(.*) \[CAT:(.*)\]$/);
          if (match) {
            return {
              ...hw,
              title: match[1].trim(),
              category: match[2].trim()
            };
          }
        }
        return hw;
      });
    }
    return data;
  },
  addAssignment: (assignment: Omit<Assignment, 'id'>) => {
    const id = `ASN-${Math.floor(Math.random() * 10000)}`;
    return insertToSupabase('assignments', { ...assignment, id });
  },
  deleteAssignment: async (id: string) => {
    invalidateApiCache('assignments');
    if (supabase) {
      const { error } = await supabase.from('assignments').delete().eq('id', id);
      return { success: !error, error };
    }
    throw new Error('Supabase client not initialized');
  },

  getAssignmentCategories: () => fetchFromSupabase('assignment_categories'),
  addAssignmentCategory: (category: { name: string }) => {
    const id = `CAT-${Math.floor(Math.random() * 10000)}`;
    return insertToSupabase('assignment_categories', { ...category, id });
  },
  deleteAssignmentCategory: async (name: string) => {
    invalidateApiCache('assignment_categories');
    if (supabase) {
      const { error } = await supabase.from('assignment_categories').delete().eq('name', name);
      return { success: !error, error };
    }
    throw new Error('Supabase client not initialized');
  },

  getSubjects: () => fetchFromSupabase('subjects'),
  addSubject: (subject: { name: string; description?: string; grade_id: string }) => {
    const id = `SUB-${Math.floor(Math.random() * 100000)}`;
    return insertToSupabase('subjects', { ...subject, id });
  },
  deleteSubject: async (id: string) => {
    invalidateApiCache('subjects');
    if (supabase) {
      const { error } = await supabase.from('subjects').delete().eq('id', id);
      return { success: !error, error };
    }
    throw new Error('Supabase client not initialized');
  },

  getSyllabusChapters: () => fetchFromSupabase('syllabus_chapters'),
  addSyllabusChapter: (chapter: { name: string; subject_id: string; start_date?: string; end_date?: string }) => {
    const id = `CHAP-${Math.floor(Math.random() * 100000)}`;
    return insertToSupabase('syllabus_chapters', { 
      ...chapter, 
      id,
      assignment_done: false,
      objective_test_done: false,
      subjective_test_done: false,
      oral_test_done: false,
      completed: false
    });
  },
  updateSyllabusChapter: (id: string, updates: any) => updateInSupabase('syllabus_chapters', id, updates),
  deleteSyllabusChapter: async (id: string) => {
    invalidateApiCache('syllabus_chapters');
    if (supabase) {
      const { error } = await supabase.from('syllabus_chapters').delete().eq('id', id);
      return { success: !error, error };
    }
    throw new Error('Supabase client not initialized');
  },

  getActivityLogs: () => fetchFromSupabase('activity_logs'),
  addActivityLog: (log: Omit<ActivityLog, 'id'>) => insertToSupabase('activity_logs', log),

  addStudentProfile: (profile: any) => insertToSupabase('student_profiles', profile),

  overrideFees: async (studentId: string, batchId: string, invoices: any[]) => {
    if (!supabase) throw new Error('Supabase client not initialized');

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token || '';

    // Supabase logic for override
    const res = await fetch("/api/fees/override", {
       method: "POST",
       headers: { 
         "Content-Type": "application/json",
         "Authorization": token ? `Bearer ${token}` : ""
       },
       body: JSON.stringify({ studentId, batchId, invoices }),
    });
    if (!res.ok) {
       const body = await res.json();
       throw new Error(body.error || "Failed to apply override");
    }
    invalidateApiCache('invoices');
    invalidateApiCache('student_batches');
    return res.json();
  },

  uploadFile: async (path: string, file: File, bucket = 'student-documents') => {
    if (supabase) {
      try {
        const { data, error } = await supabase.storage
          .from(bucket)
          .upload(path, file, {
            cacheControl: '3600',
            upsert: true
          })
        if (error) throw error
        
        // Get public URL
        const { data: { publicUrl } } = supabase.storage
          .from(bucket)
          .getPublicUrl(path)
          
        return { url: publicUrl, error: null }
      } catch (error) {
        console.error('Error uploading file:', error)
        return { url: null, error }
      }
    }
    return { url: null, error: new Error('Supabase not configured') }
  },

  login: async (username: string, password: string) => {
    // 1. Try Supabase first if available
    if (supabase) {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('username', username)
        .eq('password', password)
        .single()
      
      if (data && !error) {
        return { success: true, user: data }
      }
      if (error) throw error;
    }

    return { success: false, error: new Error('Invalid credentials or Supabase not connected') }
  },
  
  getUsers: () => fetchFromSupabase('users'),
  
  addUser: async (user: any) => {
    invalidateApiCache('users');
    
    // Call the server-side API to securely create the auth user
    // using the admin Supabase key (Service Role Key)
    try {
      const email = user.username.includes('@') ? user.username : `${user.username}@triyuga.local`;
      
      const { data: sessionData } = await supabase!.auth.getSession();
      const token = sessionData?.session?.access_token || '';

      const response = await fetch('/api/create-user', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          email: email,
          password: user.password,
          full_name: user.full_name || user.username,
          role: user.role || 'Admin'
        })
      });
      
      const contentType = response.headers.get("content-type");
      let data: any = {};
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const text = await response.text();
        throw new Error(`Server returned non-JSON response (${response.status}): ${text.slice(0, 150)}`);
      }
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create user');
      }
      
      return { success: true, data: [data.user], error: null };
    } catch (err: any) {
      console.error('Error creating user via API:', err);
      // Fallback local logic if API fails or running without backend
      // But typically we just throw the error to UI
      return { success: false, data: null, error: err };
    }
  },

  deleteUser: async (id: string) => {
    invalidateApiCache('users');
    if (supabase) {
      const { error } = await supabase.from('users').delete().eq('id', id)
      return { success: !error, error }
    }
    throw new Error('Supabase client not initialized');
  },

  updateUserProfile: async (id: string, updates: any) => {
    invalidateApiCache('users');
    if (supabase) {
      const { data, error } = await supabase.from('users').update(updates).eq('id', id).select();
      if (error) throw error;
      return { data, success: true };
    }
    throw new Error('Supabase client not initialized');
  },

  updateUserRole: async (id: string, role: string) => {
    invalidateApiCache('users');
    if (!supabase) throw new Error('Supabase client not initialized');

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || '';

      const response = await fetch(`/api/users/${id}/role`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : ""
        },
        body: JSON.stringify({ role })
      });

      const contentType = response.headers.get("content-type");
      let data: any = {};
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const text = await response.text();
        throw new Error(`Server returned non-JSON response (${response.status}): ${text.slice(0, 150)}`);
      }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update user role');
      }

      return { success: true, data: data, error: null };
    } catch (err: any) {
      console.error('Error updating user role via API:', err);
      return { success: false, data: null, error: err };
    }
  },
  
  getRolePermissions: async () => {
    const data = await fetchFromSupabase('role_permissions');
    const result: Record<string, any> = {};
    if (data && data.length > 0) {
      data.forEach((rp: any) => {
        result[rp.role] = rp.permissions;
      });
    }
    return result;
  },
  
  saveRolePermissions: async (role: string, permissions: any) => {
    invalidateApiCache('role_permissions');
    if (supabase) {
      const { error } = await supabase
        .from('role_permissions')
        .upsert({ role, permissions, updated_at: new Date().toISOString() })
      return { success: !error, error }
    }
    throw new Error('Supabase client not initialized');
  },

  deleteRole: async (role: string) => {
    invalidateApiCache('role_permissions');
    if (supabase) {
      const { error } = await supabase.from('role_permissions').delete().eq('role', role)
      return { success: !error, error }
    }
    throw new Error('Supabase client not initialized');
  },

  getEnquiries: () => fetchFromSupabase('enquiries'),
  
  addEnquiry: async (enquiry: any) => {
    invalidateApiCache('enquiries');
    const newEnq = { ...enquiry, id: enquiry.id || crypto.randomUUID(), created_at: enquiry.created_at || new Date().toISOString() };
    
    if (supabase) {
      const { data, error } = await supabase.from('enquiries').insert([newEnq]).select()
      if (error) throw error;
      return { data, success: true, dbSynced: true, error: null }
    }
    throw new Error('Supabase client not initialized');
  },
  
  updateEnquiry: async (id: string, updates: any) => {
    invalidateApiCache('enquiries');
    if (supabase) {
      const { data, error } = await supabase.from('enquiries').update(updates).eq('id', id).select()
      if (error) throw error;
      return { data, success: true, dbSynced: true, error: null }
    }
    throw new Error('Supabase client not initialized');
  },
  
  deleteEnquiry: async (id: string) => {
    invalidateApiCache('enquiries');
    if (supabase) {
      const { error } = await supabase.from('enquiries').delete().eq('id', id)
      if (error) throw error;
      return { success: true, dbSynced: true, error: null }
    }
    throw new Error('Supabase client not initialized');
  },

  // App-wide settings management
  getSettings: async (key: string) => {
    try {
      const response = await fetch(`/api/settings/${encodeURIComponent(key)}`);
      if (!response.ok) {
        throw new Error(`Failed to load setting ${key}`);
      }
      const data = await response.json();
      return data.value;
    } catch (err) {
      console.error(`Error fetching setting ${key}:`, err);
      return null;
    }
  },

  saveSettings: async (key: string, value: any) => {
    try {
      const response = await fetch(`/api/settings/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ value })
      });
      if (!response.ok) {
        throw new Error(`Failed to save setting ${key}`);
      }
      return { success: true };
    } catch (err) {
      console.error(`Error saving setting ${key}:`, err);
      throw err;
    }
  }
}
