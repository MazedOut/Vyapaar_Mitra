// OWNER: Yash (packages/core). Others: read-only.
// "Shop memory": what the parser knows about this shop. Loaded from Supabase (parties, items)
// and cached on the phone. Aliases are learned from corrections.
import type { LearnedCorrection } from './learned';
export interface ShopParty { id: string; name: string; type: 'customer' | 'supplier'; aliases?: string[]; phone?: string; creditLimit?: number }
export interface ShopItem { id: string; name: string; unit: 'kg' | 'l' | 'pc' | 'pkt'; aliases?: string[]; sellPrice?: number; buyPrice?: number; active?: boolean /* v1.3: false = unused 45 days (still parsed, no nudges) */ }
export interface ShopMemory {
  shopName: string;
  upiId?: string;
  confirmLimit: number;               // amounts above this ask "pakka?" (default 5000)
  parties: ShopParty[];
  items: ShopItem[];
  learned?: LearnedCorrection[];      // v1.2: this shop's learned language (table `corrections`); see learned.ts
}

// Demo seed. Replace with Supabase data; keep the shape.
export const demoMemory: ShopMemory = {
  shopName: 'Shree Ganesh Kirana',
  upiId: 'ganeshkirana@upi',
  confirmLimit: 5000,
  parties: [
    { id: 'c1', name: 'Ramesh Patel', type: 'customer', aliases: ['ramesh', 'ramesh bhai'], phone: '919800000001', creditLimit: 2000 },
    { id: 'c2', name: 'Suresh Shah', type: 'customer', aliases: ['suresh'], phone: '919800000002' },
    { id: 'c3', name: 'Meena Ben', type: 'customer', aliases: ['meena', 'meena ben'], phone: '919800000003' },
    { id: 'c4', name: 'Kamla Devi', type: 'customer', aliases: ['kamla', 'kamla aunty'], phone: '919800000004' },
    { id: 's1', name: 'Sharma Traders', type: 'supplier', aliases: ['sharma', 'sharma ji'], phone: '919800000101' },
    { id: 's2', name: 'Patel Wholesale', type: 'supplier', aliases: ['patel wholesale', 'patel bhai'], phone: '919800000102' },
  ],
  items: [
    { id: 'i1', name: 'Sugar', unit: 'kg', aliases: ['cheeni', 'chini', 'khand', 'shakkar', 'sugar'], sellPrice: 45, buyPrice: 42 },
    { id: 'i2', name: 'Rice', unit: 'kg', aliases: ['chawal', 'chaval', 'rice', 'chokha'], sellPrice: 60 },
    { id: 'i3', name: 'Wheat flour', unit: 'kg', aliases: ['atta', 'aata', 'lot', 'gehu ka atta'], sellPrice: 40 },
    { id: 'i4', name: 'Toor dal', unit: 'kg', aliases: ['dal', 'daal', 'toor dal', 'arhar'], sellPrice: 140 },
    { id: 'i5', name: 'Fortune oil', unit: 'l', aliases: ['tel', 'oil', 'fortune', 'fortune tel'], sellPrice: 150 },
    { id: 'i6', name: 'Maggi', unit: 'pkt', aliases: ['maggi', 'maggie', 'noodles', 'megi'], sellPrice: 14 },
    { id: 'i7', name: "Lay's Classic Salted", unit: 'pkt', aliases: ['lays blue', 'lays', 'chips'], sellPrice: 20 },
    { id: 'i8', name: 'Parle-G', unit: 'pkt', aliases: ['parle g', 'parle', 'biscuit'], sellPrice: 10 },
    { id: 'i9', name: 'Milk', unit: 'l', aliases: ['doodh', 'dudh', 'milk', 'amul'], sellPrice: 66 },
    { id: 'i10', name: 'Tea', unit: 'kg', aliases: ['chai patti', 'chai', 'tea'], sellPrice: 500 },
  ],
};
