import { setElementLayer } from './layering.js?v=97778a21';

// Imported code is never executed inside the editor. The iframe has no allow-scripts.
export const IMPORT_CSP="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; form-action 'none'; base-uri 'none'";
export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function normalizePath(value){const parts=[];for(const p of String(value).replaceAll('\\','/').split('/')){if(!p||p==='.')continue;if(p==='..'){if(!parts.length)throw new Error('文件路径超出导入目录');parts.pop()}else parts.push(p)}return parts.join('/')}
export function safeUrl(value){const normalized=String(value??'').replace(/[\s\u0000-\u001f]/g,'');return !/^(?:javascript|vbscript|file|blob):/i.test(normalized)&&!/^data:(?!image\/(png|jpeg|webp|gif);)/i.test(normalized)}
export function validateFiles(files){
 if(!files.length)throw new Error('请先选择 HTML 文件及其依赖文件');
 if(files.length>100)throw new Error('最多同时导入 100 个文件');
 if(files.reduce((sum,f)=>sum+f.size,0)>4*1024*1024)throw new Error('本地存储版本一次最多导入 4MB，请先压缩图片');
 const html=files.filter(f=>/\.html?$/i.test(f.name));if(html.length!==1)throw new Error('请一次选择一个 HTML 页面；可同时选择 CSS、JS 和图片');return html[0];
}
const dataUrl=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('无法读取 '+file.name));r.readAsDataURL(file)});
const parse=html=>new DOMParser().parseFromString(html,'text/html');
const encodedScript=code=>'data:text/javascript;base64,'+btoa(Array.from(new TextEncoder().encode(code),b=>String.fromCharCode(b)).join(''));
export function parseTranslate(value){const match=String(value||'').match(/(-?\d+(?:\.\d+)?)px(?:\s+(-?\d+(?:\.\d+)?)px)?/);return [Number(match?.[1])||0,Number(match?.[2])||0]}

