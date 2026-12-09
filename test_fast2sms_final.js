import 'dotenv/config';

async function test() {
  const apiKey = process.env.SMS_API_KEY;
  const messageId = process.env.WHATSAPP_MESSAGE_ID || "27010"; 
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "111824825205824";
  
  const templateData = {
    formattedDate: "29/07/2026",
    formattedTime: "05:51:00 PM",
    studentName: "Demo Student",
    statusStr: "been marked absent"
  };

  let dateObj = new Date(templateData.formattedDate);
  if (isNaN(dateObj.getTime()) && typeof templateData.formattedDate === 'string' && templateData.formattedDate.includes('/')) {
    const parts = templateData.formattedDate.split('/');
    if (parts.length === 3) {
      dateObj = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`);
    }
  }
  if (isNaN(dateObj.getTime())) {
    dateObj = new Date();
  }
  const dateStrWithDay = dateObj.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
  
  let thirdVar = `${templateData.formattedTime} on ${dateStrWithDay}`;
  const statusLower = templateData.statusStr.toLowerCase();
  
  if (statusLower.includes('absent') || statusLower.includes('excused')) {
    thirdVar = `our premises on ${dateStrWithDay}`;
  }

  const varValues = [
    templateData.studentName,
    templateData.statusStr.toLowerCase(),
    thirdVar
  ].join('|');
  
  console.log("varValues to send:", varValues);
  
  const url = new URL('https://www.fast2sms.com/dev/whatsapp');
  url.searchParams.append('authorization', apiKey);
  url.searchParams.append('message_id', messageId);
  url.searchParams.append('phone_number_id', phoneNumberId);
  url.searchParams.append('numbers', '9999999999');
  url.searchParams.append('variables_values', varValues);
  
  const response = await fetch(url.toString());
  const responseText = await response.text();
  console.log("Response:", response.status, responseText);
}

test();
