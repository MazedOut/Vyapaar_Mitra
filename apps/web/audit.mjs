// OWNER: Tirth. Node 22+ and local Chrome. No separate browser libraries or live writes.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { build, preview } from 'vite';

const root = import.meta.dirname;
const bin = process.env.CHROME || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
const cache = join(root, 'node_modules', '.cache');
mkdirSync(cache, { recursive: true });
const temp = mkdtempSync(join(cache, 'khata-audit-'));
const outDir = join(temp, 'web');
const shots = join(cache, 'khata-shots');
mkdirSync(shots, { recursive: true });
process.env.VITE_USE_MOCK = '1';
process.env.VITE_API_BASE = '';
const config = { root, build: { outDir }, logLevel: 'error' };
const errors = [];
let server, chrome, ws, id = 0;
const pending = new Map();
function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(()=>reject(Error('Timeout '+method)),15000);
    pending.set(++id, {resolve:value=>{clearTimeout(timer);resolve(value);}, reject});
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const {result, exceptionDetails} = await call('Runtime.evaluate', {
    expression, awaitPromise: true, returnByValue: true, userGesture: true,
  });
  if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}
async function waitFor(expression) {
  for (let n = 0; n < 100; ++n) {
    if (await evaluate('Boolean(' + expression + ')')) return;
    await delay(75);
  }
  throw Error('Timed out on ' + expression + '\n' + await evaluate('document.body.innerText.slice(0,800)'));
}
async function start() {
  console.log("Building mock app");
  await build(config);
  server = await preview({...config, preview:{host:'127.0.0.1',port:4186}});
  chrome = spawn(bin, ['--headless=new', '--no-first-run', '--disable-background-networking',
    '--remote-debugging-port=0', '--user-data-dir=' + join(temp,'browser'), 'about:blank'],
    { windowsHide:true, stdio:'ignore' });
  const file = join(temp,'browser','DevToolsActivePort');
  for(let i=0; i<150 && !existsSync(file); i++) await delay(100);
  const port = Number(readFileSync(file,'utf8').split('\n')[0]);
  const pages = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws = new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject) => {ws.onopen=resolve; ws.onerror=reject;});
  ws.onmessage = ({data}) => {
    const {id, result, error, method, params} = JSON.parse(data);
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(a=>a.value));
    if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(params.entry.text);
    if (!pending.has(id)) return;
    if (error) pending.get(id).reject(Error(error.message));
    else pending.get(id).resolve(result);
    pending.delete(id);
  };
  for (const name of ['Page','Runtime','Log']) await call(name+'.enable');
  console.log('Connected to Chrome');
  await call('Network.enable');
  await call('Network.setBypassServiceWorker',{bypass:true});
}
async function resize(width) {
  await call('Emulation.setDeviceMetricsOverride',{width,height:width===360?800:960,deviceScaleFactor:1,mobile:width<1024});
}
async function shot(name) {
  const {data} = await call('Page.captureScreenshot',{format:'png'});
  writeFileSync(join(shots,name+'.png'),Buffer.from(data,'base64'));
}
function scan() {
  const c = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const colors = new Map();
  function rgba(value) {
    if (!colors.has(value)) {
      c.clearRect(0,0,1,1);
      c.fillStyle = value;
      c.fillRect(0,0,1,1);
      colors.set(value,Array.from(c.getImageData(0,0,1,1).data));
    }
    return colors.get(value);
  }
  function mix(top,base) {
    const a=top[3]/255;
    return base.map((v,i)=> top[i]*a + v*(1-a));
  }
  function luminance(rgb) {
    return rgb.slice(0,3).reduce((sum,v,i)=>{
      const s=v/255;
      return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
    },0);
  }
  let min=100, count=0;
  const issues=[];
  const scope=document.querySelector('dialog[open]') || document.body;
  const elements = scope.querySelectorAll('*');
  for(const el of elements) {
    if(!(el instanceof HTMLElement) || !el.offsetWidth || !el.offsetHeight || el.closest('[inert]')) continue;
    const style=getComputedStyle(el);
    const rect=el.getBoundingClientRect();
    const label=(el.innerText || el.placeholder || el.className).trim().slice(0,25);
    if((rect.x < -2 || rect.right > innerWidth+2) && !el.matches('.ds-aurora,.slider')) issues.push(['bounds',label,rect.x,rect.right]);
    if(el.scrollWidth>el.clientWidth+2 && style.overflowX==='auto') issues.push(['overflow',label]);
    if(el.matches('a,button,input,select') && (el.offsetWidth<48 || el.offsetHeight<48)) issues.push(['target',label,el.offsetWidth,el.offsetHeight]);
    if(!Array.from(el.childNodes).some(n=>n.nodeType===3 && n.textContent.trim()) && !el.matches('input[placeholder],select')) continue;
    const parents=[];
    for(let node=el; node; node=node.parentElement) parents.push(getComputedStyle(node));
    const bg=parents.reverse().reduce((color,parent)=>mix(rgba(parent.backgroundColor),color),[255,255,255,255]);
    const fg=rgba(el.matches('input[placeholder]')?getComputedStyle(el,'::placeholder').color:style.color);
    const a=luminance(bg)+.05, b=luminance(mix(fg,bg))+.05;
    const ratio=Math.max(a/b,b/a);
    min=Math.min(min,ratio);
    count++;
    if(ratio<4.5) issues.push(['contrast',label,ratio.toFixed(2),style.color,bg.slice(0,3).map(Math.round)]);
  }
  if(document.documentElement.scrollWidth>innerWidth || document.querySelector('main')?.scrollWidth>innerWidth) issues.push(['viewport']);
  return {count,min:+min.toFixed(3),issues};
}
async function inspect(name, capture=false) {
  await delay(620);
  const stats=await evaluate('('+scan.toString()+')()');
  if (stats.issues.length) errors.push([name,stats.issues]);
  console.log(name,stats.count,stats.min,JSON.stringify(stats.issues));
  if(capture) await shot(name);
}
const q = selector => 'document.querySelector('+JSON.stringify(selector)+')';
async function click(selector) {
  await waitFor(q(selector));
  await evaluate(q(selector)+'.click()');
}
async function type(sentence) {
  await waitFor(q('main form input'));
  await evaluate('Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call('+q('main form input')+','+JSON.stringify(sentence)+');'+q('main form input')+'.dispatchEvent(new Event("input",{bubbles:true}))');
  await click('main form button');
}
async function nav(path) {
  await click('nav a[href="'+path+'"]');
  await waitFor('location.pathname==='+JSON.stringify(path));
}
async function key(type) {
  await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
}
async function audit() {
  const url=server.resolvedUrls.local[0];
  for(const theme of ['paper','onyx']) {
    await resize(360);
    await call('Emulation.setEmulatedMedia',{features:[
      {name:'prefers-color-scheme',value:theme==='onyx'?'dark':'light'},
      {name:'prefers-reduced-motion',value:'no-preference'},
    ]});
    await call('Page.navigate',{url});
    await delay(500);
    await waitFor(q('.welcome[open]'));
    await waitFor('document.documentElement.dataset.theme==='+JSON.stringify(theme));
    await evaluate('document.fonts.ready.then(()=>true)');
    console.log('fonts',await evaluate('Array.from(document.fonts).filter(f=>f.status==="loaded").map(f=>f.family)'));
    await inspect(theme+'-welcome',true);
    await click('.welcome header button');
    await waitFor(q('main form'));
    await inspect(theme+'-360-home',true);
    await type('Ramesh ko 2 kilo cheeni udhaar');
    await waitFor(q('.receipt'));
    await inspect(theme+'-credit',true);
    await type('Sharma ko 15000 payment');
    await waitFor(q('.modal[open] button.touch-none'));
    await inspect(theme+'-seal',true);
    await key('keyDown');
    await delay(180);
    await key('keyUp');
    await delay(780);
    await waitFor(q('.modal[open]'));
    await key('keyDown');
    await delay(900);
    await key('keyUp');
    await waitFor('!'+q('.modal[open]'));
    await waitFor(q('.receipt')+'.innerText.includes("15,000")');
    await type('Last wala galat tha');
    await waitFor(q('.modal[open]'));
    await inspect(theme+'-pakka');
    await click('.modal button:last-child');
    await waitFor(q('.receipt .line-through'));
    await inspect(theme+'-undone');
    for (const width of [360,768,1440]) {
      const tag=theme+'-'+width+'-';
      await resize(width);
      await nav('/customers');
      await waitFor(q('.parties'));
      await inspect(tag+'customers',true);
      await click('.parties button');
      await waitFor(q('.ledger-heading'));
      await inspect(tag+'ledger',width===360);
      await nav('/suppliers');
      await inspect(tag+'suppliers');
      await nav('/today');
      await inspect(tag+'today',width!==768);
      await nav('/settings');
      await inspect(tag+'settings',width!==768);
      await nav('/');
      await inspect(tag+'history');
    }
    await call('Runtime.evaluate',{expression:'localStorage.clear()'});
  }
  await nav('/settings');
  await click('button[data-theme=paper]');
  await waitFor('document.documentElement.dataset.theme==="paper"');
  await delay(540);
  await click('button[data-theme=onyx]');
  await waitFor('document.documentElement.dataset.theme==="onyx"');
  await delay(540);
  await click('.settings .grid.grid-cols-3 button:last-child');
  await waitFor('document.documentElement.dataset.perf==="lite"');
  await nav('/');
  await waitFor(q('.stage'));
  await inspect('lite',true);
  if(await evaluate('Array.from(document.querySelectorAll("*")).some(el=>getComputedStyle(el).backdropFilter!=="none") || getComputedStyle(document.querySelector(".ds-aurora")).display!=="none" || getComputedStyle(document.querySelector(".note")).transform!=="none"')) errors.push('Lite effects');
}
try {
  await start();
  await audit();
} finally {
  console.log('Failure count',errors.length,errors.filter(e=>typeof e==='string'));
  if(errors.length) process.exitCode=1;
  if(ws?.readyState===1) {
    ws.send(JSON.stringify({id:++id,method:"Browser.close"}));
    ws.close();
  }
  if (chrome && chrome.exitCode==null) await Promise.race([new Promise(resolve=>chrome.once('exit',resolve)),delay(2000)]);
  if (chrome && chrome.exitCode==null) chrome.kill();
  await server?.close();
  if (temp.startsWith(join(cache,'khata-audit-'))) rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
