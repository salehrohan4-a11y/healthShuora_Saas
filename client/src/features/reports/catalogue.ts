import { CalendarCheck, CalendarDays, Hourglass, ListChecks, Percent, Scale, Stethoscope, TrendingDown, TrendingUp, Users, type LucideIcon } from 'lucide-react';
import type { FilterKey, ReportKey } from './types';

export interface ReportDef { key: ReportKey; title: string; question: string; group: 'operational' | 'financial'; permission: string; icon: LucideIcon; filters: FilterKey[] }

/** The ten standard reports (blueprint 29.1) with the filters each one honours (29.2). */
export const REPORTS: ReportDef[] = [
  { key: 'patients-daily', title: 'Daily Patient Volume', question: 'How many patients did we see each day, split by new and returning?', group: 'operational', permission: 'report:operational', icon: CalendarDays, filters: ['date', 'doctor', 'department', 'patientType'] },
  { key: 'patients-monthly', title: 'Monthly Patient Volume', question: 'How is patient volume trending month over month?', group: 'operational', permission: 'report:operational', icon: Users, filters: ['date', 'doctor', 'department', 'patientType'] },
  { key: 'appointments', title: 'Appointment Summary', question: 'How many were booked, completed, cancelled and no-show, and by which doctor?', group: 'operational', permission: 'report:operational', icon: CalendarCheck, filters: ['date', 'doctor', 'department'] },
  { key: 'doctor-performance', title: 'Doctor Performance', question: 'Volume, revenue, average duration, utilisation and no-show rate per doctor.', group: 'operational', permission: 'report:doctor_performance', icon: Stethoscope, filters: ['date', 'doctor', 'department'] },
  { key: 'revenue', title: 'Revenue Report', question: 'What did we collect, by period, doctor, department and service?', group: 'financial', permission: 'report:financial', icon: TrendingUp, filters: ['date', 'doctor', 'department', 'service', 'payStatus', 'method', 'grain', 'compare'] },
  { key: 'expenses', title: 'Expense Report', question: 'What did we spend, by category and period?', group: 'financial', permission: 'report:financial', icon: TrendingDown, filters: ['date', 'category'] },
  { key: 'profit', title: 'Net Position', question: 'Revenue minus expenses for the period.', group: 'financial', permission: 'report:financial', icon: Scale, filters: ['date'] },
  { key: 'services', title: 'Service Utilisation', question: 'Which services are used most, and what do they contribute?', group: 'financial', permission: 'report:financial', icon: ListChecks, filters: ['date', 'doctor', 'department', 'service'] },
  { key: 'outstanding', title: 'Outstanding Payments', question: 'Who owes what, and for how long?', group: 'financial', permission: 'report:financial', icon: Hourglass, filters: ['date', 'doctor', 'department', 'payStatus'] },
  { key: 'discounts', title: 'Discount Audit', question: 'Every discount, who granted it, why, and how much it cost.', group: 'financial', permission: 'report:financial', icon: Percent, filters: ['date', 'doctor', 'department'] },
];
export const getReport = (key: string) => REPORTS.find((r) => r.key === key);
