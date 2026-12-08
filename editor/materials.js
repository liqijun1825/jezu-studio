// Trusted, local, dependency-free building blocks. Each insertion receives fresh IDs.
export const materialCatalog = [
  ['breadcrumbs','内容','›','面包屑导航','<nav aria-label="面包屑" class="jz-row"><a href="#home">首页</a><span>›</span><a href="#projects">项目</a><span>› 当前页面</span></nav>'],
  ['checklist','内容','✓','优势清单','<h3>你将获得什么</h3><ul class="jz-checklist"><li>清晰的项目介绍</li><li>可复用的展示模块</li><li>适合手机阅读的布局</li></ul>'],
  ['sectiontitle','内容','Aa','栏目标题','<header><p class="section-kicker">EXPLORE MORE</p><h2>在这里介绍这一栏的内容</h2><p>添加简短说明，让访客更容易理解。</p></header>'],
  ['articlecard','模块','▤','文章摘要','<article><p>项目动态 · 请填写日期</p><h2>这里是文章标题</h2><p>用两三句话概括文章内容，帮助读者快速了解重点。</p><a href="#article">阅读全文 →</a></article>'],
  ['downloadcard','模块','⇩','资料下载卡','<article class="jz-notice"><h3>项目介绍文档</h3><p>填写资料名称、文件格式与大小，再设置真实下载链接。</p><a href="#download">获取资料</a></article>'],
  ['schedule','模块','◷','活动日程','<h2>活动日程</h2><div class="jz-stack"><article><strong>09:00 · 签到</strong><p>填写活动地点与准备事项。</p></article><article><strong>10:00 · 项目分享</strong><p>填写分享主题和嘉宾信息。</p></article><article><strong>14:00 · 交流讨论</strong><p>介绍互动环节安排。</p></article></div>'],
  ['comparison','模块','⇄','方案对比','<h2>选择合适的方案</h2><div class="jz-table-wrap"><table><thead><tr><th>对比项目</th><th>基础方案</th><th>进阶方案</th></tr></thead><tbody><tr><td>适合人群</td><td>个人展示</td><td>团队项目</td></tr><tr><td>主要内容</td><td>简介与作品</td><td>成果与资源</td></tr></tbody></table></div>'],
  ['resources','模块','↗','资源链接组','<h3>相关资源</h3><ul><li><a href="#guide">使用指南</a></li><li><a href="#report">项目报告</a></li><li><a href="#contact">联系团队</a></li></ul>'],
  ['splitintro','布局','◫','图文介绍','<div class="plain-columns"><div class="placeholder-image web-node" data-type="image" data-label="介绍图片">选中并上传展示图片</div><article><h2>把项目故事讲清楚</h2><p>描述项目背景、解决的问题和你的方案。</p><a href="#details">了解详情</a></article></div>'],
  ['metricgrid','模块','№','指标卡片组','<h2>项目数据</h2><p>以下为占位，请替换为已核实的数据。</p><div class="jz-grid">'+['服务人数','实践场次','合作机构','项目成果'].map(label=>`<article><h3>待填写</h3><p>${label}</p></article>`).join('')+'</div>'],
  ['profile','模块','◎','成员介绍卡','<article><div class="placeholder-image web-node" data-type="image" data-label="成员照片">上传成员照片</div><h3>成员姓名</h3><p>职务或专业方向</p><p>填写个人介绍、分工与相关经验。</p><a href="mailto:hello@example.com">联系成员</a></article>'],
  ['announcement','模块','!','公告横幅','<aside class="jz-notice"><strong>最新公告</strong><p>在这里填写报名时间、活动提醒或项目进展。</p><a href="#announcement">查看公告详情</a></aside>'],
  ['list','内容','☷','项目列表','<ul><li>介绍项目的核心价值</li><li>展示已经完成的成果</li><li>邀请访客了解更多</li></ul>'],
  ['steps','内容','①','步骤说明','<ol><li>选择适合的模板</li><li>替换文字与图片</li><li>检查并导出网站</li></ol>'],
  ['notice','内容','ⓘ','提示通知','<aside class="jz-notice"><strong>温馨提示</strong><p>请在这里填写需要访客关注的信息。</p></aside>'],
  ['table','内容','▦','数据表格','<div class="jz-table-wrap"><table><caption>项目计划（示例）</caption><thead><tr><th>阶段</th><th>任务</th><th>状态</th></tr></thead><tbody><tr><td>调研</td><td>用户访谈</td><td>进行中</td></tr><tr><td>验证</td><td>原型测试</td><td>待开始</td></tr></tbody></table></div>'],
  ['progress','内容','▰','进度条','<div><p>项目完成进度</p><progress value="60" max="100" aria-label="项目完成进度">60%</progress></div>'],
  ['details','内容','⌄','折叠问答','<details open><summary>这里填写一个常见问题</summary><p>这里填写详细解答。预览和导出后可点击展开或收起。</p></details>'],
  ['code','内容','{}','代码说明','<pre><code>这里填写代码示例或使用说明</code></pre>'],
  ['textarea','表单','≡','多行输入','<label>留言内容<textarea placeholder="分享你的想法" rows="4"></textarea></label>'],
  ['select','表单','⌄','下拉选择','<label>感兴趣的方向<select><option>产品设计</option><option>技术研发</option><option>市场运营</option></select></label>'],
  ['checkbox','表单','☑','勾选项','<label><input type="checkbox"> 我希望收到项目更新</label>'],
  ['email','表单','@','邮箱输入','<label>邮箱地址<input type="email" placeholder="you@example.com" autocomplete="email"></label>'],
  ['date','表单','▣','日期选择','<label>选择日期<input type="date"></label>'],
  ['row','布局','↔','横向排列','<div class="jz-row"><p>左侧内容</p><p>中间内容</p><p>右侧内容</p></div>'],
  ['stack','布局','↕','纵向排列','<div class="jz-stack"><h3>内容标题</h3><p>内容自动纵向排列，适合手机展示。</p><a href="#">了解更多</a></div>'],
  ['fourgrid','布局','▦','四栏卡片','<div class="jz-grid">'+[1,2,3,4].map(i=>`<article><h3>亮点 ${i}</h3><p>在这里介绍这个亮点。</p></article>`).join('')+'</div>'],
  ['timeline','模块','⋮','项目时间线','<h2>我们的项目历程</h2><ol class="jz-timeline"><li><strong>第一阶段 · 发现问题</strong><p>描述调研与洞察。</p></li><li><strong>第二阶段 · 验证方案</strong><p>描述测试与迭代。</p></li><li><strong>第三阶段 · 成果展示</strong><p>填写真实成果，不使用虚构数据。</p></li></ol>'],
  ['testimonial','模块','“','评价卡片','<blockquote><p>在这里填写经过授权的真实评价。</p><cite>评价者姓名 · 身份</cite></blockquote>'],
  ['partners','模块','◇','合作伙伴','<h2>合作伙伴</h2><p>请替换为已确认合作的机构。</p><div class="jz-row"><strong>机构名称一</strong><strong>机构名称二</strong><strong>机构名称三</strong></div>'],
  ['gallery','模块','▧','作品相册','<h2>作品展示</h2><div class="jz-gallery">'+[1,2,3].map(i=>`<figure><div class="placeholder-image web-node" data-type="image" data-label="作品图片 ${i}">选中后上传图片</div><figcaption>作品 ${i} · 点击修改说明</figcaption></figure>`).join('')+'</div>'],
  ['cta','模块','↗','行动横幅','<div class="jz-banner"><h2>让更多人了解你的项目</h2><p>用一句话说明访客下一步可以做什么。</p><a href="mailto:hello@example.com" class="site-btn">联系团队</a></div>'],
  ['tags','内容','#','标签组','<div class="jz-row"><span class="plain-badge">产品设计</span><span class="plain-badge">项目实践</span><span class="plain-badge">技术探索</span></div>'],
  ['contactcard','模块','✉','联系名片','<h3>联系团队</h3><address><p>组织与团队名称</p><a href="mailto:hello@example.com">hello@example.com</a><p>填写公开办公地址</p></address>']
].map(([key,category,icon,name,html])=>({key,category,icon,name,html}));

