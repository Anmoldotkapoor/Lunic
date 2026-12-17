'use strict';

(() => {
  const occasions = [
    {id:'begin',label:'Begin something',short:'A new beginning',title:'Give your beginning a moment of its own.',copy:'A business launch, a new venture, an important first step. Bring your plans and the dates you can realistically consider.',prompt:'Business launch, new venture or a personal beginning'},
    {id:'buy',label:'Buy something',short:'A considered purchase',title:'A considered purchase. A considered moment.',copy:'Planning a vehicle purchase, property registration or another significant purchase? Discuss a time window around the arrangements you already have.',prompt:'Vehicle purchase, property registration or another purchase'},
    {id:'sell',label:'Sell something',short:'The next chapter',title:'Close one chapter with intention.',copy:'From a property sale to an important handover, explore timing in the context of your location, available dates and agreed deadlines.',prompt:'Sale, signing, registration or handover'},
    {id:'home',label:'Move into a home',short:'A place to begin',title:'A new home. A meaningful first step.',copy:'Explore timing for Griha Pravesh or moving into your space, with room for family arrangements and practical availability.',prompt:'Griha Pravesh, moving in or beginning in a new space'},
    {id:'travel',label:'Plan a journey',short:'A departure with intention',title:'Every journey has a first moment.',copy:'Discuss a departure or an important journey alongside your route, starting city and flexible dates. Share any fixed travel arrangements.',prompt:'Departure, travel or an important journey'},
    {id:'celebrate',label:'Mark an occasion',short:'A day to remember',title:'Make space for a meaningful occasion.',copy:'Planning a ceremony, family milestone or personal ritual? Share the occasion, the people involved and the dates that work for you.',prompt:'Ceremony, family milestone or personal ritual'}
  ];
  let selectedOccasion = occasions[0].id;
  const find = id => occasions.find(item => item.id === id) || occasions[0];

  function fields(id) {
    const occasion = find(id);
    return `<fieldset class="timing-form-fields full-width"><legend>Your plans <span>For Muhurta &amp; Panchanga</span></legend><div class="field"><label for="timing-occasion">What are you planning? *</label><select id="timing-occasion" name="timingOccasion" required>${occasions.map(item => `<option value="${item.id}"${item.id === occasion.id ? ' selected' : ''}>${item.label}</option>`).join('')}</select></div><div class="field"><label for="timing-location">Event city &amp; country *</label><input id="timing-location" name="timingLocation" maxlength="200" minlength="2" placeholder="e.g. Jaipur, India" required><small>Where the occasion will take place, or the starting city for travel.</small></div><div class="field"><label for="timing-dates">Date range &amp; flexibility *</label><input id="timing-dates" name="timingDates" maxlength="250" minlength="3" placeholder="e.g. 5–20 December; weekends preferred" required></div><div class="field"><label for="timing-constraints">Fixed arrangements <span>(optional)</span></label><textarea id="timing-constraints" name="timingConstraints" rows="2" maxlength="600" placeholder="Any deadlines, booked dates, preferred hours or other constraints?"></textarea></div><p>These are dates for your occasion. The preferred consultation date below is a separate request.</p></fieldset>`;
  }

  function appendToMessage(data, lines) {
    const rawId = String(data.get('timingOccasion') || '');
    const occasion = occasions.find(item => item.id === rawId);
    if (occasion) lines.push(`Occasion: ${occasion.label}`);
    for (const [key,label] of [['timingLocation','Event location'],['timingDates','Event date range / flexibility'],['timingConstraints','Fixed arrangements']]) {
      const value = String(data.get(key) || '').trim();
      if (value) lines.push(`${label}: ${value}`);
    }
  }

  function select(id) {
    const occasion = find(id);
    selectedOccasion = occasion.id;
    document.querySelectorAll('[data-timing-select]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.timingSelect === occasion.id)));
    document.querySelector('#timing-title').textContent = occasion.title;
    document.querySelector('#timing-copy').textContent = occasion.copy;
    document.querySelector('#timing-orbit-label').textContent = occasion.short;
    document.querySelector('#timing-enquire').dataset.timingOccasion = occasion.id;
    document.querySelector('#timing-status').textContent = `${occasion.label} selected. Chandra Kala · Muhurta & Panchanga, ₹1,100.`;
  }

  window.LunicTiming = {fields,appendToMessage,selected:()=>selectedOccasion};
  document.querySelector('#timing-occasions').addEventListener('click',event => {
    const button = event.target.closest('[data-timing-select]');
    if (button) select(button.dataset.timingSelect);
  });
})();
