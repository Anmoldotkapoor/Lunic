// Pre-render the public guides from the same data as the interactive collection.
import { readFileSync, writeFileSync } from 'node:fs';
import { runInContext, createContext } from 'node:vm';
import assert from 'node:assert/strict';

const read = path => readFileSync(path, 'utf8');
const write = (path, text) => writeFileSync('_site/' + path, text);
const model = createContext({window:{}});
for (const source of ['config','gemstones','yantras','rudraksha','vastu','catalog']) {
  runInContext(read(source + '.js'), model, {filename:source + '.js'});
}
const { products, consultations, productInCollection, productEnquiryUrl } =
  runInContext('({products, consultations, productInCollection, productEnquiryUrl})', model);

const home = read('_site/index.html');
const origin = 'https://thelunic.com/';
const page = slug => slug ? slug + '.html' : '';
const href = slug => './' + (page(slug) || 'index.html');
const url = slug => origin + page(slug);
const esc = text => String(text).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const money = price => '₹' + price.toLocaleString('en-IN');
const timing = consultations.find(x => x.separate);
const phone = model.window.LUNIC_CONFIG.whatsappNumber;
const moon = 'lunar-hero.webp';
const logo = origin + 'assets/favicon.svg';
const brand = { '@type':'Organization', '@id':origin+'#organization', name:'Lunic', url:origin,
  description:'Lunic is a Moon-inspired platform for online Vedic astrology consultations, Tarot readings and traditional sacred objects.',
  founder:{'@type':'Person',name:'Mukul Rajput'}, logo, image:origin+'assets/'+moon, telephone:'+' + phone,
  contactPoint:{'@type':'ContactPoint',contactType:'Customer enquiries',telephone:'+' + phone,url:'https://wa.me/'+phone}
};
const website = { '@type':'WebSite', '@id':origin+'#website', name:'Lunic', url:origin,
  inLanguage:'en-IN', publisher:{'@id':brand['@id']} };
const service = plan => ({
  '@type':'Service', '@id':url('consultations')+'#'+plan.id,
  name:plan.name, description:plan.duration+'. '+plan.description, provider:{'@id':brand['@id']},
  url:plan.separate ? url('muhurta-panchanga') : url('consultations')+'#'+plan.id,
  offers:{'@type':'Offer',price:plan.price,priceCurrency:'INR',url:url('consultations')+'#'+plan.id}
});
const sections = {
  consultations:'Readings and fees', 'muhurta-panchanga':'Muhurta and Panchanga',
  'moon-sign':'Moon signs', gemstones:'Gemstones', yantras:'Yantras', rudraksha:'Rudraksha', vastu:'Vastu'
};

function metadata(slug, title, description, image, alt, type='WebPage', entities=[]) {
  const canonical = url(slug);
  const graph = [brand, website];
  const current = {'@type':type, '@id':canonical+'#webpage',url:canonical,name:title,
    description, inLanguage:'en-IN',isPartOf:{'@id':website['@id']},
    publisher:{'@id':brand['@id']},image:origin+'assets/'+image};
  if (slug) {
    current.breadcrumb={'@id':canonical+'#breadcrumb'};
    graph.push({'@type':'BreadcrumbList',...current.breadcrumb,itemListElement:[
      {'@type':'ListItem',position:1,name:'Home',item:origin},
      {'@type':'ListItem',position:2,name:sections[slug],item:canonical}
    ]});
  }
  if (entities.length) current.mainEntity=entities.map(e=>({'@id':e['@id']}));
  if (!slug) current.about={'@id':brand['@id']};
  graph.push(current,...entities);
  const tags = {
    'og:site_name':'Lunic','og:locale':'en_IN','og:type':'website','og:title':title,
    'og:description':description,'og:url':canonical,'og:image':origin+'assets/'+image,'og:image:alt':alt,
    'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,
    'twitter:image':origin+'assets/'+image,'twitter:image:alt':alt
  };
  return Object.entries(tags).map(([k,v])=>`<meta ${k.startsWith('og:')?'property':'name'}="${k}" content="${esc(v)}">`).join('\n  ') +
    `\n  <script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')}</script>`;
}
const moonAlt = 'Lunic’s moonlit landscape';
const homeTitle = home.match(/<title>(.*?)<\/title>/)[1].replaceAll('&amp;', '&');
const homeDescription = home.match(/<meta name="description" content="([^"]+)"/)[1];
write('index.html', home.replace('</head>', '  '+metadata('',homeTitle,homeDescription,moon,moonAlt)+'\n</head>'));