export function createMaterial(key, nextId) {
  const item=materialCatalog.find(item=>item.key===key);
  if(!item) throw new Error('未知素材');
  return `<section class="jz-material web-node" data-id="${nextId()}" data-type="section" data-label="${item.name}">${item.html}</section>`;
}
export function normalizeEditable(root,nextId){
  const used=new Set();
  root.querySelectorAll('.web-node,h1,h2,h3,h4,p,li,summary,figcaption,td,th,caption,cite,address,a,strong,code,label,progress,article,.feature-grid,.jz-grid,.jz-gallery,.jz-row,.jz-stack').forEach(node=>{
    if(node.closest('[data-type="image"]')!==null && !node.matches('[data-type="image"]'))return;
    node.classList.add('web-node');
    if(!node.dataset.id||used.has(node.dataset.id))node.dataset.id=nextId();
    used.add(node.dataset.id);
    node.dataset.type ||= node.tagName==='A'?'button':node.children.length?'section':'text';
    node.dataset.label ||= node.tagName==='A'?'链接':node.textContent.trim().slice(0,16)||'内容';
  });
}
export const materialCss = `
.feature-grid,.jz-grid,.jz-gallery,.plain-columns{min-width:0}.feature-grid>*,.jz-grid>*,.jz-gallery>*,.plain-columns>*{min-width:0;overflow-wrap:anywhere}
.jz-grid-card{padding:22px;border:1px solid #e1e7ee;border-radius:12px;background:#f5f9f8}.jz-grid-card .placeholder-image{margin:0 0 16px;width:100%;height:180px}.jz-grid-card h3{margin:0 0 12px}.jz-checklist{list-style:'✓  ';padding-left:22px}.jz-checklist li{padding:8px}
.jz-material{margin:24px;padding:28px;border:1px solid #e1e7ee;border-radius:16px;color:#162033;background:#fff;line-height:1.7;min-width:0}
.jz-material h2,.jz-material h3{margin-top:0}.jz-material p{margin:10px 0}.jz-material a{color:#147c65}.jz-material .site-btn{color:#fff}
.jz-notice{padding:20px;background:#e8fbf5;border-left:4px solid #168b6f;border-radius:8px}.jz-table-wrap{overflow:auto}.jz-material table{width:100%;border-collapse:collapse}.jz-material th,.jz-material td{border:1px solid #dce3eb;padding:12px;text-align:left}.jz-material th{background:#f1f5f9}.jz-material caption{text-align:left;font-weight:700;margin-bottom:12px}
.jz-material progress{width:100%;height:20px;accent-color:#168b6f}.jz-material details{padding:18px;background:#f5f8fa;border-radius:10px}.jz-material summary{cursor:pointer;font-weight:700}.jz-material pre{white-space:pre-wrap;background:#14243b;color:#ddf8ef;padding:20px;border-radius:12px}
.jz-material label{display:block}.jz-material input:not([type=checkbox]),.jz-material select,.jz-material textarea{display:block;width:100%;padding:12px;border:1px solid #bbc8d6;border-radius:8px;font:inherit;background:white}.jz-material input[type=checkbox]{width:18px;height:18px;accent-color:#168b6f}
.jz-row{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}.jz-stack{display:flex;flex-direction:column;gap:16px}.jz-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.jz-grid article{padding:20px;background:#f3f8f7;border-radius:12px}.jz-timeline{border-left:2px solid #27d6aa;padding-left:26px}.jz-timeline li{padding:10px}.jz-gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.jz-gallery figure{margin:0;min-width:0}.jz-gallery .placeholder-image{margin:0;height:200px}.jz-gallery figcaption{padding:10px}.jz-banner{padding:30px;background:#13263c;color:white;border-radius:12px}
@media(max-width:900px){.jz-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:560px){.jz-grid,.jz-gallery{grid-template-columns:1fr}.jz-material{margin:16px;padding:20px}}
`;
