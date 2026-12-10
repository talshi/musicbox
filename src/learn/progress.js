// MusicBox — learning progress storage, on-device only (IndexedDB).
//
// The learning stage (Simply-Piano-style lessons and musical missions) tracks
// per-lesson state, an append-only attempt history and a practice profile.
// That data shape outgrew the app's localStorage pattern (small settings
// blobs): the attempt history is append-heavy and needs indexed reads, so it
// lives in IndexedDB while settings stay in localStorage as before.
//
// Stores (schema version 1):
//   lessons — lessonId → { lessonId, status, bestScore, stars, completedAt }
//             status: "locked" | "unlocked" | "completed"
//   attempts — auto-increment id → { id, lessonId, ts, score, durationMs, details },
//              indexed by [lessonId, ts] so a lesson's history reads in order
//   profile — a single "profile" record: { key, streakDays, lastPracticeDay,
//             totalAttempts, totalDurationMs }
//
// Nothing here leaves the device: no server, no sync. Export/import uses the
// same JSON envelope as the songs library (app/kind/version/exportedAt).

const DB_NAME = "musicbox-learn";
const SCHEMA_VERSION = 1;

const LESSON_STATUS = ["locked", "unlocked", "completed"];

// ---------------------------------------------------------------------------
// schema + connection

function createV1(db) {
  db.createObjectStore("lessons", { keyPath: "lessonId" });
  const attempts = db.createObjectStore("attempts", {
    keyPath: "id",
    autoIncrement: true,
  });
  attempts.createIndex("by-lesson", ["lessonId", "ts"]);
  db.createObjectStore("profile", { keyPath: "key" });
}

