/**
 * Mode alokasi gaya hidup perencana keuangan AI
 */
export type AllocationMode = 'hemat' | 'seimbang' | 'fleksibel';

/**
 * Rincian alokasi per kategori dari AI
 */
export interface CategoryAllocation {
  category: string;
  percentage: number;
  amount: number;
  reason: string;
}

/**
 * Payload pengiriman ke endpoint AI di Apps Script
 */
export interface AiPlanRequest {
  salary: number;
  mode: AllocationMode;
  spendingSummary: Record<string, number>;
}

/**
 * Respons hasil pembagian alokasi & insight keuangan AI
 */
export interface AiPlanResponse {
  allocations: CategoryAllocation[];
  insights: string[];
}
