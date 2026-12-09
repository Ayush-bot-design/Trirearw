import { isBefore, isSameDay, parseISO, startOfDay } from "date-fns";
const now = new Date();
const today = startOfDay(now);
const dueDate = parseISO("2026-07-07");
console.log("now:", now);
console.log("today:", today);
console.log("dueDate:", dueDate);
console.log("isBefore:", isBefore(dueDate, today));
console.log("isSameDay:", isSameDay(dueDate, today));