const css = read('scripts/guides.css') + '\n' + read('analytics.css');
const analytics = home.match(/<section class="analytics-choice"[\s\S]*?<\/section>/)[0]
  .replace(/<button [^>]*data-action="privacy".*?<\/button>/, '<details class="guide-privacy"><summary>Privacy details</summary><p>Analytics is optional. We store your preference on this device for up to 180 days. You can change it in the footer. Google Analytics receives the public page address and a count of WhatsApp clicks, never the prepared message.</p></details>');
const waIcon = home.match(/id="whatsapp-chat".*?(<svg.*?<\/svg>)/)[1];
const tags = read('config.js') + '\n' + read('analytics.js');
function publish(slug, {heading,title,description,intro,body,eyebrow,entities=[],type,image=moon,alt=moonAlt}) {
  const links = Object.entries(sections).filter(([id])=>id!==slug)
    .map(([id,label])=>`<a href="${href(id)}">${label}</a>`).join('\n');
  write(page(slug),`<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url(slug)}">
  <link rel="icon" type="image/svg+xml" href="./assets/favicon.svg">
  <meta name="theme-color" content="#21181f">
  ${metadata(slug,title,description,image,alt,type,entities)}
  <style>${css}</style>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="mast">
    <a class="brand" href="./" aria-label="Lunic home"><img width="32" height="32" src="./assets/favicon.svg" alt="">LUNIC</a>
    <nav aria-label="Main"><a href="./#consultations">Consultations</a><a href="./#collection">Sacred collection</a></nav>
  </header>
  <main id="main">
    <nav class="trail" aria-label="Breadcrumb"><a href="./">Home</a> / <span aria-current="page">${sections[slug]}</span></nav>
    <section class="lead"><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(heading)}</h1><p class="intro">${esc(intro)}</p></section>
    ${body}
    <nav class="directory" aria-label="More from Lunic">${links}</nav>
  </main>
  <footer class="end">
    <p>Lunic <a href="https://wa.me/${phone}" class="jump" rel="noopener noreferrer">${waIcon}Chat on WhatsApp</a></p>
    <a href="./#philosophy">About Lunic</a><button type="button" data-analytics-settings hidden>Analytics choices</button>
    <details id="privacy"><summary>Privacy and enquiries</summary>
    <p>With your permission, Google Analytics measures page visits and counts WhatsApp clicks. Your choice is stored in this browser for up to 180 days. You can change it at any time. We exclude message text and any personal details from analytics. Opening WhatsApp shares a prepared message with WhatsApp. You decide whether to send it to Lunic. Please confirm availability and the final price directly before making arrangements.</p></details>
  </footer>
  ${analytics}
  <script>${tags}</script>
</body>
</html>
`);
}

