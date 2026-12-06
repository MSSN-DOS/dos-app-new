"use client";
import { formatFunctionExpressions } from "./format-function-expressions";
import { bulkMathExamples } from "@/lib/quizzes/bulk-guide";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { functionTextToHtml } from "@/lib/quizzes/function-math";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import katex from "katex";
import "katex/contrib/mhchem";
import {
  Bold,
  Italic,
  Underline,
  ListOrdered,
  List,
  Quote,
  ImagePlus,
  Maximize,
  Minimize,
  Pencil,
  Loader2,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { renderRichText } from "@/lib/rich-text";
import { hasRichTextContent, sanitizeRichText } from "@/lib/sanitize";
import { cn } from "@/lib/utils";
import { richTextExtensions } from "./rich-text-extensions";
import { sciencePalettes } from "@/lib/quizzes/science-palettes";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { InlineGap, gapEditorHtml, gapStorageHtml } from "./inline-gap";
import { resizeQuizImage } from "@/lib/quizzes/resize-image";
import {
  scienceTemplates,
  templateLatex,
  scienceTemplateEditorHtml,
} from "@/lib/quizzes/science-templates";
import { insertMathAtSelection, moveMathPlaceholder } from "./mathlive-node-view";
import { RichTextTools, useRichTextToolbar } from "./rich-text-toolbar";

export type QuizImageUploader = (file: File) => Promise<{ url: string; path: string }>;

export interface RichTextEditorProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string, gapAnswers?: string[]) => void;
  gapAnswers?: string[];
  placeholder?: string;
  clickToEdit?: boolean;
  compact?: boolean;
  uploadImage?: QuizImageUploader;
  readOnly?: boolean;
}

