import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const code = await readFile(new URL('../analytics.js',import.meta.url),'utf8');
const key = 'lunic-analytics-choice-v1';
const measurementId = 'G-ABC1234567';
function harness({choice,canonical,hostname='thelunic.com',protocol='https:',stored,storageBlocked=false}={}) {
  const data = new Map([['lunic-inquiry-bag','["ruby"]']]);
  if (choice) data.set(key,JSON.stringify({choice,savedAt:Date.now()}));
  if (stored !== undefined) data.set(key,stored);
  const scripts=[];const cookieWrites=[];const documentEvents={};const windowEvents={};
  const node=()=>({hidden:true,listeners:{},addEventListener(name,callback){this.listeners[name]=callback;},focus(){this.focused=true;}});
  const banner=node();const settings=node();const status=node();const title=node();
  const nodes={'#analytics-choice':banner,'[data-analytics-settings]':settings,'#analytics-choice-status':status,'#analytics-choice-title':title};
  if(canonical)nodes['link[rel="canonical"]']={href:canonical};
  const document={referrer:'https://example.test/private-person?email=private@example.test',querySelector:selector=>nodes[selector],createElement:()=>({}),head:{append:script=>scripts.push(script)},addEventListener:(name,callback)=>{documentEvents[name]=callback;}};
  Object.defineProperty(document,'cookie',{get:()=>'_ga=old; _ga_ABC1234567=old; unrelated=keep',set:value=>cookieWrites.push(value)});
  const window={LUNIC_CONFIG:{analyticsMeasurementId:measurementId},location:{protocol,hostname,href:protocol+'//'+hostname+'/?email=private@example.test#birth-date'},addEventListener:(name,callback)=>{windowEvents[name]=callback;}};
  const localStorage={getItem(name){if(storageBlocked)throw Error('Storage unavailable');return data.get(name)||null;},setItem(name,value){if(storageBlocked)throw Error('Storage unavailable');data.set(name,value);}};
  vm.runInNewContext(code,{window,document,localStorage,URL,Date});
  const choose=value=>banner.listeners.click({target:{closest:()=>({dataset:{analyticsChoice:value}})}});
  const click=href=>documentEvents.click({target:{closest:()=>({getAttribute:()=>href})}});
  const queue=()=>Array.from(window.dataLayer||[],args=>JSON.parse(JSON.stringify(Array.from(args))));
  return {window,banner,settings,status,title,data,scripts,cookieWrites,windowEvents,choose,click,queue};
}

test('analytics makes no tag request or event queue before consent or after refusal',()=>{
  const h=harness();
  assert.equal(h.banner.hidden,false);
  assert.equal(h.settings.hidden,false);
  h.click('https://wa.me/919990751200?text=Private%20question');
  assert.equal(h.scripts.length,0);
  assert.deepEqual(h.queue(),[]);
  h.choose('denied');
  assert.equal(h.banner.hidden,true);
  assert.equal(h.scripts.length,0);
  assert.equal(h.window['ga-disable-'+measurementId],true);
  assert.equal(JSON.parse(h.data.get(key)).choice,'denied');
});

test('consenting loads one tag and excludes personal URL and referrer content',()=>{
  const h=harness();h.choose('granted');h.choose('granted');
  assert.equal(h.scripts.length,1);
  assert.equal(h.scripts[0].src,'https://www.googletagmanager.com/gtag/js?id='+measurementId);
  const queue=h.queue();
  const config=queue.find(event=>event[0]==='config')[2];
  assert.equal(config.send_page_view,false);
  assert.equal(config.page_location,'https://thelunic.com/');
  assert.equal(config.page_referrer,'https://example.test/');
  assert.equal(config.allow_google_signals,false);
  assert.equal(config.allow_ad_personalization_signals,false);
  assert.equal(queue.filter(event=>event[1]==='page_view').length,1);
  assert.ok(!JSON.stringify(queue).includes('private@example.test'));
  assert.ok(!JSON.stringify(queue).includes('private-person'));
  assert.ok(!JSON.stringify(queue).includes('birth-date'));
  assert.ok(queue.filter(event=>event[0]==='consent').every(event=>event[2].ad_storage==='denied'&&event[2].ad_user_data==='denied'&&event[2].ad_personalization==='denied'));
});