const prep = {
  prashna:'Bring one question and the decision behind it. For example, what would you like to understand about moving back to your home town?',
  crescent:'Choose one area, such as career or relationships. Bring your date, time and place of birth, and tell us which details are approximate.',
  moonrise:'Bring two or three related questions. A change of job and a move to a new city, for instance, can be explored together.',
  purnima:'Start with the decision that matters most. Bring your birth details and a short list of the other areas you would like the astrologer to consider.',
  tarot:'Bring a question you would like to explore through the cards. Birth details are optional for Tarot.',
  reserve:'Tell us which subjects deserve more time. Agree the scope, length and appointment with Lunic before confirming.',
  'chandra-kala':'Share the occasion, city and country, the dates you can consider and any fixed arrangements. The event date is separate from your appointment.'
};
const planCards = consultations.map(p => {
  const destination = p.separate ? './muhurta-panchanga.html' : './?reading='+p.id+'#consultations';
  return `<article class="plan" id="${p.id}">
    <p class="kicker">${money(p.price)} &nbsp; / &nbsp; ${esc(p.duration)}</p>
    <h2>${esc(p.name)}</h2><p>${esc(p.description)}</p><p>${esc(prep[p.id])}</p>
    <a class="jump" href="${destination}">${p.separate?'Plan an occasion':'Explore '+esc(p.name)}</a>
  </article>`;
}).join('\n');
publish('consultations',{
  title:'Vedic Astrology and Tarot Consultation Fees | Lunic',
  heading:'Which reading fits your question?',eyebrow:'Lunic consultations',
  description:'Compare all seven Lunic consultations, including Chandra Prashna, birth chart readings, Lunar Tarot and Muhurta. Check fees in rupees and what to bring.',
  intro:'A single decision, a birth chart and a date for a family ceremony each call for a different conversation. Compare Lunic’s seven online consultations and see what to prepare.',
  entities:consultations.map(service),type:'CollectionPage',
  body:`<p class="notice">Fees are in Indian rupees. Lunic confirms final fees, session lengths and availability personally. No product purchase is required.</p>
    <div class="plans">${planCards}</div>
    <section class="next"><h2>What happens after I choose a reading?</h2>
      <p>Choose a preferred time and review the enquiry before sending it on WhatsApp. For birth chart readings, mark your birth date, time and place separately as confirmed, estimated or unknown. The website takes no payment. Your appointment is confirmed personally.</p>
      <a class="cta" href="./#consultations">Find your reading</a></section>`
});

publish('muhurta-panchanga',{
  title:'Muhurta & Panchanga Consultation for Auspicious Dates | Lunic',
  heading:'Choosing a date with Chandra Kala',eyebrow:'Muhurta and Panchanga',
  description:'Plan Griha Pravesh, a business launch, travel or a purchase with Lunic’s Chandra Kala consultation. Learn which dates, locations and constraints to share.',
  intro:'Lunic’s Chandra Kala consultation helps you explore auspicious dates and time windows for a particular event. The listed fee is '+money(timing.price)+' per consultation.',
  entities:[service(timing)],
  body:`<div class="prose">
    <h2>What are Muhurta and Panchanga?</h2>
    <p>In Jyotish, a muhurta is a time chosen for an occasion. The Panchanga is a traditional calendar. Its five elements include the lunar day (tithi), weekday (vara), lunar mansion (nakshatra), the relationship between Sun and Moon (yoga) and half of a lunar day (karana).</p>
    <p>The event location and the dates you can manage give the practitioner a starting point. A family choosing a date for Griha Pravesh may need to consider when the keys arrive, how far relatives must travel and when the building permits a move.</p>
    <h2>What should I share?</h2>
    <ul><li>Identify the moment you want to plan, such as a first entry into a home, signing a sale agreement, buying a vehicle, opening a shop or leaving on a journey.</li>
    <li>Give the event city and country. For travel, include your starting city.</li>
    <li>List possible dates, any preferred hours and fixed commitments. The time you request for the consultation is separate from the event itself.</li></ul>
    <h2>An example enquiry</h2>
    <blockquote>We get the keys to our flat in Pune on 6 June. Our grandparents can travel on either of the next two weekends. Which morning could we consider for Griha Pravesh?</blockquote>
    <p>For a question about a decision itself, consider <a href="./consultations.html#prashna">Chandra Prashna</a>. Choose Chandra Kala when you already know the occasion and want to discuss timing.</p></div>
    <section class="next"><h2>Bring your dates to Lunic</h2><p>Choose an occasion and review your enquiry before opening WhatsApp. A practitioner discusses timing with you personally. Traditional timing guidance cannot guarantee an outcome.</p>
    <a class="cta" href="./#muhurta">Open the date planner</a></section>`
});

