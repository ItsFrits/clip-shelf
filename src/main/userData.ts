import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import type {
  ClipBulkPatch,
  ClipUser,
  FolderConfig,
  Project,
  ProjectStatus,
  Settings,
  Tag,
  UserData
} from '../shared/types'
import {
  DEFAULT_SETTINGS,
  EMPTY_CLIP_USER,
  applyPatch,
  capitalizeTagName,
  cleanSuggestions,
  isDefaultClipUser,
  markTagsUsed,
  tagsPutOn
} from '../shared/userLogic'
import { mergeClipTags, sanitizeClipMarks } from '../shared/marks'
import { defaultPresets, sanitizePresets } from '../shared/presets'
import {
  activeAfterPublish,
  addToProject,
  cleanOrder,
  clearLeftProjects,
  duplicateProject,
  newProject,
  cleanPicks,
  publishProject,
  updateProject,
  type ProjectPlaces,
  type PublishPlan,
  removeFromAllProjects,
  removeFromProject,
  restoreToProject,
  sanitizeProjects,
  syncUsed,
  uniqueProjectName,
  usedKeys
} from '../shared/projects'
import { migrateSortSettings } from '../shared/sort'
import { JsonStore } from './lib/jsonStore'

function emptyUserData(): UserData {
  return {
    v: 1,
    folders: [],
    tags: [],
    clips: {},
    projects: [],
    settings: normalizeSettings({}, [], []),
    lastBackupAt: null
  }
}

/** Fill in new settings, and turn old ones into the new form. */
function normalizeSettings(
  raw: unknown,
  tagIds: string[],
  folderIds: string[]
): UserData['settings'] {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const settings = {
    ...DEFAULT_SETTINGS,
    ...r,
    ...migrateSortSettings(r)
  } as UserData['settings'] & { sort?: unknown; hideSorted?: unknown }
  delete settings.sort
  delete settings.hideSorted
  // The first time there are no presets yet: start with the default ones. After that the list is yours.
  settings.presets = Array.isArray(r.presets)
    ? sanitizePresets(r.presets, tagIds, folderIds, Date.now())
    : defaultPresets(() => randomUUID())
  if (!['thumbnails', 'stripes', 'off'].includes(settings.rankMeter))
    settings.rankMeter = DEFAULT_SETTINGS.rankMeter
  if (!['small', 'medium', 'large'].includes(settings.rankMeterSize))
    settings.rankMeterSize = DEFAULT_SETTINGS.rankMeterSize
  if (!['ask', 'always', 'never'].includes(settings.mergeTagsInPresets))
    settings.mergeTagsInPresets = DEFAULT_SETTINGS.mergeTagsInPresets
  if (settings.activePresetId && !settings.presets.some((p) => p.id === settings.activePresetId))
    settings.activePresetId = null
  if (typeof settings.activeProjectId !== 'string') settings.activeProjectId = null
  if (!settings.lastMomentTagId || !tagIds.includes(settings.lastMomentTagId))
    settings.lastMomentTagId = null
  return settings
}

function normalize(raw: unknown, defaults: UserData): UserData {
  const r = (raw ?? {}) as Partial<UserData>
  const tags = Array.isArray(r.tags) ? r.tags : []
  const folders = Array.isArray(r.folders) ? r.folders : defaults.folders
  const projects = sanitizeProjects(r.projects)
  const settings = normalizeSettings(
    r.settings,
    tags.map((t) => t.id),
    folders.map((f) => f.id)
  )
  if (settings.activeProjectId && !projects.some((p) => p.id === settings.activeProjectId))
    settings.activeProjectId = null
  return {
    v: 1,
    folders,
    tags,
    // A clip counts as used when it is in a project.
    clips: syncUsed(
      sanitizeClipMarks(r.clips && typeof r.clips === 'object' ? r.clips : {}),
      projects,
      EMPTY_CLIP_USER
    ),
    projects,
    settings,
    lastBackupAt: typeof r.lastBackupAt === 'number' ? r.lastBackupAt : null
  }
}

/** Tags, notes, ratings, folders and settings. This is the part of the app you cannot recreate. */
export class UserDataStore {
  private store: JsonStore<UserData>

  constructor(file: string) {
    this.store = new JsonStore<UserData>(file, emptyUserData(), normalize)
  }

  get data(): UserData {
    return this.store.get()
  }

  flush(): void {
    this.store.flush()
  }

  clipUser(key: string): ClipUser {
    return this.data.clips[key] ?? EMPTY_CLIP_USER
  }

  // ---- folders
  addFolder(cfg: Omit<FolderConfig, 'id'>): FolderConfig {
    const folder: FolderConfig = { ...cfg, id: randomUUID() }
    this.store.mutate((d) => d.folders.push(folder))
    return folder
  }