test('WhatsApp tracking sends only a click count without the prepared message or link',()=>{
  const h=harness({choice:'granted'});
  h.click('https://wa.me/919990751200?text='+encodeURIComponent('Name: Example. Birth: 1995-05-20. Email: private@example.test. Personal question.'));
  h.click('https://www.google.com/maps/search/?query=Private%20place');
  const events=h.queue().filter(event=>event[0]==='event'&&event[1]==='whatsapp_click');
  assert.deepEqual(events,[['event','whatsapp_click',{transport_type:'beacon'}]]);
  const payload=JSON.stringify(h.queue());
  for(const privateText of ['1995','Example.','private@example','Personal question','919990751200','Private%20place'])assert.ok(!payload.includes(privateText),privateText);
});

test('revoking permission stops future events and clears only Google analytics cookies',()=>{
  const h=harness({choice:'granted'});h.choose('denied');
  const before=h.queue().length;h.click('https://wa.me/919990751200');
  assert.equal(h.queue().length,before);
  assert.equal(h.window['ga-disable-'+measurementId],true);
  assert.ok(h.cookieWrites.some(value=>value.startsWith('_ga=')));
  assert.ok(h.cookieWrites.some(value=>value.startsWith('_ga_ABC1234567=')));
  assert.ok(h.cookieWrites.every(value=>!value.startsWith('unrelated=')));
  assert.equal(h.data.get('lunic-inquiry-bag'),'["ruby"]');
});

test('only a recent saved choice permits automatic activation; blocked storage stays optional',()=>{
  assert.equal(harness({choice:'granted'}).scripts.length,1);
  assert.equal(harness({choice:'denied'}).scripts.length,0);
  for(const stored of ['invalid',JSON.stringify({choice:'granted',savedAt:Date.now()-181*86400000}),JSON.stringify({choice:'granted',savedAt:Date.now()+86400000})]) {
    const h=harness({stored});assert.equal(h.scripts.length,0);assert.equal(h.banner.hidden,false);
  }
  const h=harness({storageBlocked:true});h.choose('granted');h.settings.listeners.click();
  assert.equal(h.scripts.length,1);
  assert.ok(h.status.textContent.includes('currently on'));
  h.choose('denied');assert.equal(h.window['ga-disable-'+measurementId],true);
});

test('local previews and unrelated hostnames never send Google measurement events',()=>{
  for(const options of [{hostname:'localhost',protocol:'http:'},{hostname:'thelunic.com.example.test'},{hostname:'thelunic.com',protocol:'http:'}]) {
    const h=harness(options);h.choose('granted');h.click('https://wa.me/919990751200');
    assert.equal(h.scripts.length,0);assert.deepEqual(h.queue(),[]);
  }
});

test('revoking consent in another tab stops this tab without another page view',()=>{
  const h=harness({choice:'granted'});
  h.data.set(key,JSON.stringify({choice:'denied',savedAt:Date.now()}));
  h.windowEvents.storage({key});
  assert.equal(h.window['ga-disable-'+measurementId],true);
  const before=h.queue().length;h.click('https://wa.me/919990751200');assert.equal(h.queue().length,before);
  h.data.set(key,JSON.stringify({choice:'granted',savedAt:Date.now()}));h.windowEvents.storage({key});
  assert.equal(h.window['ga-disable-'+measurementId],false);
  assert.equal(h.scripts.length,1);
  assert.equal(h.queue().filter(event=>event[1]==='page_view').length,1);
});

test('the guide canonical excludes query parameters and fragments from analytics',()=>{
  const canonical='https://thelunic.com/consultations.html';
  const h=harness({choice:'granted',canonical});
  const events=h.queue();
  assert.equal(events.find(e=>e[0]==='config')[2].page_location,canonical);
  assert.equal(events.find(e=>e[1]==='page_view')[2].page_location,canonical);
  assert.doesNotMatch(JSON.stringify(events),/private@example|birth-date|private-person/);
});