publish('moon-sign',{
  title:'What Is Your Moon Sign in Vedic Astrology? | Lunic',
  heading:'What does your Moon sign mean?',eyebrow:'Moon notes',
  description:'Learn how Chandra Rashi differs from a Moon phase, what a nakshatra means and why two people can share a Moon sign and have different birth charts.',
  intro:'In Vedic astrology, your Moon sign, or Chandra Rashi, is the zodiac sign the Moon occupied when you were born. Jyotish practitioners traditionally associate the Moon with the mind, emotions and what makes you feel at home.',
  body:`<div class="prose">
    <h2>Is a Moon sign the same as a Moon phase?</h2>
    <p>A phase describes how much of the Moon’s sunlit half we see from Earth. A sign describes the Moon’s position in the zodiac. Two people can share a Moon sign even if one was born under a crescent and the other under a full Moon.</p>
    <p>Try the <a href="./#moon-ritual">interactive lunar cycle</a> to see how the Moon changes from Amavasya, the new Moon, to Purnima, the full Moon.</p>
    <h2>Why do people with the same sign have different readings?</h2>
    <p>A Vedic birth chart also takes account of the ascendant, the sign rising on the eastern horizon at birth, and the positions of the planets. The Moon’s nakshatra, or lunar mansion, adds more detail. An astrologer may discuss dashas, the planetary periods used in Jyotish, alongside the questions you bring.</p>
    <p>Two people moving back to the same city might ask about different things. One wants a date for a housewarming. The other wants to talk about how living closer to family will change daily life. Even with the same Moon sign, those conversations begin in different places.</p>
    <h2>What if my birth time is approximate?</h2>
    <p>Tell the practitioner what you know. Lunic lets you mark your date, time and place of birth individually as estimated or unknown. The practitioner can explain how that uncertainty affects the reading.</p></div>
    <section class="next"><h2>Where to begin</h2><p>Try <a href="./consultations.html#crescent">Crescent</a> for a first birth chart reading, or <a href="./muhurta-panchanga.html">Chandra Kala</a> for timing a particular occasion. A reading offers a traditional perspective for personal reflection. Your choices remain yours.</p>
    <a class="cta" href="./consultations.html">Compare the readings</a></section>`
});

