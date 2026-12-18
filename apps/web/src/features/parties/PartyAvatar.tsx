// OWNER: Tirth (apps/web). PartyAvatar with dues-vs-creditLimit SVG ring.
import { Avatar } from '../../design/primitives';

export function PartyAvatar({
  name,
  balance,
  creditLimit,
}: {
  name: string;
  balance: number;
  creditLimit?: number;
}) {
  const hasDue = balance > 0;
  const ringRatio =
    hasDue && creditLimit && creditLimit > 0
      ? Math.min(1, balance / creditLimit)
      : hasDue
        ? 0.45
        : 0;

  return <Avatar name={name} tone={hasDue ? 'due' : 'received'} ringRatio={ringRatio} />;
}
