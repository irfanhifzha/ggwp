import { useState } from 'react'
import { openExternal } from '../platform'
import { useReadOnly } from '../read-only'
import type { IframePanel as IframePanelData, PanelPatch } from '../types'
import { normalizeHttpUrl } from '../url'

interface IframePanelProps {
  panel: IframePanelData
  onPatch: (id: string, patch: PanelPatch) => void
}

export function IframePanel({ panel, onPatch }: IframePanelProps) {
  const readOnly = useReadOnly()
  const [field, setField] = useState({ value: panel.url, source: panel.url })
  const [error, setError] = useState('')

  // Reflect external changes (import, clear all) without an effect.
  if (field.source !== panel.url) setField({ value: panel.url, source: panel.url })
  const draftUrl = field.value

  const loadUrl = (url: string) => {
    const normalized = normalizeHttpUrl(url)

    if (url.trim() && !normalized) {
      setError('Enter a valid http(s) link.')
      return
    }

    setError('')
    onPatch(panel.id, { url: normalized ?? '' })
  }

  return (
    <div className="iframe-body">
      <form
        className="iframe-form"
        onSubmit={(event) => {
          event.preventDefault()
          loadUrl(draftUrl)
        }}
      >
        <input
          className="field"
          value={draftUrl}
          aria-label="Iframe URL"
          placeholder="https://example.com"
          inputMode="url"
          spellCheck={false}
          disabled={readOnly}
          onChange={(event) => setField({ ...field, value: event.target.value })}
        />
        <button type="submit" className="toolbar-button" disabled={readOnly}>
          Load
        </button>
      </form>

      {error && <p className="form-error">{error}</p>}

      {panel.url ? (
        <>
          <iframe
            className="iframe-frame"
            src={panel.url}
            title={panel.title || 'Embedded page'}
            loading="lazy"
          />
          <p className="panel-hint">
            Not showing?{' '}
            <a
              href={panel.url}
              onClick={(event) => {
                event.preventDefault()
                void openExternal(panel.url)
              }}
            >
              Open it in your browser
            </a>
            . Some sites block embedding.
          </p>
        </>
      ) : (
        <div className="panel-empty">
          <p>Paste a link to embed it here.</p>
          <p className="panel-hint">
            Uses the browser&apos;s built-in viewer for PDFs and other pages.
          </p>
        </div>
      )}
    </div>
  )
}
