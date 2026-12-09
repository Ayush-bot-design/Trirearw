import { isBefore, isSameDay, parseISO, startOfDay } from "date-fns";

const invoice = {
  id: 'INV-STU-1406-1783408582123-2',
  studentId: 'STU-1406',
  dueDate: '2026-07-05',
  status: 'Overdue',
  amount: 5000,
  amountPaid: 0,
};

console.log(invoice.status === 'Overdue');
