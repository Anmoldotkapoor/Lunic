import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import { gunzipSync } from 'node:zlib';
import { createLunicServer } from '../server.mjs';

const root = resolve(import.meta.dirname, '..');
const catalog = await readFile(resolve(root, 'catalog.js'), 'utf8');
const sandbox = vm.createContext({window:{}, icon:()=>'', dialog:{addEventListener() {}}});
for (const file of ['config.js','gemstones.js','yantras.js','rudraksha.js','vastu.js']) {
  vm.runInContext(await readFile(resolve(root,file),'utf8'),sandbox);
}
vm.runInContext(catalog + '\nglobalThis.qa = {products,consultations,collectionCounts,productSearchIndex,normalizeSearch,productEnquiryUrl};',sandbox);
vm.runInContext(await readFile(resolve(root,'birth-details.js'),'utf8'),sandbox);
const qa = sandbox.qa;

test('all 134 products have unique IDs, complete copy and existing WebP illustrations', async () => {
  assert.equal(qa.products.length,134);
  assert.equal(new Set(qa.products.map(p=>p.id)).size,134);
  for (const product of qa.products) {
    for (const key of ['name','category','categoryLabel','subtitle','description','tradition','image']) assert.ok(product[key],product.id+': '+key);
    assert.ok(product.details.length,product.id);
    const asset = await stat(resolve(root,'assets',product.image));
    assert.ok(asset.size>1000 && asset.size<250000,product.image);
    assert.ok(product.image.endsWith('.webp'),product.image);
    const counterpart = product.counterpartId && qa.products.find(p=>p.id===product.counterpartId);
    if (product.category==='rudraksha') {
      assert.ok(counterpart,product.id);
      assert.equal(counterpart.counterpartId,product.id);
      assert.notEqual(counterpart.origin,product.origin);
    }
  }
});

test('collection counts and Nepali/Java 1–21 mukhi coverage stay consistent', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(qa.collectionCounts)),{all:134,navaratna:9,gemstones:18,yantras:21,rudraksha:50,vastu:46});
  for (const origin of ['nepali','java']) {
    for (let n=1;n<=21;n++) assert.ok(qa.products.some(p=>p.origin===origin&&p.mukhi===n),origin+' '+n);
  }
});

test('all 134 direct WhatsApp enquiries target Lunic and contain the right product', () => {
  for (const product of qa.products) {
    const url = new URL(qa.productEnquiryUrl(product));
    assert.equal(url.origin,'https://wa.me');
    assert.equal(url.pathname,'/919990751200');
    assert.ok(url.searchParams.get('text').includes(product.name),product.id);
    assert.ok(url.searchParams.get('text').includes('price, availability'));
  }
});

test('search preserves aliases, Hindi and exact numeric mukhi matching', () => {
  function search(query) {
    const terms=qa.normalizeSearch(query).split(' ').filter(Boolean);
    return qa.products.filter(p=>{
      const entry=qa.productSearchIndex.get(p.id);
      return terms.every(term=>/^\d+$/.test(term)?entry.words.has(term):entry.text.includes(term));
    });
  }
  assert.ok(search('  PANNA  ').some(p=>p.id==='emerald'));
  assert.ok(search('मोती').some(p=>p.id==='pearl'));
  assert.equal(search('1 mukhi').filter(p=>p.category==='rudraksha').length,2);
  assert.equal(search('21 mukhi').filter(p=>p.category==='rudraksha').length,2);
  assert.equal(search('java 5 mukhi').length,1);
  assert.equal(search('zzzz-no-such-product').length,0);
});

test('all seven consultation fees and confirmed durations are correct', () => {
  assert.deepEqual(Array.from(qa.consultations,p=>[p.id,p.price]),[['prashna',1100],['crescent',2100],['moonrise',5100],['purnima',11000],['tarot',3100],['reserve',21000],['chandra-kala',1100]]);
  assert.equal(qa.consultations.find(p=>p.id==='tarot').duration,'30 minutes');
  assert.equal(qa.consultations.find(p=>p.id==='crescent').duration,'15 minutes');
  assert.equal(qa.consultations.find(p=>p.id==='purnima').duration,'45 minutes');
  assert.equal(qa.consultations.find(p=>p.id==='reserve').duration,'Duration agreed personally');
  assert.equal(qa.consultations.find(p=>p.id==='chandra-kala').separate,true);
  assert.equal(qa.consultations.find(p=>p.id==='chandra-kala').duration,'Occasion-led consultation');
});

