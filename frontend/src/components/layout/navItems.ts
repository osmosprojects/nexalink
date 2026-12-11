import { Compass, Users, Rss, Calendar, MessageSquareShare, Target, LayoutDashboard, KanbanSquare, FileText } from 'lucide-react';

// The menu for both the desktop sidebar and the mobile bottom bar. Change it here so they stay the same.
export const primaryNav = [
  { to: '/feed', label: 'Home', icon: Rss },
  { to: '/connections', label: 'My Network', icon: Users },
  { to: '/discover', label: 'Discover', icon: Compass },
];

export const networkingNav = [
  { to: '/calendar', label: 'My Networking Calendar', icon: Calendar },
  { to: '/interactions', label: 'Interactions', icon: MessageSquareShare },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
];

export const productivityNav = [
  { to: '/kanban', label: 'Kanban', icon: KanbanSquare },
  { to: '/notes', label: 'Notes', icon: FileText },
];
