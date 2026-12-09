import 'dotenv/config';

async function test() {
  const payload = {
    studentName: "Demo Student",
    contact: "9999999999",
    eventMode: "Check In",
    status: "Absent",
    date: "29/07/2026"
  };

  const response = await fetch('http://localhost:3000/api/sms/send-attendance', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const responseText = await response.text();
  console.log("Response:", response.status, responseText);
}

test();
