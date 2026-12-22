export type PanelType = 'text' | 'iframe' | 'bookmarks' | 'todo'

export interface Bookmark {
  id: string
  title: string
  url: string
  note: string
}

interface PanelCommon {
  id: string
  title: string
  /** How many grid columns the panel occupies. */
  colSpan: number
  /** How many grid rows the panel occupies. */
  rowSpan: number
}

export interface TextPanel extends PanelCommon {
  type: 'text'
  text: string
}

export interface IframePanel extends PanelCommon {
  type: 'iframe'
  url: string
}

export interface BookmarksPanel extends PanelCommon {
  type: 'bookmarks'
  bookmarks: Bookmark[]
}

export interface Todo {
  id: string
  title: string
  description: string
  done: boolean
}

export interface TodoPanel extends PanelCommon {
  type: 'todo'
  todos: Todo[]
}

export type Panel = TextPanel | IframePanel | BookmarksPanel | TodoPanel

export type PanelPatch = Partial<Panel>

export interface WorkspaceData {
  version?: number
  columns: number
  panels: Panel[]
}
