export type ProcessingState = 'queued' | 'processing' | 'done' | 'failed'
export type CaseStatus = 'Ready' | 'Needs review'
export type Provider = 'KE' | 'LESCO' | 'IESCO'
export type CheckStatus = 'match' | 'mismatch' | 'cant_check'
export type Level = 'level1' | 'level2'
export type BBox = [number, number, number, number]

export interface ErrorInfo {
  code: string
  message: string
}

export interface Health {
  status: string
  ocr_loaded: boolean
  api_key_present: boolean
  model: string
  requests_left_today: number
}

export interface CaseSummary {
  id: string
  filename: string
  created_at: string
  state: ProcessingState
  error: ErrorInfo | null
  provider: Provider | null
  bill_month: string | null
  payable_within_due_date: number | null
  due_date: string | null
  status: CaseStatus | null
}

export interface LineItem {
  type: string
  amount: number
}

export interface Level1 {
  provider: Provider | null
  tariff: string | null
  sanctioned_load_kw: number | null
  bill_month: string | null
  reading_date: string | null
  issue_date: string | null
  due_date: string | null
  previous_reading: number | null
  current_reading: number | null
  units_consumed: number | null
  charges: LineItem[]
  total_charges: number | null
  taxes: LineItem[]
  total_taxes: number | null
  current_bill: number | null
  arrears: number | null
  payable_within_due_date: number | null
  payable_after_due_date: number | null
}

export interface MonthUsage {
  month: string
  units: number | null
  billed_amount: number | null
  payment: number | null
}

export interface LateSurcharge {
  label: string
  surcharge: string | null
  payable: string | null
}

export interface Supplement {
  multiplying_factor: number | null
  history: MonthUsage[]
  late_surcharges: LateSurcharge[]
  fuel_adjustment_month: string | null
  is_net_metered: boolean | null
  net_metering_evidence: string | null
}

export interface CheckResult {
  name: string
  status: CheckStatus
  computed: number | null
  printed: number | null
  detail: string
}

export interface Progress {
  stage: 'reading' | 'extracting' | 'checking'
  page: number
  pages: number
  since: string
}

export interface Case {
  id: string
  filename: string
  created_at: string
  state: ProcessingState
  error: ErrorInfo | null
  record: { level1: Level1; supplement: Supplement } | null
  checks: CheckResult[]
  status: CaseStatus | null
  progress: Progress | null
}

export interface OcrBlock {
  page: number
  label: string
  start: number
  end: number
  bbox: BBox | null
}

export interface OcrDocument {
  text: string
  blocks: OcrBlock[]
  pages: { width: number; height: number }[]
}

export interface GroundingSpan {
  text: string
  start: number
  end: number
  page: number | null
  bbox: BBox | null
  match: 'exact' | 'approximate'
}

export interface AskResponse {
  answer: string
  grounding: GroundingSpan[]
  document_text: string
}

export interface UploadResult {
  documents: CaseSummary[]
  errors: (ErrorInfo & { filename: string })[]
}

export interface BatchJob {
  id: string
  level: Level
  state: 'queued' | 'running' | 'done' | 'failed'
  done: number
  total: number
  failed: Record<string, string>
  error: string | null
}

export interface FieldLocation {
  page: number
  bbox: BBox
}

/** Keys are Level 1 field names, `charges.0`, `taxes.0` or `late.0`. */
export type Locations = Record<string, FieldLocation[]>
