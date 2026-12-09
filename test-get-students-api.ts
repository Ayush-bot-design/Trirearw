import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();
const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!);

async function run() {
  const [profiles, oldStudents, studentBatches] = await Promise.all([
    supabase.from('student_profiles').select('*'),
    supabase.from('students').select('*'),
    supabase.from('student_batches').select('*')
  ]);

  const studentBatchMap = new Map<string, string>();
  if (studentBatches.data && studentBatches.data.length > 0) {
    studentBatches.data.forEach((sb: any) => {
      if (sb.student_id && sb.batch_id) {
        studentBatchMap.set(sb.student_id, sb.batch_id);
      }
    });
  }

  let mappedProfiles: any[] = [];
  const profileIds = new Set();
  const profileStudentIds = new Set();
  if (profiles.data && profiles.data.length > 0) {
    mappedProfiles = profiles.data
    .filter((p: any) => p.first_name !== '__DELETED__')
    .map((p: any) => {
      if (p.id) profileIds.add(p.id);
      if (p.student_id) profileStudentIds.add(p.student_id);
      
      const sId = p.student_id || p.id;
      const name = `${p.first_name || ""} ${p.last_name || ""}`.trim();
      return {
        id: sId,
        name: name,
        grade: p.grade,
        contact: p.parent1_contact || p.parent2_contact,
        status: p.status === 'Graduated' ? 'Deactive' : p.status,
        batchIds: studentBatchMap.get(sId) || []
      };
    });
  }
  
  if (oldStudents.data && oldStudents.data.length > 0) {
    oldStudents.data.forEach((s: any) => {
      if (!profileStudentIds.has(s.id) && !profileIds.has(s.id)) {
        mappedProfiles.push({
          id: s.id,
          name: s.name,
          grade: s.grade,
          contact: s.contact,
          status: s.status === 'Graduated' ? 'Deactive' : s.status,
          batchIds: studentBatchMap.get(s.id) || []
        });
      }
    });
  }
  
  const aishwarya = mappedProfiles.find(s => s.name.includes("AISHWARYA"));
  console.log("Aishwarya:", aishwarya);
}
run();
