// Types shared by the main process, the preload script and the renderer.

export interface FolderConfig {
  id: string
  path: string
  /** Name shown in the UI and on clip badges, for example "OBS". */
  name: string
  includeSubfolders: boolean
  /** Link a separate audio file with the same name (for example a mic .m4a) to the mp4. */
  pairAudio: boolean
  /** Offer subfolder names as tag suggestions. */
  suggestTags: boolean
}

export interface FolderInfo extends FolderConfig {
  online: boolean
  clipCount: number
  totalBytes: number
  scanning: boolean
}

export interface AudioTrackInfo {
  /** Index among the audio streams of the file (0 based). */
  index: number
  codec: string
  channels: number
  title?: string
}

export interface ClipFile {
  path: string
  folderId: string
  size: number
  mtimeMs: number
  /** A separate audio file that belongs to this video, if any. */
  audioPath?: string
}

export interface Clip {
  /** Stable id based on file name and size, so it survives moving a file to another folder. */
  key: string
  name: string
  /** Recording time in ms since epoch (from the file name, else the file date). */
  date: number
  size: number
  durationMs?: number
  width?: number
  height?: number
  fps?: number
  audioTracks?: AudioTrackInfo[]
  probeFailed?: boolean
  /** All copies of this clip. More than one means duplicates. */
  files: ClipFile[]
  /** Folder names the clip lives in, offered as tag suggestions. */
  hints: string[]
  hasThumb: boolean
}

export interface Tag {
  id: string
  name: string
  /**
   * Tags to suggest once this tag is on a clip, as tag ids. One way only: if A suggests B,
   * B does not suggest A unless it says so itself.
   */
  suggests?: string[]
  /** When the tag was last put on a clip (ms since 1970). Used for sorting by "Recent". */
  usedAt?: number
}

export type TagSort = 'name' | 'count' | 'recent'

/** The sidebar filters that are kept between sessions. The search text is not part of it. */
export interface SavedFilters {
  statuses: ('new' | 'watched' | 'tagged' | 'used')[]
  tagIds: string[]
  /** Clips with any of these tags are hidden, even when they also have a tag from tagIds. */
  excludeTagIds: string[]
  tagMode: 'any' | 'all'
  /** Stars from 1 to 5. Unrated clips (0) are shown or hidden by showUnrated, whatever the range. */
  minRating: number
  maxRating: number
  showUnrated: boolean
  dateMode: 'all' | 'day' | 'week' | 'month' | 'year' | 'range'
  /** Any time inside the chosen week, month or year. 0 when the date filter is off. */
  anchor: number
  /** yyyy-mm-dd, for the custom range. */
  rangeFrom: string
  rangeTo: string
  folderIds: string[]
  /** Only clips that are in a project, only clips that are in none, or all of them. */
  inProject: 'any' | 'yes' | 'no'
}

/** The parts of the library view a preset can also keep, besides status, tags and rating. */
export interface PresetParts {
  date: boolean
  folders: boolean
  sort: boolean
}

/** A named combination of filters (and optionally a date, folders and a sort order) you can switch to. */
export interface Preset {
  id: string
  name: string
  /** The filters of the preset. Date and folders only count when `parts` says so. */
  filters: SavedFilters
  parts: PresetParts
  /** The sort rules. Only used when `parts.sort` is on. */
  sortRules: SortRule[]
  /** A key combination such as "Alt+1", or null. */
  hotkey: string | null
}

/** A goal or a highlight at one spot in a clip, with one of the normal tags on it if you like. */
export interface Moment {
  type: 'goal' | 'highlight'
  /** Time in ms from the start of the file. */
  ms: number
  tagId?: string
  /** A few words about what happens here, like "pass". Not a tag. */
  note?: string
}

/** Where things happen in a clip, for a montage. */
export interface ClipMarks {
  /** Begin of the part that has to be in the montage. */
  startMs?: number
  /** End of that part. Always after startMs. */
  endMs?: number
  /** In the order they happen. At most one goal. */
  moments: Moment[]
  /** Tags that are on the clip only because a moment has them. They leave with their last moment. */
  momentOnlyTags?: string[]
}

export interface ClipUser {
  tags: string[]
  marks?: ClipMarks
  /** 0 means not rated. */
  rating: number
  watched: boolean
  /** Used in a video: set by hand, or because the clip is in a project (see usedManual). */
  used: boolean
  /** The "already used" switch, for clips used before Clip Shelf. A clip in a project counts as used either way. */
  usedManual?: boolean
  note: string
  ignoredHints: string[]
}

export type ProjectStatus = 'working' | 'published'

export interface Project {
  id: string
  name: string
  status: ProjectStatus
  link: string
  notes: string
  /** Every clip in the project. */
  clipKeys: string[]
  /** The clips that have a place in the order, first to last. Always a part of clipKeys. */
  order: string[]
  /** Clips with a place that are left out of the video, so they are not dragged to the editor. */
  skipped: string[]
  /** Clips that were dragged to the editor. Always in the order and never skipped. */
  sent: string[]
  createdAt: number
}

export interface TrackLevel {
  /** 0 to 1 */
  volume: number
  muted: boolean
}

export type SortField = 'date' | 'rating' | 'length' | 'size' | 'name' | 'random'
export interface SortRule {
  field: SortField
  dir: 'asc' | 'desc'
}

export type AnimationMode = 'system' | 'on' | 'off'
export type AnimationSpeed = 'slow' | 'normal' | 'fast'
/** Settings open as a window over the library, or as a page that replaces it. */
export type MergeTagsInPresets = 'ask' | 'always' | 'never'

