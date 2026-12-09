import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const env = fs.readFileSync(".env", "utf8");
const supabaseUrl = env.match(/VITE_SUPABASE_URL=(.*)/)?.[1] || "";
const supabaseKey = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)?.[1] || "";
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data: invs } = await supabase.from("invoices").select("*").eq("student_name", "AISHWARYA SHRIVASTAVA").order("due_date", { ascending: true });
  console.log("Invoices:", invs);
}
run();
