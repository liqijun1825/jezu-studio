/**
 * 界筑可视化编辑器内置整页模板、基础元素与业务模块工厂。
 */

import { editionHtml } from './studio-templates.js?v=4f0a2e04';

export const starterTemplate = nextId => editionHtml('startup', nextId);
export const portfolioTemplate = nextId => editionHtml('portfolio', nextId);
export const researchTemplate = nextId => editionHtml('research', nextId);
export const communityTemplate = nextId => editionHtml('community', nextId);
export const eventTemplate = nextId => editionHtml('event', nextId);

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

export function matchModule(prompt) {
  if (/价格|定价|套餐|报价|pricing/i.test(prompt)) return 'pricing';
  if (/团队|成员|人员|team/i.test(prompt)) return 'team';
  if (/问答|问题|常见|faq/i.test(prompt)) return 'faq';
  if (/联系|地址|电话|contact/i.test(prompt)) return 'contact';
  if (/时间线|历程|发展史|timeline/i.test(prompt)) return 'timeline';
  return 'features';
}

export function resolveTemplateHtml(mode, prompt, nextId, modules) {
  if (Object.hasOwn(templateFactories, mode)) return templateFactories[mode](nextId);
  if (mode === 'ai') return (modules[matchModule(prompt)] || modules.features)();
  return '';
}
