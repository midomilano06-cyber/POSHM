
export enum PricingTier {
  RETAIL = 'RETAIL',
  WHOLESALE = 'WHOLESALE',
  VIP = 'VIP'
}

export type PaymentMethod = 'CASH' | 'CREDIT' | 'TRANSFER' | 'CHECK' | 'VERSEMENT';

export interface StoreSettings {
  showStockAlerts: boolean;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: 'ADD' | 'EDIT' | 'DELETE' | 'SALE' | 'ADJUSTMENT' | 'IMPORT';
  quantityChange: number;
  stockBefore: number; // Ajouté selon règle 4
  stockAfter: number;  // Ajouté selon règle 4
  user: string;
  date: string;
}

export interface Product {
  id: string;
  name: string;
  internalCode: string;
  barcode: string;
  brand?: string;
  category: string;
  description?: string;
  prices: Record<PricingTier, number>;
  stock: number;
  image: string;
}

export interface Client {
  id: string;
  storeName: string;
  phone: string;
  tier: PricingTier;
  totalDebt: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  priceAtMoment: number;
  total: number;
}

export interface Order {
  id: string;
  clientId: string;
  clientName: string;
  items: OrderItem[];
  totalAmount: number;
  paidAmount: number;
  debt: number;
  date: string;
  status: string;
  paymentMethod: PaymentMethod;
  posSessionId?: string;
}

export interface HeldCart {
  id: string;
  client: Client | null;
  items: { product: Product; qty: number }[];
  savedAt: string;
  note?: string;
}

export interface POSSession {
  id: string;
  openerId: string;
  openerName: string;
  openingFund: number;
  totalSales: number;
  totalCollected: number;
  startTime: string;
  endTime?: string;
}

export interface StaffSession {
  id: string;
  name: string;
  role: 'ADMIN' | 'STAFF';
}

export interface Category {
  id: string;
  name: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: 'ADMIN' | 'STAFF';
  pin: string;
}