/** What the rank meter under the two videos shows: the overview strip and the row, only the strip, or nothing. */
export type RankMeterMode = 'thumbnails' | 'stripes' | 'off'
export type RankMeterSize = 'small' | 'medium' | 'large'

export type SettingsView = 'window' | 'page'

export interface Settings {
  editorName: string
  dragIncludeAudio: boolean
  autoplayNext: boolean
  loop: boolean
  /** Show keyboard shortcut hints next to buttons and fields. */
  showKeyHints: boolean
  /** Order of the tag lists in the sidebar and in Settings, Tags. */
  tagSort: TagSort
  /** In the sidebar, tags you are showing or hiding come first, above the rest. */
  statusTagsFirst: boolean
  /** New tags start with a capital letter. */
  capitalizeTags: boolean
  /** Open Settings as a window over the library, or as a full page. */
  settingsView: SettingsView
  /** Open Settings on the tab you used last. When off it starts on the first tab. */
  rememberSettingsTab: boolean
  /** 'system' follows the operating system's reduced motion setting. */
  animations: AnimationMode
  animationSpeed: AnimationSpeed
  /** The filters as you left them, so the library opens where you stopped. */
  savedFilters: SavedFilters | null
  /** The presets, in the order they are shown. Null until the default presets have been added. */
  presets: Preset[] | null
  /** The preset the filters were taken from. The filters can have been changed since. */
  activePresetId: string | null
  /** The project that the Add to project key puts clips in. */
  activeProjectId: string | null
  /** In the player, play only from the begin mark to the end mark. */
  onlyPart: boolean
  /** The tag used last on a moment. It is offered first for the next one. */
  lastMomentTagId: string | null
  /** The publish window: make the project with the unused clips the active one. As you left it. */
  publishActivatesNew: boolean
  /** Rank mode only compares a clip with clips around the same star rating. */
  rankUseRatings: boolean
  /** Rank mode plays only the marked part of a clip. Separate from the switch of the player. */
  rankOnlyPart: boolean
  /** What the rank meter shows. */
  rankMeter: RankMeterMode
  /** How big the thumbnails in the row of the rank meter are. */
  rankMeterSize: RankMeterSize
  /** When a tag is merged into another: ask whether presets that used the old tag get the new one. */
  mergeTagsInPresets: MergeTagsInPresets
  /** The app version the user last saw, to show a "what's new" notice after an update. */
  lastSeenVersion: string
  /** Volume (0 to 1) that stays the same when switching clips. */
  masterVolume: number
  /** Master mute. Stays on when you switch to another clip. */
  masterMuted: boolean
  /** Show the track names stored in the file, or just "Track 1", "Track 2". */
  trackNames: 'names' | 'numbers'
  /** Remembered volume (0 to 1) per track label, for example "Microphone". */
  trackVolumes: Record<string, number>
  /**
   * Volume and mute per track, remembered for clips that live in the same folder and have the
   * same audio tracks. Keyed by the profile key (see trackProfileKey), then by track label.
   */
  trackProfiles: Record<string, Record<string, TrackLevel>>
  /** Only the actions the user changed. Missing actions use the defaults. */
  keymap: Record<string, string[]>
  ignorePatterns: string[]
  autoBackup: boolean
  thumbSize: number
  group: 'day' | 'week' | 'month' | 'none'
  /** Group by the first sort rule when that is Rating, Length, Size or Name. */
  groupByValue: boolean
  /** How the clips are ordered. The first rule counts most, the next ones break ties. */
  sortRules: SortRule[]
  /** Decides the order when sorting at random. A new number shuffles again. */
  randomSeed: number
}

export interface UserData {
  v: 1
  folders: FolderConfig[]
  tags: Tag[]
  clips: Record<string, ClipUser>
  projects: Project[]
  settings: Settings
  lastBackupAt: number | null
}

export interface Snapshot {
  folders: FolderInfo[]
  clips: Clip[]
  user: UserData
  app: { version: string; platform: string; packaged: boolean; testCopy: boolean }
  /** Latest update status, in case an update event came in before the window was listening. */
  update: UpdateStatus
}

export interface ClipBulkPatch {
  addTags?: string[]
  /** Where in the tag list addTags go. Missing means at the end. */
  addTagsAt?: number
  removeTags?: string[]
  /** New marks for the clip. Its tags follow what is on the moments. */
  marks?: ClipMarks
  set?: Partial<ClipUser>
}

export interface PreparedTrack {
  /** Stable name of the track: its real name from the file, else "Track N". Volumes are remembered by this. */
  label: string
  /** Always "Track N", for people who prefer numbers over names. */
  number: string
  url: string
  /** "embedded" tracks come out of the mp4, "file" tracks are separate audio files. */
  kind: 'embedded' | 'file'
}

export interface PreparedAudio {
  tracks: PreparedTrack[]
  /**
   * True when the first track is the video's own audio. The video element then plays it
   * (through the mixer) and must not be muted. False when every track is a separate file.
   */
  useVideoAudio: boolean
}

export interface TrashResult {
  trashed: number
  failed: string[]
  /** Files left alone because the test copy only deletes inside its own folder. */
  refused: string[]
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
  version?: string
  percent?: number
  message?: string
}

export interface LibraryDelta {
  upserts: Clip[]
  removes: string[]
}

export interface JobProgress {
  pending: number
  total: number
}

export interface ApiEvents {
  'library:delta': LibraryDelta
  'folders:changed': FolderInfo[]
  'thumb:ready': string[]
  'jobs:progress': JobProgress
  'user:replaced': UserData
  'updater:status': UpdateStatus
  /** The back (-1) or forward (1) button of the mouse, as the system reports it. */
  'nav:step': 1 | -1
}

export type ApiEventName = keyof ApiEvents
