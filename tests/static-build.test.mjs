import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile,stat,readdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve(import.meta.dirname,'..');
const site=resolve(root,'_site');
// npm pretest builds once before any parallel HTTP tests read these files.
const html=await readFile(resolve(site,'index.html'),'utf8');

test('GitHub Pages build contains only public runtime files',async()=>{
  assert.match(html, /name="robots" content="index, follow, max-image-preview:large"/);
  assert.ok(!html.includes('__lunic_events'));
  await stat(resolve(site,'.nojekyll'));
  for(const name of ['server.mjs','package.json','.git','tests','assets/image-prompts.json','assets/gemstones/generation-prompts.json','_headers']) {
    await assert.rejects(stat(resolve(site,name)),{code:'ENOENT'});
  }
  assert.equal((await readdir(site)).filter(name=>name.endsWith('.js')).length,1);
});

test('page assets resolve inside both a GitHub project path and a domain root',async()=>{
  const refs=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match=>match[1]).filter(value=>!value.startsWith('#')&&!/^https?:/.test(value));
  assert.ok(refs.length>=5);
  for(const reference of refs){
    assert.ok(reference.startsWith('./'),reference);
    const project=new URL(reference,'https://anmoldotkapoor.github.io/Lunic/');
    assert.ok(project.pathname.startsWith('/Lunic/'),reference);
    assert.ok((await stat(resolve(site,decodeURIComponent(project.pathname.slice('/Lunic/'.length))))).isFile(),reference);
    const domain=new URL(reference,'https://example.com/');
    assert.ok((await stat(resolve(site,decodeURIComponent(domain.pathname.slice(1))))).isFile(),reference);
  }
});

test('runtime bundles preserve script order and have content-based cache keys',async()=>{
  for (const extension of ['css','js']) {
    const files=(await readdir(site)).filter(name=>name.endsWith('.'+extension));
    assert.equal(files.length,1);
    const content=await readFile(resolve(site,files[0]));
    assert.equal(files[0],`lunic.${createHash('sha256').update(content).digest('hex').slice(0,12)}.${extension}`);
    if(extension==='js') {
      const code=content.toString();
      assert.ok(code.indexOf('window.LUNIC_CONFIG')<code.indexOf('const consultations ='));
      assert.ok(code.indexOf('const consultations =')<code.indexOf('const order ='));
      execFileSync('node',['--check',resolve(site,files[0])]);
    }
  }
});

