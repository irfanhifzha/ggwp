import {
  MAX_COLUMNS,
  MAX_PANELS,
  MAX_ROW_SPAN,
  MIN_COLUMNS,
  clampColumns,
  clampSpan,
  parseWorkspaceText,
  serializeWorkspace,
} from './storage'
import { isDesktop } from './platform'
import type { Panel, WorkspaceData } from './types'
import { normalizeHttpUrl } from './url'

/**
 * URL startup parameters.
 *
 * Layout parameters are applied on top of the saved workspace (or an imported
 * workspace), then removed from the address bar so a later reload does not
 * overwrite edits made after the link was opened.
 */
export interface UrlStartup {
  /** Workspace decoded from an inline data/workspace parameter or an encoded import/settings value. */
  workspace: WorkspaceData | null
  /** Requested grid column count, already clamped. */
  columns: number | null
  /** Per-panel column spans from the spans parameter. */
  colSpans: number[] | null
  /** Per-panel row spans from rows. */
  rowSpans: number[] | null
  /** Remote JSON workspace to fetch after mount. */
  importUrl: string | null
  /** Query keys to strip as soon as the inline settings have been applied. */
  consumedKeys: string[]
  /** Remote import key, stripped only after a successful download. */
  importKey: string | null
  /** User-facing problems with the supplied parameters. */
  errors: string[]
}

function parseSpanList(raw: string): number[] | null {
  const tokens = raw.split(/[,\s]+/).filter(Boolean)
  if (tokens.length === 0) return null

  const values = tokens.slice(0, MAX_PANELS).map((token) => Number(token))
  if (values.some((value) => !Number.isFinite(value))) return null

  return values.map((value) => Math.max(1, Math.round(value)))
}

function preview(value: string, max = 80): string {
  return value.length > max ? `${value.slice(0, max)}…` : value
}

function looksLikeEncodedPayload(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return true
  if (trimmed.includes('%')) return true
  return /^[A-Za-z0-9+/_=-]{16,}$/.test(trimmed)
}

