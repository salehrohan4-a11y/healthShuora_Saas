export type ReportKey = 'patients-daily' | 'patients-monthly' | 'appointments' | 'revenue' | 'expenses' | 'profit' | 'doctor-performance' | 'services' | 'outstanding' | 'discounts';
export type Preset = 'today' | 'yesterday' | 'last7' | 'month' | 'lastmonth' | 'quarter' | 'year' | 'custom';
export type Grain = 'day' | 'doctor' | 'department' | 'service';
export type FilterKey = 'date' | 'doctor' | 'department' | 'service' | 'payStatus' | 'method' | 'patientType' | 'category' | 'grain' | 'compare';

export interface ReportFilters {
  range: Preset; from: string; to: string;
  doctors: string[]; departments: string[]; services: string[]; payStatus: string[]; methods: string[]; categories: string[];
  patientType: '' | 'new' | 'returning'; grain: Grain; compare: boolean;
}

export type CellType = 'text' | 'money' | 'int' | 'percent' | 'date' | 'days';
export interface Col { key: string; header: string; type: CellType; align?: 'right' }
export type Cell = string | number | null;
export interface Drill { to: string; query: Record<string, string> }
export interface Row { id: string; values: Record<string, Cell>; drill?: Drill; invoiceId?: string; phone?: string }
export interface Tile { label: string; value: number | string; kind: 'money' | 'count' | 'percent' | 'text' | 'days'; hint?: string; drill?: Drill }
export interface ChartSeries { key: string; label: string; dashed?: boolean }
export interface ChartSpec { kind: 'line' | 'bar' | 'stacked'; series: ChartSeries[]; data: Record<string, string | number>[]; money?: boolean }

export interface ReportResult { tiles: Tile[]; chart: ChartSpec | null; columns: Col[]; rows: Row[]; defaultSort: { key: string; dir: 'asc' | 'desc' } | null }
