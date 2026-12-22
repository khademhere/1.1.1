import {
  Camera,
  Car,
  Coffee,
  Fuel,
  Gift,
  Heart,
  Home,
  Plane,
  ShoppingBag,
  Sparkles,
  Ticket,
  Utensils,
  Wifi,
  Wine,
} from 'lucide-react';
import type { CustomCategoryColor, CustomCategoryIcon as CustomCategoryIconKey } from '../types/trip';

const ICON_COMPONENTS: Record<CustomCategoryIconKey, typeof Sparkles> = {
  utensils: Utensils,
  coffee: Coffee,
  wine: Wine,
  plane: Plane,
  car: Car,
  fuel: Fuel,
  ticket: Ticket,
  camera: Camera,
  'shopping-bag': ShoppingBag,
  home: Home,
  heart: Heart,
  gift: Gift,
  wifi: Wifi,
  sparkles: Sparkles,
};

export const CUSTOM_CATEGORY_COLOR_CLASSES: Record<
  CustomCategoryColor,
  { badge: string; softBg: string; iconText: string; activeRing: string }
> = {
  indigo: {
    badge: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-300',
    softBg: 'border-indigo-200 bg-indigo-50 dark:border-indigo-500/35 dark:bg-indigo-500/15',
    iconText: 'text-indigo-700 dark:text-indigo-300',
    activeRing: 'ring-indigo-500',
  },
  rose: {
    badge: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300',
    softBg: 'border-rose-200 bg-rose-50 dark:border-rose-500/35 dark:bg-rose-500/15',
    iconText: 'text-rose-700 dark:text-rose-300',
    activeRing: 'ring-rose-500',
  },
  teal: {
    badge: 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300',
    softBg: 'border-teal-200 bg-teal-50 dark:border-teal-500/35 dark:bg-teal-500/15',
    iconText: 'text-teal-700 dark:text-teal-300',
    activeRing: 'ring-teal-500',
  },
  amber: {
    badge: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
    softBg: 'border-amber-200 bg-amber-50 dark:border-amber-500/35 dark:bg-amber-500/15',
    iconText: 'text-amber-700 dark:text-amber-300',
    activeRing: 'ring-amber-500',
  },
  violet: {
    badge: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-300',
    softBg: 'border-violet-200 bg-violet-50 dark:border-violet-500/35 dark:bg-violet-500/15',
    iconText: 'text-violet-700 dark:text-violet-300',
    activeRing: 'ring-violet-500',
  },
  cyan: {
    badge: 'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-300',
    softBg: 'border-cyan-200 bg-cyan-50 dark:border-cyan-500/35 dark:bg-cyan-500/15',
    iconText: 'text-cyan-700 dark:text-cyan-300',
    activeRing: 'ring-cyan-500',
  },
  emerald: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
    softBg: 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-500/15',
    iconText: 'text-emerald-700 dark:text-emerald-300',
    activeRing: 'ring-emerald-500',
  },
  slate: {
    badge: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
    softBg: 'border-slate-200 bg-slate-100 dark:border-slate-600 dark:bg-slate-800',
    iconText: 'text-slate-600 dark:text-slate-300',
    activeRing: 'ring-slate-500',
  },
};

export function CustomCategoryGlyph({
  icon,
  className = 'h-4 w-4',
}: {
  icon: CustomCategoryIconKey;
  className?: string;
}) {
  const Icon = ICON_COMPONENTS[icon] ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
