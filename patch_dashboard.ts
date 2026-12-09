import fs from 'fs';
const file = 'src/pages/Dashboard.tsx';
let content = fs.readFileSync(file, 'utf8');

// Add state
if (!content.includes('const [lastScannedStudent, setLastScannedStudent]')) {
  content = content.replace(
    'const [scanResult, setScanResult] = useState<string | null>(null);',
    `const [scanResult, setScanResult] = useState<string | null>(null);
  const [lastScannedStudent, setLastScannedStudent] = useState<{name: string, contact: string, mode: string} | null>(null);`
  );
}

// Replace the scanning block
const scanBlockStart = `         let foundStudent = null;
         let displayName = "";
         let targetStudentId = "";`;

const newScanBlock = `         let foundStudent: any = null;
         let displayName = "";
         let targetStudentId = "";
         let contactNumber = "";

         // 1. Try student_profiles first (where modern students are registered)
         const { data: profileBySerial } = await supabase
           .from('student_profiles')
           .select('id, student_id, first_name, last_name, parent1_contact, parent1_whatsapp')
           .eq('student_id', id)
           .maybeSingle();
         
         if (profileBySerial) {
           foundStudent = profileBySerial;
           displayName = \`\${profileBySerial.first_name || ""} \${profileBySerial.last_name || ""}\`.trim();
           targetStudentId = profileBySerial.student_id || profileBySerial.id;
           contactNumber = profileBySerial.parent1_whatsapp || profileBySerial.parent1_contact || "";
         } else {
           const { data: profileByUuid } = await supabase
             .from('student_profiles')
             .select('id, student_id, first_name, last_name, parent1_contact, parent1_whatsapp')
             .eq('id', id)
             .maybeSingle();
           
           if (profileByUuid) {
             foundStudent = profileByUuid;
             displayName = \`\${profileByUuid.first_name || ""} \${profileByUuid.last_name || ""}\`.trim();
             targetStudentId = profileByUuid.student_id || profileByUuid.id;
             contactNumber = profileByUuid.parent1_whatsapp || profileByUuid.parent1_contact || "";
           }
         }

         // 2. Fallback to legacy students table if not found
         if (!foundStudent) {
           const { data: studentBySerial } = await supabase
             .from('students')
             .select('id, student_id, name, contact')
             .eq('student_id', id)
             .maybeSingle();
           
           if (studentBySerial) {
             foundStudent = studentBySerial;
             displayName = studentBySerial.name;
             targetStudentId = studentBySerial.student_id || studentBySerial.id;
             contactNumber = studentBySerial.contact || "";
           } else {
             const { data: studentByUuid } = await supabase
               .from('students')
               .select('id, student_id, name, contact')
               .eq('id', id)
               .maybeSingle();
             
             if (studentByUuid) {
               foundStudent = studentByUuid;
               displayName = studentByUuid.name;
               targetStudentId = studentByUuid.student_id || studentByUuid.id;
               contactNumber = studentByUuid.contact || "";
             }
           }
         }

         if (foundStudent && targetStudentId) {
            const { error } = await supabase
              .from('student_attendance')
              .upsert({
                student_id: targetStudentId,
                date: date,
                status: 'Present',
                subject: scannerMode === 'Check Out' ? 'Check Out' : 'Check In',
                marked_by: \`QR/Manual Scanner - \${scannerMode}\`
              }, { onConflict: 'student_id,date,subject' });
              
            if (error) {
              setScanResult(\`Error recording \${scannerMode} for student or duplicate\`);
              setLastScannedStudent(null);
            } else {
              playBeep();
              setScanResult(\`\${scannerMode} recorded for Student: \${displayName}\`);
              setLastScannedStudent({ name: displayName, contact: contactNumber, mode: scannerMode });
            }
         } else {
            setScanResult(\`Invalid ID: Not Found in System (\${id})\`);
            setLastScannedStudent(null);
         }`;

// We will find the boundaries to replace
const originalString = `         let foundStudent = null;
         let displayName = "";
         let targetStudentId = "";
         // 1. Try student_profiles first (where modern students are registered)
         const { data: profileBySerial } = await supabase
           .from('student_profiles')
           .select('id, student_id, first_name, last_name')
           .eq('student_id', id)
           .maybeSingle();
         if (profileBySerial) {
           foundStudent = profileBySerial;
           displayName = \`\${profileBySerial.first_name || ""} \${profileBySerial.last_name || ""}\`.trim();
           targetStudentId = profileBySerial.student_id || profileBySerial.id;
         } else {
           const { data: profileByUuid } = await supabase
             .from('student_profiles')
             .select('id, student_id, first_name, last_name')
             .eq('id', id)
             .maybeSingle();
           if (profileByUuid) {
             foundStudent = profileByUuid;
             displayName = \`\${profileByUuid.first_name || ""} \${profileByUuid.last_name || ""}\`.trim();
             targetStudentId = profileByUuid.student_id || profileByUuid.id;
           }
         }
         // 2. Fallback to legacy students table if not found
         if (!foundStudent) {
           const { data: studentBySerial } = await supabase
             .from('students')
             .select('id, student_id, name')
             .eq('student_id', id)
             .maybeSingle();
           if (studentBySerial) {
             foundStudent = studentBySerial;
             displayName = studentBySerial.name;
             targetStudentId = studentBySerial.student_id || studentBySerial.id;
           } else {
             const { data: studentByUuid } = await supabase
               .from('students')
               .select('id, student_id, name')
               .eq('id', id)
               .maybeSingle();
             if (studentByUuid) {
               foundStudent = studentByUuid;
               displayName = studentByUuid.name;
               targetStudentId = studentByUuid.student_id || studentByUuid.id;
             }
           }
         }
         if (foundStudent && targetStudentId) {
            const { error } = await supabase
              .from('student_attendance')
              .upsert({
                student_id: targetStudentId,
                date: date,
                status: 'Present',
                subject: scannerMode === 'Check Out' ? 'Check Out' : 'Check In',
                marked_by: \`QR/Manual Scanner - \${scannerMode}\`
              }, { onConflict: 'student_id,date,subject' });
              
            if (error) {
              setScanResult(\`Error recording \${scannerMode} for student or duplicate\`);
            } else {
              playBeep();
              setScanResult(\`\${scannerMode} recorded for Student: \${displayName}\`);
            }
         } else {
            setScanResult(\`Invalid ID: Not Found in System (\${id})\`);
         }`;