  updateFolder(id: string, patch: Partial<Omit<FolderConfig, 'id'>>): FolderConfig | null {
    let result: FolderConfig | null = null
    this.store.mutate((d) => {
      const f = d.folders.find((x) => x.id === id)
      if (f) {
        Object.assign(f, patch)
        result = f
      }
    })
    return result
  }

  removeFolder(id: string): void {
    this.store.mutate((d) => {
      d.folders = d.folders.filter((f) => f.id !== id)
    })
  }

  // ---- clips
  patchClips(keys: string[], patch: ClipBulkPatch): void {
    this.store.mutate((d) => {
      const putOn: string[] = []
      for (const key of keys) {
        const cur = d.clips[key] ?? EMPTY_CLIP_USER
        const next = applyPatch(cur, patch)
        putOn.push(...tagsPutOn(cur, next, patch))
        if (isDefaultClipUser(next)) delete d.clips[key]
        else d.clips[key] = next
      }
      d.tags = markTagsUsed(d.tags, putOn, Date.now())
    })
  }

  // ---- tags
  createTag(name: string): Tag {
    const clean = name.trim()
    const existing = this.data.tags.find((t) => t.name.toLowerCase() === clean.toLowerCase())
    if (existing) return existing
    const named = this.data.settings.capitalizeTags ? capitalizeTagName(clean) : clean
    const tag: Tag = { id: randomUUID(), name: named }
    this.store.mutate((d) => d.tags.push(tag))
    return tag
  }

  renameTag(id: string, name: string): void {
    const clean = name.trim()
    if (!clean) return
    this.store.mutate((d) => {
      const t = d.tags.find((x) => x.id === id)
      if (t) t.name = clean
    })
  }

  /** Change a tag's name or the list of tags it suggests. Unknown tag ids in the list are dropped. */
  updateTag(id: string, patch: { name?: string; suggests?: string[] }): void {
    this.store.mutate((d) => {
      const t = d.tags.find((x) => x.id === id)
      if (!t) return
      if (patch.name !== undefined && patch.name.trim()) t.name = patch.name.trim()
      if (patch.suggests !== undefined) {
        const known = new Set(d.tags.map((x) => x.id))
        const list = [...new Set(patch.suggests)].filter((s) => s !== id && known.has(s))
        if (list.length > 0) t.suggests = list
        else delete t.suggests
      }
    })
  }

  deleteTag(id: string): void {
    this.mergeTags([id], null)
  }

  /** Move every clip from the source tags to the target tag, then remove the source tags. */
  mergeTags(sourceIds: string[], targetId: string | null): void {
    const sources = new Set(sourceIds.filter((s) => s !== targetId))
    this.store.mutate((d) => {
      for (const key of Object.keys(d.clips)) {
        const u = d.clips[key]
        const next = mergeClipTags(u, sources, targetId)
        if (next === u) continue
        if (isDefaultClipUser(next)) delete d.clips[key]
        else d.clips[key] = next
      }
      const last = d.settings.lastMomentTagId
      if (last && sources.has(last)) d.settings = { ...d.settings, lastMomentTagId: targetId }
      // The target counts as used as recently as the most recent of the tags merged into it.
      const latest = Math.max(
        0,
        ...d.tags.filter((t) => sources.has(t.id)).map((t) => t.usedAt ?? 0)
      )
      const kept = d.tags
        .filter((t) => !sources.has(t.id))
        .map((t) => (t.id === targetId && latest > (t.usedAt ?? 0) ? { ...t, usedAt: latest } : t))
      d.tags = cleanSuggestions(kept, sources, targetId)
    })
  }

  updateSettings(patch: Partial<Settings>): void {
    this.store.mutate((d) => {
      d.settings = { ...d.settings, ...patch }
    })
  }

  // ---- projects
  /** Run a change to the project list, then make "used" on the clips match it. */
  private changeProjects(fn: (d: UserData) => void): void {
    this.store.mutate((d) => {
      const before = usedKeys(d.projects)
      fn(d)
      d.clips = clearLeftProjects(d.clips, before, d.projects)
      if (
        d.settings.activeProjectId &&
        !d.projects.some((p) => p.id === d.settings.activeProjectId)
      )
        d.settings.activeProjectId = null
      d.clips = syncUsed(d.clips, d.projects, EMPTY_CLIP_USER)
    })
  }

  createProject(name: string): Project {
    const project = newProject(this.data.projects, randomUUID(), name, Date.now())
    this.changeProjects((d) => d.projects.push(project))
    return project
  }

