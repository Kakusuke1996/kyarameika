#!/usr/bin/env node
// レシピ（JSON）から、動く3Dキャラの一式を作る。
//   node make-character.mjs レシピ.json [出力フォルダー]
// 公開中の「きゃらめいかー」を、このPCの Chrome か Edge で裏に開き、書き出しまで自動で行う。
// 必要な物：Node.js 22 以上と、Chrome か Edge。ほかに入れる物はない。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import {spawn} from 'node:child_process'
import {toSettings,RecipeError} from './recipe.mjs'

const APP=(process.env.KYARAMEIKA_URL||'https://kyarameika.pages.dev/').replace(/\/?$/,'/')
const sleep=ms=>new Promise(k=>setTimeout(k,ms))
const stop=t=>{console.error(t);process.exit(1)}

function browser(){
 const env=process.env,list=process.platform==='win32'
  ?[env.PROGRAMFILES,env['PROGRAMFILES(X86)'],env.LOCALAPPDATA].filter(Boolean).flatMap(d=>[d+'/Google/Chrome/Application/chrome.exe',d+'/Microsoft/Edge/Application/msedge.exe']).sort((a,b)=>a.includes('msedge')-b.includes('msedge'))
  :process.platform==='darwin'
  ?['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','/Applications/Chromium.app/Contents/MacOS/Chromium']
  :(env.PATH||'').split(':').flatMap(d=>['google-chrome','google-chrome-stable','chromium','chromium-browser','microsoft-edge'].map(n=>d+'/'+n))
 return env.CHROME_PATH||list.find(f=>fs.existsSync(f))||stop('Chrome か Edge が見つかりません。CHROME_PATH に場所を入れて、もう一度動かしてください。')
}
// ブラウザーとの会話（Chrome DevTools Protocol）
async function connect(url){
 const ws=new WebSocket(url),wait=new Map(),on=[];let id=0
 await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=()=>no(Error('ブラウザーにつながりませんでした'))})
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const w=wait.get(m.id);wait.delete(m.id);m.error?w.no(Error(m.error.message)):w.ok(m.result)}else on.forEach(f=>f(m))}
 ws.onclose=()=>wait.forEach(w=>w.no(Error('ブラウザーが閉じました')))
 return {close:()=>ws.close(),on:f=>on.push(f),send:(method,params={},sessionId)=>new Promise((ok,no)=>{if(ws.readyState!==1)return no(Error('ブラウザーが閉じました'));wait.set(++id,{ok,no});ws.send(JSON.stringify({id,method,params,sessionId}))})}
}
function unzip(file,dir){
 const b=fs.readFileSync(file);let e=b.length-22;while(e>=0&&b.readUInt32LE(e)!==0x06054b50)e--
 if(e<0)throw Error('書き出した ZIP が読めませんでした')
 const out=new Map();let p=b.readUInt32LE(e+16)
 for(let n=b.readUInt16LE(e+10);n--;){
  const size=b.readUInt32LE(p+20),l=b.readUInt16LE(p+28),at=b.readUInt32LE(p+42),name=b.toString('utf8',p+46,p+46+l),raw=at+30+b.readUInt16LE(at+26)+b.readUInt16LE(at+28)
  const to=path.resolve(dir,name);if(!to.startsWith(path.resolve(dir)+path.sep))throw Error('ZIP の中の名前がおかしいです')
  const data=b.subarray(raw,raw+size),body=b.readUInt16LE(p+10)?zlib.inflateRawSync(data):data
  fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,body);out.set(name,body)
  p+=46+l+b.readUInt16LE(p+30)+b.readUInt16LE(p+32)
 }
 return out
}
// 注文した設定と、できたキャラの設定が同じか
function differ(want,got,at=''){
 if(want&&typeof want==='object')return Object.keys(want).flatMap(k=>differ(want[k],got?.[k],at?at+'.'+k:k))
 const same=typeof want==='string'?String(got).toLowerCase()===want.toLowerCase():typeof want==='number'?Math.abs(got-want)<1e-3:got===want
 return same?[]:[`${at}（注文 ${want}、できた物 ${got}）`]
}

