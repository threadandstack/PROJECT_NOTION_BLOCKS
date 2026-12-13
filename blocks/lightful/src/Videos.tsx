import { useMemo, useState } from "react"
import { CircleIcon, OutIcon, PlusIcon, SectionIcon } from "./icons"
import { pickVideo } from "./picks"
import { shortDay } from "./snapshots"
import type { Row } from "./rows"
import type { Video } from "./videoPlan"
import { bySeries, nextVideoStep, planVideos, VIDEO_STEPS, videoStepAt } from "./videoPlan"

/**
 * The videos being planned, in the manner of the scratchpad: a line to add an
 * idea on, and a circle on each row that a press moves on a step, from idea
 * through script, shoot and edit to done. A video's script lives in its Notion
 * page, which a custom page can't read, so pressing a row opens that page.
 */

function VideoRows({ videos, steps, named = false, onStep, onOpen }: { videos: readonly Video<Row>[]; steps: readonly string[]; /** The series is already written above these rows. */ named?: boolean; onStep: (video: Video<Row>) => void; onOpen: (video: Video<Row>) => void }) {
  return (
    <ul className="scratch-list">
      {videos.map((video) => {
        const step = VIDEO_STEPS[videoStepAt(video.status)]
        const next = nextVideoStep(video.status, steps)
        const note = [named ? "" : video.epic, video.shootDate ? `Shoot ${shortDay(video.shootDate)}` : "", video.date && !video.shootDate ? shortDay(video.date) : ""].filter(Boolean).join(" · ")
        return (
          <li key={video.id} className="scratch-row video-row" {...pickVideo(video, onOpen)} onClick={() => onOpen(video)}>
            <button
              type="button"
              className="scratch-step"
              onClick={(event) => {
                event.stopPropagation()
                onStep(video)
              }}
              aria-label={`${step.label}. Move to ${next.label}`}
              title={`${step.label}: press for ${next.label}`}
            >
              <CircleIcon ring={typeof step.ring === "number" ? Math.min(step.ring, 0.9999) : step.ring} color={step.color} />
            </button>
            <button type="button" className="scratch-idea video-name">
              <span>{video.title}</span>
              {video.description && <span className="video-words">{video.description}</span>}
            </button>
            {note && <span className="scratch-status video-note">{note}</span>}
            <span className="scratch-status">{step.label}</span>
            <span className="video-out" aria-hidden="true">
              <OutIcon />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function Videos({
  videos,
  steps,
  quiet,
  onAdd,
  onStep,
  onOpen,
}: {
  videos: readonly Video<Row>[]
  /** The Status options the database really has, so a press never asks for one it lacks. */
  steps: readonly string[]
  /** Said in place of the lists while the videos are on their way, or when the database isn't connected. */
  quiet: string | null
  /** Make an idea from a name. Resolves true once Notion has taken it. */
  onAdd: (name: string) => Promise<boolean>
  /** Move a video on to its next step, in place. */
  onStep: (video: Video<Row>) => void
  /** Open the video's page in Notion, over this one. */
  onOpen: (video: Video<Row>) => void
}) {
  const plan = useMemo(() => planVideos(videos), [videos])
  const series = useMemo(() => bySeries(plan.making), [plan.making])
  const [name, setName] = useState("")
  const [adding, setAdding] = useState(false)
  // The video didn't reach Notion: said under the field, with the name still in it.
  const [failed, setFailed] = useState(false)
  const add = async () => {
    const wanted = name.trim()
    if (!wanted || adding) return
    setAdding(true)
    setFailed(false)
    // Whatever happens, the field comes back: a failure is said here and by the page, never by a dead field.
    const made = await onAdd(wanted).catch(() => false)
    setAdding(false)
    setFailed(!made)
    if (made) setName("")
  }

  return (
    <div className="view is-scratch is-videos">
      <header className="view-head">
        <h1 className="view-title">Videos</h1>
      </header>
      <p className="view-lede">Press a circle to move a video on a step.</p>

      {/* Not a form element: Notion's sandbox blocks form submission, so Enter is caught on the field itself. */}
      <div className="scratch-add">
        <PlusIcon />
        <input
          className="scratch-input"
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setFailed(false)
          }}
          placeholder="Add a video idea"
          aria-label="A new video's name"
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            event.preventDefault()
            void add()
          }}
          readOnly={adding}
        />
      </div>
      {failed && (
        <p className="board-empty is-wrong" role="alert">
          Not added, and still in the field. Press Enter to try again.
        </p>
      )}

      {quiet ? (
        <p className="board-empty">{quiet}</p>
      ) : (
        <>
          <section className="video-group" aria-label="In the making">
            <h2 className="board-heading">
              <SectionIcon name="making" />
              In the making
              {plan.making.length > 0 && <span className="board-count">{plan.making.length}</span>}
            </h2>
            {plan.making.length === 0 ? (
              <p className="board-empty">Nothing in the making. Press an idea's circle to plan it.</p>
            ) : (
              series.map((group) => (
                <div key={group.epic || "none"} className="video-series">
                  {series.length > 1 && <p className="video-series-name">{group.epic || "No series"}</p>}
                  <VideoRows videos={group.videos} steps={steps} named={series.length > 1} onStep={onStep} onOpen={onOpen} />
                </div>
              ))
            )}
          </section>

          <section className="video-group" aria-label="Ideas">
            <h2 className="board-heading">
              <SectionIcon name="ideas" />
              Ideas
              {plan.ideas.length > 0 && <span className="board-count">{plan.ideas.length}</span>}
            </h2>
            {plan.ideas.length === 0 ? <p className="board-empty">Video ideas you add wait here.</p> : <VideoRows videos={plan.ideas} steps={steps} onStep={onStep} onOpen={onOpen} />}
          </section>

          {plan.done.length > 0 && (
            <section className="video-group" aria-label="Done">
              <h2 className="board-heading">
                <SectionIcon name="done" />
                Done
                <span className="board-count">{plan.done.length}</span>
              </h2>
              <VideoRows videos={plan.done} steps={steps} onStep={onStep} onOpen={onOpen} />
            </section>
          )}
        </>
      )}
    </div>
  )
}