test('birth enquiry formatting distinguishes confirmed, estimated and unknown details', () => {
  const fields = new FormData();
  for (const [key,value] of Object.entries({birthDate:'1995-05-20',birthDateAccuracy:'confirmed',birthTime:'08:30',birthTimeAccuracy:'confirmed',birthPlace:'New Delhi, India',birthPlaceAccuracy:'confirmed',birthLatitude:'28.6',birthLongitude:'77.2'})) fields.set(key,value);
  const lines=[];
  sandbox.window.LunicBirth.appendToMessage(fields,lines);
  const message=lines.join('\n');
  assert.ok(message.includes('20/05/1995 (Confirmed)'));
  assert.ok(message.includes('8:30 AM (local birth time) (Confirmed)'));
  assert.ok(message.includes('28.6%2C77.2'));
  fields.set('birthDateAccuracy','estimated');fields.set('birthDateEstimate','May 1995');
  fields.set('birthTimeAccuracy','estimated');fields.set('birthTimeEstimate','around 8 am');
  const estimated=[];sandbox.window.LunicBirth.appendToMessage(fields,estimated);
  assert.ok(estimated.join('\n').includes('May 1995 (Estimated)'));
  assert.ok(estimated.join('\n').includes('around 8 am (Estimated)'));
  for (const kind of ['Date','Time','Place']) fields.set('birth'+kind+'Accuracy','unknown');
  const unknown=[];sandbox.window.LunicBirth.appendToMessage(fields,unknown);
  assert.equal(unknown.filter(line=>line.endsWith(': Unknown')).length,3);
  assert.ok(!unknown.join('\n').includes('1995'));
  assert.ok(!unknown.join('\n').includes('maps'));
});

const server=createLunicServer({liveReload:false});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
function request(path,headers={},method='GET',requestPort=port) {
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port:requestPort,path,headers,method},res=>{
      const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
    });req.on('error',reject);req.end();
  });
}
test.after(()=>new Promise(resolve=>server.close(resolve)));

test('all page styles, scripts and 134 product image URLs return successful responses', async () => {
  const html=await readFile(resolve(root,'index.html'),'utf8');
  const urls=new Set([...html.matchAll(/(?:src|href)="((?:\.\/|\/)[^"#?]+)"/g)].map(m=>m[1].replace(/^\.\//,'/')));
  for (const product of qa.products) urls.add('/assets/'+product.image);
  for (const url of urls) {
    const result=await request(url,{},'HEAD');
    assert.equal(result.status,200,url);
    assert.ok(Number(result.headers['content-length'])>0,url);
    assert.equal(result.headers['x-content-type-options'],'nosniff');
  }
});

test('gzip reduces text transfer and returns equivalent contents', async () => {
  const raw=await request('/app.js');
  const compressed=await request('/app.js',{'accept-encoding':'gzip'});
  assert.equal(compressed.headers['content-encoding'],'gzip');
  assert.deepEqual(gunzipSync(compressed.body),raw.body);
  assert.ok(compressed.body.length<raw.body.length*.35);
  assert.equal(compressed.headers.vary,'Accept-Encoding');
  const disabled=await request('/app.js',{'accept-encoding':'gzip;q=0'});
  assert.equal(disabled.headers['content-encoding'],undefined);
});

test('conditional requests return 304 and HEAD has no body', async () => {
  for (const path of ['/','/styles.css','/assets/lunar-hero.webp']) {
    const first=await request(path);
    const cached=await request(path,{'if-none-match':first.headers.etag});
    assert.equal(cached.status,304,path);assert.equal(cached.body.length,0);
    const head=await request(path,{},'HEAD');
    assert.equal(head.status,200);assert.equal(head.body.length,0);
  }
});

test('missing, hidden, private output and invalid requests fail cleanly', async () => {
  for (const path of ['/missing.webp','/.git/config','/output/report.json','/tests/quality.test.mjs','/assets/../../.git/config','/server.mjs']) assert.equal((await request(path)).status,404,path);
  assert.equal((await request('/%ZZ')).status,400);
  assert.equal((await request('/',{},'POST')).status,405);
  assert.equal((await request('/__lunic_events',{},'HEAD')).status,404);
});

test('live preview revalidates images and injects working live reload without caching stale HTML', async () => {
  const preview=createLunicServer();
  await new Promise(resolve=>preview.listen(0,'127.0.0.1',resolve));
  const previewPort=preview.address().port;
  try {
    const html=await request('/',{},'GET',previewPort);
    assert.ok(html.body.toString().includes("new EventSource('/__lunic_events')"));
    assert.equal(html.headers['cache-control'],'no-cache');
    const image=await request('/assets/lunar-hero.webp',{},'HEAD',previewPort);
    assert.equal(image.headers['cache-control'],'no-cache');
    assert.ok(image.headers.etag);
    assert.equal((await request('/__lunic_events',{},'HEAD',previewPort)).status,404);
  } finally { preview.closePreview();await new Promise(resolve=>preview.close(resolve)); }
});

test('search discovery files are served with their own MIME types',async()=>{
  for(const [path,type] of [['/robots.txt','text/plain'],['/sitemap.xml','application/xml']]) {
    const response=await request(path);
    assert.equal(response.status,200);
    assert.ok(response.headers['content-type'].startsWith(type));
  }
});
