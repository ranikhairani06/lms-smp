"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import Placeholder from "@tiptap/extension-placeholder";
import { extractPlainText, normalizeMaterialContentToHtml } from "@/lib/richText";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Tuliskan penjelasan materi di sini...",
  disabled = false,
  ariaLabel = "Konten materi",
}: RichTextEditorProps) {
  const lastEmittedRef = useRef<string>(value);
  const onChangeRef = useRef(onChange);
  const [, setToolbarTick] = useState(0);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        link: false,
        code: false,
        codeBlock: false,
      }),
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: normalizeMaterialContentToHtml(value),
    editorProps: {
      attributes: {
        class: "tg-rte-prose rich-text-content",
        "aria-label": ariaLabel,
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      const nextValue = extractPlainText(html) ? html : "";
      lastEmittedRef.current = nextValue;
      onChangeRef.current(nextValue);
    },
    onSelectionUpdate: () => {
      setToolbarTick((tick) => tick + 1);
    },
    onTransaction: () => {
      setToolbarTick((tick) => tick + 1);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    if (value === lastEmittedRef.current) return;
    const normalized = normalizeMaterialContentToHtml(value);
    const currentHtml = extractPlainText(editor.getHTML()) ? editor.getHTML() : "";
    if (normalized === currentHtml) {
      lastEmittedRef.current = value;
      return;
    }
    lastEmittedRef.current = value;
    editor.commands.setContent(normalized || "", { emitUpdate: false });
  }, [editor, value]);

  const inTable = Boolean(editor?.isActive("table"));

  function preventBlur(event: React.MouseEvent) {
    event.preventDefault();
  }

  return (
    <div className={`tg-rte ${disabled ? "is-disabled" : ""}`}>
      <div className="tg-rte-toolbar" role="toolbar" aria-label="Format teks materi">
        <button
          type="button"
          className={`tg-rte-btn tg-rte-btn-bold ${editor?.isActive("bold") ? "is-active" : ""}`}
          title="Tebal (Ctrl+B)"
          aria-label="Tebal"
          aria-pressed={Boolean(editor?.isActive("bold"))}
          disabled={disabled || !editor}
          onMouseDown={preventBlur}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          B
        </button>

        <button
          type="button"
          className={`tg-rte-btn tg-rte-btn-italic ${editor?.isActive("italic") ? "is-active" : ""}`}
          title="Miring (Ctrl+I)"
          aria-label="Miring"
          aria-pressed={Boolean(editor?.isActive("italic"))}
          disabled={disabled || !editor}
          onMouseDown={preventBlur}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          I
        </button>

        <button
          type="button"
          className={`tg-rte-btn tg-rte-btn-underline ${editor?.isActive("underline") ? "is-active" : ""}`}
          title="Garis bawah (Ctrl+U)"
          aria-label="Garis bawah"
          aria-pressed={Boolean(editor?.isActive("underline"))}
          disabled={disabled || !editor}
          onMouseDown={preventBlur}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          U
        </button>

        <span className="tg-rte-divider" aria-hidden="true" />

        <button
          type="button"
          className={`tg-rte-btn ${editor?.isActive("bulletList") ? "is-active" : ""}`}
          title="Daftar poin"
          aria-label="Daftar poin"
          aria-pressed={Boolean(editor?.isActive("bulletList"))}
          disabled={disabled || !editor}
          onMouseDown={preventBlur}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="9" y1="6" x2="20" y2="6" />
            <line x1="9" y1="12" x2="20" y2="12" />
            <line x1="9" y1="18" x2="20" y2="18" />
            <circle cx="4.5" cy="6" r="1.25" fill="currentColor" stroke="none" />
            <circle cx="4.5" cy="12" r="1.25" fill="currentColor" stroke="none" />
            <circle cx="4.5" cy="18" r="1.25" fill="currentColor" stroke="none" />
          </svg>
        </button>

        <button
          type="button"
          className={`tg-rte-btn ${editor?.isActive("orderedList") ? "is-active" : ""}`}
          title="Daftar bernomor"
          aria-label="Daftar bernomor"
          aria-pressed={Boolean(editor?.isActive("orderedList"))}
          disabled={disabled || !editor}
          onMouseDown={preventBlur}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="10" y1="6" x2="21" y2="6" />
            <line x1="10" y1="12" x2="21" y2="12" />
            <line x1="10" y1="18" x2="21" y2="18" />
            <path d="M4 6h1v4" />
            <path d="M4 10h2" />
            <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
          </svg>
        </button>

        <button
          type="button"
          className={`tg-rte-btn ${inTable ? "is-active" : ""}`}
          title={inTable ? "Sedang di dalam tabel" : "Sisipkan tabel 3×3"}
          aria-label="Sisipkan tabel"
          aria-pressed={inTable}
          disabled={disabled || !editor}
          onMouseDown={preventBlur}
          onClick={() => {
            if (!editor) return;
            if (!inTable) {
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
            } else {
              editor.chain().focus().run();
            }
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="3" y1="10" x2="21" y2="10" />
            <line x1="9" y1="10" x2="9" y2="20" />
            <line x1="15" y1="10" x2="15" y2="20" />
          </svg>
        </button>
      </div>

      {inTable && !disabled && (
        <div className="tg-rte-table-bar" role="toolbar" aria-label="Pengaturan tabel">
          <span className="tg-rte-table-label">Tabel:</span>
          <button
            type="button"
            className="tg-rte-table-btn"
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().addRowAfter().run()}
          >
            + Baris
          </button>
          <button
            type="button"
            className="tg-rte-table-btn"
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().deleteRow().run()}
          >
            - Baris
          </button>
          <button
            type="button"
            className="tg-rte-table-btn"
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().addColumnAfter().run()}
          >
            + Kolom
          </button>
          <button
            type="button"
            className="tg-rte-table-btn"
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().deleteColumn().run()}
          >
            - Kolom
          </button>
          <button
            type="button"
            className="tg-rte-table-btn is-danger"
            onMouseDown={preventBlur}
            onClick={() => editor?.chain().focus().deleteTable().run()}
          >
            Hapus Tabel
          </button>
        </div>
      )}

      <div
        className="tg-rte-surface"
        onClick={() => {
          if (editor && !editor.isFocused && !disabled) {
            editor.commands.focus();
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
