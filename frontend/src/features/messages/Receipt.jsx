import { CheckIcon, DoubleCheckIcon } from '../../components/icons.jsx';
import { cn } from '../../lib/cn.js';

const LABELS = { sent: 'Sent', delivered: 'Delivered', read: 'Read' };

export function Receipt({ value, isOnAccent = false }) {
  const ReceiptIcon = value === 'sent' ? CheckIcon : DoubleCheckIcon;
  return (
    <span
      title={LABELS[value]}
      className={cn(
        'inline-flex shrink-0 align-[-0.2em]',
        value === 'read' && (isOnAccent ? 'text-tick-read' : 'text-link'),
      )}
    >
      <ReceiptIcon className="size-4.5" />
      <span className="sr-only">{LABELS[value]}</span>
    </span>
  );
}
