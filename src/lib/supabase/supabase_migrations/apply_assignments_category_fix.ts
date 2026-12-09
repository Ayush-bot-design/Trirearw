import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const serviceRoleKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Supabase URL or Service Role Key/Anon Key is missing in environment variables!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false
  }
});

// Find the .sql file robustly
let sqlPath = 'src/lib/supabase/supabase_migrations/022_assignments_category.sql';
if (!fs.existsSync(sqlPath)) {
  sqlPath = 'supabase_migrations/022_assignments_category.sql';
}
if (!fs.existsSync(sqlPath)) {
  sqlPath = path.join(path.dirname(new URL(import.meta.url).pathname), '022_assignments_category.sql');
}

const sql = fs.readFileSync(sqlPath, 'utf8');

async function main() {
  console.log("Attempting RPC migration to add category column and assignment_categories table...");
  const { data, error } = await supabase.rpc("exec_sql", { sql_string: sql });
  if (error) {
    console.error("Migration failed via RPC:", error);
    console.log("\n=================================");
    console.log("PLEASE RUN THIS SQL IN YOUR SUPABASE SQL EDITOR:");
    console.log("=================================");
    console.log(sql);
    console.log("=================================\n");
  } else {
    console.log("Migration succeeded. Database updated successfully.");
  }
}

main();
