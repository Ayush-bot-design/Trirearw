import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function run() {
  const { data: students } = await supabase.from("students").select("*").eq("name", "AISHWARYA SHRIVASTAVA");
  console.log("Students from legacy table:", students);
  const { data: profiles } = await supabase.from("student_profiles").select("*").ilike("first_name", "AISHWARYA%");
  console.log("Students from profiles:", profiles?.map(p => ({id: p.id, student_id: p.student_id, name: p.first_name + " " + p.last_name})));
  const { data: inv } = await supabase.from("invoices").select("id, student_id, student_name, amount, due_date, status").ilike("student_name", "AISHWARYA%");
  console.log("Invoices:", inv);
}
run();
