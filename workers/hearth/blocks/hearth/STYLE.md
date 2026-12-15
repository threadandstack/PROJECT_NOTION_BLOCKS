# Hearth

The relationships page of the Daybreak family: a pipeline of deals and the
people behind them. It shares Daybreak's look (the photograph, the glass, the
type) and Lightsmith's shell, and lives in a worker of its own.

## What it is for

One question first: what is waiting on me? Home answers it in a sentence, then
lists the deals that are overdue, never contacted or quiet for a fortnight,
and the last few things anyone said.

## Rules

- **Everything seen can be changed where it is seen.** A deal's stage, worth,
  chance, date and notes, and a person's email, phone, role, lifecycle and
  bio, are fields on the opened card. Names are edited in the title itself.
  Deals drag between stages. Rows are selected, deleted (Notion's archive)
  and brought back with Ctrl or Cmd Z, as on the other pages.
- **People shows who is in play.** Someone with a deal, something logged, or a
  lifecycle a person chose. Names that were added and never taken further
  stay under "Everyone" and in search. Nothing is hidden for good, and the
  page never deletes anyone on its own.
- **Gmail without a mailbox.** A page cannot sign in to Google. Email history
  comes from the activity ledger another tool fills; "Write an email" and
  "Find in Gmail" open Gmail itself with only the person's address in the
  link.
- **No formulas or rollups.** The local preview cannot sample them, so the
  page works out "last contact" itself from the ledger.
- **Seven stages slide.** Each column keeps a width a deal's name can be read
  in; the board scrolls sideways when the window is narrower than that.
- **Icons start rows, titles are plain words, nothing is under 13px**, as in
  the family's other pages.

## Left out on purpose

- The messages tracker (LinkedIn and WhatsApp conversations) is not bound.
- Linking a person to a deal, or a deal to a company, is done in Notion.
- Sample data in `data/` is invented. No real person, company or deal belongs
  in this repository.
