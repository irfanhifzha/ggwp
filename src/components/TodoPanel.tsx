import { useState } from 'react'
import { useReadOnly } from '../read-only'
import { createId } from '../storage'
import type { PanelPatch, Todo, TodoPanel as TodoPanelData } from '../types'

interface TodoPanelProps {
  panel: TodoPanelData
  onPatch: (id: string, patch: PanelPatch) => void
}

interface Draft {
  title: string
  description: string
}

const EMPTY_DRAFT: Draft = { title: '', description: '' }

export function TodoPanel({ panel, onPatch }: TodoPanelProps) {
  const readOnly = useReadOnly()
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState('')
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY_DRAFT)
  const [editError, setEditError] = useState('')

  const saveTodos = (todos: Todo[]) => onPatch(panel.id, { todos })

  const addTodo = () => {
    const title = draft.title.trim()
    if (!title) {
      setError('Give the task a title.')
      return
    }

    saveTodos([
      ...panel.todos,
      { id: createId(), title, description: draft.description.trim(), done: false },
    ])
    setDraft(EMPTY_DRAFT)
    setError('')
  }

  const toggleTodo = (id: string) => {
    saveTodos(
      panel.todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo)),
    )
  }

  const startEdit = (todo: Todo) => {
    setEditingId(todo.id)
    setEditDraft({ title: todo.title, description: todo.description })
    setEditError('')
  }

  const saveEdit = (id: string) => {
    const title = editDraft.title.trim()
    if (!title) {
      setEditError('Give the task a title.')
      return
    }

    saveTodos(
      panel.todos.map((todo) =>
        todo.id === id
          ? { ...todo, title, description: editDraft.description.trim() }
          : todo,
      ),
    )
    setEditingId('')
    setEditError('')
  }

  return (
    <div className="todo-body">
      <form
        className="todo-form"
        onSubmit={(event) => {
          event.preventDefault()
          addTodo()
        }}
      >
        <input
          className="field"
          value={draft.title}
          aria-label="Task title"
          placeholder="What needs doing?"
          disabled={readOnly}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        />
        <div className="todo-form-row">
          <input
            className="field"
            value={draft.description}
            aria-label="Task description"
            placeholder="Description (optional)"
            disabled={readOnly}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
          <button type="submit" className="toolbar-button" disabled={readOnly}>
            Add
          </button>
        </div>
        {error && <p className="form-error">{error}</p>}
      </form>

      {panel.todos.length === 0 ? (
        <p className="panel-empty">Nothing on the list yet.</p>
      ) : (
        <ul className="todo-list">
          {panel.todos.map((todo) =>
            editingId === todo.id ? (
              <li key={todo.id} className="todo-item">
                <form
                  className="todo-form todo-edit-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    saveEdit(todo.id)
                  }}
                >
                  <input
                    className="field"
                    value={editDraft.title}
                    aria-label="Task title"
                    placeholder="What needs doing?"
                    disabled={readOnly}
                    autoFocus
                    onChange={(event) =>
                      setEditDraft({ ...editDraft, title: event.target.value })
                    }
                  />
                  <input
                    className="field"
                    value={editDraft.description}
                    aria-label="Task description"
                    placeholder="Description (optional)"
                    disabled={readOnly}
                    onChange={(event) =>
                      setEditDraft({ ...editDraft, description: event.target.value })
                    }
                  />
                  {editError && <p className="form-error">{editError}</p>}
                  <div className="todo-form-row">
                    <button type="submit" className="toolbar-button" disabled={readOnly}>
                      Save
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setEditingId('')
                        setEditError('')
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={todo.id} className={`todo-item${todo.done ? ' todo-item-done' : ''}`}>
                <input
                  type="checkbox"
                  className="todo-check"
                  checked={todo.done}
                  disabled={readOnly}
                  aria-label={`Mark ${todo.title} as ${todo.done ? 'not done' : 'done'}`}
                  onChange={() => toggleTodo(todo.id)}
                />
                <div className="todo-text">
                  <p className="todo-title">{todo.title}</p>
                  {todo.description && <p className="todo-description">{todo.description}</p>}
                </div>
                <button
                  type="button"
                  className="icon-button"
                  title="Edit task"
                  aria-label={`Edit ${todo.title}`}
                  disabled={readOnly}
                  onClick={() => startEdit(todo)}
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="icon-button icon-button-danger"
                  title="Delete task"
                  aria-label={`Delete ${todo.title}`}
                  disabled={readOnly}
                  onClick={() => saveTodos(panel.todos.filter((item) => item.id !== todo.id))}
                >
                  ✕
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  )
}
