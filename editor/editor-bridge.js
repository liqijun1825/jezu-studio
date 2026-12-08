/** A content token, not an authorization credential. Excludes repository timestamps. */
export function pageFingerprint(page) {
  const value = JSON.stringify({id:page?.id, title:page?.title, path:page?.path,
    description:page?.description, html:page?.html, imported:page?.imported,
    responsive:page?.responsive});
  let a = 2166136261, b = 5381;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b, 33) ^ c;
  }
  return `page-v1-${value.length}-${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}`;
}

/** Serialize mutations and replay identical request IDs without repeating imports. */
export function createBridgeQueue(handle, capacity = 64) {
  const records = new Map();
  let tail = Promise.resolve();
  return request => {
    let key;
    try { key = JSON.stringify(request); }
    catch { return Promise.reject(new Error('请求数据格式无效，请重新发起')); }
    const previous = records.get(request.requestId);
    if (previous) {
      if (previous.key !== key) return Promise.reject(new Error('请求编号已用于其他操作，请重新发起'));
      return previous.promise;
    }
    if (records.size >= capacity) {
      const oldest = [...records].find(([, record]) => record.done);
      if (oldest) records.delete(oldest[0]);
      else return Promise.reject(new Error('待处理操作过多，请稍后重试'));
    }
    const record = {key, done:false};
    record.promise = tail.then(() => handle(request));
    records.set(request.requestId, record);
    tail = record.promise.then(() => {record.done = true;}, () => {record.done = true;});
    return record.promise;
  };
}
