/**
 * 界筑可视化编辑器内置整页模板、基础元素与业务模块工厂。
 */

export function starterTemplate(nextId) {
  return `<section class="hero-section web-node" data-label="首屏" data-type="section" data-id="${nextId()}"><div><p class="hero-kicker">PROJECT SHOWCASE</p><h1 class="hero-title web-node" data-label="主标题" data-type="heading" data-id="${nextId()}">从一个想法，<br>到一场真实改变</h1><p class="hero-copy web-node" data-label="介绍文字" data-type="text" data-id="${nextId()}">让创作者与团队快速搭建项目展示网站，连接产品、成果与更多可能。</p><a class="site-btn web-node" data-label="行动按钮" data-type="button" data-id="${nextId()}" href="#highlights">了解项目</a></div><div class="hero-visual web-node" data-label="展示卡片" data-type="card" data-id="${nextId()}"><div class="visual-top"><i></i><i></i><i></i></div><div class="visual-line short"></div><div class="visual-line"></div><div class="visual-card-row"><div class="visual-card"></div><div class="visual-card"></div></div></div></section><section id="highlights" class="section-block web-node" data-label="项目亮点" data-type="section" data-id="${nextId()}"><p class="section-kicker">PROJECT VALUE</p><h2 class="section-title web-node" data-label="栏目标题" data-type="heading" data-id="${nextId()}">把复杂的搭建过程，拆成清晰的每一步</h2><div class="feature-grid"><article class="feature-card web-node" data-label="亮点卡片" data-type="card" data-id="${nextId()}"><h3>快速验证</h3><p>用轻量工具与真实反馈判断创意价值。</p></article><article class="feature-card web-node" data-label="亮点卡片" data-type="card" data-id="${nextId()}"><h3>高效协作</h3><p>连接技能互补的伙伴，协同推进项目。</p></article><article class="feature-card web-node" data-label="亮点卡片" data-type="card" data-id="${nextId()}"><h3>独立交付</h3><p>一键导出静态前端文件，灵活部署上线。</p></article></div></section>`;
}

export function portfolioTemplate(nextId) {
  return `<section class="hero-section web-node" data-label="作品集首屏" data-type="section" data-id="${nextId()}" style="background:linear-gradient(135deg,#fff8f2,#ffe8d8)"><div><p class="hero-kicker">PORTFOLIO</p><h1 class="hero-title web-node" data-label="作品集标题" data-type="heading" data-id="${nextId()}">你好，我用设计<br>讲有温度的故事</h1><p class="hero-copy web-node" data-label="个人简介" data-type="text" data-id="${nextId()}">专注品牌与数字体验，把观察、想象与清晰的表达放进每一件作品。</p></div><div class="placeholder-image web-node" data-label="个人照片" data-type="image" data-id="${nextId()}">上传你的作品图片</div></section>`;
}

export function researchTemplate(nextId) {
  return `<section class="hero-section web-node" data-label="方案首屏" data-type="section" data-id="${nextId()}" style="background:linear-gradient(135deg,#f2f8ff,#edfff8)"><div><p class="hero-kicker">SOLUTION OVERVIEW</p><h1 class="hero-title">让核心方案<br>被清晰理解</h1><p class="hero-copy">用问题、方法、数据与应用场景，完整呈现项目价值与落地进展。</p><a class="site-btn" href="#results">查看核心方案</a></div><div class="plain-stats"><strong>03</strong><span>核心业务模块</span></div></section><section class="section-block" id="results"><p class="section-kicker">KEY CAPABILITIES</p><h2 class="section-title">从真实问题出发</h2><div class="feature-grid"><article class="feature-card"><h3>问题背景</h3><p>说明业务背景、现状与目标。</p></article><article class="feature-card"><h3>技术路线</h3><p>展示方法、实现流程与关键特性。</p></article><article class="feature-card"><h3>成果应用</h3><p>填写产品原型、关键指标或落地场景。</p></article></div></section>`;
}

