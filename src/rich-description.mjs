/* Inert parsing and allowlist reconstruction. Never insert untrusted HTML directly. */
const TAGS=new Set(['p','div','br','strong','b','em','i','u','s','strike','del','h1','h2','h3','h4','h5','h6','blockquote','ul','ol','li','a','code','pre','hr','span']);
const DROP=new Set(['script','style','iframe','object','embed','link','meta','svg','math','template','noscript','img','video','audio','source','input','button','form']);
export function safeLink(raw){
 if(typeof raw!=='string'||raw.length>2048||! /^(https?:\/\/|mailto:)/i.test(raw.trim()))return '';
 try{const u=new URL(raw.trim());return ['http:','https:','mailto:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
export function cleanRich(html){
 if(typeof html!=='string'||html.length>400000)throw Error('Descripción demasiado larga');
 const input=document.createElement('template');input.innerHTML=html;
 const output=document.createElement('div');let changed=false,count=0;
 function walk(node,host,depth){
  if(++count>20000||depth>80)throw Error('Descripción demasiado compleja');
  if(node.nodeType===3){host.append(document.createTextNode(node.data));return;}
  if(node.nodeType!==1){changed=true;return;}
  const tag=node.localName.toLowerCase();
  if(node.namespaceURI!=='http://www.w3.org/1999/xhtml'||DROP.has(tag)){changed=true;return;}
  if(!TAGS.has(tag)){changed=true;for(const c of node.childNodes)walk(c,host,depth+1);return;}
  const el=document.createElement(tag);
  for(const a of node.attributes){
   if(tag==='a'&&a.name==='href'){const href=safeLink(a.value);if(href)el.setAttribute('href',href);else changed=true;}
   else if(tag==='ol'&&a.name==='start'&&/^-?\d{1,6}$/.test(a.value))el.setAttribute('start',a.value);
   else changed=true;
  }
  if(tag==='a'&&el.hasAttribute('href')){el.setAttribute('rel','noopener noreferrer');el.setAttribute('target','_blank');}
  for(const c of node.childNodes)walk(c,el,depth+1);host.append(el);
 }
 for(const node of input.content.childNodes)walk(node,output,0);
 return {root:output,html:output.innerHTML,changed};
}
export function richToMarkdown(root){
 function inline(n){
  if(n.nodeType===3)return n.data;
  if(n.nodeType!==1)return '';
  const t=[...n.childNodes].map(inline).join(''),tag=n.localName;
  if(tag==='br')return '\n';
  if(['strong','b'].includes(tag))return '**'+t+'**';
  if(['em','i'].includes(tag))return '*'+t+'*';
  if(['s','strike','del'].includes(tag))return '~~'+t+'~~';
  if(tag==='u')return '<u>'+t+'</u>';
  if(tag==='code')return '\x60'+t+'\x60';
  if(tag==='a'&&n.getAttribute('href'))return '['+t+']('+n.getAttribute('href')+')';
  return t;
 }
 function block(n,depth=0){
  if(n.nodeType!==1)return inline(n);
  const tag=n.localName,t=inline(n);
  if(/^h[1-6]$/.test(tag))return '#'.repeat(Number(tag[1]))+' '+t.trim();
  if(tag==='blockquote')return [...n.childNodes].map(x=>block(x,depth)).join('\n').split('\n').map(l=>'> '+l).join('\n');
  if(tag==='hr')return '---';
  if(tag==='ul'||tag==='ol')return [...n.children].filter(x=>x.localName==='li').map((li,i)=>{
   const content=[...li.childNodes].filter(x=>!['ul','ol'].includes(x.localName)).map(inline).join('').trim();
   const nested=[...li.children].filter(x=>['ul','ol'].includes(x.localName)).map(x=>block(x,depth+1));
   return '  '.repeat(depth)+(tag==='ul'?'- ':((Number(n.getAttribute('start'))||1)+i)+'. ')+content+(nested.length?'\n'+nested.join('\n'):'');
  }).join('\n');
  if(tag==='pre')return '\x60\x60\x60\n'+n.textContent+'\n\x60\x60\x60';
  if(tag==='div'&&[...n.children].some(x=>['p','div','ul','ol','blockquote','pre','h1','h2','h3'].includes(x.localName)))return [...n.childNodes].map(x=>block(x,depth)).join('\n\n');
  return t;
 }
 const blocks=[];let inlineText='';const flush=()=>{if(inlineText.trim())blocks.push(inlineText);inlineText='';};
 for(const n of root.childNodes){if(n.nodeType===1&&['p','div','h1','h2','h3','h4','h5','h6','blockquote','ul','ol','pre','hr'].includes(n.localName)){flush();blocks.push(block(n));}else inlineText+=inline(n);}flush();return blocks.filter(x=>x.trim()).join('\n\n');
}
export function richDocument(html){
 const clean=cleanRich(html),markdown=richToMarkdown(clean.root);
 if(markdown.length>100000)throw Error('Descripción demasiado larga');
 return {html:clean.html,markdown};
}
export function mountRichEditor(host,data,notify){
 const label=document.createElement('p');label.textContent='Descripción enriquecida';host.append(label);
 const toolbar=document.createElement('div');toolbar.className='f-row';
 const area=document.createElement('div');area.className='f-rich-editor';area.contentEditable='true';area.setAttribute('role','textbox');area.setAttribute('aria-label','Descripción enriquecida');area.setAttribute('aria-multiline','true');
 let sourceChanged=false;
 try{
  if(typeof data.descriptionHtml==='string'&&data.descriptionHtml){const clean=cleanRich(data.descriptionHtml);area.replaceChildren(...clean.root.childNodes);sourceChanged=clean.changed;}
  else area.textContent=data.descriptionMarkdown??data.description??'';
 }catch(e){area.textContent=data.descriptionMarkdown??data.description??'';sourceChanged=true;}
 const hint=document.createElement('p');hint.className='muted';hint.textContent=sourceChanged?'La descripción contiene formato antiguo no admitido. El original se conserva hasta que confirmes un guardado.':'El HTML y Markdown se sincronizan al guardar. El texto original permanece intacto si no editas esta descripción.';
 function changed(){notify();}
 function command(title,cmd,arg){const b=document.createElement('button');b.type='button';b.textContent=title;b.onmousedown=e=>e.preventDefault();b.onclick=()=>{area.focus();document.execCommand('styleWithCSS',false,false);document.execCommand(cmd,false,arg);changed();};toolbar.append(b);}
 for(const [t,c,a] of [['Negrita','bold'],['Cursiva','italic'],['Subrayado','underline'],['Tachado','strikeThrough'],['Título','formatBlock','h2'],['Subtítulo','formatBlock','h3'],['Párrafo','formatBlock','p'],['Lista','insertUnorderedList'],['Numerada','insertOrderedList'],['Cita','formatBlock','blockquote'],['Quitar formato','removeFormat']])command(t,c,a);
 const link=document.createElement('button');link.type='button';link.textContent='Enlace';link.onmousedown=e=>e.preventDefault();link.onclick=()=>{const sel=getSelection(),range=sel?.rangeCount?sel.getRangeAt(0).cloneRange():null;if(!range||!area.contains(range.commonAncestorContainer)||range.collapsed)return;const url=safeLink(prompt('URL HTTPS, HTTP o mailto',''));if(!url)return;area.focus();sel.removeAllRanges();sel.addRange(range);document.execCommand('createLink',false,url);changed();};toolbar.append(link);
 area.addEventListener('input',changed);area.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();});
 area.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData?.getData('text/plain')||'');changed();});
 area.addEventListener('drop',e=>e.preventDefault());
 host.append(toolbar,area,hint);
 return {read:()=>area.innerHTML,sourceChanged};
}
