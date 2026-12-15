import bluesky from "./avatars/bluesky.jpg"
import linkedinPersonal from "./avatars/linkedin-personal.jpg"
import x from "./avatars/x.jpg"
import type { Network } from "./posts"

/**
 * Who each channel posts as: the name, handle and picture its network shows.
 * THE ORIGINAL AUTHOR'S, read once from Buffer's channel list on 11 December
 * 2026. In a template this list is empty and ./avatars holds nothing; a
 * channel with no entry here is shown by its own name and initials.
 *
 * A custom page can't ask Buffer, and Buffer's picture links expire, so the
 * pictures are kept beside the page. To refresh: list the channels in Buffer,
 * save each avatar at 160px into ./avatars, and update the entries below.
 * The key is the network, a colon, and the handle in the channel option's
 * brackets, in lower case: "Personal Linkedin (acme)" is "linkedin:acme".
 */
export type Profile = {
  /** The display name the network shows. */
  name: string
  /** The handle, without an @, where it differs from the channel option's. */
  handle?: string
  /** A bundled picture. Without one, `logo` or the initials are drawn. */
  avatar?: string
  /** Draw the page's own logo as the picture: for a company with no picture to hand. */
  logo?: boolean
  /** A company page: its picture is square on LinkedIn. */
  company?: boolean
}

const PROFILES: Record<string, Profile> = {
  "linkedin:rodgersbrendan": { name: "Brendan Rodgers", avatar: linkedinPersonal },
  "linkedin:threadandstack": { name: "Thread & Stack", logo: true, company: true },
  "x:brendan_on_x": { name: "Brendan_on_X", handle: "Brendan_on_X", avatar: x },
  "bluesky:threadandstack": { name: "Brendan", avatar: bluesky },
  // No picture kept for this one yet, so its initials are drawn.
  "threads:earnedexp": { name: "earnedexp" },
}

export function profileFor(network: Network, handle: string): Profile | undefined {
  return PROFILES[`${network}:${handle.toLowerCase()}`]
}
