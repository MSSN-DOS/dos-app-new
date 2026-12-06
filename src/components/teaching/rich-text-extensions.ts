import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { InlineMath, BlockMath } from "@tiptap/extension-mathematics";
import { mathLiveNodeView, enterAdjacentMath } from "./mathlive-node-view";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import StarterKit from "@tiptap/starter-kit";

export function richTextExtensions() {
  return [
    StarterKit.configure({ heading: false, link: false }),
    Highlight,
    Subscript,
    Superscript,
    Image.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          storagePath: {
            default: null,
            parseHTML: (element) => element.getAttribute("data-storage-path"),
            renderHTML: (attributes) =>
              typeof attributes.storagePath === "string"
                ? { "data-storage-path": attributes.storagePath }
                : {},
          },
        };
      },
    }).configure({ allowBase64: false }),
    InlineMath.extend({
      addNodeView() {
        return mathLiveNodeView;
      },
      addKeyboardShortcuts() {
        return {
          ArrowLeft: () => enterAdjacentMath(this.editor, true),
          ArrowRight: () => enterAdjacentMath(this.editor, false),
        };
      },
    }),
    BlockMath.extend({
      addNodeView() {
        return mathLiveNodeView;
      },
    }),
  ];
}
