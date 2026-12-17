import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const context=vm.createContext({window:{},document:{querySelector:()=>({addEventListener(){}})}});
vm.runInContext(await readFile(new URL('../timing.js',import.meta.url),'utf8'),context);
const timing=context.window.LunicTiming;

test('each occasion stays selected in the dedicated enquiry and prepared message',()=>{
  for(const [id,label] of [['begin','Begin something'],['buy','Buy something'],['sell','Sell something'],['home','Move into a home'],['travel','Plan a journey'],['celebrate','Mark an occasion']]) {
    const html=timing.fields(id);
    assert.ok(html.includes(`value="${id}" selected`));
    const fields=new FormData();
    fields.set('timingOccasion',id);
    fields.set('timingLocation',' Jaipur, India ');
    fields.set('timingDates','5–20 December; weekends preferred');
    fields.set('timingConstraints','After 10 am, before registration deadline');
    const lines=[];
    timing.appendToMessage(fields,lines);
    assert.deepEqual(Array.from(lines),[`Occasion: ${label}`,'Event location: Jaipur, India','Event date range / flexibility: 5–20 December; weekends preferred','Fixed arrangements: After 10 am, before registration deadline']);
  }
});

test('missing optional timing details are omitted and unknown occasion values are not echoed',()=>{
  const fields=new FormData();
  fields.set('timingOccasion','unrecognised-value');
  fields.set('timingConstraints','  ');
  const lines=[];
  timing.appendToMessage(fields,lines);
  assert.deepEqual(Array.from(lines),[]);
  assert.ok(timing.fields('unrecognised-value').includes('value="begin" selected'));
});