function isExplicitRemoteUrl(value: string): boolean {
  return (
    /^https?:\/\//i.test(value) ||
    /^\/\//.test(value) ||
    /^[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(value)
  )
}

function toRemoteUrl(value: string): string | null {
  const candidate = value.startsWith('//') ? `https:${value}` : value

  // Allow same-origin relative imports such as ?import=./workspace.json.
  if (
    typeof window !== 'undefined' &&
    (candidate.startsWith('/') || candidate.startsWith('./') || candidate.startsWith('../'))
  ) {
    try {
      const url = new URL(candidate, window.location.href)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString()
    } catch {
      return null
    }
  }

  return normalizeHttpUrl(candidate)
}

/**
 * Reads all supported settings from a query string. Missing values stay null
 * so the caller can tell the difference between "leave as-is" and "set to 1".
 */
export function readUrlStartup(search = window.location.search): UrlStartup {
  const params = new URLSearchParams(search)
  const consumedKeys: string[] = []
  const errors: string[] = []

  const take = (...names: string[]) => {
    const present = names.filter((name) => params.has(name))
    consumedKeys.push(...present)
    const key = present[0]
    return key ? { key, value: params.get(key) ?? '' } : null
  }

  const keepForRetry = (key: string) => {
    const index = consumedKeys.indexOf(key)
    if (index !== -1) consumedKeys.splice(index, 1)
  }

  let columns: number | null = null
  const columnsParam = take('cols', 'columns', 'layout')
  if (columnsParam) {
    const value = Number(columnsParam.value)
    if (columnsParam.value.trim() && Number.isFinite(value)) {
      columns = clampColumns(value)
    } else {
      keepForRetry(columnsParam.key)
      errors.push(
        `Ignored ${columnsParam.key}="${preview(columnsParam.value)}"; use ${MIN_COLUMNS}-${MAX_COLUMNS}.`,
      )
    }
  }

  let colSpans: number[] | null = null
  const spansParam = take('spans')
  if (spansParam) {
    colSpans = parseSpanList(spansParam.value)
    if (!colSpans) {
      keepForRetry(spansParam.key)
      errors.push(
        `Ignored ${spansParam.key}="${preview(spansParam.value)}"; use comma-separated numbers.`,
      )
    }
  }

  let rowSpans: number[] | null = null
  const rowsParam = take('rows')
  if (rowsParam) {
    rowSpans = parseSpanList(rowsParam.value)
    if (!rowSpans) {
      keepForRetry(rowsParam.key)
      errors.push(`Ignored rows="${preview(rowsParam.value)}"; use comma-separated numbers.`)
    }
  }

  let workspace: WorkspaceData | null = null
  let importUrl: string | null = null
  let importKey: string | null = null

  const inlineParam = take('data', 'workspace')
  const importParam = take('import', 'settings')

  if (inlineParam) {
    const decoded = decodeWorkspacePayload(inlineParam.value)
    if (decoded.workspace) {
      workspace = decoded.workspace
    } else {
      keepForRetry(inlineParam.key)
      errors.push(decoded.error ?? `Could not read ${inlineParam.key} from the URL.`)
    }
  } else if (importParam) {
    const value = importParam.value.trim()

    if (isExplicitRemoteUrl(value)) {
      const url = toRemoteUrl(value)
      if (url) {
        importUrl = url
        importKey = importParam.key
        // Keep the import parameter visible until the download succeeds.
        keepForRetry(importParam.key)
      } else {
        keepForRetry(importParam.key)
        errors.push(`Could not use ${importParam.key}="${preview(importParam.value)}" as a URL.`)
      }
    } else {
      const decoded = decodeWorkspacePayload(value)
      if (decoded.workspace) {
        workspace = decoded.workspace
      } else if (looksLikeEncodedPayload(value)) {
        keepForRetry(importParam.key)
        errors.push(decoded.error ?? `Could not read ${importParam.key} from the URL.`)
      } else {
        const url = toRemoteUrl(value)
        if (url) {
          importUrl = url
          importKey = importParam.key
          keepForRetry(importParam.key)
        } else {
          keepForRetry(importParam.key)
          errors.push(
            `The ${importParam.key} parameter must be a workspace URL or encoded workspace JSON.`,
          )
        }
      }
    }
  }

  return { workspace, columns, colSpans, rowSpans, importUrl, consumedKeys, importKey, errors }
}

/** True when the URL asks for any grid-level layout change. */
export function hasUrlLayout(startup: UrlStartup): boolean {
  return startup.columns !== null || startup.colSpans !== null || startup.rowSpans !== null
}

/**
 * Applies URL layout overrides without mutating the input workspace. Missing
 * spans keep the panel's current value, so a short list only changes the first
 * panels. Column spans are clamped to the active column count.
 */
export function applyUrlLayout(workspace: WorkspaceData, startup: UrlStartup): WorkspaceData {
  if (!hasUrlLayout(startup)) return workspace

  const columns = startup.columns === null ? workspace.columns : clampColumns(startup.columns)
  const panels = workspace.panels.map((panel, index) => {
    const colSpan = startup.colSpans
      ? clampSpan(startup.colSpans[index] ?? panel.colSpan, columns)
      : Math.min(panel.colSpan, columns)
    const rowSpan = startup.rowSpans
      ? clampSpan(startup.rowSpans[index] ?? panel.rowSpan, MAX_ROW_SPAN)
      : panel.rowSpan

    if (colSpan === panel.colSpan && rowSpan === panel.rowSpan) return panel
    return { ...panel, colSpan, rowSpan } as Panel
  })

  return { ...workspace, columns, panels }
}

/** Removes consumed settings from the address bar without adding history entries. */
export function consumeUrlParams(keys: string[]): void {
  if (typeof window === 'undefined' || keys.length === 0) return

  const url = new URL(window.location.href)
  let changed = false
  for (const key of keys) {
    if (!url.searchParams.has(key)) continue
    url.searchParams.delete(key)
    changed = true
  }
  if (!changed) return

  try {
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {
    // Some embedded webviews restrict history changes; the app still works.
  }
}

/**
 * Decodes inline workspace data from raw JSON, percent-encoded JSON, or
 * base64/base64url. Returns an error for malformed input that clearly intended
 * to be a workspace payload.
 */
export function decodeWorkspacePayload(raw: string): {
  workspace: WorkspaceData | null
  error?: string
} {
  const trimmed = raw.trim()
  if (!trimmed) return { workspace: null, error: 'The URL workspace payload is empty.' }

  const parseText = (text: string) => {
    const result = parseWorkspaceText(text)
    if (result.data) return { workspace: result.data }
    return { workspace: null, error: result.error ?? 'That URL did not contain a valid workspace.' }
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return parseText(trimmed)

  if (trimmed.includes('%')) {
    try {
      const decoded = decodeURIComponent(trimmed)
      if (decoded.trim().startsWith('{') || decoded.trim().startsWith('[')) {
        return parseText(decoded)
      }
    } catch {
      // Ignore malformed escapes and try base64 next.
    }
  }

  // URLSearchParams turns "+" into a space, so accept that form too.
  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/').replace(/ /g, '+')
  try {
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const decoded = new TextDecoder().decode(bytes)
    if (decoded.trim().startsWith('{') || decoded.trim().startsWith('[')) {
      return parseText(decoded)
    }
  } catch {
    // Not base64.
  }

  return { workspace: null, error: 'Could not read workspace JSON from that URL parameter.' }
}

/** Downloads and validates a remote workspace JSON file. */
export async function fetchWorkspaceFromUrl(
  url: string,
): Promise<{ workspace: WorkspaceData | null; error?: string }> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12_000)

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    if (!response.ok) {
      return {
        workspace: null,
        error: `Could not load the workspace URL (HTTP ${response.status}).`,
      }
    }

    const text = await response.text()
    if (text.length > 2_000_000) {
      return { workspace: null, error: 'The workspace URL response is too large.' }
    }

    const result = parseWorkspaceText(text)
    if (!result.data) {
      return { workspace: null, error: result.error ?? 'That URL did not contain a valid workspace.' }
    }
    return { workspace: result.data }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { workspace: null, error: 'The workspace URL timed out.' }
    }
    return {
      workspace: null,
      error: 'Could not load the workspace URL. Check the link and whether the host allows CORS.',
    }
  } finally {
    clearTimeout(timeout)
  }
}

