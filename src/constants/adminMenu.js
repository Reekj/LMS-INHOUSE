import {
  LayoutDashboard,
  Users,
  BookOpen,
  Building2,
  UserMinus,
  BarChart3,
  Settings,
} from "lucide-vue-next";

export const adminMenu = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    path: "/admin/dashboard",
  },
  {
    label: "Users",
    icon: Users,
    path: "/admin/users",
  },
  {
    label: "Courses",
    icon: BookOpen,
    path: "/admin/courses",
  },
  {
    label: "Faculties & Departments",
    icon: Building2,
    path: "/admin/faculties",
  },
  {
    label: "Unenroll Requests",
    icon: UserMinus,
    path: "/admin/unenroll-requests",
  },
  {
    label: "Analytics",
    icon: BarChart3,
    path: "/admin/analytics",
  },
  {
    label: "Settings",
    icon: Settings,
    path: "/admin/settings",
  },
];