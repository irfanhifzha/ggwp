import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { saveTextFile } from '../platform'
import { exportFileName, serializeWorkspace } from '../storage'
import { buildLayoutUrl, buildWorkspaceUrl } from '../urlParams'
import type { WorkspaceData } from '../types'

interface ExportModalProps {
  isOpen: boolean
  workspace: WorkspaceData
  onClose: () => void
  onNotice?: (message: string) => void
}

type Tab = 'file' | 'text' | 'link'
type LinkMode = 'layout' | 'full'

export function ExportModal({ isOpen, workspace, onClose, onNotice }: ExportModalProps) {
  const [activeTab, setActiveTab] = useState<Tab>('file')
  const [linkMode, setLinkMode] = useState<LinkMode>('layout')
  const [copied, setCopied] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const jsonString = useMemo(() => serializeWorkspace(workspace), [workspace])
  const byteSize = useMemo(() => new Blob([jsonString]).size, [jsonString])
  const formattedSize = byteSize < 1024 ? `${byteSize} B` : `${(byteSize / 1024).toFixed(1)} KB`
  const shareLink = useMemo(
    () =>
      isOpen && activeTab === 'link'
        ? linkMode === 'layout'
          ? buildLayoutUrl(workspace)
          : buildWorkspaceUrl(workspace)
        : '',
    [activeTab, isOpen, linkMode, workspace],
  )

  const closeModal = useCallback(() => {
    setCopied(false)
    onClose()
  }, [onClose])

  const switchTab = useCallback((tab: Tab) => {
    setActiveTab(tab)
    setCopied(false)
  }, [])

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, closeModal])

  // Focus the read-only textarea when switching to a copyable tab.
  useEffect(() => {
    if (isOpen && (activeTab === 'text' || activeTab === 'link')) {
      textareaRef.current?.focus()
      textareaRef.current?.select()
    }
  }, [isOpen, activeTab, linkMode])

  if (!isOpen) return null

  const handleDownload = async () => {
    try {
      const result = await saveTextFile(exportFileName(), jsonString)
      if (result.canceled) return
      onNotice?.(result.path ? `Workspace saved to ${result.path}` : 'Workspace downloaded as JSON.')
      closeModal()
    } catch {
      onNotice?.('Could not save the workspace file.')
    }
  }

  const copyText = async (text: string, message: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        textareaRef.current?.select()
        document.execCommand('copy')
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      onNotice?.(message)
    } catch {
      // Fallback for browsers without clipboard permissions.
      textareaRef.current?.select()
      document.execCommand('copy')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      onNotice?.(message)
    }
  }

  const handleCopy = () => void copyText(jsonString, 'Workspace JSON copied to clipboard.')
  const handleCopyLink = () => void copyText(shareLink, 'Share link copied to clipboard.')

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal()
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
      >
        <div className="modal-head">
          <h2 id="export-dialog-title" className="modal-title">
            Export Workspace
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close dialog"
            onClick={closeModal}
          >
            ✕
          </button>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="Export methods">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'file'}
            className={`modal-tab ${activeTab === 'file' ? 'active' : ''}`}
            onClick={() => switchTab('file')}
          >
            JSON File
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'text'}
            className={`modal-tab ${activeTab === 'text' ? 'active' : ''}`}
            onClick={() => switchTab('text')}
          >
            Copy Text
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'link'}
            className={`modal-tab ${activeTab === 'link' ? 'active' : ''}`}
            onClick={() => switchTab('link')}
          >
            Share Link
          </button>
        </div>

        <div className="modal-body">
          {activeTab === 'file' && (
            <div className="export-file-pane">
              <div className="export-file-icon" aria-hidden="true">
                💾
              </div>
              <p className="export-file-label">
                Download your workspace as a portable <strong>.json</strong> file.
              </p>
              <div className="export-meta">
                <span className="export-meta-item">{workspace.panels.length} panel(s)</span>
                <span className="export-meta-dot">•</span>
                <span className="export-meta-item">{workspace.columns} column(s)</span>
                <span className="export-meta-dot">•</span>
                <span className="export-meta-item">{formattedSize}</span>
              </div>
            </div>
          )}

          {activeTab === 'text' && (
            <div className="export-copy-pane">
              <div className="export-copy-header">
                <span className="panel-hint">Workspace JSON payload ({formattedSize}):</span>
              </div>
              <textarea
                ref={textareaRef}
                className="field import-textarea"
                rows={8}
                readOnly
                value={jsonString}
                onClick={(e) => (e.target as HTMLTextAreaElement).select()}
              />
              <div className="import-paste-toolbar">
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    textareaRef.current?.focus()
                    textareaRef.current?.select()
                  }}
                >
                  Select all
                </button>
                <span className="panel-hint import-shortcut-hint">
                  Click text to select all
                </span>
              </div>
            </div>
          )}

          {activeTab === 'link' && (
            <div className="export-copy-pane">
              <div className="export-copy-header">
                <span className="panel-hint">
                  {linkMode === 'layout' ? 'Grid layout link:' : 'Full workspace link:'}
                </span>
                <span className="panel-hint">{shareLink.length.toLocaleString()} chars</span>
              </div>

              <div className="link-mode-tabs">
                <button
                  type="button"
                  className={`link-mode-button ${linkMode === 'layout' ? 'active' : ''}`}
                  aria-pressed={linkMode === 'layout'}
                  onClick={() => {
                    setLinkMode('layout')
                    setCopied(false)
                  }}
                >
                  Grid layout
                </button>
                <button
                  type="button"
                  className={`link-mode-button ${linkMode === 'full' ? 'active' : ''}`}
                  aria-pressed={linkMode === 'full'}
                  onClick={() => {
                    setLinkMode('full')
                    setCopied(false)
                  }}
                >
                  Full workspace
                </button>
                <span className="panel-hint import-shortcut-hint">
                  {linkMode === 'layout' ? 'Columns and panel sizes only' : 'Includes panel content'}
                </span>
              </div>

              <textarea
                ref={textareaRef}
                className="field import-textarea"
                rows={5}
                readOnly
                spellCheck={false}
                value={shareLink}
                onClick={(e) => (e.target as HTMLTextAreaElement).select()}
              />

              <p className="panel-hint">
                Opening the link applies these settings automatically, then removes the
                parameters from the address bar.
              </p>
              {linkMode === 'full' && (
                <p className="panel-hint">
                  Full links include panel content, replace the workspace on this device, and can
                  be read by anyone who has the link. For large workspaces, host the exported JSON
                  and use <code>?import=&lt;url&gt;</code> instead.
                </p>
              )}
              {linkMode === 'full' && shareLink.length > 8000 && (
                <p className="form-error" role="alert">
                  This link is very long; some apps may truncate it. Prefer a hosted JSON import
                  link.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button type="button" className="text-button" onClick={closeModal}>
            Cancel
          </button>
          {activeTab === 'file' ? (
            <button
              type="button"
              className="toolbar-button"
              onClick={() => void handleDownload()}
            >
              Download File
            </button>
          ) : activeTab === 'text' ? (
            <button
              type="button"
              className="toolbar-button"
              onClick={handleCopy}
            >
              {copied ? '✓ Copied!' : 'Copy to Clipboard'}
            </button>
          ) : (
            <button
              type="button"
              className="toolbar-button"
              onClick={handleCopyLink}
            >
              {copied ? '✓ Copied!' : 'Copy Link'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
