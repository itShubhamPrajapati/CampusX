import { Badge } from '../../../components/ui/Badge.jsx';

const STATUS_META = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  ACTIVE: { variant: 'success', label: 'Active' },
  PAUSED: { variant: 'warning', label: 'Paused' },
  ARCHIVED: { variant: 'error', label: 'Archived' },
};

export function RentalStatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.DRAFT;
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
