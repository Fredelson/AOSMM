/** All eight existing frontend routes; no standalone AI studio or placeholder routes. */
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import MainLayout from "../layouts/MainLayout";
import DashboardPage from "../pages/dashboard/DashboardPage";
import CreateContentPage from "../pages/create-content/CreateContentPage";
import CalendarPage from "../pages/calendar/CalendarPage";
import MediaLibraryPage from "../pages/media-library/MediaLibraryPage";
import ManagePostsPage from "../pages/manage-posts/ManagePostsPage";
import SettingsPage from "../pages/settings/SettingsPage";
import CampaignsPage from "../pages/planning/CampaignsPage";
import PublishingQueuePage from "../pages/planning/PublishingQueuePage";
import AnalyticsPage from "../pages/analytics/AnalyticsPage";

// A fresh navigation intent (including query-only changes) initializes the target page.
function RoutedPage({ Page, ...props }) {
    const location = useLocation();
    return <Page key={location.key} {...props}/>;
}
export default function AppRoutes() {
    return <Routes>
        <Route element={<MainLayout/>}>
            <Route index element={<Navigate to="/dashboard" replace/>}/>
            <Route path="/dashboard" element={<DashboardPage/>}/>
            <Route path="/create-content" element={<RoutedPage Page={CreateContentPage}/>}/>
            <Route path="/calendar" element={<RoutedPage Page={CalendarPage}/> }/>
            <Route path="/media-library" element={<RoutedPage Page={MediaLibraryPage}/>}/>
            <Route path="/manage-posts" element={<RoutedPage Page={ManagePostsPage}/>}/>
            <Route path="/approval-center" element={<RoutedPage Page={ManagePostsPage} approvalOnly/>}/>
            <Route path="/campaigns" element={<CampaignsPage/>}/>
            <Route path="/publishing-queue" element={<PublishingQueuePage/>}/>
            <Route path="/analytics" element={<AnalyticsPage/>}/>
            <Route path="/settings" element={<RoutedPage Page={SettingsPage}/>}/>
            <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
        </Route>
    </Routes>;
}