export function communityTemplate(nextId) {
  return `<section class="hero-section web-node" data-label="故事首屏" data-type="section" data-id="${nextId()}" style="background:linear-gradient(135deg,#fff9ec,#effff8)"><div><p class="hero-kicker">BRAND STORY</p><h1 class="hero-title">走进现场，<br>回应真实需求</h1><p class="hero-copy">记录调研、行动与持续影响，让项目成果可看见、可验证、可传播。</p><a class="site-btn" href="#impact">了解项目影响</a></div><div class="hero-visual"><div class="visual-line short"></div><div class="visual-line"></div><div class="visual-card-row"><div class="visual-card"></div><div class="visual-card"></div></div></div></section><section class="section-block" id="impact"><p class="section-kicker">OUR IMPACT</p><h2 class="section-title">每一步都留下真实证据</h2><div class="feature-grid"><article class="feature-card"><h3>一线调研</h3><p>填写调研对象、时间与核心洞察。</p></article><article class="feature-card"><h3>落地行动</h3><p>说明团队如何持续推进与解决问题。</p></article><article class="feature-card"><h3>持续反馈</h3><p>展示已经核实的成果与后续计划。</p></article></div></section>`;
}

export function eventTemplate(nextId) {
  return `<section class="hero-section web-node" data-label="活动首屏" data-type="section" data-id="${nextId()}" style="background:linear-gradient(135deg,#f1f3ff,#f3fff9)"><div><p class="hero-kicker">FEATURED EVENT</p><h1 class="hero-title">把有趣的人，<br>聚在同一个现场</h1><p class="hero-copy">填写活动主题、时间、地点和参与方式，让报名信息一目了然。</p><a class="site-btn" href="#schedule">查看活动安排</a></div><div class="plain-card"><h3>活动信息</h3><p>日期：请填写</p><p>地点：请填写</p><p>名额：请填写</p></div></section><section class="section-block" id="schedule"><p class="section-kicker">EVENT SCHEDULE</p><h2 class="section-title">活动流程</h2><div class="feature-grid"><article class="feature-card"><h3>01 · 签到</h3><p>填写签到时间与注意事项。</p></article><article class="feature-card"><h3>02 · 分享</h3><p>填写嘉宾与主题内容。</p></article><article class="feature-card"><h3>03 · 交流</h3><p>填写互动与自由交流安排。</p></article></div></section>`;
}

export const templateFactories = {
  startup: starterTemplate,
  portfolio: portfolioTemplate,
  research: researchTemplate,
  community: communityTemplate,
  event: eventTemplate
};

export function createBlockFactories(nextId) {
  return {
    heading: () => `<h2 class="plain-heading web-node" data-label="标题" data-type="heading" data-id="${nextId()}">这是一个清晰有力的标题</h2>`,
    text: () => `<p class="plain-text web-node" data-label="正文" data-type="text" data-id="${nextId()}">在这里输入一段介绍文字。双击文字可以直接编辑。</p>`,
    button: () => `<a class="plain-button web-node" data-label="按钮" data-type="button" data-id="${nextId()}" href="#">了解更多</a>`,
    image: () => `<div class="placeholder-image web-node" data-label="图片" data-type="image" data-id="${nextId()}">点击选中，然后上传照片</div>`,
    card: () => `<article class="plain-card web-node" data-label="内容卡片" data-type="card" data-id="${nextId()}"><h3>卡片标题</h3><p>用简短文字介绍这一项内容。</p></article>`,
    divider: () => `<div class="plain-divider web-node" data-label="分割线" data-type="divider" data-id="${nextId()}"></div>`,
    badge: () => `<span class="plain-badge web-node" data-label="标签" data-type="text" data-id="${nextId()}">精选推荐</span>`,
    icon: () => `<div class="plain-icon web-node" data-label="图标" data-type="text" data-id="${nextId()}">✦</div>`,
    quote: () => `<blockquote class="plain-quote web-node" data-label="引用" data-type="text" data-id="${nextId()}">“真正有价值的创意，来自对真实问题的持续观察。”</blockquote>`,
    input: () => `<input class="plain-input web-node" data-label="输入框" data-type="input" data-id="${nextId()}" placeholder="请输入内容">`,
    link: () => `<a class="plain-text web-node" data-label="文字链接" data-type="button" data-id="${nextId()}" href="#">这是一个链接</a>`,
    stats: () => `<div class="plain-stats web-node" data-label="数据指标" data-type="card" data-id="${nextId()}"><strong>98%</strong><span>用户无需代码即可完成页面</span></div>`,
    columns: () => `<section class="plain-columns web-node" data-label="双栏布局" data-type="section" data-id="${nextId()}"><article class="plain-column web-node" data-label="左栏" data-type="card" data-id="${nextId()}"><h3>左栏标题</h3><p>第一个重点内容。</p></article><article class="plain-column web-node" data-label="右栏" data-type="card" data-id="${nextId()}"><h3>右栏标题</h3><p>第二个重点内容。</p></article></section>`,
    container: () => `<section class="plain-card web-node" data-label="普通容器" data-type="section" data-id="${nextId()}"><p>把元素拖入这个容器。</p></section>`,
    grid: () => `<section class="feature-grid web-node" data-type="section" data-label="多栏网格" data-id="${nextId()}" style="margin:24px">${[1, 2, 3].map(i => `<article class="jz-grid-card"><h3>卡片 ${i}</h3><p>点击修改介绍，右侧可以管理网格。</p></article>`).join('')}</section>`,
    navbar: () => `<nav class="plain-navbar web-node" data-label="导航栏" data-type="section" data-id="${nextId()}"><strong>项目名称</strong><a href="#">首页</a><a href="#">介绍</a><a href="#">联系</a></nav>`,
    footer: () => `<footer class="plain-footer web-node" data-label="页脚" data-type="section" data-id="${nextId()}"><strong>项目名称</strong><p>© 2026 保留所有权利</p></footer>`,
    spacer: () => `<div class="plain-spacer web-node" data-label="留白" data-type="spacer" data-id="${nextId()}"></div>`
  };
}

