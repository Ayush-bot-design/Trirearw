import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function run() {
  const { data: batches } = await supabase.from("student_batches").select("*").eq("student_id", "STU-1406");
  console.log("Batches:", batches);
}
run();