async function make(recipe,out){
 const settings=toSettings(recipe),kid=settings.format==='SLC-Child-31',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kyarameika-'))
 const file=path.join(tmp,'settings.json');fs.writeFileSync(file,JSON.stringify(settings))
 const proc=spawn(browser(),['--headless=new','--remote-debugging-port=0','--user-data-dir='+path.join(tmp,'profile'),'--no-first-run','--no-default-browser-check','--disable-breakpad','--disable-crash-reporter','--enable-unsafe-swiftshader','--window-size=1280,720','about:blank'],{stdio:'ignore'})
 let closed=false;proc.on('exit',()=>closed=true);proc.on('error',()=>closed=true)
 try{
  const portFile=path.join(tmp,'profile','DevToolsActivePort');let port
  for(let i=0;!port;i++){if(closed||i>150)throw Error('ブラウザーを起動できませんでした');try{port=fs.readFileSync(portFile,'utf8').split('\n');if(port.length<2)port=null}catch{}await sleep(100)}
  const c=await connect(`ws://127.0.0.1:${port[0].trim()}${port[1].trim()}`)
  let saved;const done=new Promise((ok,no)=>{saved={ok,no}});done.catch(()=>{})
  c.on(m=>{if(m.method==='Browser.downloadProgress'){if(m.params.state==='completed')saved.ok(m.params.guid);if(m.params.state==='canceled')saved.no(Error('書き出しが途中で止まりました'))}})
  await c.send('Browser.setDownloadBehavior',{behavior:'allowAndName',downloadPath:tmp,eventsEnabled:true})
  const {targetId}=await c.send('Target.createTarget',{url:'about:blank'}),{sessionId:s}=await c.send('Target.attachToTarget',{targetId,flatten:true})
  let over=false // 書き出しが済んだら、失敗の見張りをやめる
  const js=async expression=>{const r=await c.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'画面の中でエラー');return r.result.value}
  const until=async(test,sec,what)=>{for(const end=Date.now()+sec*1000;Date.now()<end&&!over;await sleep(150))if(await js(test).catch(()=>false))return;throw Error(what+'（'+sec+'秒待ちました）。通信を確かめて、もう一度動かしてください')}
  const ready=kid?"document.getElementById('view')?.dataset.ready==='1'":"document.getElementById('wait')?.hidden&&!document.getElementById('tools').inert&&!document.getElementById('editor').inert"
  await c.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false},s)
  await c.send('Page.enable',{},s);await c.send('Page.navigate',{url:APP+(kid?'child':'')},s)
  await until(ready,90,'アプリが開きませんでした')
  const {root}=await c.send('DOM.getDocument',{},s),{nodeId}=await c.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#file'},s)
  await c.send('DOM.setFileInputFiles',{files:[file],nodeId},s);await sleep(700);await until(ready,60,'キャラを組み立てられませんでした');await sleep(500)
  const box=await js("(()=>{const r=(document.getElementById('view')||document.querySelector('canvas')).getBoundingClientRect();document.head.insertAdjacentHTML('beforeend','<style id=only>body *{visibility:hidden!important}canvas{visibility:visible!important}</style>');const w=Math.min(r.width,r.height);return {x:r.x+(r.width-w)/2,y:r.y,width:w,height:r.height}})()")
  const shot=await c.send('Page.captureScreenshot',{format:'png',clip:{...box,scale:1}},s)
  await js("document.getElementById('only').remove()")
  const name=String(recipe.name||'キャラクター').slice(0,24)
  await js(`document.getElementById('export').click();document.getElementById('title28').value=${JSON.stringify(name)};document.getElementById('zip28').click()`)
  const guid=await Promise.race([done,until("document.getElementById('work28').textContent.startsWith('書き出せません')",120,'書き出しが終わりませんでした').then(async()=>{throw Error(await js("document.getElementById('work28').textContent"))})])
  over=true;fs.mkdirSync(out,{recursive:true})
  const kit=unzip(path.join(tmp,guid),out),got=JSON.parse(kit.get('character-kit/settings.json')),bad=differ(settings,got)
  if(bad.length)throw Error('注文と違うキャラになりました：'+bad.join('、'))
  fs.writeFileSync(path.join(out,'preview.png'),Buffer.from(shot.data,'base64'));fs.writeFileSync(path.join(out,'recipe.json'),JSON.stringify(recipe,null,1)+'\n')
  await Promise.race([c.send('Browser.close').catch(()=>{}),sleep(2000)]);c.close()
  return JSON.parse(kit.get('character-kit/character.json'))
 }finally{
  for(let i=0;!closed&&i<30;i++)await sleep(100)
  if(!closed)proc.kill()
  for(let i=0;i<30;i++)try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:200});break}catch{await sleep(300)}
 }
}

const [src,dir='character']=process.argv.slice(2)
if(!src)stop('使い方: node make-character.mjs レシピ.json [出力フォルダー]')
if(typeof WebSocket==='undefined')stop('Node.js 22 以上が必要です（いまは '+process.version+'）。')
try{
 let recipe;try{recipe=JSON.parse(fs.readFileSync(src,'utf8').replace(/^\uFEFF/,''))}catch(e){stop('レシピを読めません：'+e.message)}
 const info=await make(recipe,path.resolve(dir))
 const text=`できました：${path.join(dir,'character-kit')}
身長 ${info.heightMeters} m（髪もふくむ）、動き ${info.clips.length} 種
見た目：${path.join(dir,'preview.png')}
つづきは ${path.join(dir,'character-kit','README_FOR_AI.md')} を読んで作ってください。
`
 process.stdout.write(text,()=>process.exit(0)) // 残り物があっても、ここで必ず終わる
}catch(e){stop(e instanceof RecipeError?'レシピの直し：'+e.message:'作れませんでした：'+e.message)}
