// OWNER: Tirth (apps/web). Thin PartyLedger route composing LedgerBook.
import { useParams } from 'react-router';
import { LedgerBook } from '../features/ledger/LedgerBook';

export default function PartyLedger() {
  const { id = '' } = useParams();
  return <LedgerBook partyId={id} />;
}
