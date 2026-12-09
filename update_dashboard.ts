import fs from 'fs';

let content = fs.readFileSync('src/pages/Dashboard.tsx', 'utf8');

// 1. Add state for the whatsapp notification
if (!content.includes('const [lastScannedStudent, setLastScannedStudent]')) {
  content = content.replace(
    /const \[scanResult, setScanResult\] = useState<string \| null>\(null\);/,
    `const [scanResult, setScanResult] = useState<string | null>(null);
  const [lastScannedStudent, setLastScannedStudent] = useState<{name: string, contact: string, mode: string} | null>(null);`
  );
}

// 2. Update the student query to include contact info
content = content.replace(
  /.select\('id, student_id, first_name, last_name'\)/g,
  `.select('id, student_id, first_name, last_name, parent1_contact, parent1_whatsapp')`
);
content = content.replace(
  /.select\('id, student_id, name'\)/g,
  `.select('id, student_id, name, contact')`
);

// 3. Extract contact logic
content = content.replace(
  /targetStudentId = profileBySerial\.student_id \|\| profileBySerial\.id;/g,
  `targetStudentId = profileBySerial.student_id || profileBySerial.id;
           let contact = profileBySerial.parent1_whatsapp || profileBySerial.parent1_contact;
           if (contact) { foundStudent.contact = contact; }`
);

content = content.replace(
  /targetStudentId = profileByUuid\.student_id \|\| profileByUuid\.id;/g,
  `targetStudentId = profileByUuid.student_id || profileByUuid.id;
           let contact = profileByUuid.parent1_whatsapp || profileByUuid.parent1_contact;
           if (contact) { foundStudent.contact = contact; }`
);

// We need to do this systematically using sed or ast
