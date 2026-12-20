// New templates use their own class names. Previously saved pages keep their original styles.
const editions = {
  startup: {
    name: '项目官网', label: 'Flowkit', issue: '产品介绍', photo: 'fold.webp?v=c5126b79', alt: '蓝色玻璃薄片绕成的流动绳结',
    title: '从一个想法，<br>到一次发布。', sub: '让设计稿、讨论和反馈在同一处相遇。为小团队打造的项目协作空间。', action: '探索工作流', anchor: 'highlights',
    section: '把注意力留给创作', intro: '在项目的每个阶段，找到下一步该做的事。',
    items: [['收集灵感', '把草图、参考资料和随手记下的想法，整理到一块共享画板上。'], ['一起打磨', '邀请伙伴在设计稿上留下批注，逐条确认每个细节。'], ['交付作品', '整理最终版本，分享一份包含素材和使用说明的交付清单。']]
  },
  portfolio: {
    name: '个人作品集', label: 'Forma®', issue: '空间摄影', photo: 'atrium.webp?v=c5126b79', alt: '陶土色的建筑、弧墙和光影中的台阶',
    title: '光的<br>形状', sub: '林屿的建筑与空间摄影选集', action: '浏览作品手记', anchor: 'notes',
    section: '空间手记', intro: '沿着光线在墙面上移动的轨迹，记录一座建筑里的时间。',
    items: [['晨间，弧墙', '天刚亮，漫射光为混凝土镀上一层柔和的灰白。'], ['正午，回廊', '沿楼梯向上，转角处的一抹陶红打破了墙体的沉默。'], ['傍晚，庭院', '橄榄树的影子慢慢爬上高墙，晚风吹动了最后一点亮色。']]
  },
  community: {
    name: '品牌故事', label: '山间集', issue: '山野茶事', photo: 'mist.webp?v=c5126b79', alt: '薄雾中的山林、老树和层叠的茶园',
    title: '山间有茶', sub: '在晨雾散去之前，遇见第一片新绿。', action: '读一段山里的故事', anchor: 'story',
    section: '一盏茶的来处', intro: '山岚、日光和手上的温度，都藏在叶片里。',
    items: [['入山', '清晨沿着山路上行，等露水慢慢散去，再开始一天的采摘。'], ['制茶', '竹匾在廊下铺开，一双手轻轻翻动叶片，让香气慢慢舒展。'], ['围坐', '取水，温杯。把这一季的第一泡茶，留给远道而来的朋友。']]
  },
  research: {
    name: '专题方案', label: 'Fieldwork', issue: '城市研究', title: '步行的城市', sub: '从街角、公园到社区入口，观察城市的慢行网络如何连接日常生活。', action: '阅读调研方法', anchor: 'research',
    section: '街区观察计划', intro: '用三种视角，记录一段路的体验。',
    items: [['路线采样', '选择通勤、购物和休闲三类路线，标记入口、转角与换乘点。'], ['现场记录', '在清晨和傍晚沿路步行，记录过街等待、遮阴和休憩设施。'], ['社区共创', '邀请居民对照地图补充常走的近路和需要改善的路段。']]
  },
  event: {
    name: '专题活动', label: 'OFFSET', issue: '独立设计节', title: '造物现场', sub: '10.24 — 10.25　·　滨江创意园 3 号仓', action: '查看现场日程', anchor: 'schedule',
    section: '在现场，交换灵感', intro: '两日开放，展览与工作坊均在主展厅入口签到。',
    items: [['10:00　逛展', '沿着工作台走近独立设计师，翻阅草图与样本。'], ['14:00　对谈', '从一个尚未完成的作品出发，聊聊选择、修改与取舍。'], ['16:30　造物', '选一组纸张和油墨，动手印制属于自己的小型出版物。']]
  }
};

export const studioCatalog = Object.entries(editions).map(([id, item]) => ({
  id, name: item.name, label: item.label, issue: item.issue,
  photo: item.photo ? new URL(item.photo, import.meta.url).href : ''
}));

// Only the chosen cover becomes part of the document. Its data URI works in
// no-network previews, single-file exports and project backups on another origin.
const photos = new Map();
const pendingPhotos = new Map();
export async function prepareTemplate(key) {
  const entry = studioCatalog.find(item => item.id === key);
  if (!entry?.photo || photos.has(key)) return;
  if (pendingPhotos.has(key)) return pendingPhotos.get(key);
  const loading = loadPhoto(entry.photo).then(data => photos.set(key, data)).finally(() => pendingPhotos.delete(key));
  pendingPhotos.set(key, loading);
  await loading;
}

