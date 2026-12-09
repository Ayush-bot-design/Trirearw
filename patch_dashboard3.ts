import fs from 'fs';
const file = 'src/pages/Dashboard.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace('{isScannerOpen && !scanResult && (', '{isScannerOpen && (');

// And remove the setTimeout that keeps the message forever. 
// We can just keep the message for 10 seconds or something, or let them dismiss it.
// Actually, if they scan another, it overwrites the message.
content = content.replace(
  `setTimeout(() => { 
          // Do not auto-close if we successfully scanned a student and have their contact (so user can click WhatsApp)
          // Actually, let's keep the scanner open and message visible if we have a student, else clear.
          setScanResult(current => {
             if (current && current.includes('Student:')) return current;
             return null;
          });
        }, 3000);`,
  `setTimeout(() => { 
          // Just clear the result after a longer time so they can click the button
          setScanResult(null);
          setLastScannedStudent(null);
        }, 8000);`
);

fs.writeFileSync(file, content, 'utf8');