/** Encodes a workspace as compact base64url JSON for a share link. */
export function encodeWorkspacePayload(workspace: WorkspaceData): string {
  const bytes = new TextEncoder().encode(serializeWorkspace(workspace))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const FALLBACK_WEB_ORIGIN = 'https://ggwplab.pages.dev/'

function shareBaseUrl(baseHref = window.location.href): URL {
  if (isDesktop) return new URL(FALLBACK_WEB_ORIGIN)

  const url = new URL(baseHref)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return new URL(FALLBACK_WEB_ORIGIN)
  }
  url.search = ''
  url.hash = ''
  return url
}

/** Builds a short link that applies only the current grid layout. */
export function buildLayoutUrl(workspace: WorkspaceData, baseHref?: string): string {
  const url = shareBaseUrl(baseHref)
  url.searchParams.set('cols', String(workspace.columns))
  if (workspace.panels.length > 0) {
    url.searchParams.set('spans', workspace.panels.map((panel) => panel.colSpan).join(','))
    url.searchParams.set('rows', workspace.panels.map((panel) => panel.rowSpan).join(','))
  }
  return url.toString()
}

/** Builds a link containing the complete workspace, including panel content. */
export function buildWorkspaceUrl(workspace: WorkspaceData, baseHref?: string): string {
  const url = shareBaseUrl(baseHref)
  url.searchParams.set('data', encodeWorkspacePayload(workspace))
  return url.toString()
}