content = content.replace(originalString, newScanBlock);

// Prevent removing the message immediately
content = content.replace(
  `setTimeout(() => setScanResult(null), 3000);`,
  `setTimeout(() => { 
          // Do not auto-close if we successfully scanned a student and have their contact (so user can click WhatsApp)
          // Actually, let's keep the scanner open and message visible if we have a student, else clear.
          setScanResult(current => {
             if (current && current.includes('Student:')) return current;
             return null;
          });
        }, 3000);`
);

const oldDiv = `<motion.div 
                       initial={{ opacity: 0, y: 10, scale: 0.95 }}
                       animate={{ opacity: 1, y: 0, scale: 1 }}
                       exit={{ opacity: 0, scale: 0.95 }}
                       className={\`mt-4 p-4 rounded-xl w-full flex items-center gap-3 border \${
                         scanResult.includes('Error') || scanResult.includes('Invalid') 
                           ? 'bg-destructive/10 border-destructive/20 text-destructive' 
                           : 'bg-blue-500/10 border-blue-500/20 text-amber-600'
                       }\`}
                     >
                       {scanResult.includes('marked') ? <CheckCircle2 className="h-5 w-5" /> : <X className="h-5 w-5" />}
                       <span className="text-sm font-bold">{scanResult}</span>
                     </motion.div>`;

const newDiv = `<motion.div 
                       initial={{ opacity: 0, y: 10, scale: 0.95 }}
                       animate={{ opacity: 1, y: 0, scale: 1 }}
                       exit={{ opacity: 0, scale: 0.95 }}
                       className={\`mt-4 p-4 rounded-xl w-full flex flex-col items-center justify-center gap-3 border \${
                         scanResult.includes('Error') || scanResult.includes('Invalid') 
                           ? 'bg-destructive/10 border-destructive/20 text-destructive' 
                           : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700'
                       }\`}
                     >
                       <div className="flex items-center gap-3">
                         {scanResult.includes('recorded') ? <CheckCircle2 className="h-5 w-5" /> : <X className="h-5 w-5" />}
                         <span className="text-sm font-bold">{scanResult}</span>
                       </div>
                       
                       {lastScannedStudent && lastScannedStudent.contact && (
                         <a 
                           href={\`https://wa.me/\${lastScannedStudent.contact.replace(/\\D/g, '')}?text=Dear%20Parent%2C%20\${encodeURIComponent(lastScannedStudent.name)}%20has%20been%20marked%20\${encodeURIComponent(lastScannedStudent.mode === 'Check In' ? 'PRESENT (Checked In)' : 'Checked Out')}%20at%20\${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.\`}
                           target="_blank"
                           rel="noopener noreferrer"
                           className="mt-2 w-full flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#128C7E] text-white py-2 px-4 rounded-lg font-medium text-sm transition-colors"
                         >
                           <MessageCircle className="w-4 h-4" />
                           Send WhatsApp Notification
                         </a>
                       )}
                       {lastScannedStudent && !lastScannedStudent.contact && scanResult.includes('recorded') && (
                         <span className="text-xs text-slate-500 mt-2 text-center">No contact number available to send SMS/WhatsApp.</span>
                       )}
                     </motion.div>`;

content = content.replace(oldDiv, newDiv);

// Ensure we reset lastScannedStudent when dialog is closed or manual rescan happens
content = content.replace(
  'setScannerMode("Check In")',
  'setScannerMode("Check In"); setScanResult(null); setLastScannedStudent(null);'
);
content = content.replace(
  'setScannerMode("Check Out")',
  'setScannerMode("Check Out"); setScanResult(null); setLastScannedStudent(null);'
);
content = content.replace(
  'setIsScannerOpen(false)',
  'setIsScannerOpen(false); setScanResult(null); setLastScannedStudent(null);'
);

// We need to handle the on-scan form submit manually setting it up
content = content.replace(
  `const handleManualScan = () => {`,
  `const handleManualScan = () => {
    setLastScannedStudent(null);`
);

fs.writeFileSync(file, content, 'utf8');