const collections = {
  gemstones:{
    title:'Navaratna and Vedic Gemstones | Lunic', heading:'Navaratna and other gemstones',
    intro:'The Navaratna are nine gemstones associated with the nine grahas in Jyotish. Explore the traditional names, colours and associations of Lunic’s stones, from ruby (Manik) to pearl (Moti).',
    description:'Browse the nine Navaratna and other gemstones at Lunic. Compare traditional names and planetary associations, then ask about a stone’s cut, size and availability.',
    advice:'If a stone interests you, ask for its weight, measurements, treatments and any available report for that specific piece. An illustration cannot establish the quality or identity of a gemstone.'
  },
  yantras:{
    title:'Sri Yantra, Navagraha and Devotional Yantras | Lunic', heading:'Yantras and their meanings',
    intro:'A yantra is a geometric form used in certain Indian traditions for contemplation or devotion. Explore the Sri Yantra, planetary yantras and other forms by their traditional names and symbolism.',
    description:'Explore Sri Yantra, the nine planetary yantras and devotional forms at Lunic. Learn what each design represents and enquire about material and dimensions.',
    advice:'Consider how you will use the yantra. If it is for a particular practice, ask about the design, material, dimensions and the tradition you follow before choosing.'
  },
  rudraksha:{
    title:'Nepali and Java Rudraksha, 1 to 21 Mukhi | Lunic', heading:'Nepali and Java Rudraksha',
    intro:'A mukhi is a natural face or division of a Rudraksha bead. Compare the 1 to 21 mukhi selections from Nepal and Java, alongside special forms such as Gauri Shankar and Ganesh Rudraksha.',
    description:'Explore 1 to 21 mukhi Rudraksha and special forms at Lunic. Compare Nepali and Java selections and ask about the actual bead, its origin and natural lines.',
    advice:'The names indicate the requested origin and form. Ask about the actual specimen, its size and natural lines, and any supporting identification. The illustrations cannot verify origin or mukhi count.'
  },
  vastu:{
    title:'Vastu Products for Homes and Workspaces | Lunic', heading:'Vastu products and ritual objects',
    intro:'From copper pyramids to lamps and symbolic forms, explore objects for homes, workplaces and spaces set aside for personal practice.',
    description:'Browse Lunic’s Vastu products, including pyramids, metal tools, crystals and ritual objects. Ask about placement, available sizes and materials on WhatsApp.',
    advice:'Start with the available space and how you use the room. For a placement enquiry, mention nearby entrances, the intended location and any limits on size or fittings.'
  }
};
for (const [slug, copy] of Object.entries(collections)) {
  const items = products.filter(p=>productInCollection(p,slug));
  const entries = items.map((p,i)=>({
    '@type':'ListItem',position:i+1,name:p.name,url:url(slug)+'#'+p.id,
    image:origin+'assets/'+p.image
  }));
  const cards = items.map((p,i)=>`<article class="object" id="${esc(p.id)}">
      <img src="./assets/${esc(p.image)}" alt="${esc(p.name)} illustration" loading="${i===0?'eager':'lazy'}" decoding="async" width="900" height="900">
      <div><p class="kicker">${esc(p.vernacular || p.categoryLabel)}</p>
      <h2>${esc(p.name)}</h2><p>${esc(p.description)}</p>
      <details><summary>Tradition and details</summary><p>${esc(p.tradition)}</p><p>${esc(p.details.join(' / '))}</p></details>
      <a class="jump" href="${esc(productEnquiryUrl(p))}" target="_blank" rel="noopener noreferrer" aria-label="Enquire about ${esc(p.name)} on WhatsApp in a new tab">${waIcon}Enquire on WhatsApp</a></div>
    </article>`).join('\n');
  publish(slug,{...copy,eyebrow:'Sacred collection',type:'CollectionPage',
    image:items[0].image,alt:items[0].name+' illustration',
    entities:[{'@type':'ItemList','@id':url(slug)+'#collection',name:copy.heading,numberOfItems:items.length,itemListElement:entries}],
    body:`<p class="notice">Images are AI-generated illustrations only. Actual products may vary. Confirm prices, specifications and availability with Lunic on WhatsApp.</p>
    <div class="catalog" id="collection">${cards}</div>
    <section class="next"><h2>Before you enquire</h2><p>${esc(copy.advice)}</p>
    <a class="cta" href="./#collection">Search the full collection</a></section>`
  });
}

const urls = [origin,...Object.keys(sections).map(url)];
for (const [i, canonical] of urls.entries()) {
  const path = i ? canonical.slice(origin.length) : 'index.html';
  const html = read('_site/'+path);
  assert(html.includes(`<link rel="canonical" href="${canonical}">`), path);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,path);
  assert(!/noindex|nofollow|nosnippet/i.test(html), path);
  if (i) assert(home.includes(`href="./${path}"`), 'Missing home link to '+path);
}
write('robots.txt',`User-agent: *
Allow: /

Sitemap: ${origin}sitemap.xml
`);
write('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(loc=>`  <url><loc>${esc(loc)}</loc></url>`).join('\n')}
</urlset>
`);
