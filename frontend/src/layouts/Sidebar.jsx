/** AOSMM navigation: a fixed brand header, an independently scrollable menu,
 * and separate artwork that never overlaps interactive links. */
import {useSession,isAdmin,adminPaths} from "../auth/session";
import {Box,Drawer,List} from "@mui/material";
import BrandLogo from "../components/common/BrandLogo";
import SidebarItem from "../components/common/SidebarItem";
import SidebarArtwork from "./SidebarArtwork";
import {navigationItems} from "../constants/navigation";
import {colors} from "../theme/colors";

const SIDEBAR_WIDTH=252;
const COLLAPSED_WIDTH=80;

export default function Sidebar({collapsed=false,isMobile=false,mobileOpen=false,onMobileClose}){
    const isCollapsed=!isMobile&&collapsed;
    const sidebarWidth=isCollapsed?COLLAPSED_WIDTH:SIDEBAR_WIDTH;
    const user=useSession(s=>s.user);
    // Placement is not authorization: existing page and API guards remain unchanged.
    const items=navigationItems.filter(item=>item.sidebar!==false&&(!adminPaths.has(item.path)||isAdmin(user)));
    return <Drawer variant={isMobile?"temporary":"permanent"} open={isMobile?mobileOpen:true} onClose={onMobileClose}
        sx={{width:isMobile?0:sidebarWidth,flexShrink:0,transition:"width 0.25s ease",
            "& .MuiDrawer-paper":{width:sidebarWidth,boxSizing:"border-box",background:`linear-gradient(180deg,#102438 0%,${colors.brand.navy} 100%)`,
                color:"#FFFFFF",borderRight:"none",overflow:"hidden",display:"flex",flexDirection:"column",transition:"width 0.25s ease"}}}>
        <Box sx={{flexShrink:0}}><BrandLogo collapsed={isCollapsed}/></Box>
        <List component="nav" aria-label="Main navigation" disablePadding
            sx={{flex:"1 1 auto",minHeight:0,overflowY:"auto",overflowX:"hidden",px:1.25,py:0.5,
                scrollbarWidth:"thin",scrollbarColor:"rgba(232,204,117,0.45) transparent"}}>
            {items.map(item=><SidebarItem key={item.path} item={item} collapsed={isCollapsed} onNavigate={isMobile?onMobileClose:undefined}/>)}
        </List>
        {/* Hide decorative artwork on short displays; the menu always takes priority. */}
        {!isCollapsed&&<Box aria-hidden="true" data-sidebar-artwork sx={{position:"relative",flexShrink:0,height:110,overflow:"hidden",
            "@media (max-height: 760px)":{display:"none"}}}><SidebarArtwork/></Box>}
    </Drawer>;
}
