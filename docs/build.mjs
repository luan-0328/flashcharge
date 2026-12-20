// 在项目根目录执行 npm install --prefix docs --no-save --package-lock=false marked@17.0.5
// 然后执行 node docs/build.mjs。阅读生成文件不依赖 Node 或网络。
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const {marked}=createRequire(import.meta.url)('marked');
const root=fileURLToPath(new URL('../',import.meta.url));
const source=readFileSync(root+'code_artifact.md','utf8').replaceAll('\r','');
const version=source.match(/FlashCharge · (V[\d.]+)/)[1];
const digest=createHash('sha256').update(source).digest('hex');
const parts=source.split(/^## /m);
const intro=parts.shift().replace(/^# .+\n/,'');
const toc=[];
const sections=parts.map((part,i)=>{
  const [heading,...lines]=part.split('\n');
  const [num,title]=heading.split('　');
  if (+num!==i+1 || !title) throw Error(heading);
  const id='c'+num;
  toc.push(`<a href="#${id}"><b>${num}</b>${title}</a>`);
  let j=0;
  let content=marked.parse(lines.join('\n'));
  if (num==='03') {
    content=content.replace(/<table>[\s\S]*?<\/table>/,table=>{
      const rows=[...table.matchAll(/<tr>\s*<td>(.*?)<\/td>\s*<td>(.*?)<\/td>\s*<td>(.*?)<\/td>\s*<\/tr>/g)];
      if(rows.length!==6)throw Error('检查技术架构总览表');
      return '<figure class="arch" aria-label="技术架构总览">'+rows.map(([,layer,stack,description])=>
        '<div><b>'+layer+'</b><div><strong>'+stack+'</strong><p>'+description+'</p></div></div>').join('')+'</figure>';
    });
  }
  return `<section id="${id}"><h2><small>${num}</small>${title}</h2>${content.replaceAll('<table>','<div class="sheet" tabindex="0"><table>').replaceAll('</table>','</table></div>').replaceAll('<h3>',()=>'<h3 id="'+id+'-'+(++j)+'">')}</section>`;
}).join('');
const page=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="source-sha256" content="${digest}">
<title>闪充到家 · 项目开发手册</title>
<style>
*{box-sizing:border-box}html{--ink:#152e39;--green:#006f61;--line:#dce5e4;--dim:#526773;scroll-padding-top:22px}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.85 "Segoe UI","Microsoft YaHei UI",sans-serif;overflow-wrap:anywhere}
aside{position:fixed;width:276px;top:0;bottom:0;background:#f5f8f7;border-right:1px solid var(--line);padding:32px 19px 22px;overflow:auto;z-index:2}
.brand{display:flex;gap:11px;align-items:center;color:var(--ink);font-size:22px;font-weight:750;letter-spacing:-.8px;margin:0 9px;text-decoration:none}
.brand svg{width:31px;height:34px}nav{display:grid;gap:2px}
nav a{font-size:14px;line-height:1.6;padding:9px 10px;border-radius:6px;display:flex;gap:13px;text-decoration:none;color:#334f58}
nav a:hover{background:#e8efef}nav a.on{background:#d9eee7;font-weight:bold;color:#00594c}
nav b{font:13px/1.75 Consolas,monospace;color:#55737d}
input{width:100%;font:inherit;font-size:14px;padding:9px 10px;border:1px solid #bccdca;border-radius:5px;margin:24px 0 12px}
button{border:1px solid var(--line);background:white;color:var(--green);border-radius:5px;padding:7px 12px;cursor:pointer;font:inherit;font-size:13px}
button:hover{background:#e3f2ed}
#matches{font-size:13px;color:#47635f;margin:0 0 12px}#matches a{display:block;text-decoration:none;color:#11584d;padding:8px 3px;border-bottom:1px solid var(--line);line-height:1.65}
#matches small{display:block;color:#58726f}
main{margin-left:276px;padding:34px 5vw 120px;max-width:1360px}
header{display:flex;align-items:center;justify-content:space-between;font:600 13px/1.6 Consolas,monospace;color:#526773;letter-spacing:1px}
h1{font-size:clamp(30px,3vw,46px);letter-spacing:-1px;margin:30px 0 12px;line-height:1.3}
blockquote{margin:10px 0 34px;font-size:14px;color:#576c77}
p{margin:14px 0}strong{color:#103e41}section{margin-top:58px}
h2{border-top:2px solid #174854;font-size:25px;line-height:1.45;margin:0 0 26px;padding-top:24px}
h2 small{font:600 19px Consolas,monospace;color:var(--green);margin-right:16px}
h3{font-size:19px;line-height:1.6;margin:32px 0 12px;color:#00695c}
ul,ol{padding-left:1.45em}li{padding-left:4px;margin:9px 0}li::marker{color:var(--green);font-weight:bold}
.sheet{overflow:auto;margin:17px 0 24px;border:1px solid var(--line);border-radius:7px}
main a{color:#00695c;text-underline-offset:3px}
.arch{margin:18px 0 28px;break-inside:avoid;line-height:1.5}
.arch>div{display:grid;grid-template-columns:112px 1fr;background:#f3f7f7;border:1px solid #dce6e6;border-radius:8px;align-items:center;position:relative;margin-bottom:14px}
.arch>div:nth-child(3){background:#e1f4ed;border-color:#9acfbf}
.arch>div:not(:last-child)::after{content:"";position:absolute;height:14px;bottom:-15px;left:55px;border-left:2px solid #87b7af}
.arch b{text-align:center;color:#17685d;font-size:14px}
.arch>div>div{padding:0 18px;border-left:1px solid #b6cfcc;margin:10px 0}
.arch p{margin:3px 0 0;color:#455e65;font-size:14px}
@media(max-width:620px){.arch>div{grid-template-columns:76px 1fr}.arch>div:not(:last-child)::after{left:37px}.arch>div>div{padding:0 10px}.arch strong{font-size:14px}.arch p,.arch b{font-size:13px}}
table{width:100%;border-collapse:collapse;font-size:14px;line-height:1.75;min-width:610px}
th,td{vertical-align:top;text-align:left;padding:10px 13px;border-bottom:1px solid #e3ebea;word-break:normal}
th{background:#eaf3f0;color:#174b43;font-weight:600;white-space:nowrap}
td:first-child{font-weight:550;min-width:80px;color:#1f4751}
tr:nth-child(even){background:#f8faf9}tr:last-child td{border:none}tr:hover{background:#eff9f5}
code{font: .91em/1.6 Consolas,"Microsoft YaHei UI",monospace;color:#045c51;background:#eef5f2;padding:2px 5px;border-radius:4px}
pre{padding:20px;background:#112e38;color:#effaf7;border-radius:7px;overflow:auto;font:14px/1.75 Consolas,"Microsoft YaHei UI",monospace}
pre code{font:inherit;color:inherit;background:none;padding:0}
mark{background:#ffe4a0;color:#233536}footer{margin-top:60px;border-top:1px solid var(--line);padding-top:18px;color:#607782;font-size:13px}
#menu{display:none}#progress{position:fixed;top:0;height:3px;left:0;background:#139579;z-index:5}
@media(max-width:900px){
aside{transform:translateX(-101%);width:min(308px,88vw);padding-top:64px;box-shadow:5px 0 22px #11343a22}
body.open aside{transform:none}#menu{display:block;position:fixed;top:12px;left:16px;z-index:4;box-shadow:0 2px 12px #162e3920}
main{margin:0;padding:64px 18px 76px}h2{font-size:22px}h3{font-size:18px}body{font-size:15px}html{scroll-padding-top:58px}
table{min-width:540px}header{font-size:11px}pre{font-size:13px}}
@page{size:A4;margin:16mm 14mm}
@media print{
.arch>div{grid-template-columns:80px 1fr;margin-bottom:6px}.arch>div>div{margin:4px 0}.arch>div::after{display:none}.arch p,.arch b{font-size:8.5pt}
aside,button,#menu,#progress{display:none}main{margin:0;padding:0;max-width:none}body{font:10pt/1.55 "Microsoft YaHei UI",sans-serif}
h1{font-size:24pt}section{margin-top:18pt}section+section{break-before:page}
h2,h3{break-after:avoid;margin:12pt 0 7pt;padding:0}h2{font-size:16pt;padding-top:9pt}h3{font-size:12pt}
tr,pre{break-inside:avoid}pre{white-space:pre-wrap;overflow:visible;color:#12373c;border:1px solid #bbc;font-size:8pt;padding:8pt}
.sheet{overflow:visible;border:none;margin:10pt 0}table{min-width:0;font-size:8.5pt;line-height:1.5}th,td{border:1px solid #c8d7d6!important;padding:4pt;min-width:0!important;white-space:normal}thead{display:table-header-group}
mark{background:none}code{white-space:normal}pre code{white-space:pre-wrap}footer{margin-top:18pt}}
</style></head>
<body id="top"><div id="progress"></div><button id="menu" aria-controls="toc" aria-expanded="false">目录 · 搜索</button>
<aside id="toc"><a class="brand" href="#top"><svg viewBox="0 0 32 36" aria-hidden="true"><path fill="#0b7565" d="M2 10 Q2 2 10 2 H30 L22 13 H11 L2 27Z"/><path fill="#1ca283" d="M11 16H30L13 35L16 23H6Z"/></svg>FlashCharge</a>
<input type="search" placeholder="搜索本手册" id="q" aria-label="搜索本手册"><div id="matches" aria-live="polite"></div>
<nav>${toc.join('')}</nav></aside>
<main><header><span>FLASHCHARGE　/　${version}</span><a href="#c03">技术架构</a><button id="print">打印或存为 PDF</button></header>
<h1>闪充到家项目开发手册</h1>${marked.parse(intro)}${sections}
<footer>FLASHCHARGE　·　设计基线 ${version}　·　源文档 code_artifact.md</footer></main>
<script>
const q=document.querySelector('#q'),m=document.querySelector('#matches'),menu=document.querySelector('#menu');
const nav=[...document.querySelectorAll('nav a')],sections=[...document.querySelectorAll('section')];
const blocks=[...document.querySelectorAll('main p,main li,main tr,main h2,main h3,main pre,.arch strong,.arch b')];
blocks.forEach((el,i)=>{if(!el.id)el.id='line'+i});
function panel(on){document.body.classList.toggle('open',on);menu.setAttribute('aria-expanded',String(on))}
menu.onclick=()=>panel(!document.body.classList.contains('open'));
document.querySelector('aside').onclick=e=>{if(e.target.closest('a'))panel(false)};
document.querySelector('main').onclick=()=>panel(false);
document.querySelector('#print').onclick=()=>window.print();
q.oninput=()=>{
 m.replaceChildren();const needle=q.value.trim().toLowerCase();if(!needle)return;
 const matches=blocks.filter(el=>el.textContent.toLowerCase().includes(needle));
 m.append('共 '+matches.length+' 处'+(matches.length>40?'，显示前 40 处':''));
 for(const el of matches.slice(0,40)){
 const a=document.createElement('a'),t=el.textContent.trim(),i=t.toLowerCase().indexOf(needle);
 const label=document.createElement('small');label.textContent=el.closest('section')?.querySelector('h2').textContent||'概览';
 const mark=document.createElement('mark');mark.textContent=t.slice(i,i+needle.length);
 a.href='#'+el.id;a.append(label,t.slice(Math.max(0,i-10),i),mark,t.slice(i+needle.length,i+needle.length+24));m.append(a);
 }};
document.addEventListener('keydown',e=>{if(e.key==='Escape')panel(false);if(e.key==='/'&&document.activeElement!==q){e.preventDefault();panel(true);q.focus()}});
function update(){
 const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
 document.querySelector('#progress').style.width=(ratio*100)+'%';
 const idx=sections.findLastIndex(s=>s.getBoundingClientRect().top<innerHeight*.33);
 nav.forEach((a,i)=>a.classList.toggle('on',i===idx));
}
window.addEventListener('scroll',update,{passive:true});update();
</script></body></html>`;
writeFileSync(root+'开发手册.html',page);
console.log('已生成',sections.length,'字符的正文，',toc.length,'章，源摘要',digest.slice(0,12));
