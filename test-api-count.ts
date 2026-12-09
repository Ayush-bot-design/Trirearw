import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function run() {
  const { data: data, error } = await supabase.from("invoices").select("*");
  console.log("Invoices count:", data?.length);
  const { data: st, error: e2 } = await supabase.from("student_profiles").select("*");
  console.log("Profiles count:", st?.length);
  const { data: old, error: e3 } = await supabase.from("students").select("*");
  console.log("Students count:", old?.length);
}
run();
