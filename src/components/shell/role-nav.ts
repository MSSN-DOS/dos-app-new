import {
  BarChart3,
  BookOpen,
  ClipboardList,
  FolderOpen,
  History,
  LayoutDashboard,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface AppNavItemConfig {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const TEACHER_NAV_ITEMS: AppNavItemConfig[] = [
  { label: "Dashboard", href: "/teacher", icon: LayoutDashboard },
  { label: "Topics", href: "/teacher/topics", icon: BookOpen },
  { label: "Quizzes", href: "/teacher/quizzes", icon: ClipboardList },
  // Distinct icons: Results and Quizzes both used ClipboardList before.
  { label: "Results", href: "/teacher/results", icon: BarChart3 },
  { label: "Videos", href: "/teacher/resources", icon: Video },
];

// Student and Aspirant share the same URLs and nav (screens-aspirant.md).
export const STUDENT_NAV_ITEMS: AppNavItemConfig[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "History", href: "/history", icon: History },
  { label: "Resources", href: "/resources", icon: FolderOpen },
];

/** Review belongs to History; a live attempt must not select History. */
export function isStudentNavActive(pathname: string, href: string): boolean {
  return (
    pathname === href ||
    (href !== "/dashboard" && pathname.startsWith(`${href}/`)) ||
    (href === "/history" && /^\/quizzes\/[^/]+\/review\/[^/]+\/?$/.test(pathname))
  );
}
