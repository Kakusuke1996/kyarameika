// 言葉の注文（レシピ）を、きゃらめいかーの設定データに変える。
import fs from 'node:fs'
export const parts=JSON.parse(fs.readFileSync(new URL('./parts.json',import.meta.url),'utf8'))
const WHO={female:'female',f:'female',女性:'female',女:'female',male:'male',m:'male',男性:'male',男:'male',child:'child',kid:'child',子供:'child',子ども:'child'}
const KEYS={common:['name','who','hair','hairColor','eyes','eyeColor','brows','mouth','skin','outfit','top','bottom','mood'],adult:['browColor','height','faceShape','bust','aging'],child:['age','shoes']}
export class RecipeError extends Error{}
const fail=t=>{throw new RecipeError(t)}
// 番号・記号・名前のどれでも選べる。無いときは、選べる物を並べて返す
function pick(list,v,what,{none=true}={}){
 const all=Array.isArray(list)?list.map((n,i)=>[i,n]):Object.entries(list).map(([k,n])=>[k,n?.name??n]),usable=none?all:all.filter(([k])=>k!==0)
 const t=String(v).trim(),hit=usable.find(([k])=>String(k).toLowerCase()===(Array.isArray(list)?t.replace(/^0+(?=\d)/,''):t.toLowerCase()))||usable.find(([,n])=>n===t)
 if(hit)return hit[0]
 const near=usable.filter(([,n])=>n.includes(t)||t.includes(n));if(near.length===1)return near[0][0]
 fail(`${what}「${v}」は選べません。選べる物：${(near.length?near:usable).map(([k,n])=>k+' '+n).join('、')}`)
}
function color(v,names,what){
 if(names[v])return names[v]
 if(/^#?[0-9a-f]{6}$/i.test(v))return '#'+String(v).replace('#','').toUpperCase()
 fail(`${what}「${v}」は選べません。#C79F64 のような色番号か、${Object.keys(names).join('・')} で書いてください`)
}
const number=(v,min,max,what)=>{const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)fail(`${what}は ${min}〜${max} の整数で書いてください（いまは ${v}）`);return n}
const mood=v=>{const k=pick(parts.moods,v??'rest','表情 mood');return {mood98:{b:k,e:k,m:k,amount:100,pid:'',event:k},open:parts.moods[k].open}}

export function toSettings(r){
 if(!r||typeof r!=='object'||Array.isArray(r))fail('レシピは { "who": "female", … } の形で書いてください')
 const who=WHO[r.who]||fail('who は female（女性）・male（男性）・child（子供）のどれかで書いてください')
 const kid=who==='child',p=parts[who],known=[...KEYS.common,...(kid?KEYS.child:KEYS.adult)]
 const odd=Object.keys(r).filter(k=>!known.includes(k));if(odd.length)fail(`${kid?'子供':'大人'}では使えない項目：${odd.join('、')}。使える項目：${known.join('、')}`)
 if(who==='male'&&r.bust!==undefined)fail('bust は女性だけです')
 const has=k=>r[k]!==undefined&&r[k]!==null&&r[k]!=='',c=parts.colors,face=mood(r.mood)
 if(kid){
  const style=has('hair')?pick(p.hair,r.hair,'髪型 hair'):'G01',set=has('outfit')?pick(p.outfits,r.outfit,'服 outfit'):style,part=(k,list)=>has(k)?pick(list,r[k],k):set
  const hex=has('hairColor')?color(r.hairColor,c.hair,'髪の色 hairColor'):null
  return {format:'SLC-Child-31',mood98:face.mood98,mouthStyle:has('mouth')?pick(p.mouths,r.mouth,'口 mouth'):'',eye:has('eyes')?pick(p.eyes,r.eyes,'目 eyes'):'',brow:has('brows')?pick(p.brows,r.brows,'眉 brows'):'',eyeColor:has('eyeColor')?color(r.eyeColor,c.eyes,'瞳の色 eyeColor'):'',faceType:'auto',name:'子供',age:has('age')?number(r.age,p.age.min,p.age.max,'年齢 age'):8,style,hair:2,...(hex?{hairColor:hex}:{}),top:part('top',p.tops),bottom:part('bottom',p.bottoms),shoes:part('shoes',p.shoes),skin:has('skin')?pick(p.skin,r.skin,'肌 skin'):0,blink:0,mouth:0,tee:0,pants:0}
 }
 const d=p.defaults,h=p.height,set=has('outfit')?pick(p.outfits,r.outfit,'服 outfit'):d.code,top=has('top')?pick(p.tops,r.top,'上の服 top'):set,low=has('bottom')?pick(p.bottoms,r.bottom,'下の服 bottom'):set
 const hair=has('hairColor')?color(r.hairColor,c.hair,'髪の色 hairColor'):d.hairColor
 const shape=has('faceShape')?r.faceShape:'標準';if(!parts.faceShapes[shape])fail(`顔の形 faceShape は ${Object.keys(parts.faceShapes).join('・')} のどれかで書いてください`)
 const cm=has('height')?number(r.height,h.min,h.max,'身長 height'):h.standard
 const state={sex:who==='female'?'f':'m',cheer99:'',mood98:face.mood98,age68:has('aging')?number(r.aging,0,100,'見た目の年 aging'):0,wrinkles104:Array(7).fill(100),bottom68:low===top?'':low,face57:{...parts.faceShapes[shape]},
  hair:has('hair')?pick(p.hair,r.hair,'髪型 hair'):d.hair,eye:has('eyes')?pick(p.eyes,r.eyes,'目 eyes',{none:false}):d.eye,brow:has('brows')?pick(p.brows,r.brows,'眉 brows',{none:false}):d.brow,mouth:has('mouth')?pick(p.mouths,r.mouth,'口 mouth',{none:false}):d.mouth,
  skinColor:has('skin')?color(r.skin,c.skin,'肌の色 skin'):d.skinColor,hairColor:hair,browColor:has('browColor')?color(r.browColor,c.hair,'眉の色 browColor'):has('hairColor')?hair:d.browColor,eyeColor:has('eyeColor')?color(r.eyeColor,c.eyes,'瞳の色 eyeColor'):d.eyeColor,
  heightPct:Math.min(110,Math.max(90,+(cm/h.standard*100).toFixed(4))),...(who==='female'?{chest:has('bust')?pick(parts.bust,r.bust,'胸囲 bust'):2}:{}),browLink:!has('browColor'),code:top,showFace:true,mask:7,blink:0,open:face.open,autoBlink:true,autoOpen:false,kit:{}}
 return {state,format:'soccer-chronicle-player',version:1}
}
