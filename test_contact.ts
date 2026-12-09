import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
dotenv.config();
const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function run() {
  const { data } = await supabase.from('student_profiles').select('id, student_id, first_name, last_name, parent1_contact, parent1_whatsapp').limit(5);
  console.log("Profiles:", data);
  const { data: std } = await supabase.from('students').select('id, student_id, name, contact').limit(5);
  console.log("Students:", std);
}
run();
