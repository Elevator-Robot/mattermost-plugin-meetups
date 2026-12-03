import {writeHeaders} from './http';
const React = window.React;
const {useState, useEffect, useRef} = React;
const ID = 'com.elevatorrobot.meetups';
const defaults = {city:'Austin', state:'TX', zone:'America/Chicago'};
const zones = [['America/Chicago','Central'],['America/New_York','Eastern'],['America/Denver','Mountain'],['America/Phoenix','Arizona'],['America/Los_Angeles','Pacific'],['America/Anchorage','Alaska'],['Pacific/Honolulu','Hawaii']];
const css = `
.er-meetups{height:100%;overflow:auto;padding:20px;background:var(--center-channel-bg);color:var(--center-channel-color)}
.er-meetups *{box-sizing:border-box}.er-meetups h2{font-size:22px;font-weight:750;margin:0 0 8px;line-height:1.3}.er-meetups .intro,.er-meetups .small{font-size:12px;line-height:1.6;opacity:.75}
.er-meetups form,.er-meetups .filters{border:1px solid rgba(128,128,128,.25);border-radius:12px;padding:14px;margin:16px 0;background:rgba(128,128,128,.05);display:grid;grid-template-columns:1fr 1fr;gap:12px}
.er-meetups label{font-size:12px;font-weight:600;display:flex;flex-direction:column;gap:5px;min-width:0}.er-meetups input,.er-meetups select{height:36px;padding:6px 8px;width:100%;border:1px solid rgba(128,128,128,.4);border-radius:6px;background:var(--center-channel-bg);color:var(--center-channel-color);font-size:13px}
.er-meetups .wide{grid-column:1/-1}.er-meetups .check{display:flex;flex-direction:row;align-items:center;gap:8px}.er-meetups .check input{width:16px;height:16px;margin:0}
.er-meetups button{border:1px solid rgba(128,128,128,.35);border-radius:6px;padding:8px 12px;background:transparent;color:var(--center-channel-color);cursor:pointer;font-weight:600}.er-meetups button:disabled{opacity:.5;cursor:wait}.er-meetups .primary{background:var(--button-bg);color:var(--button-color);border:0}
.er-meetups .warning{border-left:3px solid #dfa354;padding:10px 12px;background:rgba(223,163,84,.08);font-size:12px;line-height:1.6;margin:12px 0}.er-meetups .error{padding:12px;border:1px solid var(--error-text-color);border-radius:8px}
.er-meetups article{border:1px solid rgba(128,128,128,.25);border-radius:12px;margin:14px 0;overflow:hidden}.er-meetups .when{background:rgba(211,148,81,.12);padding:10px 14px;font-size:13px;font-weight:700}.er-meetups .body{padding:14px}.er-meetups h3{font-size:17px;line-height:1.45;font-weight:700;margin:0 0 10px}.er-meetups .venue{font-size:13px;line-height:1.6;margin-bottom:8px}.er-meetups .tags{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.er-meetups .tag{font-size:11px;padding:3px 7px;border-radius:5px;background:rgba(128,128,128,.13)}
.er-meetups a{color:var(--link-color)}.er-meetups .actions{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0 0;font-weight:600}.er-meetups .sources{font-size:11px;line-height:1.7;margin:16px 0;opacity:.8}.er-meetups .status{font-size:12px;margin:12px 0}
`;
const dateKey = (date,zone) => {
    const parts = new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
};
const formatDate = (date,zone) => new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(date));
const labels = {mixers:'Mixer / networking', founders:'Founders / ideas', learning:'Business learning', business:'Business community'};