async function loadPhoto(url) {
  const response = await fetch(url, {credentials: 'same-origin'});
  if (!response.ok) throw new Error('模板配图加载失败，请刷新后重试');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 100000 || String.fromCharCode(...bytes.slice(8, 12)) !== 'WEBP') {
    throw new Error('模板配图格式无效，请刷新后重试');
  }
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  }
  return 'data:image/webp;base64,' + btoa(chunks.join(''));
}

export function editionHtml(key, nextId) {
  if (!Object.hasOwn(editions, key)) return '';
  const t = editions[key];
  const node = (type, label) => `data-type="${type}" data-label="${label}" data-id="${nextId()}"`;
  const art = t.photo
    ? `<div class="jze-art web-node" ${node('image', '封面配图')}><img src="${photos.get(key) || new URL(t.photo, import.meta.url).href}" alt="${t.alt}"></div>`
    : `<div class="jze-art web-node" ${node('card', '封面图形')} aria-hidden="true"><i></i></div>`;
  return `<section class="jze jze-${key} web-node" id="cover" ${node('section', '首屏')}>
    <div class="jze-hero">
      <div class="jze-nav"><strong>${t.label}</strong><a href="#${t.anchor}">${t.issue}　↘</a></div>
      ${art}
      <div class="jze-copy">
        <h1 class="web-node" ${node('heading', '主标题')}>${t.title}</h1>
        <p>${t.sub}</p>
        <a class="jze-link" href="#${t.anchor}">${t.action}　↗</a>
      </div>
    </div>
  </section><section class="jze jze-${key} web-node" id="${t.anchor}" ${node('section', t.section)}>
    <div class="jze-section">
      <h2>${t.section}</h2>
      <p>${t.intro}</p>
      <div class="jze-details feature-grid">
        ${t.items.map(([title, text], idx) => `<article><span>0${idx + 1}</span><h3>${title}</h3><p>${text}</p></article>`).join('')}
      </div>
      <div class="jze-nav"><strong>${t.label}</strong><a href="#cover">返回顶部　↑</a></div>
    </div>
  </section>`;
}

