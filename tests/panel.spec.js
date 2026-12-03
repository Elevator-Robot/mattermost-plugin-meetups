import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';

test('Austin default, non-tech filtering, per-user location persistence and event sharing',async({page})=>{
    const host=await build({entryPoints:['tests/host.jsx'],bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}});
    const bundle=await readFile('dist/webapp/main.js','utf8');const queries=[];const posts=[];
    const event={id:'1',title:'Founder Happy Hour',url:'https://example.com/event',start:'2026-11-04T00:00:00Z',venue:'Neighborhood Bar',address:'Austin TX',organizer:'Local Founders',source:'Test Calendar',sourceURL:'https://example.com/',categories:['mixers','founders'],tech:false,price:null,currency:''};
    await page.route('http://meetups.test/**',async(route)=>{
        const u=new URL(route.request().url());
        if(u.pathname.endsWith('/events')){queries.push(u.searchParams);await route.fulfill({json:{events:[event,{...event,id:'2',title:'Developer Meetup',tech:true}],sources:[],city:u.searchParams.get('city'),state:u.searchParams.get('state')}});}
        else if(u.pathname==='/api/v4/posts'){expect(route.request().headers()['x-csrf-token']).toBe('synthetic-csrf');posts.push(route.request().postDataJSON());await route.fulfill({json:{id:'post1'}});}
        else await route.fulfill({contentType:'text/html',body:'<html><body style="margin:0;font-family:Arial;background:#20232a;color:#ddd;--center-channel-bg:#20232a;--center-channel-color:#ddd;--button-bg:#467edb;--button-color:white;--link-color:#80b0ff"><div id="root" style="width:420px;height:100vh"></div></body></html>'});
    });
    async function mount(){await page.addScriptTag({content:host.outputFiles[0].text});await page.addScriptTag({content:bundle});}
    await page.goto('http://meetups.test/');await page.evaluate(()=>{document.cookie='MMCSRF=synthetic-csrf; Path=/; SameSite=Lax';});await mount();
    await expect(page.getByRole('heading',{name:'Founder Happy Hour'})).toBeVisible();
    expect(queries[0].get('city')).toBe('Austin');expect(queries[0].get('state')).toBe('TX');
    await expect(page.getByRole('heading',{name:'Developer Meetup'})).toHaveCount(0);
    await page.getByLabel('Include tech-focused events').check();
    await expect(page.getByRole('heading',{name:'Developer Meetup'})).toHaveCount(1);
    await page.getByLabel('Published price').selectOption('free');await expect(page.locator('article')).toHaveCount(0);
    await page.getByLabel('Published price').selectOption('unknown');await expect(page.locator('article')).toHaveCount(2);
    await page.getByLabel('City',{exact:true}).fill('Dallas');await page.getByRole('button',{name:'Find meetups'}).click();
    await expect.poll(()=>queries.at(-1).get('city')).toBe('Dallas');
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('elevatorrobot.meetups.location.user1'))?.city)).toBe('Dallas');
    await page.reload();await mount();await expect(page.getByLabel('City',{exact:true})).toHaveValue('Dallas');
    await page.getByRole('button',{name:'Share',exact:true}).first().click();
    await expect(page.getByRole('status')).toHaveText('Shared to Business.');expect(posts[0].channel_id).toBe('channel1');expect(posts[0].message).toContain('6:00 PM CST');
    await page.locator('.er-meetups').screenshot({path:'dist/meetups-preview.png'});
});
