import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import dotenv from "dotenv";
import { startOfDay, isBefore, isSameDay, parseISO } from "date-fns";
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

function getComputedInvoiceStatus(invoice: any, studentStatus?: string) {
  const isDeactive = studentStatus === "Deactive" || studentStatus === "Graduated" || studentStatus === "Inactive";
  if (invoice.status === "Paid") return "Paid";
  if (isDeactive && (invoice.status === "Overdue" || invoice.status === "Pending" || invoice.status === "Unpaid" || invoice.status === "Upcoming")) {
    return "Canceled";
  }
  if (invoice.amountPaid && invoice.amountPaid > 0 && invoice.amountPaid < invoice.amount) {
    return "Partial";
  }
  const now = new Date();
  const today = startOfDay(now);
  let dueDate: Date;
  try {
    dueDate = parseISO(invoice.dueDate);
    if (isNaN(dueDate.getTime())) {
      dueDate = new Date(invoice.dueDate);
    }
  } catch (e) {
    dueDate = new Date(invoice.dueDate);
  }
  const isPastDue = isBefore(dueDate, today);
  const isDueToday = isSameDay(dueDate, today);
  if (invoice.status === "Overdue" || isPastDue) {
    return "Overdue";
  }
  if (isDueToday) {
    return "Overdue";
  }
  return "Upcoming";
}

async function run() {
  const { data: data } = await supabase.from("invoices").select("*").ilike("student_name", "AISHWARYA%");
  const { data: profiles } = await supabase.from("student_profiles").select("*").ilike("first_name", "AISHWARYA%");
  const { data: students } = await supabase.from("students").select("*").eq("name", "AISHWARYA SHRIVASTAVA");

  const studentDataMap = new Map();
  profiles?.forEach(p => {
    const studentStatus = p.status === 'Graduated' ? 'Deactive' : p.status;
    const name = `${p.first_name || ""} ${p.last_name || ""}`.trim();
    if (p.id) studentDataMap.set(p.id, { name, status: studentStatus });
    if (p.student_id) studentDataMap.set(p.student_id, { name, status: studentStatus });
  });
  students?.forEach(s => {
    const studentStatus = s.status === 'Graduated' ? 'Deactive' : s.status;
    if (s.id && !studentDataMap.has(s.id)) studentDataMap.set(s.id, { name: s.name, status: studentStatus });
    if (s.student_id && !studentDataMap.has(s.student_id)) studentDataMap.set(s.student_id, { name: s.name, status: studentStatus });
  });

  const res = (data || []).map((inv: any) => {
    const studentInfo = studentDataMap.get(inv.student_id) || {};
    const mappedInvoice = {
      id: inv.id,
      studentId: inv.student_id,
      dueDate: inv.due_date,
      status: inv.status,
      amount: inv.amount,
      amountPaid: 0
    };
    const computedStatus = getComputedInvoiceStatus(mappedInvoice, studentInfo.status);
    return { ...mappedInvoice, computedStatus };
  });

  console.log("Mapped Invoices:", res);
}
run();
