// Run the page scripts together. Stub only the browser and audio transport.
process.chdir(require('node:path').join(__dirname,'..'))
const fs=require('fs'),vm=require('vm'),assert=require('assert')
const nodes={},btn=[{},{}],Option=Object
function get(k){return nodes[k]??={add(){},selectedIndex:0,addEventListener(){},querySelector:get,querySelectorAll(){return btn},setAttribute(){},getBoundingClientRect(){return {left:0,top:0,width:360,height:360}},setPointerCapture(){}}}
const document={documentElement:{dataset:{}},querySelector:get,getElementById:get,querySelectorAll:()=>[],addEventListener(){}}
let slots=[]
const audio={state:'running',currentTime:0,createBufferSource(){return {playbackRate:{},connect:g=>g,start:(t,o)=>slots.push(o/1.5),stop(){}}},createGain(){return {connect(){},gain:{setValueAtTime(v){assert(Number.isFinite(v))},linearRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}}}},decodeAudioData(){return {sampleRate:100,getChannelData:()=>new Float32Array(11700).fill(.1)}}}
const ctx=vm.createContext({document,Option,setTimeout,clearTimeout,matchMedia:()=>({addEventListener(){}}),getComputedStyle:()=>({getPropertyValue:()=>''}),window:{addEventListener(){},AudioContext:function(){return audio}},fetch:async()=>({ok:true,arrayBuffer:()=>new ArrayBuffer(1)})})
for(const [,src,code] of fs.readFileSync('modes.html','utf8').matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) vm.runInContext(src?fs.readFileSync(src.split('?')[0],'utf8'):code,ctx)
// Check both the shared toggle and the standalone entry point.
assert.equal(document.documentElement.dataset.theme,'light')
get('#theme-toggle').onclick()
assert.equal(document.documentElement.dataset.theme,'dark')
get('#theme-toggle').onclick()
const home=fs.readFileSync('index.html','utf8')
assert.match(home,/href="\.\/modes\.html"/)
for(const [,code] of home.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(code)

async function check(midi){
 await new Promise(setImmediate)
 const slot=slots.shift()
 assert.equal([64,59,55,50,45,40][Math.floor(slot/13)]+slot%13,midi)
}
;(async()=>{
const center={pointerId:1,button:0,clientX:180,clientY:180}
assert.equal((get('svg').innerHTML.match(/data-pitch=/g)||[]).length,12)
get('svg').onpointerdown(center)
get('svg').onpointerup(center)
await check(48)
for(let i=0;i<12;i++){
 const p={pointerId:1,button:0,clientX:180+106*Math.sin(i*Math.PI/6),clientY:180-106*Math.cos(i*Math.PI/6)}
 get('svg').onpointerdown(p)
 get('svg').onpointermove({...p,clientX:p.clientX+7})
 get('svg').onpointermove(p)
 get('svg').onpointerup(p);await check(48+i)
}
const scales=[
 [0,2,4,5,7,9,11],[0,2,4,5,7,9,10],[0,2,4,6,7,9,11],
 [0,2,3,5,7,9,10],[0,2,3,5,7,8,10],[0,1,3,5,7,8,10],
 [0,1,3,5,6,8,10],[0,2,4,7,9],[0,3,5,7,10],[0,3,5,6,7,10]
]
for(let m=0;m<scales.length;m++){
 get('select').selectedIndex=m;get('select').onchange()
 for(let r=0;r<12;r++){
 assert.deepStrictEqual([...get('output').innerHTML.matchAll(/data-midi="(\d+)"/g)].map(x=>Number(x[1])-48-r),scales[m])
 for(const [,midi] of get('output').innerHTML.matchAll(/data-midi="(\d+)"/g)){
 get('output').onclick({target:{closest:()=>({dataset:{midi},lastChild:{}})}});await check(+midi)
 }
 btn[1].onclick()
 }}
 console.log('793 playback checks passed')
})()
