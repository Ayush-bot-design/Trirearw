import fs from 'fs';
const file = 'src/pages/Dashboard.tsx';
let content = fs.readFileSync(file, 'utf8');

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

const newString = `         let foundStudent: any = null;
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

content = content.replace(originalString, newString);
fs.writeFileSync(file, content, 'utf8');