test('CSS textures resolve relative to their stylesheet at /Lunic/',async()=>{
  for(const name of (await readdir(site)).filter(name=>name.endsWith('.css'))){
    const css=await readFile(resolve(site,name),'utf8');
    for(const match of css.matchAll(/url\(\s*['"]?([^\s)'"]+)/g)){
      const reference=match[1];
      if(reference.startsWith('data:'))continue;
      const url=new URL(reference,'https://anmoldotkapoor.github.io/Lunic/'+name);
      assert.ok(url.pathname.startsWith('/Lunic/'),name+': '+reference);
      assert.ok((await stat(resolve(site,decodeURIComponent(url.pathname.slice('/Lunic/'.length))))).isFile(),reference);
    }
  }
});

const base = 'https://thelunic.com/';
const map = await readFile(resolve(site,'sitemap.xml'),'utf8');
const urls = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
const pages = new Map(await Promise.all(urls.map(async url => {
  const file = url.slice(base.length) || 'index.html';
  return [url, await readFile(resolve(site,file),'utf8')];
})));

test('robots permits search crawlers and the sitemap lists each public page exactly once',async()=>{
  const robots = await readFile(resolve(site,'robots.txt'),'utf8');
  assert.match(robots,/User-agent: \*\s+Allow: \/\s+Sitemap: https:\/\/thelunic\.com\/sitemap\.xml\s*$/);
  assert.doesNotMatch(robots,/Disallow:/i);
  assert.equal(pages.size,8);
  assert.equal(urls.length,pages.size);
  assert.ok(pages.has(base));
  const files = (await readdir(site)).filter(f=>f.endsWith('.html'));
  assert.deepEqual(urls.slice().sort(),files.map(f=>base+(f==='index.html'?'':f)).sort());
});

function graph(source) {
  return JSON.parse(source.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
}

test('each page has unique search metadata, visible identity, canonical and valid JSON-LD',async()=>{
  const titles = new Set(), descriptions = new Set();
  for(const [url,source] of pages) {
    assert.equal((source.match(/<h1\b/g)||[]).length,1);
    assert.equal((source.match(/<link rel="canonical"/g)||[]).length,1);
    assert.ok(source.includes('<link rel="canonical" href="'+url+'">'));
    assert.ok(source.includes('<meta property="og:url" content="'+url+'">'));
    const image=source.match(/<meta property="og:image" content="([^"]+)"/)[1];
    assert.ok(image.startsWith(base+'assets/'));
    assert.ok((await stat(resolve(site,image.slice(base.length)))).isFile());
    assert.match(source,/<meta name="robots" content="index, follow, max-image-preview:large">/);
    assert.doesNotMatch(source,/noindex|nofollow|nosnippet|noarchive|__lunic_events/i);
    const nodes=graph(source);
    assert.ok(nodes.some(n=>n['@type']==='Organization'&&n.name==='Lunic'&&n.founder.name==='Mukul Rajput'));
    assert.ok(nodes.some(n=>n.url===url&&n['@id']===url+'#webpage'));
    if(url!==base) assert.ok(nodes.some(n=>n['@type']==='BreadcrumbList'));
    titles.add(source.match(/<title>([^<]+)<\/title>/)[1]);
    descriptions.add(source.match(/<meta name="description" content="([^"]+)"/)[1]);
  }
  assert.equal(titles.size,pages.size);
  assert.equal(descriptions.size,pages.size);
  assert.match(html.split('<body>')[1],/Mukul Rajput/);
  assert.match(html.split('<body>')[1],/Anmol Kapoor/);
});

test('internal links, assets and fragment targets resolve and all guides are reachable from the homepage',async()=>{
  for(const [url,source] of pages) {
    if(url!==base) assert.ok(html.includes('href="./'+url.slice(base.length)+'"'));
    for(const [,link] of source.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const u=new URL(link,url);
      assert.equal(u.protocol,'https:');
      if(u.origin+'/'!==base)continue;
      if(u.pathname.startsWith('/assets/')||/\.(?:css|js)$/.test(u.pathname)) {
        assert.ok((await stat(resolve(site,u.pathname.slice(1)))).isFile());
        continue;
      }
      const dest=pages.get(u.pathname==='/index.html'?base:u.origin+u.pathname);
      assert.ok(dest,url+' => '+link);
      if(u.hash) assert.ok(dest.includes('id="'+u.hash.slice(1)+'"'),url+' => '+link);
    }
  }
});

test('all seven fees and 134 products are readable before JS with working WhatsApp links',()=>{
  const guide=pages.get(base+'consultations.html');
  const plans=graph(guide).filter(n=>n['@type']==='Service');
  assert.equal(plans.length,7);
  for(const p of plans){
    assert.equal(p.offers.priceCurrency,'INR');
    assert.ok(guide.split('<body>')[1].includes('₹'+p.offers.price.toLocaleString('en-IN')));
    assert.ok(guide.includes('<h2>'+p.name.replaceAll('&','&amp;')+'</h2>'));
  }
  const ids=new Set();
  for(const section of ['gemstones','yantras','rudraksha','vastu']){
    const source=pages.get(base+section+'.html');
    const list=graph(source).find(n=>n['@type']==='ItemList');
    const messages=[...source.matchAll(/href="(https:\/\/wa.me\/919990751200\?text=[^"]+)"/g)];
    assert.equal(messages.length,list.numberOfItems);
    list.itemListElement.forEach((item,i)=>{
      const id=new URL(item.url).hash.slice(1);
      assert.ok(source.includes('class="object" id="'+id+'"'));
      assert.ok(new URL(messages[i][1]).searchParams.get('text').includes(item.name));
      ids.add(id);
    });
  }
  assert.equal(ids.size,134);
});