export async function importWebsite(files){
 const entry=validateFiles(files),warnings=[],map=new Map(),used=new Set();
 for(const f of files){const name=normalizePath(f.webkitRelativePath||f.name);if(map.has(name))throw new Error('存在同名文件：'+name);map.set(name,f)}
 const entryPath=normalizePath(entry.webkitRelativePath||entry.name);
 const resolve=(url,base=entryPath)=>{
  if(/^(?:[a-z]+:|\/\/|#)/i.test(url))return null;
  let path;try{path=normalizePath(url.startsWith('/')?url.slice(1):base.slice(0,base.lastIndexOf('/')+1)+decodeURIComponent(url.split(/[?#]/)[0]))}catch{return null}
  if(map.has(path))return map.get(path);
  const matches=[...map.values()].filter(f=>f.name===path.split('/').pop());return matches.length===1?matches[0]:null;
 };
 const resource=async(url,base)=>{if(!url||url.startsWith('#')||url.startsWith('data:'))return url;const f=resolve(url,base);if(f){used.add(f);return dataUrl(f)}warnings.push('未提供资源：'+url);return url};
 const cssText=async(css,base,chain=[])=>{
  let result='',last=0;
  for(const match of css.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']\s*\)?\s*([^;]*);/gi)){
   result+=css.slice(last,match.index);const f=resolve(match[1],base);
   if(f&&!chain.includes(f)){used.add(f);const nested=await cssText(await f.text(),f.webkitRelativePath||f.name,[...chain,f]);result+=match[2].trim()?'@media '+match[2]+'{'+nested+'}':nested}
   else warnings.push('未解析 CSS 导入：'+match[1]);last=match.index+match[0].length;
  }
  result+=css.slice(last);let output='',offset=0;
  for(const m of result.matchAll(/url\(\s*(["']?)([^)'"\s]+)\1\s*\)/gi)){output+=result.slice(offset,m.index)+'url("'+(await resource(m[2],base)).replaceAll('"','%22')+'")';offset=m.index+m[0].length}return output+result.slice(offset);
 };
 const doc=parse(await entry.text()),scripts=[],handlers=[];let serial=0;
 doc.querySelectorAll('base,meta[http-equiv],iframe,object,embed').forEach(n=>{warnings.push('编辑模式已移除嵌入内容或自动跳转');n.remove()});
 for(const node of [...doc.querySelectorAll('style,link[rel~="stylesheet"]')]){
  if(node.tagName==='STYLE')node.textContent=await cssText(node.textContent,entryPath);
  else {const href=node.getAttribute('href')||'',f=resolve(href);if(f){used.add(f);const style=doc.createElement('style');style.textContent=await cssText(await f.text(),f.webkitRelativePath||f.name,[f]);if(node.media)style.media=node.media;node.replaceWith(style)}else warnings.push('缺少样式文件：'+href)}
 }
 for(const node of [...doc.querySelectorAll('script')]){
  const src=node.getAttribute('src'),f=src&&resolve(src);if(f)used.add(f);
  const code=f?await f.text():node.textContent;
  scripts.push({code,src:f?'':src||'',type:node.getAttribute('type')||'',async:node.hasAttribute('async'),defer:node.hasAttribute('defer'),head:!!node.closest('head')});
  if(src&&!f)warnings.push('未提供脚本：'+src);if(node.type==='module'||/\bimport\s*[("'{*]/.test(code))warnings.push('模块脚本可能依赖构建工具，请在导出后检查');node.remove();
 }
 for(const f of files){if(used.has(f)||f===entry)continue;if(/\.css$/i.test(f.name)){const style=doc.createElement('style');style.textContent=await cssText(await f.text(),f.webkitRelativePath||f.name,[f]);doc.head.append(style);warnings.push('已追加未被 HTML 引用的样式：'+f.name)}else if(/\.js$/i.test(f.name)){scripts.push({code:await f.text(),src:'',type:'',head:false});warnings.push('已追加未被 HTML 引用的脚本：'+f.name)}}
 for(const node of doc.querySelectorAll('*')){
  const key='import-'+(++serial);node.removeAttribute('data-jz-import-id');if(node.closest('body'))node.setAttribute('data-jz-import-id',key);
  for(const attr of [...node.attributes]){
   if(attr.name.startsWith('on')){handlers.push({id:key,name:attr.name,code:attr.value});node.removeAttribute(attr.name)}
   else if(['srcdoc','autofocus','contenteditable'].includes(attr.name)||(['href','src','action','formaction','xlink:href'].includes(attr.name)&&!safeUrl(attr.value)))node.removeAttribute(attr.name);
  }
  if(node.hasAttribute('style'))node.setAttribute('style',await cssText(node.getAttribute('style'),entryPath));
  if(node.hasAttribute('src')&&node.tagName!=='SCRIPT')node.setAttribute('src',await resource(node.getAttribute('src'),entryPath));
  if(node.hasAttribute('srcset')){warnings.push('已使用基础图片替代 srcset 图片集');node.removeAttribute('srcset')}
 }
 if(!doc.body.textContent.trim()&&!doc.body.querySelector('img,video,canvas,svg'))warnings.push('未发现静态页面内容；由 JS 生成的界面在编辑时不会运行');
 const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';if(!doc.querySelector('meta[name=viewport]'))doc.head.append(viewport);
 return {version:1,name:entry.name,title:doc.title||entry.name.replace(/\.html?$/i,''),html:'<!doctype html>'+doc.documentElement.outerHTML,scripts,handlers,warnings:[...new Set(warnings)],includeScripts:false};
}

export function buildImported(data,runScripts=false){
 const doc=parse(data.html);cleanImportedTree(doc.documentElement);doc.querySelectorAll('script,meta[http-equiv],base').forEach(n=>n.remove());
 doc.querySelectorAll('*').forEach(n=>{n.removeAttribute('contenteditable');for(const a of [...n.attributes])if(a.name.startsWith('on'))n.removeAttribute(a.name)});
 if(runScripts&&data.includeScripts){
  for(const h of data.handlers||[]){const node=doc.querySelector('[data-jz-import-id="'+CSS.escape(h.id)+'"]');if(node&&/^on[a-z]+$/i.test(h.name))node.setAttribute(h.name,h.code)}
  for(const saved of data.scripts||[]){const script=doc.createElement('script');if(saved.type)script.type=saved.type;if(saved.async)script.async=true;if(saved.defer)script.defer=true;if(saved.src){if(!safeUrl(saved.src))continue;script.src=saved.src}else script.src=encodedScript(saved.code||'');(saved.head?doc.head:doc.body).append(script)}
 }else if(!runScripts){const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content=IMPORT_CSP;doc.head.prepend(csp)}
 return '<!doctype html>\n'+doc.documentElement.outerHTML;
}

export function importedFiles(data){
 const doc=parse(buildImported(data,true)),files={};let index=0;
 doc.querySelectorAll('style').forEach(style=>{const name='styles-'+(++index)+'.css';files[name]=style.textContent;const link=doc.createElement('link');link.rel='stylesheet';link.href=name;if(style.media)link.media=style.media;style.replaceWith(link)});
 index=0;doc.querySelectorAll('script[src^="data:text/javascript;base64,"]').forEach(script=>{const name='script-'+(++index)+'.js';const bytes=Uint8Array.from(atob(script.getAttribute('src').split(',')[1]),c=>c.charCodeAt(0));files[name]=new TextDecoder().decode(bytes);script.src=name});
 files['index.html']='<!doctype html>\n'+doc.documentElement.outerHTML;
 files['README.txt']='界筑导入编辑项目。打开 index.html 预览；模块脚本请使用静态 HTTP 服务。图片已内嵌在 HTML/CSS 中。外网及未提供的依赖仍需自行补齐。导出的原始 JS 只应在可信环境运行。';return files;
}

// Keep selection chrome out of persisted HTML and copied subtrees, including legacy outlines.
export function cleanImportedTree(root){
 root.querySelectorAll('[data-jz-editor-ui]').forEach(n=>n.remove());
 for(const n of [root,...root.querySelectorAll('*')]){
  if(n.hasAttribute('data-import-outline')){const value=n.getAttribute('data-import-outline');if(value)n.style.outline=value;else n.style.removeProperty('outline')}
  for(const attr of ['data-import-selected','data-import-outline','contenteditable'])n.removeAttribute(attr);
 }
 return root;
}
export function ensureImportIds(root,fresh=false){
 const seen=new Set();let serial=0;
 for(const n of [root,...root.querySelectorAll('*')]){
  if(n.closest('[data-jz-editor-ui]'))continue;
  let id=n.getAttribute('data-jz-import-id');
  if(fresh||!id||seen.has(id)){do{id='import-edit-'+(++serial)}while(seen.has(id)||root.querySelector('[data-jz-import-id="'+id+'"]'));n.setAttribute('data-jz-import-id',id)}
  seen.add(id);
 }
}
// Each field edits one text node, never innerHTML: span/strong/link structure survives.
export function importedTextFragments(node){
 const fragments=[];
 const walk=(parent,path='')=>{for(const [i,child] of [...parent.childNodes].entries()){
  if(child.nodeType===3&&child.textContent.trim())fragments.push({node:child,label:parent===node?'直接文字片段 '+(i+1):'叶级文字 · '+path+' '+(i+1)});
  else if(child.nodeType===1&&!child.matches('script,style,textarea,select,svg,canvas,[data-jz-editor-ui]'))walk(child,path+(path?' › ':'')+child.tagName.toLowerCase());
 }};
 walk(node);return fragments.slice(0,80);
}

export class ImportedEditor {
 constructor({shell,right,getData,change,note,shortcut,selectionChange}){
  Object.assign(this,{getData,change,note:note||(()=>{}),shortcut,selectionChange});this.pending=new Map();this.frame=document.createElement('iframe');this.frame.id='importedCanvas';this.frame.title='导入网页编辑画布';this.frame.setAttribute('sandbox','allow-same-origin');shell.append(this.frame);
  this.panel=document.createElement('section');this.panel.className='import-panel';right.append(this.panel);this.frame.addEventListener('load',()=>this.bind());this.hide();
 }
 hide(){this.visible=false;this.syncVisibility();this.node=null;this.selectionId=null;this.gesture?.cancel?.();this.gesture=null}
 // Mode changes only hide the editing DOM; selection and pending field UI survive.
 // The owner flushes + saves before calling setMode. Browsing uses a separate safe snapshot.
 setMode(mode){this.mode=mode;this.syncVisibility();this.updateTools()}
 syncVisibility(){const editing=this.visible&&this.mode!=='browse';this.frame.hidden=!editing;this.panel.hidden=!editing;this.frame.inert=!editing||!this.boundDocument;this.panel.inert=!editing||!this.boundDocument}
 // Caller must flushCurrentPage() before show/render. Never save an old DOM during undo.
 show(device){this.visible=true;this.selectionId=this.node?.getAttribute('data-jz-import-id')||this.selectionId;this.gesture?.cancel?.();this.pending.clear();this.boundDocument=null;this.frame.setAttribute('aria-busy','true');this.syncVisibility();this.frame.style.width=device==='mobile'?'390px':device==='tablet'?'760px':'1100px';this.frame.srcdoc=buildImported(this.getData(),false);this.node=null;this.inspector()}
 bind(){const doc=this.frame.contentDocument;if(!doc?.body||doc.URL!=='about:srcdoc'||doc===this.boundDocument)return;this.boundDocument=doc;this.syncVisibility();this.frame.setAttribute('aria-busy','false');ensureImportIds(doc.body);
  const style=doc.createElement('style');style.dataset.jzEditorUi='';style.textContent='[data-import-selected]{outline:2px solid #14b88d!important;outline-offset:2px!important}[data-jz-editor-ui]{font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif!important}[data-jz-import-toolbar]{position:absolute;z-index:2147483647;display:none;align-items:center;gap:4px;padding:4px;background:#102238;border:1px solid #2d4563;border-radius:8px;box-shadow:0 8px 24px #07111f40;user-select:none}[data-jz-import-toolbar] button{appearance:none;border:0;border-radius:5px;background:#1e3854;color:white;padding:6px 9px;font:600 12px/1.1 inherit;cursor:grab;white-space:nowrap;touch-action:none}[data-jz-import-toolbar] button:last-child{cursor:nwse-resize;color:#73e3c4}[data-jz-import-toolbar] button:focus-visible{outline:2px solid #73e3c4;outline-offset:2px}';doc.head.append(style);
  this.tools=doc.createElement('div');this.tools.dataset.jzEditorUi='';this.tools.dataset.jzImportToolbar='';this.tools.innerHTML='<button type="button" data-import-gesture="move" aria-label="拖动选中元素">✥ 拖动</button><button type="button" data-import-gesture="resize" aria-label="缩放选中元素">↘ 缩放</button>';doc.body.append(this.tools);
  this.tools.querySelectorAll('[data-import-gesture]').forEach(handle=>handle.addEventListener('pointerdown',event=>this.beginGesture(event,handle.dataset.importGesture)));
  doc.addEventListener('click',e=>{if(this.mode==='browse'||e.target.closest('[data-jz-editor-ui]')||e.target.isContentEditable)return;e.preventDefault();e.stopPropagation();this.pick(e.target)} ,true);
  doc.addEventListener('submit',e=>e.preventDefault(),true);
  doc.addEventListener('keydown',e=>{const key=e.key.toLowerCase(),typing=e.target.closest?.('input,textarea,select,[contenteditable="true"]');if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&!e.isComposing&&!e.repeat&&key==='m'){e.preventDefault();this.shortcut?.('mode');return}if(this.mode==='browse')return;if((e.ctrlKey||e.metaKey)&&['s','z','y'].includes(key)&&(key==='s'||!typing)){e.preventDefault();this.shortcut?.(key,e.shiftKey);return}if(!this.node||typing)return;if(e.key.startsWith('Arrow')){e.preventDefault();const [x,y]=parseTranslate(this.node.style.translate),step=e.shiftKey?10:1;this.node.style.translate=`${x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0)}px ${y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)}px`;this.updateTools();this.pending.set('keyboard',()=>{})}else if((e.key==='Delete'||e.key==='Backspace')&&this.node!==doc.body){e.preventDefault();this.node.remove();this.node=null;this.persist();this.inspector();this.updateTools()}else if(e.key==='Escape'){this.clearPick()}},true);
  doc.addEventListener('keyup',e=>{if(e.key.startsWith('Arrow')&&this.pending.has('keyboard'))this.persist()},true);
  doc.addEventListener('dblclick',e=>{if(this.mode!=='browse'&&!e.target.closest('[data-jz-editor-ui]')&&!e.target.children.length&&!e.target.matches('input,textarea,select,img,svg,path,script,style')){e.target.contentEditable='true';e.target.focus()}},true);
  doc.addEventListener('input',e=>{if(e.target.isContentEditable)this.pending.set('inline-text',()=>{})},true);
  doc.addEventListener('focusout',e=>{if(e.target.isContentEditable){e.target.removeAttribute('contenteditable');this.persist()}},true);
  doc.addEventListener('scroll',()=>this.updateTools(),true);doc.defaultView?.addEventListener('resize',()=>this.updateTools());
  const selected=this.selectionId&&doc.querySelector('[data-jz-import-id="'+CSS.escape(this.selectionId)+'"]');
  if(selected)this.pick(selected);else{this.selectionId=null;this.inspector()}
 }
 // Synchronous public API: commits pending fields/source without blur or recursion.
 flush(){this.gesture?.cancel?.();this.gesture=null;return this.persist()}
 persist(){
  if(this.persisting)return false;
  const doc=this.frame.contentDocument;if(!doc||doc!==this.boundDocument)return false;
  this.persisting=true;
  try{
   const next={...this.getData()},pending=[...this.pending.values()];this.pending.clear();
   for(const commit of pending)commit(next);
   ensureImportIds(doc.body);
   const copy=cleanImportedTree(doc.documentElement.cloneNode(true));
   copy.querySelectorAll('meta[http-equiv]').forEach(n=>n.remove());
   next.html='<!doctype html>'+copy.outerHTML;
   if(JSON.stringify(next)!==JSON.stringify(this.getData())){this.change(next);return true}
   return false;
  }finally{this.persisting=false}
 }
 pick(node){if(!node?.style||node.ownerDocument!==this.boundDocument||node.tagName==='HTML'||node.closest('[data-jz-editor-ui]'))return;if(this.pending.size)this.flush();if(this.node)this.node.removeAttribute('data-import-selected');
  this.node=node;this.selectionId=node.getAttribute('data-jz-import-id');node.setAttribute('data-import-selected','');this.inspector();this.updateTools();
 }
 clearPick(){this.flush();if(this.node)this.node.removeAttribute('data-import-selected');this.node=null;this.selectionId=null;this.inspector();this.updateTools()}
 updateTools(){const doc=this.frame.contentDocument,tools=this.tools,node=this.node;if(this.mode==='browse'||!doc||!tools||!node||!node.isConnected||node===doc.body){if(tools)tools.style.display='none';return}const rect=node.getBoundingClientRect(),width=tools.offsetWidth||150;tools.style.display='flex';tools.style.left=Math.max(doc.defaultView.scrollX+4,doc.defaultView.scrollX+rect.left+Math.min(0,rect.width-width))+'px';tools.style.top=Math.max(doc.defaultView.scrollY+4,doc.defaultView.scrollY+rect.top-42)+'px'}
 beginGesture(event,mode){const node=this.node,doc=this.frame.contentDocument,view=doc?.defaultView;if(this.mode==='browse'||!node||!doc||!view||node===doc.body)return;event.preventDefault();event.stopPropagation();event.currentTarget.setPointerCapture?.(event.pointerId);const rect=node.getBoundingClientRect(),[x,y]=parseTranslate(node.style.translate),start={clientX:event.clientX,clientY:event.clientY,x,y,width:rect.width,height:rect.height};const move=e=>{const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;if(mode==='move')node.style.translate=`${Math.round(start.x+dx)}px ${Math.round(start.y+dy)}px`;else{node.style.boxSizing='border-box';node.style.width=Math.max(16,Math.round(start.width+dx))+'px';node.style.height=Math.max(16,Math.round(start.height+dy))+'px'}this.updateTools()};const cancel=()=>{view.removeEventListener('pointermove',move);view.removeEventListener('pointerup',end);view.removeEventListener('pointercancel',end);this.gesture=null};const end=()=>{cancel();this.persist();this.inspector();this.note(mode==='move'?'元素位置已更新':'元素尺寸已更新')};this.gesture={mode,node,cancel};view.addEventListener('pointermove',move);view.addEventListener('pointerup',end,{once:true});view.addEventListener('pointercancel',end,{once:true})}
 duplicate(){
  const node=this.node;if(!node||node===this.boundDocument?.body)return;
  this.flush();const copy=cleanImportedTree(node.cloneNode(true));
  for(const n of [copy,...copy.querySelectorAll('*')]){n.removeAttribute('id');n.removeAttribute('data-jz-import-id')}
  node.after(copy);ensureImportIds(this.boundDocument.body);this.persist();this.pick(copy);return copy;
 }
 add(html){
  const doc=this.frame.contentDocument;if(!doc||doc!==this.boundDocument)return;
  this.flush();const template=doc.createElement('template');template.innerHTML=html;
  template.content.querySelectorAll('script,iframe,object,embed,base,meta,link,style').forEach(n=>n.remove());
  for(const n of template.content.querySelectorAll('*'))for(const attr of [...n.attributes])if(attr.name.startsWith('on')||['srcdoc','contenteditable'].includes(attr.name)||(['href','src','action','formaction'].includes(attr.name)&&!safeUrl(attr.value)))n.removeAttribute(attr.name);
  const first=template.content.firstElementChild;if(!first)return;
  let anchor=this.node?.isConnected?this.node:doc.body,position=this.insertPosition||'after';
  const containers='body,div,section,article,main,header,footer,nav,aside,figure,figcaption,li,td,th,form,fieldset,blockquote';
  if(anchor===doc.body){anchor.append(template.content)}
  else if(position==='inside'&&anchor.matches(containers)){anchor.append(template.content)}
  else{
   // Escalate past phrasing-only ancestors: never insert a heading/div/p inside a p/a/span.
   while(anchor.parentElement&&anchor.parentElement!==doc.body&&!anchor.parentElement.matches(containers))anchor=anchor.parentElement;
   if(position==='before')anchor.before(template.content);else anchor.after(template.content);
  }
  ensureImportIds(doc.body);this.persist();this.pick(first);first.scrollIntoView?.({block:'center'});return first;
 }
 inspector(){
  const node=this.node, panel=this.panel;
  this.selectionChange?.(node);
  if(this.pending.size)this.flush();
  panel.replaceChildren();
  if(node){
   const crumbs=document.createElement('nav');crumbs.className='import-breadcrumbs';crumbs.setAttribute('aria-label','元素祖先路径');
   const ancestors=[];for(let parent=node;parent&&parent.tagName!=='HTML';parent=parent.parentElement)ancestors.unshift(parent);
   for(const ancestor of ancestors){const item=document.createElement('button');item.type='button';item.textContent=ancestor.tagName.toLowerCase()+(ancestor.id?' #'+ancestor.id:'');item.setAttribute('aria-current',ancestor===node?'location':'false');item.addEventListener('click',()=>this.pick(ancestor));crumbs.append(item)}
   panel.append(crumbs);
  }

  const title=document.createElement('h3');
  title.textContent=node ? node.tagName.toLowerCase()+(node.id?' #'+node.id:'') : '页面属性';
  title.className='import-selection-title';
  panel.append(title);
  if(!node){
   const tip=document.createElement('p');
   tip.className='import-empty';
   tip.textContent='选择画布中的元素，在这里修改文字、样式和布局。';
   panel.append(tip);
  }

  const sections={};
  const navigation=document.createElement('div');
  navigation.className='import-inspector-tabs';
  navigation.setAttribute('role','group');
  navigation.setAttribute('aria-label','属性分类');
  panel.append(navigation);
  const tabs=node ? {content:'内容',style:'样式',layout:'布局',page:'页面'} : {page:'页面'};
  const selectedTab=node && tabs[this.inspectorSection] ? this.inspectorSection : node ? 'content' : 'page';
  const showSection=name=>{
   this.inspectorSection=node ? name : this.inspectorSection;
   for(const [key,section] of Object.entries(sections))section.hidden=key!==name;
   for(const tab of navigation.children)tab.setAttribute('aria-pressed',String(tab.dataset.section===name));
  };
  for(const [key,label] of Object.entries(tabs)){
   const control=document.createElement('button');
   control.type='button';
   control.textContent=label;
   control.dataset.section=key;
   control.addEventListener('click',()=>showSection(key));
   navigation.append(control);
   const section=document.createElement('div');
   section.className='import-inspector-section';
   sections[key]=section;
   panel.append(section);
  }
  navigation.hidden=!node;
  showSection(selectedTab);

  let p=sections.page;
  const button=(text,run)=>{
   const action=document.createElement('button');
   action.type='button';
   action.textContent=text;
   action.className='reset-layout-btn';
   action.addEventListener('click',run);
   p.append(action);
  };
  const field=(name,value,apply,type='text',choices=[])=>{
   const label=document.createElement('label');
   label.className='field';
   const span=document.createElement('span');
   span.textContent=name;
   const input=document.createElement(type==='textarea'?'textarea':type==='select'?'select':'input');
   if(type==='textarea')input.rows=3;
   else if(type==='select')for(const choice of choices){const option=document.createElement('option');option.value=choice;option.textContent=choice||'继承 / 默认';input.append(option)}
   else input.type=type;
   input.value=value??'';input.setAttribute('aria-label',name);
   const preview=()=>{const valid=apply(input.value)!==false;input.setAttribute('aria-invalid',String(!valid));this.pending.set(input,()=>{});this.updateTools()};
   input.addEventListener('input',preview);
   input.addEventListener('change',()=>{preview();this.persist()});
   label.append(span,input);
   p.append(label);
  };
  const data=this.getData();const toggle=document.createElement('label');const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=data.includeScripts;checkbox.addEventListener('change',()=>this.change({...this.getData(),includeScripts:checkbox.checked}));toggle.append(checkbox,' 我确认文件可信，导出时恢复原始 JavaScript');if(data.scripts?.length||data.handlers?.length)p.append(toggle);
  if(data.warnings?.length){const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='导入提示（'+data.warnings.length+'）';details.append(summary);data.warnings.forEach(w=>{const line=document.createElement('p');line.textContent=w;details.append(line)});p.append(details)}
  if(node){
   p=sections.content;
   if(!node.matches('img,input,textarea,select,svg,path,video,canvas')){
    if(!node.children.length)field('文字内容',node.textContent,v=>node.textContent=v,'textarea');
    else for(const fragment of importedTextFragments(node))field(fragment.label,fragment.node.textContent,v=>fragment.node.textContent=v,'textarea');
   }
   field('提示 title',node.getAttribute('title')||'',v=>{if(v)node.setAttribute('title',v);else node.removeAttribute('title')});
   field('无障碍标签',node.getAttribute('aria-label')||'',v=>{if(v)node.setAttribute('aria-label',v);else node.removeAttribute('aria-label')});
   const urlField=(label,attr)=>field(label,node.getAttribute(attr)||'',v=>{if(!safeUrl(v))return false;if(v)node.setAttribute(attr,v);else node.removeAttribute(attr)});
   if(node.tagName==='A'){
    urlField('链接地址','href');
    field('打开方式 target',node.getAttribute('target')||'',v=>{if(v)node.setAttribute('target',v);else node.removeAttribute('target');if(v==='_blank'){const rel=new Set((node.getAttribute('rel')||'').split(/\s+/).filter(Boolean));rel.add('noopener');rel.add('noreferrer');node.setAttribute('rel',[...rel].join(' '))}},'select',['','_self','_blank','_parent','_top']);
    field('链接关系 rel',node.getAttribute('rel')||'',v=>{const rel=new Set(v.split(/\s+/).filter(Boolean));if(node.target==='_blank'){rel.add('noopener');rel.add('noreferrer')}node.setAttribute('rel',[...rel].join(' '))});
   }
   if(node.tagName==='IMG')urlField('图片 URL（编辑模式仅显示内嵌图片）','src');
   if(node.tagName==='IMG'){field('图片说明',node.alt,v=>node.alt=v);const upload=document.createElement('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp,image/gif';upload.setAttribute('aria-label','替换导入图片');upload.addEventListener('change',async()=>{const file=upload.files[0];if(!file||file.size>1024*1024||!/^image\/(png|jpeg|webp|gif)$/.test(file.type))return this.note('请选择 1MB 以内的 JPG、PNG、WebP 或 GIF');try{node.src=await dataUrl(file);this.persist()}catch{this.note('图片读取失败')}});p.append(upload)}
   if(!p.childElementCount){const hint=document.createElement('p');hint.textContent='这是一个容器。点选其中的文字或图片来编辑内容，或切换到样式和布局调整容器。';p.append(hint);}
   p=sections.layout;
   if(typeof node.className==='string'){field('元素 ID',node.id||'',v=>node.id=/^[A-Za-z][\w:.-]{0,79}$/.test(v)?v:'');field('类名（空格分隔）',node.className,v=>node.className=v.split(/\s+/).filter(name=>/^-?[_A-Za-z]+[_A-Za-z0-9-]*$/.test(name)).slice(0,20).join(' '))}
   const [offsetX,offsetY]=parseTranslate(node.style.translate);field('X 位移（px）',offsetX,v=>{const [,y]=parseTranslate(node.style.translate);if(Number.isFinite(+v)){node.style.translate=`${+v}px ${y}px`;this.updateTools()}},'number');field('Y 位移（px）',offsetY,v=>{const [x]=parseTranslate(node.style.translate);if(Number.isFinite(+v)){node.style.translate=`${x}px ${+v}px`;this.updateTools()}},'number');
   const cssField=(label,key)=>field(label,node.style.getPropertyValue(key),v=>{v=v.trim();if(v&&/^-?(?:\d+\.?\d*|\.\d+)$/.test(v))v+='px';if(v&&!CSS.supports(key,v))return false;if(v)node.style.setProperty(key,v);else node.style.removeProperty(key)});
   for(const [label,key] of [['宽度（px / % / auto）','width'],['高度（px / % / auto）','height'],['最小宽度','min-width'],['最大宽度','max-width'],['最小高度','min-height'],['外边距（支持 auto）','margin'],['间距 gap','gap']])cssField(label,key);
   for(const [label,key,choices] of [
    ['显示 display','display',['','block','inline','inline-block','flex','inline-flex','grid','none']],
    ['Flex 方向','flex-direction',['','row','column','row-reverse','column-reverse']],
    ['Flex 换行','flex-wrap',['','nowrap','wrap','wrap-reverse']],
    ['主轴对齐','justify-content',['','flex-start','center','flex-end','space-between','space-around','space-evenly']],
    ['交叉轴对齐','align-items',['','stretch','flex-start','center','flex-end','baseline']],
    ['自身对齐','align-self',['','auto','stretch','flex-start','center','flex-end']],
    ['定位 position','position',['','static','relative','absolute','fixed','sticky']],
    ['溢出 overflow','overflow',['','visible','hidden','auto','scroll']]
   ])field(label,node.style.getPropertyValue(key),v=>{if(v)node.style.setProperty(key,v);else node.style.removeProperty(key)},'select',choices);
   field('Flex 比例（如 1 1 auto）',node.style.flex,v=>{if(v&&!CSS.supports('flex',v))return false;node.style.flex=v});
   field('层级 z-index',node.style.zIndex||'',v=>{
    node.style.zIndex=v===''?'':String(Math.max(-999999,Math.min(999999,Math.round(+v)||0)));
   },'number');
   p=sections.style;
   for(const [label,key] of [['字号（支持 rem）','font-size'],['内边距','padding'],['圆角','border-radius'],['行高','line-height'],['边框','border']]){
    if(key==='line-height')field(label,node.style.lineHeight,v=>{if(v&&!CSS.supports(key,v))return false;node.style.lineHeight=v});else cssField(label,key);
   }
   field('字重',node.style.fontWeight,v=>{if(v&&!CSS.supports('font-weight',v))return false;node.style.fontWeight=v});
   field('文本对齐',node.style.textAlign,v=>node.style.textAlign=v,'select',['','left','center','right','justify']);
   field('透明度（0–100）',node.style.opacity===''?100:Math.round(Number(node.style.opacity)*100),v=>{
    if(Number.isFinite(+v))node.style.opacity=Math.max(0,Math.min(100,+v))/100;
   },'number');
   for(const [label,key] of [['文字颜色','color'],['背景颜色','backgroundColor']])field(label,node.style[key]||'',v=>{if(!v||CSS.supports(key==='backgroundColor'?'background-color':key,v))node.style[key]=v});
   p=sections.layout;
   if(node!==this.frame.contentDocument.body){button('置于顶层（同一容器）',()=>{setElementLayer(node,true);this.persist();this.inspector();this.updateTools();this.note('元素已置于当前容器顶层')});button('置于底层（同一容器）',()=>{setElementLayer(node,false);this.persist();this.inspector();this.updateTools();this.note('元素已置于当前容器底层')});button('重置位置与尺寸',()=>{node.style.translate='';node.style.width='';node.style.height='';this.persist();this.inspector();this.updateTools()});button('选中父容器',()=>this.pick(node.parentElement));button('上移一层',()=>{if(node.previousElementSibling){node.parentElement.insertBefore(node,node.previousElementSibling);this.persist();this.updateTools()}});button('下移一层',()=>{if(node.nextElementSibling){node.parentElement.insertBefore(node.nextElementSibling,node);this.persist();this.updateTools()}});button('复制元素',()=>this.duplicate());button('删除元素（可撤销）',()=>{node.remove();this.node=null;this.persist();this.inspector();this.updateTools()})}
  }
  if(node){
   p=sections.content;
   const children=[...node.children].filter(child=>!child.matches('[data-jz-editor-ui]'));
   if(children.length){const heading=document.createElement('h4');heading.textContent='子元素（'+children.length+'）';p.append(heading);const list=document.createElement('div');list.className='import-child-list';
    for(const [index,child] of children.entries()){const action=document.createElement('button');action.type='button';action.textContent=(index+1)+'. '+child.tagName.toLowerCase()+(child.id?' #'+child.id:'')+' · '+(child.getAttribute('alt')||child.textContent.trim()).slice(0,32);action.addEventListener('click',()=>this.pick(child));list.append(action)}p.append(list);
   }
  }
  p=sections.page;
  field('新元素插入位置',this.insertPosition||'after',v=>this.insertPosition=v,'select',['after','before','inside']);
  const insertHint=document.createElement('p');insertHint.className='import-help';insertHint.textContent='after：选中元素后；before：选中元素前；inside：容器末尾。文字容器自动改为外侧插入，未选择时添加到页面末尾。';p.append(insertHint);
  button('＋ 添加容器',()=>this.add('<section style="padding:24px"><h2>新区域</h2><p>区域内容</p></section>'));
  button('＋ 添加图片',()=>this.add('<img alt="请替换图片" width="240" height="160">'));
  button('＋ 添加标题',()=>this.add('<h2>新标题</h2>'));button('＋ 添加正文',()=>this.add('<p>在这里填写介绍文字。</p>'));button('＋ 添加链接按钮',()=>this.add('<a href="#" style="display:inline-block;padding:12px 20px;background:#14243b;color:white;border-radius:8px">了解更多</a>'));
  const source=document.createElement('details'),summary=document.createElement('summary');summary.textContent='高级：编辑 CSS / JS 源码';source.append(summary);p.append(source);
  const sourceField=(title,value,preview,commit=()=>{})=>{const label=document.createElement('label');label.className='field';const span=document.createElement('span');span.textContent=title;const area=document.createElement('textarea');area.rows=8;area.spellcheck=false;area.value=value;area.setAttribute('aria-label',title);const update=()=>{preview(area.value);const value=area.value;this.pending.set(area,next=>commit(next,value))};area.addEventListener('input',update);area.addEventListener('change',()=>{update();this.persist()});label.append(span,area);source.append(label)};
  if(this.boundDocument===this.frame.contentDocument)this.boundDocument.querySelectorAll('style:not([data-jz-editor-ui])').forEach((style,i)=>sourceField('CSS '+(i+1)+(style.media?' · '+style.media:''),style.textContent,value=>style.textContent=value));
  (data.scripts||[]).forEach((script,i)=>sourceField('JS '+(i+1)+(script.src?' · 缺少文件 '+script.src:'（编辑时不执行）'),script.code,()=>{},(next,value)=>{next.scripts=next.scripts.map((saved,index)=>index===i?{...saved,code:value,src:''}:saved)}));
 }
}
