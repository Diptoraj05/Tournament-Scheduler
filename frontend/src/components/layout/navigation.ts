import type { LucideIcon } from 'lucide-react';
import {
  Award,
  CalendarClock,
  ClipboardEdit,
  GitFork,
  Layers,
  LayoutDashboard,
  ListOrdered,
  PlusCircle,
  Settings,
  Shuffle,
  Trophy,
  Users,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  section: 'overview' | 'setup' | 'competition' | 'operations';
  status: 'implemented' | 'placeholder';
  targetPhase: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    section: 'overview',
    status: 'implemented',
    targetPhase: 'Phase 2',
  },
  {
    id: 'create-tournament',
    label: 'Create Tournament',
    path: '/tournaments/new',
    icon: PlusCircle,
    section: 'setup',
    status: 'implemented',
    targetPhase: 'Phase 3',
  },
  {
    id: 'sport-selection',
    label: 'Sport Selection',
    path: '/sports',
    icon: Trophy,
    section: 'setup',
    status: 'implemented',
    targetPhase: 'Phase 3',
  },
  {
    id: 'format-selection',
    label: 'Format Selection',
    path: '/formats',
    icon: Layers,
    section: 'setup',
    status: 'implemented',
    targetPhase: 'Phase 3',
  },
  {
    id: 'participants',
    label: 'Participants & Teams',
    path: '/participants',
    icon: Users,
    section: 'setup',
    status: 'implemented',
    targetPhase: 'Phase 4',
  },
  {
    id: 'seeding',
    label: 'Seeding Config',
    path: '/seeding',
    icon: Shuffle,
    section: 'setup',
    status: 'implemented',
    targetPhase: 'Phase 4',
  },
  {
    id: 'brackets',
    label: 'Fixtures & Brackets',
    path: '/brackets',
    icon: GitFork,
    section: 'competition',
    status: 'implemented',
    targetPhase: 'Phase 5',
  },
  {
    id: 'groups',
    label: 'Group Management',
    path: '/groups',
    icon: ListOrdered,
    section: 'competition',
    status: 'implemented',
    targetPhase: 'Phase 5',
  },
  {
    id: 'schedule',
    label: 'Match Schedule',
    path: '/schedule',
    icon: CalendarClock,
    section: 'operations',
    status: 'implemented',
    targetPhase: 'Phase 8',
  },
  {
    id: 'result-entry',
    label: 'Match Result Entry',
    path: '/results',
    icon: ClipboardEdit,
    section: 'competition',
    status: 'implemented',
    targetPhase: 'Phase 6',
  },
  {
    id: 'standings',
    label: 'Standings & Rankings',
    path: '/standings',
    icon: Award,
    section: 'competition',
    status: 'implemented',
    targetPhase: 'Phase 7',
  },
  {
    id: 'settings',
    label: 'Tournament Settings',
    path: '/settings',
    icon: Settings,
    section: 'operations',
    status: 'implemented',
    targetPhase: 'Phase 7',
  },
];

export const NAV_SECTIONS: Array<{ key: NavItem['section']; title: string }> = [
  { key: 'overview', title: 'Command Center' },
  { key: 'setup', title: 'Setup & Entries' },
  { key: 'competition', title: 'Competition' },
  { key: 'operations', title: 'Schedule & Admin' },
];
