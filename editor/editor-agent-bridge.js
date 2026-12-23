/**
 * 界筑编辑器与 Agent 工作台的同源 iframe postMessage 通信桥。
 */
import { createPage, createProject, safeText } from './project-store.js?v=4f0a2e04';
import { importWebsite } from './html-import.js?v=4f0a2e04';
import { canonicalPath, pageFilename } from './project-validation.js?v=4f0a2e04';
import { createBridgeQueue, pageFingerprint } from './editor-bridge.js?v=4f0a2e04';

export function setupAgentBridge({
  repo,
  getProject,
  getPage,
  isEditorOpen,
  openProject,
  createTemplateProject,
  flushCurrentPage,
  save,
  render,
  commit,
  buildCurrentHtml,
  note,
  onContextChange
}) {
  const respond = data => window.parent.postMessage(data, location.origin);
  const encoder = new TextEncoder();

  function sendEditorContext() {
    const project = getProject();
    const current = project && isEditorOpen() ? getPage() : null;
    window.parent.postMessage({
      type: 'JZ_CONTEXT',
      page: current
        ? {
            projectId: project.id,
            pageId: current.id,
            name: current.name,
            path: current.path,
            imported: Boolean(current.imported),
            fingerprint: pageFingerprint(current)
          }
        : null
    }, location.origin);
  }

  const context = saved => {
    const project = getProject();
    const current = getPage();
    return {
      projectId: project.id,
      pageId: current.id,
      path: current.path,
      fingerprint: pageFingerprint(current),
      saved
    };
  };

  const conflict = message => Object.assign(new Error(message), { code: 'PAGE_CONFLICT' });

  const validateHtml = html => {
    if (typeof html !== 'string' || !html.trim() || encoder.encode(html).byteLength > 200000) {
      throw new Error('草稿为空或超过 200 KB，请先精简网页或压缩内嵌图片');
    }
  };

  const processRequest = createBridgeQueue(async data => {
    const hasOpenProject = () => Boolean(getProject() && isEditorOpen());

    if (data.type === 'JZ_OPEN') {
      if (typeof data.projectId !== 'string' || !data.projectId) throw new Error('项目标识无效');
      if (!hasOpenProject() || getProject().id !== data.projectId) {
        // An unreadable store is temporary. Only a successful lookup may
        // detach a stale link, never an exception or an in-memory canvas.
        if (!repo.readRows().some(item => item.id === data.projectId)) {
          throw Object.assign(new Error('关联画布已不存在，当前制作记录和草稿已保留。'), {
            code:'PROJECT_MISSING', projectId:data.projectId
          });
        }
      }
      const hasPath = data.path !== undefined;
      if (hasPath && (typeof data.path !== 'string' || !data.path.startsWith('/'))) {
        throw new Error('目标页面路径必须以 / 开头');
      }
      if (getProject()?.id !== data.projectId || !isEditorOpen()) openProject(data.projectId);
      if (!hasOpenProject() || getProject().id !== data.projectId) {
        throw new Error('当前项目未保存，无法切换；请先备份');
      }
      flushCurrentPage();
      if (hasPath) {
        const target = getProject().pages.find(item => canonicalPath(item.path) === canonicalPath(data.path));
        if (!target) throw new Error('关联项目中找不到路径为 ' + data.path + ' 的页面');
        if (target.id !== getPage().id) {
          if (!save()) throw new Error('当前项目保存失败，已停止页面切换；请先导出备份');
          const previous = getPage().id;
          getProject().currentPageId = target.id;
          render();
          if (!save()) {
            getProject().currentPageId = previous;
            try { repo.clearDraft(getProject().id); } catch {}
            render();
            throw new Error('目标页面保存失败，已停止页面切换；请先导出备份');
          }
          sendEditorContext();
          return context(true);
        }
        const saved = save();
        sendEditorContext();
        return context(saved);
      }
      return context(save());
    }

    if (data.type === 'JZ_CREATE_TEMPLATE') {
      if (typeof createTemplateProject !== 'function') {
        throw new Error('当前编辑器不支持直接创建模板画布');
      }
      if (hasOpenProject()) {
        flushCurrentPage();
        if (!save()) throw new Error('当前项目保存失败，已停止新建画布；请先导出备份');
      }
      const mode = typeof data.template === 'string' ? data.template : 'blank';
      const title = safeText(data.title, '可视化页面') || '可视化页面';
      const created = await createTemplateProject(mode, title);
      if (!created || !hasOpenProject() || getProject()?.id !== created.id) {
        throw new Error('模板画布创建失败，请检查本机存储空间');
      }
      sendEditorContext();
      return { ...context(true), html: buildCurrentHtml() };
    }

    if (data.type === 'JZ_READ') {
      if (!hasOpenProject()) throw new Error('请先打开需要读取的界筑项目');
      flushCurrentPage();
      const saved = save();
      return { ...context(saved), html: buildCurrentHtml() };
    }

    let draftFile;
    if (data.type === 'JZ_REPLACE' || data.pages === undefined) {
      validateHtml(data.html);
      draftFile = new File([data.html], 'agent-page.html', { type: 'text/html' });
    }

    if (data.type === 'JZ_REPLACE') {
      const matchesPage = () => hasOpenProject() && getProject().id === data.projectId && getPage().id === data.pageId;
      if (!matchesPage() || !getPage().imported) {
        throw conflict('当前页面已切换，请重新读取需要更新的 HTML 页面');
      }
      flushCurrentPage();
      if (typeof data.expectedFingerprint !== 'string' || data.expectedFingerprint !== pageFingerprint(getPage())) {
        throw conflict('界筑页面已变化或尚未建立同步基准。请先读取编辑结果，再让 Agent 修改，避免覆盖可视化编辑');
      }
      const previous = pageFingerprint(getPage());
      const imported = await importWebsite([draftFile]);
      if (!matchesPage()) throw conflict('界筑当前页已切换，请重新选择目标页面');
      flushCurrentPage();
      if (pageFingerprint(getPage()) !== previous) {
        throw conflict('导入期间界筑页面有新改动，请先读取编辑结果再更新');
      }
      const current = getPage();
      current.imported = imported;
      current.title = imported.title;
      render();
      commit();
      const saved = save();
      if (saved) note('草稿已更新到当前页 · 可撤销');
      sendEditorContext();
      return { ...context(saved), warnings: imported.warnings };
    }

    if (data.pages !== undefined) {
      if (!Array.isArray(data.pages) || data.pages.length < 1 || data.pages.length > 100) {
        throw new Error('多页面导入至少需要 1 个页面（单次最多 100 页）');
      }
      if (data.pages[0]?.path !== '/') throw new Error('首个页面必须使用首页路径 /');
      const paths = new Set();
      const parsed = [];
      for (const [index, draft] of data.pages.entries()) {
        if (!draft || typeof draft !== 'object' || Array.isArray(draft) || typeof draft.path !== 'string' || !draft.path.startsWith('/')) {
          throw new Error('每个页面都必须提供以 / 开头的路径');
        }
        const route = canonicalPath(draft.path);
        if (paths.has(route)) throw new Error('页面路径不能重复：' + draft.path);
        paths.add(route);
        validateHtml(draft.html);
        const filename = pageFilename({ path: draft.path, isHome: index === 0 });
        const imported = await importWebsite([new File([draft.html], filename, { type: 'text/html' })]);
        parsed.push({ draft, imported });
      }
      if (hasOpenProject()) {
        flushCurrentPage();
        if (!save()) throw new Error('当前项目保存失败，已停止导入；请先导出备份');
      }
      const next = createProject({ name: safeText(data.title, 'AI 网页草稿') });
      next.pages = parsed.map(({ draft, imported }, index) => {
        const name = safeText(draft.title, imported.title) || imported.title || `页面 ${index + 1}`;
        return createPage({ name, title: imported.title || name, path: draft.path, isHome: index === 0, imported });
      });
      next.currentPageId = next.pages[0].id;
      const savedProject = repo.save(next);
      openProject(savedProject.id);
      if (getProject()?.id !== savedProject.id) {
        throw new Error('新项目已创建，但打开失败，请返回项目列表继续');
      }
      note('已载入多页可视化画布 · 点击文字、图片开始编辑');
      sendEditorContext();
      const warnings = [...new Set(parsed.flatMap(item => item.imported.warnings))];
      return { ...context(true), warnings };
    }

    const imported = await importWebsite([draftFile]);
    const next = createProject({ name: safeText(data.title, 'AI 网页草稿') });
    next.pages[0].imported = imported;
    next.pages[0].title = imported.title;
    if (hasOpenProject()) {
      flushCurrentPage();
      if (!save()) throw new Error('当前项目保存失败，已停止导入；请先导出备份');
    }
    const savedProject = repo.save(next);
    openProject(savedProject.id);
    if (getProject()?.id !== savedProject.id) {
      throw new Error('新项目已创建，但打开失败，请返回项目列表继续');
    }
    note('已载入可视化画布 · 点击文字、图片开始编辑');
    sendEditorContext();
    return { ...context(true), warnings: imported.warnings };
  });

  if (onContextChange) onContextChange(sendEditorContext);

  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent) return;
    const data = event.data;
    if (!data || typeof data.type !== 'string') return;
    if (data.type === 'JZ_HELLO') {
      respond({ type: 'JZ_READY', protocol: 2 });
      sendEditorContext();
      return;
    }
    if (!['JZ_IMPORT', 'JZ_READ', 'JZ_OPEN', 'JZ_REPLACE', 'JZ_CREATE_TEMPLATE'].includes(data.type) ||
      typeof data.requestId !== 'string' || !data.requestId || data.requestId.length > 128) return;
    processRequest(data).then(
      payload => respond({ type: 'JZ_RESULT', requestId: data.requestId, ...payload }),
      error => respond({
        type: 'JZ_ERROR',
        requestId: data.requestId,
        code: error.code || 'EDITOR_ERROR',
        ...(error.code === 'PROJECT_MISSING' ? {projectId:error.projectId} : {}),
        error: error.message || '界筑连接操作失败'
      })
    );
  });

  return { sendEditorContext };
}
