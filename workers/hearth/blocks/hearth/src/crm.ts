/**
 * What the page knows about deals, people and the messages between them. No
 * React and no Notion in here, so it can be tested: rows come in as plain
 * values by property key, and everything a view shows is worked out below.
 */

export type Value = string | number | boolean | string[] | null | undefined
export type Source<R = unknown> = { id: string; propertiesByKey: Record<string, Value> } & R

const text = (value: Value): string => (typeof value === "string" ? value.trim() : "")
const list = (value: Value): string[] => (Array.isArray(value) ? value : [])
const numberOf = (value: Value): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined)

/** Notion writes one page id two ways, with and without dashes. This is the one way the page compares them. */
export const key = (id: string): string => id.replace(/-/g, "").toLowerCase()
const keys = (value: Value): string[] => list(value).map(key)

// ── Deals ────────────────────────────────────────────────────────────────────

/** The stages a deal moves through, in order, and where each sits. Names are the database's own. */
export const STAGES = [
  { name: "New Leads", label: "New", open: true },
  { name: "Identified", label: "Identified", open: true },
  { name: "Follow-up", label: "Follow-up", open: true },
  { name: "Exploratory", label: "Exploratory", open: true },
  { name: "Diagnostic", label: "Diagnostic", open: true },
  { name: "Proposal", label: "Proposal", open: true },
  { name: "Booked", label: "Booked", open: false },
  { name: "Alumni", label: "Alumni", open: false },
  { name: "Lost", label: "Lost", open: false },
  { name: "Ghosts & Unqualified", label: "Gone quiet", open: false },
] as const

export const FIRST_STAGE = "New Leads"
export const WON_STAGE = "Booked"
const OPEN = new Set<string>(STAGES.filter((stage) => stage.open).map((stage) => stage.name))
/** A stage the page doesn't know, or none at all, counts as open: the board shows such a deal in its first column. */
export const isOpenStage = (stage: string): boolean => OPEN.has(stage) || !STAGES.some((one) => one.name === stage)
export const stageLabel = (stage: string): string => STAGES.find((one) => one.name === stage)?.label ?? (stage || "No stage")

export type Deal<R = unknown> = {
  id: string
  name: string
  stage: string
  value?: number
  /** Between 0 and 1. */
  chance?: number
  closeBy: string
  contacted: string
  notes: string
  people: string[]
  companies: string[]
  row: Source<R>
}

export function toDeals<R>(rows: readonly Source<R>[]): Deal<R>[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    const chance = numberOf(p.chance)
    return {
      id: key(row.id),
      name: text(p.title),
      stage: text(p.stage),
      value: numberOf(p.value),
      // Notion keeps a percentage as a share; a database that keeps it as a whole number is read the same.
      chance: chance === undefined ? undefined : chance > 1 ? chance / 100 : chance,
      closeBy: text(p.closeBy),
      contacted: text(p.contacted),
      notes: text(p.notes),
      people: keys(p.contacts),
      companies: keys(p.companies),
      row,
    }
  })
}

export const dealName = (deal: Pick<Deal, "name">): string => deal.name || "Untitled deal"

/** What a deal is worth today: its value by its chance. A deal with no chance set counts in full. */
export const forecastOf = (deal: Pick<Deal, "value" | "chance">): number => (deal.value ?? 0) * (deal.chance ?? 1)

// ── People and companies ─────────────────────────────────────────────────────

export type Person<R = unknown> = {
  id: string
  name: string
  email: string
  phone: string
  job: string
  lifecycle: string
  kinds: string[]
  linkedin: string
  bio: string
  companies: string[]
  deals: string[]
  row: Source<R>
}

export function toPeople<R>(rows: readonly Source<R>[]): Person<R>[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    return {
      id: key(row.id),
      name: text(p.title),
      email: text(p.email),
      phone: text(p.phone),
      job: text(p.job),
      lifecycle: text(p.lifecycle),
      kinds: list(p.kind),
      linkedin: text(p.linkedin),
      bio: text(p.bio),
      companies: keys(p.company),
      deals: keys(p.deals),
      row,
    }
  })
}

export const personName = (person: Pick<Person, "name">): string => person.name || "No name yet"

export type Company = { id: string; name: string; website: string }

export function toCompanies(rows: readonly Source[]): Company[] {
  return rows.map((row) => ({ id: key(row.id), name: text(row.propertiesByKey.title), website: text(row.propertiesByKey.website) }))
}

// ── Messages and meetings ────────────────────────────────────────────────────

/** One logged contact: an email, a message, a meeting. */
export type Touch = {
  id: string
  title: string
  at: string
  channel: string
  /** "Inbound", "Outbound", "Reply" and so on. */
  kind: string
  summary: string
  link: string
  people: string[]
  deals: string[]
}