// Migrations upgrade one version each and run in order: MIGRATIONS[0] takes a
// v1 database to v2, and so on. Version 1 itself is created by createV1.
const MIGRATIONS = [];

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, SCHEMA_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      if (event.oldVersion < 1) createV1(db);
      for (let v = Math.max(event.oldVersion, 1); v < SCHEMA_VERSION; v++) {
        MIGRATIONS[v - 1]?.(db, req.transaction);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise = null;
function db() {
  dbPromise ??= openDB();
  return dbPromise;
}

// Test hook: drop the cached connection so a test can delete the database and
// start over. Awaited before deleteDatabase so the close lands first.
// Not used by app code.
export function _closeProgressForTests() {
  const p = dbPromise;
  dbPromise = null;
  return p ? p.then((d) => d.close()).catch(() => {}) : Promise.resolve();
}

// ---------------------------------------------------------------------------
// small promise wrappers

function done(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Run `fn(tx)` inside one transaction and resolve with fn's return value only
// after the transaction commits, so a failed write never reports success.
function txn(db, stores, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const out = fn(tx);
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ---------------------------------------------------------------------------
// practice-day helpers (local calendar day, yyyy-mm-dd)

function dayKey(ts) {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function previousDayKey(ts) {
  const d = new Date(ts);
  d.setDate(d.getDate() - 1);
  return dayKey(d.getTime());
}

const EMPTY_PROFILE = {
  key: "profile",
  streakDays: 0,
  lastPracticeDay: null,
  totalAttempts: 0,
  totalDurationMs: 0,
};

// ---------------------------------------------------------------------------
// lessons

export async function getLesson(lessonId) {
  const d = await db();
  const rec = await done(d.transaction("lessons").objectStore("lessons").get(lessonId));
  return rec ?? null;
}

export async function getAllLessons() {
  const d = await db();
  return done(d.transaction("lessons").objectStore("lessons").getAll());
}

// Merge one lesson's progress: a best score and star count only ever rise,
// and a lesson's completion date is sticky once set. `status` is taken as
// given (unlocking and resetting are deliberate caller decisions).
export async function saveLessonProgress({ lessonId, status, score = null, stars = null, completedAt = null, checkpoint }) {
  if (typeof lessonId !== "string" || !lessonId) throw new Error("lessonId required");
  if (status != null && !LESSON_STATUS.includes(status)) throw new Error(`bad status: ${status}`);
  const d = await db();
  return txn(d, ["lessons"], "readwrite", (tx) => {
    const store = tx.objectStore("lessons");
    const getReq = store.get(lessonId);
    getReq.onsuccess = () => {
      const prev = getReq.result ?? {};
      const next = {
        lessonId,
        status: status ?? prev.status ?? "unlocked",
        bestScore: Math.max(prev.bestScore ?? -Infinity, score ?? -Infinity),
        stars: Math.max(prev.stars ?? 0, stars ?? 0),
        completedAt: prev.completedAt ?? (status === "completed" ? completedAt ?? Date.now() : null),
        checkpoint: checkpoint === undefined ? prev.checkpoint ?? null : checkpoint,
      };
      if (next.bestScore === -Infinity) next.bestScore = null;
      store.put(next);
    };
  });
}

// ---------------------------------------------------------------------------
// attempts

// Append one practice attempt and fold it into the lesson's best score and
// the practice profile (totals + streak), all in a single transaction: the
// history and the aggregates can never drift apart.
export async function recordAttempt({ lessonId, score = null, durationMs = 0, details = null, ts = Date.now() }) {
  if (typeof lessonId !== "string" || !lessonId) throw new Error("lessonId required");
  const d = await db();
  return txn(d, ["attempts", "lessons", "profile"], "readwrite", (tx) => {
    const attempt = { lessonId, ts, score, durationMs, details };
    const addReq = tx.objectStore("attempts").add(attempt);

    if (score != null) {
      const lessons = tx.objectStore("lessons");
      const getReq = lessons.get(lessonId);
      getReq.onsuccess = () => {
        const prev = getReq.result;
        if (prev && score > (prev.bestScore ?? -Infinity)) {
          lessons.put({ ...prev, bestScore: score });
        }
      };
    }

    const profiles = tx.objectStore("profile");
    const profReq = profiles.get("profile");
    profReq.onsuccess = () => {
      const p = { ...EMPTY_PROFILE, ...(profReq.result ?? {}) };
      const day = dayKey(ts);
      if (day === p.lastPracticeDay) {
        // already practiced today: streak unchanged
      } else if (p.lastPracticeDay === previousDayKey(ts)) {
        p.streakDays += 1; // yesterday was a practice day: the run continues
      } else {
        p.streakDays = 1; // gap or first-ever practice: the run restarts
      }
      p.lastPracticeDay = day;
      p.totalAttempts += 1;
      p.totalDurationMs += durationMs;
      profiles.put(p);
    };

    return new Promise((resolve) => {
      addReq.onsuccess = () => resolve({ ...attempt, id: addReq.result });
    });
  });
}

// A lesson's attempts in chronological order, read through the [lessonId, ts]
// index — never a full-table scan.
export async function getAttempts(lessonId) {
  const d = await db();
  const range = IDBKeyRange.bound([lessonId, -Infinity], [lessonId, Infinity]);
  return done(d.transaction("attempts").objectStore("attempts").index("by-lesson").getAll(range));
}

// ---------------------------------------------------------------------------
// profile

export async function getProfile() {
  const d = await db();
  const rec = await done(d.transaction("profile").objectStore("profile").get("profile"));
  return rec ? { ...EMPTY_PROFILE, ...rec } : { ...EMPTY_PROFILE };
}

// Ask the browser not to evict the data under storage pressure. Best-effort:
// resolves true/false, never throws.
export async function requestPersistentStorage() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// export / import

export async function exportProgress() {
  const d = await db();
  const [lessons, attempts, profile] = await Promise.all([
    done(d.transaction("lessons").objectStore("lessons").getAll()),
    done(d.transaction("attempts").objectStore("attempts").getAll()),
    getProfile(),
  ]);
  return {
    app: "musicbox",
    kind: "learn-progress",
    version: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    lessons,
    attempts,
    profile,
  };
}

// Import a file produced by exportProgress. Lessons merge by the same rules
// as saveLessonProgress (bests only rise, completion is sticky); attempts are
// added under their original ids, so importing the same file twice is a no-op;
// the profile is taken from the file only when its last practice day is newer.
export async function importProgress(payload) {
  const lessons = Array.isArray(payload) ? null : payload?.lessons;
  const attempts = Array.isArray(payload) ? null : payload?.attempts;
  const profile = Array.isArray(payload) ? null : payload?.profile;
  if (!Array.isArray(lessons) || !Array.isArray(attempts)) throw new Error("bad file");

  const d = await db();
  return txn(d, ["lessons", "attempts", "profile"], "readwrite", (tx) => {
    const lessonStore = tx.objectStore("lessons");
    for (const l of lessons) {
      if (!l || typeof l.lessonId !== "string") continue;
      const getReq = lessonStore.get(l.lessonId);
      getReq.onsuccess = () => {
        const prev = getReq.result ?? {};
        const next = {
          lessonId: l.lessonId,
          status: prev.status === "completed" || l.status === "completed" ? "completed" : l.status ?? prev.status ?? "unlocked",
          bestScore: Math.max(prev.bestScore ?? -Infinity, l.bestScore ?? -Infinity),
          stars: Math.max(prev.stars ?? 0, l.stars ?? 0),
          completedAt: prev.completedAt ?? l.completedAt ?? null,
          checkpoint: (l.checkpoint?.at ?? 0) > (prev.checkpoint?.at ?? 0) ? l.checkpoint : prev.checkpoint ?? null,
        };
        if (next.bestScore === -Infinity) next.bestScore = null;
        lessonStore.put(next);
      };
    }

    const attemptStore = tx.objectStore("attempts");
    for (const a of attempts) {
      if (!a || typeof a.lessonId !== "string" || typeof a.ts !== "number") continue;
      const rec = { lessonId: a.lessonId, ts: a.ts, score: a.score ?? null, durationMs: a.durationMs ?? 0, details: a.details ?? null };
      if (typeof a.id === "number") rec.id = a.id;
      // add (not put): a record that already exists under this id is skipped,
      // which keeps re-imports idempotent. Swallow that one request's
      // ConstraintError so it doesn't abort the whole import transaction.
      const addReq = attemptStore.add(rec);
      addReq.onerror = (e) => {
        e.preventDefault();
        e.stopPropagation();
      };
    }

    if (profile && typeof profile === "object") {
      const profileStore = tx.objectStore("profile");
      const profReq = profileStore.get("profile");
      profReq.onsuccess = () => {
        const prev = { ...EMPTY_PROFILE, ...(profReq.result ?? {}) };
        const incoming = { ...EMPTY_PROFILE, ...profile, key: "profile" };
        const newer = (incoming.lastPracticeDay ?? "") > (prev.lastPracticeDay ?? "");
        profileStore.put(newer ? incoming : prev);
      };
    }
  });
}
