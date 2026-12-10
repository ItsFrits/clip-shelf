// The montage file: what a project looks like for a script that puts the montage together.

import { pickedKeys } from './projects'
import type { ClipUser, Moment, Project, Tag } from './types'

/** What a clip of the montage file needs to know about the file itself. */
export interface MontageFile {
  file: string
  /** The separate audio file of the clip. */
  audioFile: string | null
  durationMs?: number
  fps?: number
}

/**
 * The file a montage script reads. Scripts depend on this shape: when a field changes or goes away,
 * `version` goes up. All times are ms from the start of the file.
 */
export interface Montage {
  format: 'clip-shelf-montage'
  version: 1
  project: string
  /** In the order of the project, the best first. */
  clips: {
    rank: number
    file: string
    audioFile: string | null
    durationMs: number | null
    fps: number | null
    /** 0 to 5, where 0 is not rated. */
    rating: number
    tags: string[]
    marks: {
      startMs?: number
      endMs?: number
      moments: { type: Moment['type']; ms: number; tag?: string; note?: string }[]
    }
  }[]
}

/**
 * The montage file of a project: the clips that have a place and are not left out. `fileOf` gives
 * null for a clip whose file cannot be reached, and that clip is left out too.
 */
export function buildMontage(
  project: Pick<Project, 'name' | 'clipKeys' | 'order' | 'skipped'>,
  clips: Record<string, ClipUser>,
  tags: Tag[],
  fileOf: (key: string) => MontageFile | null
): { montage: Montage; unplaced: number; unreachable: number } {
  const names = new Map(tags.map((t) => [t.id, t.name]))
  const montage: Montage = {
    format: 'clip-shelf-montage',
    version: 1,
    project: project.name,
    clips: []
  }
  let unreachable = 0
  for (const key of pickedKeys(project.order, project.skipped)) {
    const f = fileOf(key)
    if (!f) {
      unreachable++
      continue
    }
    const u = clips[key]
    const marks = u?.marks
    montage.clips.push({
      rank: montage.clips.length + 1,
      file: f.file,
      audioFile: f.audioFile,
      durationMs: f.durationMs ?? null,
      fps: f.fps ?? null,
      rating: u?.rating ?? 0,
      tags: (u?.tags ?? []).flatMap((id) => names.get(id) ?? []),
      marks: {
        ...(marks?.startMs !== undefined ? { startMs: marks.startMs } : {}),
        ...(marks?.endMs !== undefined ? { endMs: marks.endMs } : {}),
        moments: [...(marks?.moments ?? [])]
          .sort((a, b) => a.ms - b.ms)
          .map((m) => {
            const tag = m.tagId ? names.get(m.tagId) : undefined
            return {
              type: m.type,
              ms: m.ms,
              ...(tag ? { tag } : {}),
              ...(m.note ? { note: m.note } : {})
            }
          })
      }
    })
  }
  const placed = new Set(project.order)
  const unplaced = project.clipKeys.filter((k) => !placed.has(k)).length
  return { montage, unplaced, unreachable }
}