export function toTouches(rows: readonly Source[]): Touch[] {
  return rows
    .map((row) => {
      const p = row.propertiesByKey
      return {
        id: key(row.id),
        title: text(p.title),
        at: text(p.date),
        channel: text(p.channel),
        kind: text(p.kind),
        summary: text(p.summary),
        link: text(p.link),
        people: keys(p.contact),
        deals: keys(p.deal),
      }
    })
    .sort((one, other) => other.at.localeCompare(one.at))
}

/** True when you sent it, as far as the record says. */
export const isOutward = (touch: Pick<Touch, "kind">): boolean => touch.kind === "Outbound" || touch.kind === "Sent"

// ── The whole picture ────────────────────────────────────────────────────────

export type Book<D = unknown, P = unknown> = {
  deals: Deal<D>[]
  people: Person<P>[]
  companies: Map<string, Company>
  touches: Touch[]
  person: Map<string, Person<P>>
  deal: Map<string, Deal<D>>
}

export function bookOf<D, P>(deals: Deal<D>[], people: Person<P>[], companies: Company[], touches: Touch[]): Book<D, P> {
  return {
    deals,
    people,
    touches,
    companies: new Map(companies.map((company) => [company.id, company])),
    person: new Map(people.map((person) => [person.id, person])),
    deal: new Map(deals.map((deal) => [deal.id, deal])),
  }
}

/** A deal's people: those the deal names, and those who name the deal. */
export function peopleOf<D, P>(book: Book<D, P>, deal: Deal<D>): Person<P>[] {
  const ids = new Set(deal.people)
  for (const person of book.people) if (person.deals.includes(deal.id)) ids.add(person.id)
  return [...ids].flatMap((id) => (book.person.has(id) ? [book.person.get(id)!] : []))
}

/** A person's deals, open ones first. */
export function dealsOf<D, P>(book: Book<D, P>, person: Person<P>): Deal<D>[] {
  const ids = new Set(person.deals)
  for (const deal of book.deals) if (deal.people.includes(person.id)) ids.add(deal.id)
  return [...ids].flatMap((id) => (book.deal.has(id) ? [book.deal.get(id)!] : [])).sort((one, other) => Number(isOpenStage(other.stage)) - Number(isOpenStage(one.stage)))
}

export function companyOfDeal(book: Book, deal: Deal): string {
  for (const id of deal.companies) if (book.companies.get(id)?.name) return book.companies.get(id)!.name
  for (const person of peopleOf(book, deal)) if (companyOfPerson(book, person)) return companyOfPerson(book, person)
  return ""
}

export function companyOfPerson(book: Book, person: Person): string {
  for (const id of person.companies) if (book.companies.get(id)?.name) return book.companies.get(id)!.name
  return ""
}

/** Everything logged with a person, newest first. */
export const touchesOfPerson = (book: Book, person: Person): Touch[] => book.touches.filter((touch) => touch.people.includes(person.id))

/** Everything logged against a deal or with any of its people, newest first. */
export function touchesOfDeal(book: Book, deal: Deal): Touch[] {
  const people = new Set(peopleOf(book, deal).map((person) => person.id))
  return book.touches.filter((touch) => touch.deals.includes(deal.id) || touch.people.some((id) => people.has(id)))
}

/** When a deal was last touched: the newest thing logged, or the date it was last contacted, whichever is later. */
export function lastTouch(book: Book, deal: Deal): string {
  const logged = touchesOfDeal(book, deal)[0]?.at ?? ""
  return logged > deal.contacted ? logged : deal.contacted
}

// ── Time and money, in words ─────────────────────────────────────────────────

const DAY = 86400000
const startOfDay = (when: Date): number => new Date(when.getFullYear(), when.getMonth(), when.getDate()).getTime()

/** Whole days from a date to now. A date still to come is negative. Nothing for no date. */
export function daysSince(iso: string, now: Date): number | undefined {
  if (!iso) return undefined
  const then = new Date(iso.length === 10 ? `${iso}T00:00` : iso)
  if (Number.isNaN(then.getTime())) return undefined
  return Math.round((startOfDay(now) - startOfDay(then)) / DAY)
}

/** "today", "yesterday", "5 days ago", "3 weeks ago", "4 months ago", "over a year ago". */
export function agoText(iso: string, now: Date): string {
  const days = daysSince(iso, now)
  if (days === undefined) return ""
  if (days < 0) return inText(-days)
  if (days === 0) return "today"
  if (days === 1) return "yesterday"
  if (days < 14) return `${days} days ago`
  if (days < 60) return `${Math.round(days / 7)} weeks ago`
  if (days < 365) return `${Math.round(days / 30)} months ago`
  return "over a year ago"
}

