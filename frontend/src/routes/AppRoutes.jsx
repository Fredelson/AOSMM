/** All eight existing frontend routes; no standalone AI studio or placeholder routes. */
import { useEffect,lazy,Suspense } from "react";
import { Box,CircularProgress } from "@mui/material";
import { initializeSession,useSession,isAdmin,checkSession } from "../auth/session";
import ImportBrowserPage from "../pages/auth/ImportBrowserPage";
import LoginPage from "../pages/auth/LoginPage";
import { UsersPage,ActivityPage,SessionsPage,DatabaseReviewsPage } from "../pages/auth/AccountPages";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import MainLayout from "../layouts/MainLayout";
import DashboardPage from "../pages/dashboard/DashboardPage";
import CreateContentPage from "../pages/create-content/CreateContentPage";
const CalendarPage=lazy(()=>import("../pages/calendar/CalendarPage"));
import MediaLibraryPage from "../pages/media-library/MediaLibraryPage";
import ManagePostsPage from "../pages/manage-posts/ManagePostsPage";
import SettingsPage from "../pages/settings/SettingsPage";
import CampaignsPage from "../pages/planning/CampaignsPage";
import PublishingQueuePage from "../pages/planning/PublishingQueuePage";
const AutomationPage=lazy(()=>import("../pages/automation/AutomationPage"));
const AnalyticsPage=lazy(()=>import("../pages/analytics/AnalyticsPage"));

// A fresh navigation intent (including query-only changes) initializes the target page.
function RoutedPage({ Page, ...props }) {
    const location = useLocation();
    return <Page key={location.key} {...props}/>;
}
export default function AppRoutes() {
    const session=useSession(s=>s);
    useEffect(()=>{
        void initializeSession();
        const timer=setInterval(()=>void checkSession(),60_000);
        window.addEventListener("focus",checkSession);
        return ()=>{clearInterval(timer);window.removeEventListener("focus",checkSession);};
    },[]);
    if(session.status==="checking")return <Box sx={{minHeight:"100dvh",display:"grid",placeItems:"center"}}><CircularProgress/></Box>;
    if(session.status!=="signedIn")return <LoginPage/>;
    if(session.user.mustChangePassword)return <LoginPage changeRequired/>;
    const admin=isAdmin(session.user);
    const adminPage=page=>admin?page:<Navigate to="/dashboard" replace/>;
    return <Suspense fallback={<Box sx={{minHeight:"40vh",display:"grid",placeItems:"center"}}><CircularProgress aria-label="Loading page"/></Box>}><Routes>
        <Route element={<MainLayout/>}>
            <Route index element={<Navigate to="/dashboard" replace/>}/>
            <Route path="/dashboard" element={<DashboardPage/>}/>
            <Route path="/create-content" element={<RoutedPage Page={CreateContentPage}/>}/>
            <Route path="/calendar" element={<RoutedPage Page={CalendarPage}/> }/>
            <Route path="/media-library" element={<RoutedPage Page={MediaLibraryPage}/>}/>
            <Route path="/manage-posts" element={<RoutedPage Page={ManagePostsPage}/>}/>
            <Route path="/approval-center" element={adminPage(<RoutedPage Page={ManagePostsPage} approvalOnly/>)}/>
            <Route path="/campaigns" element={<CampaignsPage/>}/>
            <Route path="/publishing-queue" element={adminPage(<PublishingQueuePage/>)}/>
            <Route path="/analytics" element={<AnalyticsPage/>}/>
            <Route path="/automation" element={adminPage(<AutomationPage/>)}/>
            <Route path="/settings" element={adminPage(<RoutedPage Page={SettingsPage}/>)}/>
            <Route path="/import-browser" element={adminPage(<ImportBrowserPage/>)}/>
            <Route path="/database-reviews" element={adminPage(<DatabaseReviewsPage/>)}/>
            <Route path="/users" element={adminPage(<UsersPage/>)}/>
            <Route path="/audit" element={adminPage(<ActivityPage/>)}/>
            <Route path="/sessions" element={<SessionsPage/>}/>
            <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
        </Route>
    </Routes></Suspense>;
}
