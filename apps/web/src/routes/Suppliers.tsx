// OWNER: Tirth (apps/web). Thin Suppliers route composing PartyList + reorder + price comparison.
import { PartyList } from '../features/parties/PartyList';
import { ReorderPanel } from '../features/parties/ReorderPanel';
import { SupplierPriceComparison } from '../features/parties/SupplierPriceComparison';

export default function Suppliers() {
  return (
    <PartyList
      type="supplier"
      footer={
        <>
          <ReorderPanel />
          <SupplierPriceComparison />
        </>
      }
    />
  );
}