function inText(days: number): string {
  if (days === 1) return "tomorrow"
  if (days < 14) return `in ${days} days`
  if (days < 60) return `in ${Math.round(days / 7)} weeks`
  return `in ${Math.round(days / 30)} months`
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "14 Dec", with the year when it isn't this one. */
export function dayText(iso: string, now: Date): string {
  if (!iso) return ""
  const when = new Date(iso.length === 10 ? `${iso}T00:00` : iso)
  if (Number.isNaN(when.getTime())) return ""
  const day = `${when.getDate()} ${MONTHS[when.getMonth()]}`
  return when.getFullYear() === now.getFullYear() ? day : `${day} ${when.getFullYear()}`
}

/** "£4,500", "£12k", "£1.2m". Nothing for nothing. */
export function money(amount: number | undefined): string {
  if (!amount) return ""
  const round = Math.round(amount)
  if (round >= 1000000) return `£${(round / 1000000).toFixed(1).replace(/\.0$/, "")}m`
  if (round >= 10000) return `£${Math.round(round / 1000)}k`
  return `£${round.toLocaleString("en-GB")}`
}

// ── The board ────────────────────────────────────────────────────────────────

export type Column<D = unknown> = { stage: string; label: string; deals: Deal<D>[]; worth: number }

/** The open stages left to right, then Booked. Deals with a stage the page doesn't know sit in the first column. */
export function planBoard<D>(deals: readonly Deal<D>[], closed = false): Column<D>[] {
  const shown: { name: string; label: string }[] = STAGES.filter((stage) => (closed ? !stage.open && stage.name !== WON_STAGE : stage.open || stage.name === WON_STAGE))
  const known = new Set<string>(STAGES.map((stage) => stage.name))
  // A stage the database has that the page wasn't told about keeps its own name and its own column, ahead of the rest.
  const own = closed ? [] : [...new Set(deals.map((deal) => deal.stage).filter((stage) => stage && !known.has(stage)))].map((name) => ({ name, label: name }))
  return [...own, ...shown].map((stage) => {
    const here = deals.filter((deal) => deal.stage === stage.name || (!closed && stage.name === FIRST_STAGE && !deal.stage))
    return { stage: stage.name, label: stage.label, deals: here, worth: here.reduce((sum, deal) => sum + (deal.value ?? 0), 0) }
  })
}

/**
 * The latest things said with someone the page knows. A ledger also collects
 * what was never about a person or a deal (alerts, receipts, digests); those
 * are left out. One line for each person, or each deal where no person is
 * known: a thread of six replies is one conversation, not six.
 */
export function heardLately<D, P>(book: Book<D, P>, limit: number): Touch[] {
  const seen = new Set<string>()
  const latest: Touch[] = []
  for (const touch of book.touches) {
    const about = touch.people.find((id) => book.person.has(id)) ?? touch.deals.find((id) => book.deal.has(id))
    if (!about || seen.has(about)) continue
    seen.add(about)
    latest.push(touch)
    if (latest.length === limit) break
  }
  return latest
}

/**
 * A column read from the top as a list of what to do: the deals waiting on
 * you first, the longest-waiting at the head, then the rest with the most
 * recently touched last.
 */
export function byUrgency<D, P>(book: Book<D, P>, deals: readonly Deal<D>[], waiting: readonly Waiting<D>[]): Deal<D>[] {
  const place = new Map(waiting.map((one, at) => [one.deal.id, at]))
  return [...deals].sort((one, other) => {
    const a = place.get(one.id)
    const b = place.get(other.id)
    if (a !== undefined || b !== undefined) return (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER)
    return lastTouch(book, one).localeCompare(lastTouch(book, other))
  })
}

/** Deals as they will be once moves the page has asked for are answered. */
export function withStages<D>(deals: readonly Deal<D>[], moved: Readonly<Record<string, string>>): Deal<D>[] {
  return deals.map((deal) => (moved[deal.id] && moved[deal.id] !== deal.stage ? { ...deal, stage: moved[deal.id] } : deal))
}

/** The moves Notion has now answered. */
export const settled = (deals: readonly Deal[], moved: Readonly<Record<string, string>>): string[] => deals.filter((deal) => moved[deal.id] === deal.stage).map((deal) => deal.id)

/** The stage either side of a deal's own, for moving it without dragging. */
export function stageMoves(stage: string): { stage: string; label: string }[] {
  const at = STAGES.findIndex((one) => one.name === stage)
  if (at < 0) return []
  const moves: { stage: string; label: string }[] = []
  if (at > 0 && STAGES[at - 1].open) moves.push({ stage: STAGES[at - 1].name, label: `Back to ${STAGES[at - 1].label}` })
  if (at < STAGES.length - 1 && (STAGES[at + 1].open || STAGES[at + 1].name === WON_STAGE) && isOpenStage(stage)) moves.push({ stage: STAGES[at + 1].name, label: `On to ${STAGES[at + 1].label}` })
  return moves
}

// ── Home ─────────────────────────────────────────────────────────────────────

export type Waiting<D = unknown> = { deal: Deal<D>; days: number | undefined; why: string }

/**
 * The open deals that need you, the longest-waiting first: nobody has been in
 * touch for `quietDays`, nothing has ever been logged, or the date to close by
 * has passed.
 */
export function needsYou<D, P>(book: Book<D, P>, now: Date, quietDays: number): Waiting<D>[] {
  const waiting: Waiting<D>[] = []
  for (const deal of book.deals) {
    if (!isOpenStage(deal.stage)) continue
    const days = daysSince(lastTouch(book, deal), now)
    const late = daysSince(deal.closeBy, now)
    if (late !== undefined && late > 0) waiting.push({ deal, days, why: `Due ${agoText(deal.closeBy, now)}` })
    else if (days === undefined) waiting.push({ deal, days, why: "Nothing logged yet" })
    else if (days >= quietDays) waiting.push({ deal, days, why: `Last contact ${agoText(lastTouch(book, deal), now)}` })
  }
  return waiting.sort((one, other) => (other.days ?? Number.MAX_SAFE_INTEGER) - (one.days ?? Number.MAX_SAFE_INTEGER))
}

export type Glance = { open: number; worth: number; forecast: number; waiting: number }

export function glanceOf<D, P>(book: Book<D, P>, now: Date, quietDays: number): Glance {
  const open = book.deals.filter((deal) => isOpenStage(deal.stage))
  return {
    open: open.length,
    worth: open.reduce((sum, deal) => sum + (deal.value ?? 0), 0),
    forecast: open.reduce((sum, deal) => sum + forecastOf(deal), 0),
    waiting: needsYou(book, now, quietDays).length,
  }
}

/** The one line at the top of Home. */
export function homeLine(glance: Glance): string {
  if (glance.open === 0) return "No open deals."
  if (glance.waiting === 0) return glance.open === 1 ? "One open deal, and it is in hand." : `${glance.open} open deals, all in hand.`
  return glance.waiting === 1 ? "One deal is waiting on you." : `${glance.waiting} deals are waiting on you.`
}

// ── People in play ───────────────────────────────────────────────────────────

/** Lifecycles that only say a person was added, or was ruled out. */
const IDLE = new Set(["", "New Lead", "Unqualified"])

/**
 * A person is in play when there is something going on with them: a deal,
 * something logged, or a lifecycle someone chose. Everyone else is a name
 * that was added and never taken further, and stays out of the way.
 */
export function inPlay<D, P>(book: Book<D, P>, person: Person<P>): boolean {
  if (!IDLE.has(person.lifecycle)) return true
  if (dealsOf(book, person).length > 0) return true
  return book.touches.some((touch) => touch.people.includes(person.id))
}

export type PersonLine<P = unknown> = { person: Person<P>; company: string; last: string; open: boolean }

/** People for the list: in play only unless `everyone`, narrowed by what was typed, most recently in touch first. */
export function peopleList<D, P>(book: Book<D, P>, query: string, everyone: boolean): PersonLine<P>[] {
  const wanted = query.trim().toLowerCase()
  const latest = new Map<string, string>()
  for (const touch of book.touches) for (const id of touch.people) if (!latest.has(id)) latest.set(id, touch.at)
  return book.people
    .filter((person) => everyone || wanted.length > 0 || inPlay(book, person))
    .map((person) => ({ person, company: companyOfPerson(book, person), last: latest.get(person.id) ?? "", open: dealsOf(book, person).some((deal) => isOpenStage(deal.stage)) }))
    .filter((line) => !wanted || [line.person.name, line.person.email, line.person.job, line.company].some((part) => part.toLowerCase().includes(wanted)))
    .sort((one, other) => Number(other.open) - Number(one.open) || other.last.localeCompare(one.last) || personName(one.person).localeCompare(personName(other.person)))
}

// ── Gmail ────────────────────────────────────────────────────────────────────

const GMAIL = "https://mail.google.com/mail/"

/** A new Gmail draft addressed to someone. Nothing is sent: Gmail opens with the draft. */
export const gmailDraft = (email: string): string => (email ? `${GMAIL}?view=cm&fs=1&to=${encodeURIComponent(email)}` : "")

/** Every Gmail thread with someone, found by their address. */
export const gmailThreads = (email: string): string => (email ? `${GMAIL}#search/${encodeURIComponent(`from:${email} OR to:${email}`)}` : "")

/** A logged email's own thread, when the record kept a link to it. */
export const touchLink = (touch: Pick<Touch, "link">): string => (/^https:\/\//.test(touch.link) ? touch.link : "")
