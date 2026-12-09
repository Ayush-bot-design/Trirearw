import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function run() {
  const { data: profs } = await supabase.from('student_profiles').select('*');
  console.log('Profiles:', profs.filter(p => p.first_name === 'Anushka' || p.first_name === 'ANUSHKA'));
  const { data: invs } = await supabase.from('invoices').select('*');
  console.log('Invoices for Anushka:', invs.filter(i => i.student_name && i.student_name.toLowerCase().includes('anushka')));
}
run();
