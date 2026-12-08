export const GRID_SELECTOR='.jz-grid,.jz-gallery,.feature-grid,.plain-columns';
export const gridColumns=value=>`repeat(${Math.max(1,Math.min(6,Math.round(Number(value)||1)))}, minmax(0, 1fr))`;
export function resolveGrid(node){return node?.closest(GRID_SELECTOR)||node?.querySelector(GRID_SELECTOR)||null}
export function createGridCard(kind='text'){
  const article=document.createElement('article');article.className='jz-grid-card web-node';article.dataset.type='section';article.dataset.label='网格卡片';
  if(kind==='image'){const image=document.createElement('div');image.className='placeholder-image web-node';image.dataset.type='image';image.dataset.label='卡片图片';image.textContent='选中后上传图片';article.append(image)}
  const title=document.createElement('h3');title.textContent='新卡片标题';const copy=document.createElement('p');copy.textContent='在这里填写这张卡片的介绍。';article.append(title,copy);return article;
}
export function renderGridControls(host,node,{device,setStyle,commit,select,normalize,nextId,reset}){
 const grid=resolveGrid(node);host.hidden=!grid;host.replaceChildren();if(!grid)return;
 const heading=document.createElement('strong');heading.textContent='网格设置 · '+({desktop:'桌面',tablet:'平板',mobile:'手机'}[device]);host.append(heading);
 const help=document.createElement('p');help.className='grid-help';help.textContent='列数决定每行数量，卡片会自动换行。文字可直接选中编辑。';host.append(help);
 const locked=grid.dataset.locked==='true';
 const number=(name,value,min,max,apply)=>{const label=document.createElement('label');label.className='field';const span=document.createElement('span');span.textContent=name;const input=document.createElement('input');Object.assign(input,{type:'number',min:String(min),max:String(max),step:'1',value:String(value),disabled:locked});input.addEventListener('input',()=>{if(input.value===''||!Number.isFinite(input.valueAsNumber))return;apply(Math.max(min,Math.min(max,input.valueAsNumber)));commit()});label.append(span,input);host.append(label)};
 const style=getComputedStyle(grid);
 number('每行卡片数',style.gridTemplateColumns.split(' ').length,1,6,v=>setStyle(grid,'gridTemplateColumns',gridColumns(v)));
 number('横向间距',parseFloat(style.columnGap)||0,0,120,v=>setStyle(grid,'columnGap',v+'px'));
 number('纵向间距',parseFloat(style.rowGap)||0,0,120,v=>setStyle(grid,'rowGap',v+'px'));
 const button=(name,action,parent=host,disabled=locked)=>{const b=document.createElement('button');b.type='button';b.className='reset-layout-btn';b.textContent=name;b.disabled=disabled;b.addEventListener('click',action);parent.append(b);return b};
 button('选中整个网格',()=>select(grid),host,false);
 if(device!=='desktop')button('恢复网格继承设置',()=>{reset(grid);commit()});
 const add=document.createElement('div');add.className='grid-actions';host.append(add);
 for(const [kind,label] of [['text','＋ 文字卡片'],['image','＋ 图文卡片']])button(label,()=>{const card=createGridCard(kind);grid.append(card);normalize(grid,nextId);commit();select(card)},add,locked||grid.children.length>=60);
 const list=document.createElement('div');list.className='grid-item-list';host.append(list);
 Array.from(grid.children).forEach((item,index)=>{
  const row=document.createElement('div');row.className='grid-item-row';const name=(item.querySelector('h1,h2,h3,h4')?.textContent||item.dataset.label||item.textContent||'卡片').trim().slice(0,24);
  button((index+1)+'. '+name,()=>{select(item);item.scrollIntoView({block:'nearest'})},row,false);
  button('↑',()=>{item.previousElementSibling.before(item);commit();select(item)},row,locked||index===0).setAttribute('aria-label','上移卡片 '+(index+1));
  button('↓',()=>{item.nextElementSibling.after(item);commit();select(item)},row,locked||index===grid.children.length-1).setAttribute('aria-label','下移卡片 '+(index+1));
  button('复制',()=>{const copy=item.cloneNode(true);[copy,...copy.querySelectorAll('*')].forEach(n=>{n.removeAttribute('id');n.classList.remove('selected');if(n.dataset.id)n.dataset.id=nextId()});item.after(copy);normalize(grid,nextId);commit();select(copy)},row,locked||grid.children.length>=60);
  button('删除',()=>{if(!confirm('删除这张卡片及其内容？可通过撤销恢复。'))return;item.remove();commit();select(grid)},row,locked||item.dataset.locked==='true');
  list.append(row);
 });
 if(!grid.children.length){const hint=document.createElement('p');hint.textContent='网格为空，点击上方按钮添加第一张卡片。';host.append(hint)}
}
