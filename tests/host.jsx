import React from 'react';
import {createRoot} from 'react-dom/client';
window.React=React;
window.registerPlugin=(_,plugin)=>plugin.initialize({
    registerRightHandSidebarComponent:(Component)=>{createRoot(document.getElementById('root')).render(<Component/>);return {toggleRHSPlugin:{}};},
    registerChannelHeaderButtonAction:()=>{},registerMainMenuAction:()=>{},
},{dispatch:()=>{},getState:()=>({entities:{general:{config:{SiteURL:'http://meetups.test'}},users:{currentUserId:'user1'},channels:{currentChannelId:'channel1',channels:{channel1:{display_name:'Business'}}}}})});
