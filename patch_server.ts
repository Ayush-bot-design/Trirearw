import fs from 'fs';
const file = 'server.ts';
let content = fs.readFileSync(file, 'utf8');

const newRoute = `
// ==========================================
// Biometric Sync Endpoint
// ==========================================
app.post("/api/biometric/sync", async (req: Request, res: Response) => {
  const syncKey = req.headers["x-sync-key"];
  const VALID_KEY = process.env.SYNC_API_KEY || "default_secret_key_123";
  
  if (!syncKey || syncKey !== VALID_KEY) {
    return res.status(401).json({ error: "Unauthorized sync key" });
  }

  const { logs } = req.body;
  if (!logs || !Array.isArray(logs)) {
    return res.status(400).json({ error: "Invalid logs payload" });
  }

  try {
    // We assume logs is an array of { userId: string, timestamp: string, status: string }
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
    const serviceRoleKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    
    console.log(\`Received \${logs.length} biometric logs.\`);
    
    let processedCount = 0;
    
    for (const log of logs) {
      if (!log.userId || !log.timestamp) continue;
      
      const date = new Date(log.timestamp).toISOString().split('T')[0];
      const scannerMode = log.status === 'Check Out' ? 'Check Out' : 'Check In';
      
      // Try to find staff
      const { data: staffData } = await supabase.from('staffs').select('id').eq('id', log.userId).maybeSingle();
      
      if (staffData) {
        await supabase.from('staff_attendance').upsert({
          staff_id: staffData.id,
          date: date,
          status: 'Present',
          notes: scannerMode === "Check Out" ? "Scanned Out" : null
        }, { onConflict: 'staff_id,date' });
        processedCount++;
        continue;
      }
      
      // Try to find student via student_profiles
      let targetStudentId = "";
      const { data: profile } = await supabase
           .from('student_profiles')
           .select('id, student_id')
           .eq('student_id', log.userId)
           .maybeSingle();
           
      if (profile) {
         targetStudentId = profile.student_id || profile.id;
      } else {
         const { data: student } = await supabase
           .from('students')
           .select('id, student_id')
           .eq('student_id', log.userId)
           .maybeSingle();
         if (student) {
           targetStudentId = student.student_id || student.id;
         }
      }
      
      if (targetStudentId) {
        await supabase.from('student_attendance').upsert({
            student_id: targetStudentId,
            date: date,
            status: 'Present',
            subject: scannerMode,
            marked_by: \`Biometric Scanner - \${scannerMode}\`
        }, { onConflict: 'student_id,date,subject' });
        processedCount++;
      }
    }
    
    res.json({ success: true, message: \`Processed \${processedCount}/\${logs.length} logs successfully.\` });
  } catch (err: any) {
    console.error("Biometric sync error:", err);
    res.status(500).json({ error: "Internal server error during sync" });
  }
});
`;

content = content.replace(
  '// ==========================================\n// Vite Middleware Configuration for SPA',
  newRoute + '\n// ==========================================\n// Vite Middleware Configuration for SPA'
);

fs.writeFileSync(file, content, 'utf8');
