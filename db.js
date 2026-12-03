// IndexedDB 離線資料儲存模組（核心法典、釋字、冷門法規、書籤筆記與劃重點標記）
const TwLawDB = (() => {
  const DB_NAME = 'twLawPWA';
  const DB_VERSION = 3;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('datasets')) {
          db.createObjectStore('datasets', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('extra_laws')) {
          db.createObjectStore('extra_laws', { keyPath: 'pcode' });
        }
        if (!db.objectStoreNames.contains('law_reasons')) {
          db.createObjectStore('law_reasons', { keyPath: 'pcode' });
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          db.createObjectStore('bookmarks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const hlStore = db.createObjectStore('highlights', { keyPath: 'id' });
          hlStore.createIndex('targetKey', 'targetKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function txGet(storeName, key) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function txGetAll(storeName) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function txPut(storeName, value) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function txDelete(storeName, key) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  return {
    async getDataset(key) {
      const rec = await txGet('datasets', key);
      return rec ? rec.value : null;
    },
    async putDataset(key, value) {
      return txPut('datasets', { key, value, updatedAt: Date.now() });
    },
    async getAllExtraLaws() {
      return txGetAll('extra_laws');
    },
    async getExtraLaw(pcode) {
      return txGet('extra_laws', pcode);
    },
    async putExtraLaw(law) {
      return txPut('extra_laws', { ...law, downloadedAt: Date.now() });
    },
    async deleteExtraLaw(pcode) {
      return txDelete('extra_laws', pcode);
    },
    async getLawReasons(pcode) {
      return txGet('law_reasons', pcode);
    },
    async putLawReasons(doc) {
      return txPut('law_reasons', { ...doc, cachedAt: Date.now() });
    },
    async getAllBookmarks() {
      const list = await txGetAll('bookmarks');
      return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    },
    async putBookmark(bookmark) {
      return txPut('bookmarks', { ...bookmark, updatedAt: Date.now() });
    },
    async deleteBookmark(id) {
      return txDelete('bookmarks', id);
    },
    async getAllHighlights() {
      const list = await txGetAll('highlights');
      return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },
    async putHighlight(hl) {
      return txPut('highlights', { ...hl, createdAt: hl.createdAt || Date.now() });
    },
    async deleteHighlight(id) {
      return txDelete('highlights', id);
    }
  };
})();