  renameProject(id: string, name: string): void {
    const clean = name.trim()
    if (!clean) return
    this.changeProjects((d) => {
      const p = d.projects.find((x) => x.id === id)
      if (p && p.name !== clean) {
        p.name = uniqueProjectName(
          d.projects.filter((x) => x.id !== id),
          clean
        )
      }
    })
  }

  deleteProject(id: string): void {
    this.changeProjects((d) => {
      d.projects = d.projects.filter((p) => p.id !== id)
    })
  }

  duplicateProject(id: string): Project | null {
    const source = this.data.projects.find((p) => p.id === id)
    if (!source) return null
    const copy = duplicateProject(this.data.projects, source, randomUUID(), Date.now())
    this.changeProjects((d) => d.projects.push(copy))
    return copy
  }

  addToProject(id: string, keys: string[]): void {
    this.changeProjects((d) => {
      d.projects = addToProject(d.projects, id, keys)
    })
  }

  restoreToProject(id: string, before: ProjectPlaces, keys: string[]): void {
    this.changeProjects((d) => {
      d.projects = restoreToProject(d.projects, id, before, keys)
    })
  }

  setProjectOrder(id: string, order: string[]): void {
    this.changeProjects((d) => {
      const p = d.projects.find((x) => x.id === id)
      if (!p) return
      p.order = cleanOrder(order, p.clipKeys)
      // Clips that lose their place also lose their pick.
      Object.assign(p, cleanPicks(p.order, p.skipped, p.sent))
    })
  }

  updateProject(
    id: string,
    patch: { status?: ProjectStatus; link?: string; notes?: string }
  ): void {
    this.changeProjects((d) => {
      d.projects = updateProject(d.projects, id, patch)
      if (patch.status === 'published' && d.settings.activeProjectId === id)
        d.settings.activeProjectId = null
    })
  }

  /** Publish a project. Gives the new project when the unused clips moved to one. */
  publishProject(id: string, plan: PublishPlan): Project | null {
    let created: Project | null = null
    this.changeProjects((d) => {
      const res = publishProject(d.projects, id, plan, randomUUID(), Date.now())
      d.projects = res.projects
      created = res.created
      d.settings.activeProjectId = activeAfterPublish(
        d.settings.activeProjectId,
        id,
        res.created,
        !!plan.activateNew
      )
      if (res.created) d.settings.publishActivatesNew = !!plan.activateNew
    })
    return created
  }

  setProjectPicks(id: string, skipped: string[], sent: string[]): void {
    this.changeProjects((d) => {
      const p = d.projects.find((x) => x.id === id)
      if (p) Object.assign(p, cleanPicks(p.order, skipped, sent))
    })
  }

  /** Clips that were moved to the recycle bin leave all their projects. */
  removeClipsFromProjects(keys: string[]): boolean {
    if (!this.data.projects.some((p) => p.clipKeys.some((k) => keys.includes(k)))) return false
    this.changeProjects((d) => {
      d.projects = removeFromAllProjects(d.projects, keys)
    })
    return true
  }

  removeFromProject(id: string, keys: string[]): void {
    this.changeProjects((d) => {
      d.projects = removeFromProject(d.projects, id, keys)
    })
  }

  // ---- backup
  exportTo(file: string): void {
    this.store.flush()
    writeFileSync(file, JSON.stringify(this.data, null, 2))
  }

  /** Replace tags, notes, ratings, projects and settings with the ones from a backup file. */
  importFromJson(json: string): boolean {
    let raw: unknown
    try {
      raw = JSON.parse(json)
    } catch {
      return false
    }
    const r = raw as Partial<UserData>
    if (!r || r.v !== 1 || !Array.isArray(r.tags) || typeof r.clips !== 'object') return false
    const imported = normalize(raw, emptyUserData())
    // Folder paths belong to the computer, so keep the ones we have unless there are none yet.
    if (this.data.folders.length > 0) imported.folders = this.data.folders
    this.store.replace(imported)
    return true
  }

  /** Write a dated copy once per day and keep the last 14. */
  autoBackup(dir: string): void {
    if (!this.data.settings.autoBackup) return
    const today = new Date().toISOString().slice(0, 10)
    const name = `userdata-${today}.json`
    try {
      mkdirSync(dir, { recursive: true })
      if (!existsSync(join(dir, name))) {
        this.store.flush()
        writeFileSync(join(dir, name), JSON.stringify(this.data))
        this.store.mutate((d) => {
          d.lastBackupAt = Date.now()
        })
      }
      const files = readdirSync(dir)
        .filter((f) => /^userdata-\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .sort()
      for (const old of files.slice(0, Math.max(0, files.length - 14))) unlinkSync(join(dir, old))
    } catch (err) {
      console.error('Auto backup failed:', err)
    }
  }
}
