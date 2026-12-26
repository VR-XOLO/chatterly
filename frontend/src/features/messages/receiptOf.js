/** How far one of my messages got: "sent", "delivered" or "read". */
export function receiptOf({ deliveredSeq, readSeq }, seq) {
  if (seq <= readSeq) return 'read';
  return seq <= deliveredSeq ? 'delivered' : 'sent';
}
