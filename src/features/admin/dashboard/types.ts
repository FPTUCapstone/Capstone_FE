export interface AdminDashboardSummary {
  travelers: number;
  newTravelers: number;
  publicTours: number;
  totalTours: number;
  activeOperators: number;
  pendingOperators: number;
  confirmedBookings: number;
  windowStartUtc: string;
  asOfUtc: string;
}
