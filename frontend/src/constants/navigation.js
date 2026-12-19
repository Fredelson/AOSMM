/**
 * AOSMM Navigation Configuration
 *
 * Defines the eight official sidebar navigation items.
 * This configuration is shared by the sidebar and router.
 */

import {
    LayoutDashboard,
    SquarePlus,
    CalendarDays,
    Image,
    Layers,
    Settings,
    ClipboardCheck,
    ChartNoAxesCombined,
    FolderKanban,
    ListChecks,
    Users, ShieldCheck, KeyRound, Database, Workflow,
} from "lucide-react";

// Official application navigation
export const navigationItems = [
    {
        title: "Dashboard",
        path: "/dashboard",
        icon: LayoutDashboard,
    },
    {
        title: "Create Content",
        path: "/create-content",
        icon: SquarePlus,
    },
    {
        title: "Calendar",
        path: "/calendar",
        icon: CalendarDays,
    },
    {
        title: "Media Library",
        path: "/media-library",
        icon: Image,
    },
    {
        title: "Manage Posts",
        path: "/manage-posts",
        icon: Layers,
    },
    {title:"Campaigns",path:"/campaigns",icon:FolderKanban},
    {title:"Publishing Queue",path:"/publishing-queue",icon:ListChecks},
    { title: "Approval Center", path: "/approval-center", icon: ClipboardCheck },
    { title: "Analytics & Reporting", path: "/analytics", icon: ChartNoAxesCombined },
    {title:"Workflow Automation",path:"/automation",icon:Workflow},
    {title:"Import Browser Data",path:"/import-browser",icon:Database},
    {title:"User Management",path:"/users",icon:Users},
    {title:"Audit Activity",path:"/audit",icon:ShieldCheck},
    {title:"My Sessions",path:"/sessions",icon:KeyRound},
    {
        title: "Settings",
        path: "/settings",
        icon: Settings,
    },
];
