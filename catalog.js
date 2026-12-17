'use strict';

// Shared by the interactive site and the static guide builder.
function productEnquiryUrl(product) {
  const phone = String(window.LUNIC_CONFIG?.whatsappNumber || '').replace(/\D/g,'');
  const message = `Hello Lunic,\n\nI’d like to enquire about ${product.name}.\nPlease share the price, availability and product details.\n\nThank you.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

const consultations = [
  {id:'prashna',name:'Chandra Prashna',subtitle:'One question. A clear intention.',price:1100,duration:'One focused query',moon:'crescent',description:'A specific question explored through the Prashna tradition, with your personal context in mind.',features:['Prashna guidance','One focused question'],intention:'question'},
  {id:'crescent',name:'Crescent',subtitle:'Your first light of clarity',price:2100,duration:'15 minutes',moon:'quarter',description:'An introduction to your birth chart, with a thoughtful look at one area of your life.',features:['15-minute personal reading','One life area, explored'],intention:'direction'},
  {id:'moonrise',name:'Moonrise',subtitle:'A deeper kind of perspective',price:5100,duration:'30 minutes',moon:'gibbous',description:'Connect the patterns in your chart, current dashas and the questions shaping your next chapter.',features:['30-minute in-depth reading','Connected themes & guidance'],intention:'deeper',featured:true},
  {id:'purnima',name:'Purnima',subtitle:'The fullness of your story',price:11000,duration:'45 minutes',moon:'full',description:'Space for the bigger picture. Explore your chart, planetary periods and personal priorities in depth.',features:['45-minute comprehensive reading','Your chart, timing & priorities'],intention:'deeper'},
  {id:'tarot',name:'Lunar Tarot',subtitle:'A little light from the cards',price:3100,duration:'30 minutes',moon:'tarot',description:'A moon-inspired space to explore your questions through Tarot. Reflect on the cards, your present circumstances and the possibilities you’d like to consider.',features:['30-minute personal Tarot reading','Your questions & card symbolism'],intention:'reflection'},
  {id:'reserve',name:'Soma Reserve',subtitle:'Your private lunar consultation',price:21000,duration:'Duration agreed personally',moon:'reserve',description:'Our private Jyotish consultation, shaped around the questions and life themes you want to explore in depth. Scope, duration and appointment are agreed personally before confirmation.',features:['A bespoke private consultation','Personal scope & appointment'],intention:'private',vip:true},
  {id:'chandra-kala',name:'Chandra Kala · Muhurta & Panchanga',subtitle:'The art of choosing when.',price:1100,duration:'Occasion-led consultation',moon:'crescent',description:'Personal Vedic timing guidance for beginnings, buying, selling, moving, travel and ceremonies. Explore dates and time windows in the context of your occasion, location and practical constraints.',features:['Muhurta & Panchanga','Dates, timings & planning'],intention:'timing',separate:true}
];

const originalProducts = [
  {id:'moonstone',name:'Moonstone Sphere',category:'gemstones',categoryLabel:'THE LUNAR COLLECTION',tag:'MOON-INSPIRED',image:'moonstone.webp',subtitle:'A soft reminder to return to yourself.',description:'A milky, luminous moonstone sphere for a reflective corner, a personal altar or a moment of quiet. Its gentle shimmer echoes the changing light of the moon.',details:['Moonstone','Decorative sphere','Personal ritual'],tradition:'Moonstone is often associated with lunar symbolism in contemporary spiritual practice. For chart-specific gemstone guidance, begin with a personal consultation.'},
  {id:'meru',name:'Sri Meru Yantra',category:'yantras',categoryLabel:'SACRED GEOMETRY',tag:'TIMELESS TRADITION',image:'yantra.webp',subtitle:'An invitation to centre your intention.',description:'A three-dimensional interpretation of the Sri Yantra, with ascending geometric tiers and a warm brass finish. A meaningful focal point for meditation and a thoughtfully arranged sacred space.',details:['Brass finish','Sacred geometry','Meditation space'],tradition:'The Sri Yantra is a revered form in the Shakta tradition. Placement and worship practices vary; personal guidance is available on inquiry.'},
  {id:'pearl',name:'Chandra Pearl',category:'gemstones',categoryLabel:'THE CHANDRA EDIT',tag:'LUNAR LUMINOSITY',image:'pearl.webp',subtitle:'Quiet beauty, in its most luminous form.',description:'A luminous pearl, traditionally associated with Chandra in Jyotish. Explore it as a meaningful keepsake or ask about a personal gemstone recommendation before choosing it as an astrological remedy.',details:['Pearl','Chandra symbolism','Personal selection'],tradition:'Pearls have a traditional association with the Moon in Jyotish. Suitability, quality, origin, size and any certification should be discussed and confirmed before purchase.'},
  {id:'pyramid',name:'Copper Vastu Pyramid',category:'vastu',categoryLabel:'SPACE & STILLNESS',tag:'INTENTIONAL SPACES',image:'vastu.webp',subtitle:'A small ritual for the spaces you call home.',description:'An architectural copper pyramid that brings a warm, sculptural accent to a desk, meditation corner or personal altar. Choose it as an intentional object for the space you inhabit.',details:['Copper finish','Vastu-inspired','Home & altar'],tradition:'For placement advice, ask about guidance tailored to your space, its layout and how you intend to use this object.'},
  {id:'amethyst',name:'Amethyst Cluster',category:'gemstones',categoryLabel:'EARTH & INTENTION',tag:'NATURALLY EXPRESSIVE',image:'amethyst.webp',subtitle:'A little stillness, beautifully grounded.',description:'A sculptural cluster of violet crystals for a contemplative corner. Every natural mineral formation is different; inquire to discuss the actual piece, dimensions and availability.',details:['Amethyst','Natural crystal cluster','Decorative object'],tradition:'Amethyst’s violet tones make it a distinctive addition to a reflective corner. Ask about the actual piece and its natural variations.'},
  {id:'chandra-yantra',name:'Chandra Yantra',category:'yantras',categoryLabel:'SACRED GEOMETRY',tag:'A MOMENT FOR CHANDRA',image:'chandra.webp',subtitle:'Make space for your inner moon.',description:'A copper-tone yantra inspired by the traditional symbolism of Chandra. A contemplative object for your sacred space, chosen with attention to its meaning and your own intention.',details:['Copper finish','Lunar symbolism','Personal altar'],tradition:'The preview artwork illustrates the design direction. The final yantra’s geometry, inscriptions, material and any ritual preparation will be confirmed personally before purchase.'}
];


const gemstoneCatalog = window.LUNIC_GEMSTONES || [];
const yantraCatalog = window.LUNIC_YANTRAS || [];
const rudrakshaCatalog = window.LUNIC_RUDRAKSHA || [];
const vastuCatalog = window.LUNIC_VASTU || [];
const catalogIds = new Set([...gemstoneCatalog, ...yantraCatalog, ...rudrakshaCatalog, ...vastuCatalog].map(product => product.id));
const products = [...gemstoneCatalog, ...yantraCatalog, ...rudrakshaCatalog, ...vastuCatalog, ...originalProducts.filter(product => !catalogIds.has(product.id))]
  .map(product => product.id === 'vastu-purusha-yantra' ? {...product, collections:['yantras','vastu'], vastuGroup:'geometry'} : product);

const normalizeSearch = value => String(value).toLocaleLowerCase().replace(/[’']/g, '').replace(/[-–—]/g, ' ').replace(/\s+/g, ' ').trim();
const productById = new Map(products.map(product => [product.id, product]));
const productSearchIndex = new Map(products.map(product => {
  const text = normalizeSearch([product.name, product.vernacular || '', product.planet || '', product.deity || '', product.family || '', product.origin || '', product.vastuGroup || '', product.category, product.series || '', product.subtitle, ...product.details, ...(product.aliases || [])].join(' '));
  return [product.id, {text, words:new Set(text.split(/[^\p{L}\p{N}]+/u))}];
}));
const collectionCounts = Object.fromEntries(['all','navaratna','gemstones','yantras','rudraksha','vastu'].map(category => [category, products.filter(product => productInCollection(product,category)).length]));

function productInCollection(product, category) {
  if (category === 'all') return true;
  if (category === 'navaratna') return product.series === 'navaratna';
  return product.category === category || (product.collections || []).includes(category);
}

