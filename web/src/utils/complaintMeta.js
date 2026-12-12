// Single source of truth for how a complaint looks across the admin panel.
import {
  FiTool, FiDroplet, FiZap, FiTrash2, FiAlertTriangle,
  FiInfo, FiFlag, FiTruck,
} from 'react-icons/fi';
// Used by ComplaintList, ComplaintDetail and the Dashboard activity feed so a
// status never renders two different ways on two different pages.

export const statusLabel = (s) => String(s || '')
  .toLowerCase()
  .replace(/_/g, ' ')
  .replace(/\b\w/g, (m) => m.toUpperCase());

// Badge classes live in index.css (.badge-<status>) and follow the theme vars.
export const statusBadge = (s) => {
  const key = String(s || '').toLowerCase().replace(/_/g, '-');
  return `badge badge-${key}`;
};

export const STATUS_TONE = {
  NEW: '#38bdf8',
  ASSIGNED: '#f59e0b',
  IN_PROGRESS: '#f97316',
  RESOLVED: '#10b981',
  REJECTED: '#ef4444',
  REASSIGNED: '#8b5cf6',
  CLOSED: '#64748b',
};

// Complaint `category` values used by the complaint API (STREET_LIGHT etc.)
// Icons are react-icons, not emoji, so they render identically everywhere.
export const CATEGORY_META = {
  STREET_LIGHT: { icon: FiZap,          label: 'Street light', color: '#eab308' },
  ELECTRICITY:  { icon: FiZap,          label: 'Electricity',  color: '#f59e0b' },
  ROAD:         { icon: FiTruck,        label: 'Road',         color: '#475569' },
  GARBAGE:      { icon: FiTrash2,       label: 'Garbage',      color: '#16a34a' },
  WATER:        { icon: FiDroplet,      label: 'Water',        color: '#0284c7' },
  DRAINAGE:     { icon: FiDroplet,      label: 'Drainage',     color: '#7c3aed' },
  TOILET:       { icon: FiTool,         label: 'Toilet',       color: '#0d9488' },
  SIGNAGE:      { icon: FiFlag,         label: 'Signage',      color: '#db2777' },
  ENCROACHMENT: { icon: FiAlertTriangle,label: 'Encroachment', color: '#dc2626' },
  OTHER:        { icon: FiInfo,         label: 'Other',        color: '#64748b' },
};

export const complaintTypeMeta = (type) => {
  const key = String(type || 'OTHER').toUpperCase().replace(/[\s-]/g, '_');
  return TYPE_META[key] || { ...TYPE_META.OTHER, label: statusLabel(type) || 'Other' };
};

// "3 min ago" / "2 h ago" / "Dec 11" — good enough for an activity feed.
export const timeAgo = (value) => {
  if (!value) return '—';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '—';
  const mins = Math.floor((Date.now() - then) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(then).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

// Resolves either a complaint `category` (STREET_LIGHT) or an asset `type`.
export const categoryMeta = (value) => {
  const key = String(value || 'OTHER').toUpperCase().replace(/[\s-]/g, '_');
  return CATEGORY_META[key] || { ...CATEGORY_META.OTHER, label: statusLabel(value) || 'Other' };
};
