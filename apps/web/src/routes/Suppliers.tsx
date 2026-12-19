// OWNER: Tirth (apps/web). Thin Suppliers route composing PartyList + price comparison.
import { PartyList } from '../features/parties/PartyList';
import { SupplierPriceComparison } from '../features/parties/SupplierPriceComparison';

export default function Suppliers() {
  return <PartyList type="supplier" footer={<SupplierPriceComparison />} />;
}
