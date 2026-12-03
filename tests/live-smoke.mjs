// Accepts a temporary {url, token, userID} on stdin; never logs credentials.
import {chromium, expect} from '@playwright/test';
let input='';for await(const chunk of process.stdin)input+=chunk;
const {url,token,userID}=JSON.parse(input);
const browser=await chromium.launch();
try{
    const context=await browser.newContext({viewport:{width:1440,height:1200}});
    await context.route(`${url}/**`,(route)=>{
        const path=new URL(route.request().url()).pathname;
        return route.continue({headers:{...route.request().headers(),...((path.startsWith('/api/')||path.startsWith('/plugins/'))?{Authorization:`Bearer ${token}`}:{})}});
    });
    await context.addCookies([{name:'MMAUTHTOKEN',value:token,url,httpOnly:true,secure:true,sameSite:'Lax'},{name:'MMUSERID',value:userID,url,secure:true,sameSite:'Lax'}]);
    const page=await context.newPage();await page.goto(`${url}/elevator-robot/channels/town-square`);
    await page.getByText('View in Browser',{exact:true}).click({timeout:10000}).catch(()=>{});
    await page.getByRole('img',{name:'Business Meetups',exact:true}).click({timeout:30000});
    const panel=page.locator('.er-meetups');
    await panel.locator('article').first().waitFor({state:'visible',timeout:60000});
    await expect(panel.getByLabel('City',{exact:true})).toHaveValue('Austin');
    console.log('Live Austin panel rendered:',await panel.locator('article').count(),'non-tech events.');
    await panel.screenshot({path:'dist/live-austin-meetups.png'});
    await panel.getByLabel('City',{exact:true}).fill('Dallas');
    const response=page.waitForResponse((r)=>r.url().includes('/plugins/com.elevatorrobot.meetups/events?')&&r.url().includes('city=Dallas'),{timeout:60000});
    await panel.getByRole('button',{name:'Find meetups'}).click();
    if((await response).status()!==200)throw new Error('Location change failed at the API');
    await expect(panel.getByRole('button',{name:'Find meetups'})).toBeEnabled({timeout:60000});
    await expect.poll(()=>page.evaluate((key)=>JSON.parse(localStorage.getItem(key))?.city,`elevatorrobot.meetups.location.${userID}`)).toBe('Dallas');
    await expect(panel.getByText(/upcoming matches · Dallas, TX/)).toBeVisible();
    console.log('Live location change and user-scoped persistence verified.');
    await context.close();
}finally{await browser.close();}