/** One editor for quiz details, questions, options, explanations and passages. */
export function RichTextEditor({
  id,
  label,
  value,
  onChange,
  placeholder = "Click to edit",
  clickToEdit = true,
  compact = false,
  uploadImage,
  gapAnswers,
  readOnly = false,
}: RichTextEditorProps) {
  const toolbar = useRichTextToolbar();
  const [editing, setEditing] = useState(!clickToEdit);
  const [fullscreen, setFullscreen] = useState(false);
  const [mathPanel, setMathPanel] = useState(false);
  const [palette, setPalette] = useState<keyof typeof sciencePalettes>("math");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const extensions = useMemo(() => [...richTextExtensions(), InlineGap], []);
  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    editable: !readOnly,
    content: gapAnswers
      ? gapEditorHtml(scienceTemplateEditorHtml(sanitizeRichText(value)), gapAnswers)
      : scienceTemplateEditorHtml(sanitizeRichText(value)),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
        class: compact
          ? "dos-rich-text min-h-11 px-2 py-2 text-base focus:outline-none"
          : "dos-rich-text min-h-32 p-3 text-base focus:outline-none",
      },
      handlePaste: (_view, event) => {
        const item = Array.from(event.clipboardData?.items ?? []).find((entry) =>
          entry.type.startsWith("image/"),
        );
        const file = item?.getAsFile();
        if (file && uploadImage) {
          event.preventDefault();
          void insertImage(file);
          return true;
        }
        const text = event.clipboardData?.getData("text/plain");
        if (text) {
          event.preventDefault();
          if (!editor?.isEditable) return true;
          try {
            editor
              .chain()
              .insertContent(`<p>${functionTextToHtml(text)}</p>`)
              .run();
            setError(null);
          } catch (cause) {
            // Preserve the pasted text when notation is incomplete; never drop it.
            editor
              .chain()
              .insertContent(
                "<p>" +
                  text
                    .replaceAll("&", "&amp;")
                    .replaceAll("<", "&lt;")
                    .replaceAll(">", "&gt;")
                    .replace(/\r?\n/g, "<br>") +
                  "</p>",
              )
              .run();
            setError(cause instanceof Error ? cause.message : "Check the math syntax");
          }
          return true;
        }
        return false;
      },
    },
    onBlur: ({ editor: blurred, event }) => {
      if (blurred.isDestroyed || !blurred.isEditable) return;
      const target = event.relatedTarget;
      if (target instanceof HTMLElement && blurred.view.dom.contains(target)) return;
      try {
        formatFunctionExpressions(blurred);
        setError(null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Check the expression syntax");
      }
    },
    onUpdate: ({ editor: updated }) => {
      if (!updated.isEditable) return;
      const answers: string[] = [];
      updated.state.doc.descendants((node) => {
        if (node.type.name === "inlineGap") answers.push(String(node.attrs.answer ?? ""));
      });
      onChange(
        gapStorageHtml(sanitizeRichText(updated.getHTML())),
        gapAnswers ? answers : undefined,
      );
    },
  });
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      Object.fromEntries<boolean>(
        [
          "bold",
          "italic",
          "underline",
          "strike",
          "highlight",
          "subscript",
          "superscript",
          "orderedList",
          "bulletList",
          "code",
          "blockquote",
        ].map((mark) => [mark, current?.isActive(mark) ?? false] as const),
      ),
  });
  // External resets/load/save updates are document changes, not server-state fetches.
  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);
  useEffect(() => {
    if (!editor) return;
    const incoming = scienceTemplateEditorHtml(sanitizeRichText(value));
    if (gapStorageHtml(sanitizeRichText(editor.getHTML())) !== incoming) {
      editor.commands.setContent(
        gapAnswers ? gapEditorHtml(incoming, gapAnswers) : incoming,
        { emitUpdate: false },
      );
      return;
    }
    if (gapAnswers) {
      // Answers are stored outside the HTML. Reconcile them without replacing the
      // document, which would discard an active formula's caret during autosave.
      const tr = editor.state.tr;
      let index = 0;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name !== "inlineGap") return;
        const answer = gapAnswers[index++] ?? "";
        if (answer !== node.attrs.answer)
          tr.setNodeMarkup(position, undefined, { ...node.attrs, answer });
      });
      if (tr.docChanged) editor.view.dispatch(tr.setMeta("preventUpdate", true));
    }
  }, [editor, value, gapAnswers]);

  function insertMath(pattern: string, bodySlot = 0) {
    if (editor) insertMathAtSelection(editor, pattern, bodySlot);
  }

  async function insertImage(file: File) {
    if (!editor || !uploadImage) return;
    setUploading(true);
    setError(null);
    try {
      const image = await uploadImage(await resizeQuizImage(file));
      editor
        .chain()
        .focus()
        .insertContent({
          type: "image",
          attrs: { src: image.url, storagePath: image.path, alt: file.name },
        })
        .run();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not upload the image. Try again.",
      );
    } finally {
      setUploading(false);
      if (imageInput.current) imageInput.current.value = "";
    }
  }

  const actions: { label: string; icon: LucideIcon; mark?: string; run: () => void }[] = [
    {
      label: "Bold",
      icon: Bold,
      mark: "bold",
      run: () => {
        editor?.chain().focus().toggleBold().run();
      },
    },
    {
      label: "Italic",
      icon: Italic,
      mark: "italic",
      run: () => {
        editor?.chain().focus().toggleItalic().run();
      },
    },
    {
      label: "Underline",
      icon: Underline,
      mark: "underline",
      run: () => {
        editor?.chain().focus().toggleUnderline().run();
      },
    },
    {
      label: "Numbered list",
      icon: ListOrdered,
      mark: "orderedList",
      run: () => {
        editor?.chain().focus().toggleOrderedList().run();
      },
    },
    {
      label: "Bullet list",
      icon: List,
      mark: "bulletList",
      run: () => {
        editor?.chain().focus().toggleBulletList().run();
      },
    },
    {
      label: "Blockquote",
      icon: Quote,
      mark: "blockquote",
      run: () => {
        editor?.chain().focus().toggleBlockquote().run();
      },
    },
  ];
  const content = (expanded: boolean) => (
    <div
      className={cn(
        "min-w-0 overflow-hidden rounded-lg bg-background text-foreground focus-within:ring-2 focus-within:ring-ring/50",
        !compact && "border",
        expanded && "flex min-h-0 flex-1 flex-col",
      )}
    >
      <RichTextTools editorId={id} fullscreen={expanded}>
        {!readOnly && (
          <div
            role="group"
            aria-label={`${label} formatting`}
            className="flex flex-wrap items-center gap-0 rounded-t-lg border-b border-line bg-canvas p-1"
          >
            {actions.map(({ label: actionLabel, icon: Icon, mark, run }) => (
              <Button
                key={actionLabel}
                type="button"
                variant="ghost"
                className="size-11 shrink-0 p-0"
                aria-label={actionLabel}
                title={actionLabel}
                aria-pressed={mark ? active?.[mark] : undefined}
                disabled={!editor}
                onMouseDown={(event) => event.preventDefault()}
                onPointerDown={(event) => {
                  if (actionLabel !== "Insert equation") event.preventDefault();
                }}
                onClick={run}
              >
                <Icon className="size-4" aria-hidden="true" />
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              className={cn(
                "size-11 shrink-0 p-0 font-serif text-lg italic",
                mathPanel && "bg-brand/10 text-brand ring-1 ring-inset ring-brand/30",
              )}
              data-math-tools
              aria-label="Math and science"
              title="Math and science"
              aria-expanded={mathPanel}
              aria-pressed={mathPanel}
              onMouseDown={(event) => event.preventDefault()}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                setPalette("math");
                setMathPanel(!mathPanel);
              }}
            >
              fx
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="size-11 p-0"
              aria-label="Insert image"
              title="Insert image"
              disabled={!uploadImage || uploading || !editor}
              onClick={() => imageInput.current?.click()}
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ImagePlus className="size-4" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="size-11 p-0"
              aria-label={expanded ? "Exit fullscreen" : "Edit in fullscreen"}
              onClick={() => setFullscreen(!expanded)}
            >
              {expanded ? (
                <Minimize className="size-4" />
              ) : (
                <Maximize className="size-4" />
              )}
            </Button>
          </div>
        )}
        {mathPanel && !readOnly && (
          <div data-math-tools className="min-w-0 space-y-3 border-b bg-canvas p-2">
            <p className="px-1 text-base text-muted-foreground">
              Add templates at your cursor, including inside another equation, or type
              $frac(a, b)$ and leave the field to format it. Arrow keys move through
              equations; Enter returns to text.
            </p>
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" className="min-h-11 text-base">
                  Function syntax
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-2 px-1 pb-2 text-base">
                <p>
                  Wrap functions in $…$. Paste formats immediately; typed text formats
                  when you leave the field. Invalid expressions stay as text. Equations
                  remain editable.
                </p>
                <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                  {bulkMathExamples.map((example) => (
                    <code
                      className="break-words rounded-lg bg-muted p-2 [overflow-wrap:anywhere]"
                      key={example}
                    >
                      {example}
                    </code>
                  ))}
                </div>
                <p>
                  Functions nest: $int(0, 1, frac(sqrt(x), 2), x)$. Use x, not dx.
                  Chemistry text and units use quotes. Formatting does not calculate or
                  balance reactions.
                </p>
              </CollapsibleContent>
            </Collapsible>
            <Tabs
              className="min-w-0 w-full max-w-full flex-col"
              value={palette}
              onValueChange={(value) => {
                if (
                  value === "math" ||
                  value === "physics" ||
                  value === "chemistry" ||
                  value === "symbols"
                )
                  setPalette(value);
              }}
            >
              <TabsList
                aria-label="Template subject"
                variant="line"
                className="h-auto! min-h-11 min-w-0 w-full max-w-full justify-start overflow-x-auto rounded-none border-b border-line p-0"
              >
                {(["math", "physics", "chemistry", "symbols"] as const).map((key) => (
                  <TabsTrigger
                    value={key}
                    key={key}
                    className="h-11 flex-none shrink-0 rounded-none border-0 border-b-2 border-transparent px-3 text-base capitalize shadow-none after:hidden data-[state=active]:border-brand data-[state=active]:bg-transparent data-[state=active]:text-brand data-[state=active]:shadow-none"
                  >
                    {key}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={palette} className="min-w-0 space-y-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {scienceTemplates
                    .filter((template) => template.group === palette)
                    .map((template) => (
                      <Button
                        key={template.id}
                        type="button"
                        variant="outline"
                        aria-label={`Insert ${template.label} template`}
                        title={template.label}
                        className="h-auto min-h-11 min-w-0 overflow-hidden p-2"
                        onMouseDown={(event) => event.preventDefault()}
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => {
                          const bodySlot = template.slots.findIndex((slot) =>
                            /^(Expression|Base|Numerator|Function|Vector|Quantity)/.test(
                              slot,
                            ),
                          );
                          insertMath(template.pattern, Math.max(0, bodySlot));
                        }}
                      >
                        <span
                          className="pointer-events-none max-w-full overflow-x-auto"
                          aria-hidden="true"
                          dangerouslySetInnerHTML={{
                            __html: katex.renderToString(
                              templateLatex(
                                template.id,
                                template.slots.map(() => "x"),
                              ),
                              {
                                trust: false,
                                throwOnError: false,
                                maxExpand: 1000,
                                maxSize: 20,
                              },
                            ),
                          }}
                        />
                      </Button>
                    ))}
                </div>
                {palette === "symbols" && (
                  <div className="grid grid-cols-4 gap-2">
                    {sciencePalettes.symbols.map((item) => (
                      <Button
                        key={item.label}
                        variant="outline"
                        type="button"
                        className="min-h-11 min-w-0 text-base"
                        onMouseDown={(event) => event.preventDefault()}
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => insertMath(item.latex)}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
            <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
              <span className="text-sm text-muted-foreground">Equation slots</span>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  className="size-11 p-0"
                  aria-label="Previous equation slot"
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => editor && moveMathPlaceholder(editor, true)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="size-11 p-0"
                  aria-label="Next equation slot"
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => editor && moveMathPlaceholder(editor)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </RichTextTools>
      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label="Choose an image"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void insertImage(file);
        }}
      />
      <EditorContent
        editor={editor}
        className={cn("min-w-0", expanded && "min-h-0 flex-1 overflow-y-auto")}
      />
      {error && (
        <p role="alert" className="px-3 pb-3 text-base text-destructive">
          {error}
        </p>
      )}
      {gapAnswers && !readOnly && (
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 text-base"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            editor
              ?.chain()
              .focus()
              .insertContent({ type: "inlineGap", attrs: { answer: "" } })
              .run();
          }}
        >
          Insert gap [ ]
        </Button>
      )}
      {clickToEdit && !compact && !expanded && (
        <div className="border-t p-1">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            onClick={() => setEditing(false)}
          >
            Done editing
          </Button>
        </div>
      )}
    </div>
  );
  const hasContent = hasRichTextContent(value);
  return (
    <div
      className="min-w-0 space-y-2"
      onFocusCapture={() => {
        // Activating a preview on pointer-down moves the toolbar before its click lands.
        if (editing || fullscreen) toolbar?.activate(id);
      }}
    >
      <Label
        className={compact ? "sr-only" : undefined}
        htmlFor={editing ? id : `${id}-edit`}
      >
        {label}
      </Label>
      {!fullscreen &&
        (editing ? (
          content(false)
        ) : (
          <Button
            id={`${id}-edit`}
            type="button"
            variant="outline"
            className={cn(
              "h-auto w-full justify-start whitespace-normal text-left text-base",
              compact
                ? "min-h-11 border-0 bg-transparent px-2 py-2 shadow-none"
                : "min-h-24 p-3",
            )}
            aria-label={`Edit ${label}`}
            onClick={() => {
              if (!readOnly) setEditing(true);
              if (!readOnly) toolbar?.activate(id);
            }}
          >
            {hasContent ? (
              <span
                className="dos-rich-text block min-w-0"
                dangerouslySetInnerHTML={{ __html: renderRichText(value) }}
              />
            ) : (
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Pencil className="size-4" />
                {placeholder}
              </span>
            )}
          </Button>
        ))}
      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent
          className="flex h-[90dvh] w-[calc(100%-2rem)] max-w-5xl flex-col sm:max-w-5xl"
          onEscapeKeyDown={(event) => {
            // Radix listens during capture, before MathLive can handle Escape.
            // Leave the equation first; a subsequent Escape may close fullscreen.
            if (document.activeElement?.matches(".dos-math-field"))
              event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              Edit your content with room for equations and images.
            </DialogDescription>
          </DialogHeader>
          {fullscreen && content(true)}
        </DialogContent>
      </Dialog>
    </div>
  );
}
