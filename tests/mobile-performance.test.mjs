import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const experience = await readFile(new URL('../experience.js', import.meta.url), 'utf8');
const frames = experience.slice(experience.indexOf('  function frame(now)'), experience.indexOf('  function updateMotion()'));

function frameHarness({mobile=true,playing=false,hidden=false,dialogOpen=false}={}) {
  const context=vm.createContext({
    motionEnabled:true, document:{hidden}, dialog:{open:dialogOpen},
    lightExperience:{matches:mobile}, heroVisible:true, moonVisible:playing,
    cyclePlaying:playing, frameId:0,lastFrame:0,elapsed:0,lunarValue:0,
    scheduled:0,starDraws:0,cycleUpdates:0,
    requestAnimationFrame:()=>++context.scheduled,
    drawStars:()=>context.starDraws++,setCycle:()=>context.cycleUpdates++,
  });
  vm.runInContext(frames,context);
  return context;
}

test('phones have no idle canvas loop; explicit lunar playback still works',()=>{
  const phone=frameHarness();
  vm.runInContext('resumeFrames(); frame(100)',phone);
  assert.equal(phone.scheduled,0);
  assert.equal(phone.starDraws,0);

  const playback=frameHarness({playing:true});
  vm.runInContext('resumeFrames(); frame(100); frame(135)',playback);
  assert.ok(playback.scheduled>0);
  assert.equal(playback.starDraws,0);
  assert.equal(playback.cycleUpdates,1);

  const desktop=frameHarness({mobile:false});
  vm.runInContext('resumeFrames(); frame(100); frame(135)',desktop);
  assert.equal(desktop.starDraws,1);
});

test('hidden pages and open dialogs suspend all canvas playback',()=>{
  for(const state of [{hidden:true},{dialogOpen:true}]) {
    const context=frameHarness({mobile:false,playing:true,...state});
    vm.runInContext('resumeFrames(); frame(100)',context);
    assert.equal(context.scheduled,0);
    assert.equal(context.starDraws,0);
    assert.equal(context.cycleUpdates,0);
  }
});

test('UI arrows use shared SVG geometry rather than emoji-capable glyphs',async()=>{
  for(const file of ['index.html','app.js','consultations.js','experience.js','styles.css']) {
    const source=await readFile(new URL('../'+file,import.meta.url),'utf8');
    assert.ok(!/[↗↘↖↙→←↑↓➡⬅⬆⬇]/u.test(source),file);
  }
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  for(const id of ['i-arrow','i-arrow-left','i-arrow-right']) assert.ok(html.includes(`id="${id}"`));
});
