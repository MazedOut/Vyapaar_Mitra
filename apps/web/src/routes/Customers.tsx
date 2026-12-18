// OWNER: Tirth (apps/web). Thin Customers route composing PartyList.
import { PartyList } from '../features/parties/PartyList';

export default function Customers() {
  return <PartyList type="customer" />;
}