export const editionCss = `
.jze{container-type:inline-size;position:relative;isolation:isolate;--paper:#edf2ff;--ink:#101d47;--accent:#2848ea;--button-text:#fff;font:400 16px/1.6 "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);text-align:left;background:var(--paper);overflow-wrap:anywhere;color-scheme:light}
.jze *{box-sizing:border-box}
.jze :is(h1,h2,h3,p){color:inherit;line-height:inherit;margin:0;text-align:inherit}
.jze a{color:inherit;text-decoration:none;font:inherit}
.jze a:hover{text-decoration:underline;text-underline-offset:4px}
.jze .jze-nav{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:clamp(14px,2.4cqw,34px) 6.6%;font-size:clamp(12px,1.25cqw,16px)}
.jze .jze-nav strong{letter-spacing:-.045em;font-size:clamp(18px,2.5cqw,32px);line-height:1;font-weight:800}
.jze .jze-hero{position:relative;isolation:isolate;min-height:clamp(360px,52cqw,800px);display:flex;flex-direction:column}
.jze .jze-copy{position:relative;margin:auto 0;padding:5% 6.6% 8%;width:60%;z-index:1;pointer-events:none}
.jze .jze-copy>*{pointer-events:auto}
.jze .jze-copy h1{font-weight:760;font-size:clamp(32px,6cqw,98px);line-height:1.14;letter-spacing:-.055em}
.jze .jze-copy p,.jze .jze-section p{font-size:clamp(14px,1.65cqw,22px);line-height:1.8;margin:1.4em 0;opacity:.86;max-width:25em}
.jze .jze-link{display:inline-flex;align-items:center;justify-content:center;padding:.84em 1.5em;border-radius:40px;background:var(--accent);color:var(--button-text);font-size:clamp(13px,1.34cqw,18px);font-weight:600}
.jze .jze-art{display:block;position:absolute;z-index:0;inset:0;overflow:hidden}
.jze .jze-art img{display:block;width:100%;height:100%;object-fit:cover;object-position:center}
.jze-startup .jze-art{inset:10% 3% 0 auto;width:46%;mix-blend-mode:multiply;mask-image:radial-gradient(ellipse closest-side,#000 83%,transparent 100%)}
.jze-startup .jze-art img{object-fit:contain}
.jze-portfolio{--paper:#f7f3ea;--ink:#29241e;--accent:#b54015}
.jze-portfolio .jze-nav{margin:0 6.6%;padding-inline:0;border-bottom:1px solid currentColor}
.jze-portfolio .jze-art{inset:19% 6.6% 9% 40%}
.jze-portfolio .jze-copy{width:42%;padding-right:4%}
.jze-portfolio .jze-copy h1{font:500 clamp(44px,9cqw,130px)/1.02 "Songti SC",SimSun,serif}
.jze-portfolio .jze-link,.jze-community .jze-link{padding:0 0 5px;background:none;color:inherit;border-radius:0;border-bottom:1px solid}
.jze-community{--paper:#faf9ee;--ink:#183c26;--accent:#42623d;font-family:"Songti SC",SimSun,serif}
.jze-community .jze-hero{color:#fff;background:#143828;text-align:center}
.jze-community .jze-art::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#071e12a6,#081e133d 38%,#061e0fb3)}
.jze-community .jze-nav strong{letter-spacing:.18em}
.jze-community .jze-copy{width:100%;text-shadow:0 2px 24px #001b09a8}
.jze-community .jze-copy h1{font-size:clamp(44px,8cqw,110px);font-weight:500;letter-spacing:.2em;text-indent:.2em}
.jze-community .jze-copy p{margin:1.25em auto 2em;letter-spacing:.08em}
.jze-research{--paper:#18292f;--ink:#f1ffe9;--accent:#caf584;--button-text:#142820}
.jze-research .jze-art{inset:14% 6.6% 9% 55%;background:repeating-linear-gradient(90deg,#cbff9529 0 1px,transparent 1px 10%),repeating-linear-gradient(#cbff9529 0 1px,transparent 1px 10%)}
.jze-research .jze-art i{position:absolute;inset:5%;background:repeating-linear-gradient(90deg,transparent 0 3%,#c5fa81 3% 10%);clip-path:polygon(0 62%,19% 42%,40% 56%,62% 15%,75% 27%,100% 0,100% 100%,0 100%)}
.jze-event{--paper:#ff633d;--ink:#211518;--accent:#211518}
.jze-event .jze-art{inset:12% 3% 6% 52%;display:grid;place-items:center}
.jze-event .jze-art i{display:block;width:88%;aspect-ratio:1;background:repeating-radial-gradient(circle closest-side,#241714 0 5%,transparent 5.4% 9.8%);border-radius:50%;transform:skew(-9deg)}
.jze-event .jze-art i::after{content:"";position:absolute;inset:35%;background:#ffe18d;border-radius:50%}
.jze-event .jze-copy h1{font-size:clamp(38px,8.5cqw,120px)}
.jze .jze-section{padding:7% 6.6% 0;background:color-mix(in srgb,var(--paper) 45%,white);color:var(--ink)}
.jze-research .jze-section{background:#102126}
.jze .jze-section h2{font-size:clamp(25px,4cqw,64px);font-weight:650;letter-spacing:-.04em;line-height:1.28}
.jze .jze-details{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3cqw;margin:6% 0 9%}
.jze .jze-details article{padding:2.5cqw 0;border-top:1px solid currentColor;background:none;box-shadow:none;border-radius:0}
.jze .jze-details span{font:600 clamp(13px,1.2cqw,16px) monospace;color:var(--accent)}
.jze .jze-details h3{font-size:clamp(17px,2cqw,27px);margin-top:1.2em}
.jze .jze-details p{font-size:clamp(14px,1.35cqw,19px);margin:.65em 0}
.jze .jze-section .jze-nav{border-top:1px solid currentColor;border-bottom:0;margin:0;padding-inline:0}
@container (max-width:540px){
  .jze .jze-hero{min-height:420px}
  .jze .jze-copy{width:100%;padding:9% 7%}
  .jze .jze-copy h1{font-size:clamp(32px,10cqw,52px)}
  .jze-community .jze-copy h1{font-size:12cqw}
  .jze:not(.jze-community) .jze-art{position:relative;inset:auto;order:2;margin:0 7% 6%;width:86%;height:clamp(180px,57cqw,280px)}
  .jze.jze-startup .jze-art{height:auto;aspect-ratio:1;margin:0 auto 5%;width:clamp(180px,62cqw,290px)}
  .jze-portfolio .jze-copy h1 br{display:none}
  .jze-event .jze-art i{max-width:54cqw}
  .jze .jze-details{grid-template-columns:1fr;gap:18px}
  .jze .jze-details article{padding:16px 0 0}
  .jze .jze-details h3{margin-top:.6em}
  .jze .jze-section{padding-top:12%}
}`;

export async function previewEdition(key) {
  if (!Object.hasOwn(editions, key)) throw new Error('该模板暂不可用');
  await prepareTemplate(key);
  let uid = 0;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'"><title>${editions[key].name}</title><style>body{margin:0}${editionCss}</style></head><body><main>${editionHtml(key, () => 'sample-' + ++uid)}</main></body></html>`;
}
