import 'dotenv/config';

async function test() {
  const apiKey = process.env.SMS_API_KEY;
  const messageId = process.env.WHATSAPP_MESSAGE_ID || "27010"; 
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "111824825205824";
  
  const varValues = [
    "Demo Student",
    "been marked absent",
    "05:51:00 PM"
  ].join('|');
  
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
