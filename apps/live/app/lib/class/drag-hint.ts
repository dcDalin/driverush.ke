import { toast } from "~/lib/class/notify";

/** A click on a piece's tile: pieces go down by dragging, so say how. */
export function dragHint() {
  toast("Drag it onto a road", {
    id: "drag-hint",
    description: "Hold it, move it over the board and let go.",
  });
}
