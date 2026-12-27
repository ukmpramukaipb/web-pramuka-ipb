import {
  Activity,
  AlarmClock,
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  Banknote,
  CalendarClock,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  CircleCheckBig,
  CircleDot,
  CircleX,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  Flag,
  Globe,
  GraduationCap,
  HeartPulse,
  Hourglass,
  ListOrdered,
  Lock,
  PenTool,
  RotateCcw,
  Send,
  Undo2,
  UserCheck,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { getStatusMeta, type StatusDomain, type StatusIconKey, type StatusOf } from "@/lib/design/status";

const icons: Record<StatusIconKey, LucideIcon> = {
  check: CircleCheck,
  "check-double": CircleCheckBig,
  clock: Clock,
  alarm: AlarmClock,
  file: FileText,
  heart: HeartPulse,
  x: CircleX,
  hourglass: Hourglass,
  calendar: CalendarDays,
  "calendar-clock": CalendarClock,
  ban: Ban,
  clipboard: ClipboardList,
  activity: Activity,
  dot: CircleDot,
  "badge-check": BadgeCheck,
  alert: CircleAlert,
  send: Send,
  banknote: Banknote,
  "arrow-in": ArrowDownLeft,
  "arrow-out": ArrowUpRight,
  list: ListOrdered,
  pen: PenTool,
  eye: Eye,
  rotate: RotateCcw,
  undo: Undo2,
  "user-plus": UserPlus,
  "user-check": UserCheck,
  "user-minus": UserMinus,
  graduation: GraduationCap,
  flag: Flag,
  lock: Lock,
  globe: Globe,
};

export function statusIcon(key: StatusIconKey): LucideIcon {
  return icons[key];
}

interface StatusBadgeProps<D extends StatusDomain> {
  domain: D;
  status: StatusOf<D>;
  /** Ganti label bawaan bila konteks butuh teks lebih spesifik. */
  label?: string;
  className?: string;
}

/**
 * Status selalu tampil sebagai ikon + label + warna (Req 31.7).
 * Ikon bersifat dekoratif (aria-hidden) karena label teks sudah membawa makna.
 */
export function StatusBadge<D extends StatusDomain>({
  domain,
  status,
  label,
  className,
}: StatusBadgeProps<D>) {
  const meta = getStatusMeta(domain, status);
  const Icon = icons[meta.icon];
  return (
    <Badge variant={meta.tone} className={className} data-status={status} data-tone={meta.tone}>
      <Icon data-icon="inline-start" aria-hidden="true" />
      {label ?? meta.label}
    </Badge>
  );
}