function Panel({store}) {
    const state = store.getState();
    const userID = state.entities.users?.currentUserId;
    const key = `elevatorrobot.meetups.location.${userID || 'session'}`;
    const [location,setLocation] = useState(() => {
        try {const value=JSON.parse(localStorage.getItem(key));if (value && typeof value.city==='string' && typeof value.state==='string' && zones.some(([z])=>z===value.zone))return value;} catch {}
        return defaults;
    });
    const [active,setActive] = useState(location);
    const [events,setEvents] = useState([]);
    const [sources,setSources] = useState([]);
    const [loading,setLoading] = useState(false);
    const [error,setError] = useState('');
    const [search,setSearch] = useState('');
    const [venue,setVenue] = useState('');
    const [category,setCategory] = useState('');
    const [price,setPrice] = useState('');
    const [tech,setTech] = useState(false);
    const [from,setFrom] = useState('');
    const [to,setTo] = useState('');
    const [notice,setNotice] = useState('');
    const [sharing,setSharing] = useState('');
    const controller = useRef(null);
    const base = state.entities.general.config.SiteURL ? new URL(state.entities.general.config.SiteURL).pathname.replace(/\/$/,'') : '';
    async function load(selected) {
        controller.current?.abort();const request=new AbortController();controller.current=request;
        setLoading(true);setError('');setEvents([]);setSources([]);
        try {
            const q=new URLSearchParams({city:selected.city.trim(),state:selected.state.toUpperCase()});
            const r=await fetch(`${base}/plugins/${ID}/events?${q}`,{credentials:'same-origin',signal:request.signal});
            const data=await r.json();if(!r.ok)throw new Error(data.error||'Unable to load events.');
            setEvents(data.events);setSources(data.sources);setActive(selected);
            if(userID){try{localStorage.setItem(key,JSON.stringify(selected));}catch{}}
        } catch(e){if(e.name!=='AbortError')setError(e.message);} finally{if(controller.current===request)setLoading(false);}
    }
    useEffect(()=>{load(location);return()=>controller.current?.abort();},[]);
    const change=(name,value)=>setLocation({...location,[name]:value});
    const filtered=events.filter((e)=>{
        const day=dateKey(new Date(e.start),active.zone);
        const haystack=`${e.title} ${e.organizer} ${e.venue} ${e.address}`.toLowerCase();
        return (tech||!e.tech)&&(!category||e.categories.includes(category))&&haystack.includes(search.toLowerCase())&&`${e.venue} ${e.address}`.toLowerCase().includes(venue.toLowerCase())&&(!from||day>=from)&&(!to||day<=to)&&(!price||(price==='free'&&e.price===0)||(price==='paid'&&e.price>0)||(price==='unknown'&&e.price==null));
    });
    async function share(event){
        const current=store.getState();const channel=current.entities.channels.currentChannelId;
        if(!channel){setNotice('Open a channel to share an event.');return;}
        setSharing(event.id);setNotice('');
        const plain=(s)=>s.replace(/([\\`*_{}\[\]()<>!|])/g,'\\$1').replace(/@/g,'@\u200b');
        try {
            const r=await fetch(`${base}/api/v4/posts`,{method:'POST',credentials:'same-origin',headers:writeHeaders(),body:JSON.stringify({channel_id:channel,message:`🤝 **${plain(event.title)}**\n${formatDate(event.start,active.zone)}\n${plain(event.venue)} · ${plain(event.address)}\n${event.url}\n_Source: ${plain(event.source)}. Check the organizer’s listing for tickets, eligibility, and schedule changes._`})});
            if(!r.ok)throw new Error('Could not share. Check your permission to post in this channel.');
            setNotice(`Shared to ${current.entities.channels.channels[channel]?.display_name||'the current channel'}.`);
        }catch(e){setNotice(e.message);}finally{setSharing('');}
    }
    return <div className="er-meetups"><style>{css}</style>
        <h2>Meet people. Build something.</h2>
        <div className="intro">Founders, business owners, and people with ideas.<br/>In-person connections, from coffee to happy hour.</div>
        <form onSubmit={(e)=>{e.preventDefault();load(location);}}>
            <label>City<input required maxLength={60} value={location.city} onChange={(e)=>change('city',e.target.value)}/></label>
            <label>State (US)<input required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" value={location.state} onChange={(e)=>change('state',e.target.value.toUpperCase())}/></label>
            <label>Display time zone<select value={location.zone} onChange={(e)=>change('zone',e.target.value)}>{zones.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
            <button className="primary" disabled={loading} type="submit">Find meetups</button>
            <div className="small wide">Defaults to Austin, TX. Location is remembered for your account in this browser. Choose the local time zone when changing cities.</div>
        </form>
        <div className="filters">
            <label className="wide">Search events or organizers<input placeholder="Founders, small business, coffee…" value={search} onChange={(e)=>setSearch(e.target.value)}/></label>
            <label>From<input type="date" value={from} onChange={(e)=>setFrom(e.target.value)}/></label>
            <label>Through<input type="date" min={from} value={to} onChange={(e)=>setTo(e.target.value)}/></label>
            <label>Event type<select value={category} onChange={(e)=>setCategory(e.target.value)}><option value="">All business events</option>{Object.entries(labels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
            <label>Published price<select value={price} onChange={(e)=>setPrice(e.target.value)}><option value="">Any / not listed</option><option value="free">Listed as free</option><option value="paid">Paid</option><option value="unknown">Not listed</option></select></label>
            <label className="wide">Venue or address<input placeholder="Bar name, street, suburb…" value={venue} onChange={(e)=>setVenue(e.target.value)}/></label>
            <label className="wide check"><input type="checkbox" checked={tech} onChange={(e)=>setTech(e.target.checked)}/>Include tech-focused events</label>
        </div>
        {error&&<div className="error" role="alert">{error} <button onClick={()=>load(location)}>Retry</button></div>}
        {sources.some((s)=>s.status!=='ok')&&<div className="warning" role="status">Some sources are unavailable or showing older cached listings. Coverage may be incomplete—check the source before making plans.</div>}
        {loading?<p role="status">Checking local calendars…</p>:<div className="small">{filtered.length} upcoming matches · {active.city}, {active.state}<br/>Selected public calendars, next 90 days. Categories are inferred from listing titles.</div>}
        {notice&&<div className="status" role="status">{notice}</div>}
        {!loading&&!error&&filtered.length===0&&<p>No matching upcoming listings. Try broader filters or check the source calendars below.</p>}
        {filtered.map((e)=><article key={e.id}>
            <div className="when">{formatDate(e.start,active.zone)}</div>
            <div className="body"><h3>{e.title}</h3><div className="venue"><strong>{e.venue||'See organizer for venue'}</strong><br/>{e.address}</div>
                <div className="small">{e.organizer||'Organizer not listed'}<br/>{e.price==null?'Price not listed — verify with organizer':e.price===0?'Listed as free — verify admission':`From ${new Intl.NumberFormat('en-US',{style:'currency',currency:e.currency}).format(e.price)} — verify tickets`}</div>
                <div className="tags">{e.categories.map((c)=><span className="tag" key={c}>{labels[c]}</span>)}{e.tech&&<span className="tag">Tech-focused</span>}</div>
                <div className="small">Source: <a href={e.sourceURL} target="_blank" rel="noopener noreferrer">{e.source}</a></div>
                <div className="actions"><a href={e.url} target="_blank" rel="noopener noreferrer">Details & RSVP ↗</a><button disabled={!!sharing} onClick={()=>share(e)} title="Post this event as yourself in the current channel">{sharing===e.id?'Sharing…':'Share'}</button></div>
            </div>
        </article>)}
        <div className="sources">{sources.map((s)=><div key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> · {s.status}{s.checked&&!s.checked.startsWith('0001')?` · checked ${formatDate(s.checked,active.zone)}`:''}</div>)}
            <p>Listings may change, sell out, require membership, or use a separate ticket link. Always verify with the organizer. Neighborhoods and missing prices aren’t guessed. Cached up to 30 minutes.</p>
        </div>
    </div>;
}
class Meetups{initialize(registry,store){const rhs=registry.registerRightHandSidebarComponent(()=> <Panel store={store}/>, 'Business Meetups');const open=()=>store.dispatch(rhs.toggleRHSPlugin);registry.registerChannelHeaderButtonAction(<span role="img" aria-label="Business Meetups">🤝</span>,open,'Business Meetups','Find local business meetups');registry.registerMainMenuAction('Business Meetups',open);}}
window.registerPlugin(ID,new Meetups());
