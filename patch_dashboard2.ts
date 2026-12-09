import fs from 'fs';
const file = 'src/pages/Dashboard.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'onClick={() => setScannerMode("Check In"); setScanResult(null); setLastScannedStudent(null);}',
  'onClick={() => { setScannerMode("Check In"); setScanResult(null); setLastScannedStudent(null); }}'
);

content = content.replace(
  'onClick={() => setScannerMode("Check Out"); setScanResult(null); setLastScannedStudent(null);}',
  'onClick={() => { setScannerMode("Check Out"); setScanResult(null); setLastScannedStudent(null); }}'
);

content = content.replace(
  'onClose={() => setIsScannerOpen(false); setScanResult(null); setLastScannedStudent(null);}',
  'onClose={() => { setIsScannerOpen(false); setScanResult(null); setLastScannedStudent(null); }}'
);

fs.writeFileSync(file, content, 'utf8');