export function createModuleFactories(nextId) {
  return {
    features: () => `<section class="section-block web-node" data-label="功能介绍" data-type="section" data-id="${nextId()}"><p class="section-kicker">WHY US</p><h2 class="section-title">把想法变成看得见的成果</h2><div class="feature-grid"><article class="feature-card"><h3>快速搭建</h3><p>拖拽即可完成页面。</p></article><article class="feature-card"><h3>持续编辑</h3><p>每个内容都能修改。</p></article><article class="feature-card"><h3>安心导出</h3><p>输出独立前端文件。</p></article></div></section>`,
    team: () => `<section class="section-block web-node" data-label="团队介绍" data-type="section" data-id="${nextId()}"><h2 class="section-title">一群认真解决问题的人</h2><div class="feature-grid"><article class="feature-card"><h3>林知远</h3><p>产品负责人</p></article><article class="feature-card"><h3>陈安然</h3><p>技术负责人</p></article><article class="feature-card"><h3>周若溪</h3><p>设计负责人</p></article></div></section>`,
    pricing: () => `<section class="section-block web-node" data-label="价格方案" data-type="section" data-id="${nextId()}"><h2 class="section-title">选择适合你的方案</h2><div class="feature-grid"><article class="feature-card"><h3>启程版</h3><p>¥0</p></article><article class="feature-card"><h3>成长版</h3><p>¥19 / 月</p></article><article class="feature-card"><h3>团队版</h3><p>¥59 / 月</p></article></div></section>`,
    faq: () => `<section class="section-block web-node" data-label="常见问题" data-type="section" data-id="${nextId()}"><h2 class="section-title">常见问题</h2><article class="plain-card"><h3>没有设计基础也能使用吗？</h3><p>可以。从模板开始替换内容即可。</p><h3>能导出源文件吗？</h3><p>可以，支持 HTML 和 ZIP。</p></article></section>`,
    contact: () => `<section class="cta-section web-node" data-label="联系方式" data-type="section" data-id="${nextId()}"><h2>期待和你一起把想法做出来</h2><p>hello@example.com · 400-000-0000</p><a class="site-btn" href="mailto:hello@example.com">联系我们</a></section>`
  };
}

export function resolveTemplateHtml(mode, prompt, nextId, modules) {
  if (templateFactories[mode]) return templateFactories[mode](nextId);
  if (mode === 'ai') {
    if (/团队/.test(prompt)) return modules.team();
    if (/价格/.test(prompt)) return modules.pricing();
    return modules.features();
  }
  return '';
}
