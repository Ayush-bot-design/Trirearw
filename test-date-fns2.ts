import { isBefore, isSameDay, parseISO, startOfDay } from "date-fns";
const now = new Date();
const today = startOfDay(now);
const dueDate = parseISO("2026-07-06");
console.log("dueDate:", dueDate);
console.log("isBefore:", isBefore(dueDate, today));
console.log("isSameDay:", isSameDay(dueDate, today));
