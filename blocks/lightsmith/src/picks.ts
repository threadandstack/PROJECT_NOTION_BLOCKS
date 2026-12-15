import { pickable } from "./Picker"
import type { Post } from "./posts"
import { isLoose, STATUS_IDEA } from "./posts"
import type { Row } from "./rows"
import type { Video } from "./videoPlan"

/**
 * Which of Lightsmith's rows can be chosen and deleted (Picker.tsx), and what
 * each is called. Spread the result onto the row's outermost element.
 *
 * A post already handed to the scheduler, and one that has gone out, can't be
 * chosen: deleting its row here would not stop it going out, or would lose
 * the record of what did.
 */
export function pickPost(post: Post<Row>, onOpen?: (post: Post<Row>) => void): { "data-pick"?: string } {
  if (!isLoose(post)) return {}
  return pickable(
    {
      id: post.id,
      remove: () => post.row.remove(),
      restore: () => post.row.restore(),
      // "Open" in the menu opens the post where the page writes it, not its Notion page.
      ...(onOpen ? { open: async () => onOpen(post) } : {}),
    },
    post.status === STATUS_IDEA ? "idea" : "post"
  )
}

export function pickVideo(video: Video<Row>, onOpen?: (video: Video<Row>) => void): { "data-pick": string } {
  return pickable(
    {
      id: video.id,
      remove: () => video.row.remove(),
      restore: () => video.row.restore(),
      ...(onOpen ? { open: async () => onOpen(video) } : {}),
    },
    "video"
  )
}

/** The rows chosen at this moment, read from the page: the Picker paints them. */
export const pickedIds = (): string[] => [...document.querySelectorAll<HTMLElement>("[data-pick][data-picked]")].flatMap((node) => (node.dataset.pick ? [node.dataset.pick] : []))
