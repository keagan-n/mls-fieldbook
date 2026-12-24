import { SessionDialogs, type Dialog } from './SessionDialogs'
import { Context, pages, selection, type Page, type Fieldbook } from './context'
import { createSession, transition, checked } from '../core/study'
import { summarize } from '../core/schedule'
import { type Session } from '../core/profile'
import { startPractice, continuePractice } from '../core/adaptive'
import { download } from '../platform/storage'
import { lessonMap, openable } from '../core/library'
import { Brand } from '../components/Common'
import { Cap, Play, Down } from '../components/Icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useProfile, type ProfileChange } from './useProfile'
import { Notice } from '../components/Status'
import { useSessionClock } from './useSessionClock'
import { libraryPages, navTitle } from './navigation'
import { useDesktopMenu } from '../platform/desktop'
import { drills, type Deck } from '../core/drills'
import { useDesktopUpdates } from '../features/updates/Updates'
import { Exams, Guide } from '../features/exams/Guide'
import { Dashboard } from '../features/study/Dashboard'
import { Goal } from '../features/study/FocusPlan'
import { Builder } from '../features/practice/Builder'
import { Practice } from '../features/practice/Practice'
import { Results } from '../features/practice/Results'
import { Reader } from '../features/lessons/Reader'
import { Library } from '../features/lessons/Library'
import { ReviewQueue } from '../features/progress/ReviewQueue'
import { LibraryTransfer } from '../features/progress/LibraryTransfer'
import { StartFresh } from '../features/progress/StartFresh'
import { Progress } from '../features/progress/Progress'
import { Drills } from '../features/drills/Drills'
import { Tools } from '../features/drills/Tools'

export function App() {
  const [workspace, setWorkspace] = useState<{ id: number; reason?: ProfileChange }>({ id: 0 })
  return (
    <Workspace
      key={workspace.id}
      initial={workspace.reason}
      onReplace={(reason) => setWorkspace((prev) => ({ id: prev.id + 1, reason }))}
    />
  )
}

// A profile change rebuilds session, dialog and recovery state in place, without
// navigating the Electron window or reopening the study library.
function Workspace({
  initial,
  onReplace,
}: {
  initial?: ProfileChange
  onReplace: (reason: ProfileChange) => void
}) {
  const { profile, update, warning, restore, startFresh, recovery, reopenProfile } =
    useProfile(onReplace)
  const [notice, setNotice] = useState(initial)
  const [page, setPage] = useState<Page>(initial === 'restored' ? 'Progress' : 'Study'),
    [running, run] = useState(false)
  const [modal, show] = useState<Dialog>()
  const [lessonId, openLesson] = useState<string>(),
    [lessonArea, pickArea] = useState(''),
    [term, search] = useState('')
  const [builder, changeBuilder] = useState(selection())
  const [report, showResults] = useState<Session>()
  const [activity, setActivity] = useState<{ deck: Deck; area: string }>()
  const fromQuestion = useRef(false)
  const revealLibrary = useRef(false)
  const savedOffset = useRef<number | undefined>(undefined)

  const history = useMemo(() => summarize(profile.log), [profile.log])
  const { session } = profile
  const pending = session && session.phase !== 'done' ? session : undefined
  const retired = !!pending && !openable(pending)
  const active = retired ? undefined : pending
  const lesson = lessonMap.get(lessonId || '')
  const deadline = active?.deadline
  const { now, setNow } = useSessionClock(deadline, running, (at) => {
    update((prev) => transition(prev, { type: 'expire' }, at))
    show(undefined)
    if (!running) go('Progress')
  })
  const updates = useDesktopUpdates(
    profile,
    recovery?.deadline !== undefined
      ? 'Reconnect your study library to finish the timed session before updating.'
      : retired && pending?.deadline
        ? 'Discard the retired timed session before updating.'
        : warning && !recovery
          ? 'Resolve the progress warning or start fresh before updating.'
          : deadline
            ? 'Finish your timed session before updating. The timer is still running.'
            : running || activity
              ? 'Return to Study before updating so you can keep your place.'
              : '',
    recovery,
  )
  const displayed = report ?? (running && session?.phase === 'done' ? session : undefined)
  const mainPage =
    lesson || libraryPages.includes(page) ? 'Library' : page === 'Review' ? 'Progress' : page
  const links: Page[] =
    mainPage === 'Library' ? libraryPages : mainPage === 'Progress' ? ['Progress', 'Review'] : []
  useEffect(() => {
    if (lessonId) return
    if (page === 'Progress' && revealLibrary.current) {
      revealLibrary.current = false
      const target = document.getElementById('study-library')
      if (target) {
        target.focus({ preventScroll: true })
        target.scrollIntoView({ block: 'center' })
        return
      }
    }
    if (savedOffset.current !== undefined) {
      window.scrollTo(0, savedOffset.current)
      savedOffset.current = undefined
    } else window.scrollTo(0, 0)
  }, [page, running, report, lessonId, builder.area, displayed?.started, activity])
  function go(next: Page, focus?: 'library') {
    revealLibrary.current = focus === 'library'
    setNotice(undefined)
    setPage(next)
    openLesson(undefined)
    showResults(undefined)
    savedOffset.current = undefined
    setActivity(undefined)
    run(false)
    show(undefined)
    setNow(Date.now())
    window.scrollTo(0, 0)
  }
  function resume() {
    if (!active) return
    go('Study')
    run(true)
  }
  function exitLesson() {
    if (fromQuestion.current && active) resume()
    else openLesson(undefined)
  }
  const returnLabel = report
    ? 'Back to ' + report.title + ' results'
    : activity
      ? 'Back to exercises'
      : fromQuestion.current && active
        ? 'Back to question'
        : page === 'Review'
          ? 'Back to review queue'
          : page === 'Progress'
            ? 'Back to progress'
            : 'Exit lesson'
  useDesktopMenu((command) => {
    if (document.querySelector('dialog[open]')) return
    if (command === 'updates') void updates.check()
    else if (command === 'export') download(recovery?.raw ?? profile)
    else if (recovery) return
    else if (command === 'preferences') show('goal')
    else if (command === 'guide') show('guide')
    else if (command === 'resume') {
      if (active) resume()
      else go('Study')
    } else if (!activity && pages.includes(command)) go(command)
  })
  function finish() {
    if (!active?.stream) return
    if (
      active.phase === 'answer' &&
      active.items[active.index].pick !== undefined &&
      modal !== 'finish'
    ) {
      show('finish')
      return
    }
    const at = Date.now()
    update((prev) => transition(prev, { type: 'finish' }, at))
    go('Study')
    run(checked(active) > 0)
  }
  const app: Fieldbook = {
    temporary: !!warning,
    profile,
    update,
    history,
    now,
    go,
    showResults: (s) => {
      if (active?.mode === 'Exam' && s.mode === 'Exam') {
        show('resume')
        return
      }
      if (s.phase === 'done' && openable(s)) showResults(s)
    },
    restore,
    startFresh,
    reopenProfile,
    resume,
    finish,
    discard: () => show('discard'),
    goal: () => show('goal'),
    showGuide: () => show('guide'),
    drill: (deck, area = 'Focus') => {
      if (active?.deadline) {
        show('resume')
        return
      }
      show(undefined)
      setActivity({ deck, area })
    },
    showExam: () => go('Exams'),
    start: (set, title, mode, adjustOrder) => {
      if (retired) {
        go('Study')
        return
      }
      if (active) {
        show('resume')
        return
      }
      if (!set.length) return
      const next = createSession(set, title, mode, Date.now(), adjustOrder, profile.plan?.target)
      update((p) => ({ ...p, session: next }))
      go(page)
      run(true)
    },
    continuous: (subjects, id) => {
      if (retired) {
        go('Study')
        return
      }
      const at = Date.now()
      const next = active ? continuePractice(profile, at, id) : startPractice(profile, subjects, at, id)
      if (next === profile) {
        show('resume')
        return
      }
      update(next)
      go('Study')
      run(true)
    },
    focus: (area, id) => {
      changeBuilder(selection(area, id))
      go('Practice')
    },
    learn: (id) => {
      setNotice(undefined)
      if (!lessonMap.has(id)) return
      if (!lessonId) {
        fromQuestion.current = running && !!active
        savedOffset.current = window.scrollY
        if (displayed) showResults(displayed)
      }
      update((p) => ({ ...p, lastLesson: id }))
      run(false)
      openLesson(id)
    },
    toggleSave: (id) =>
      update((p) => ({
        ...p,
        saved: p.saved.includes(id) ? p.saved.filter((i) => i !== id) : [...p.saved, id],
      })),
  }
  if (recovery)
    return (
      <Context.Provider value={app}>
        <main className="wrap">
          <section className="sub reconnect">
            <Brand />
            {updates.banner}
            <h1>Reconnect your study library</h1>
            <p>
              Your progress is still here. Fieldbook found {recovery.answers} saved{' '}
              {recovery.answers === 1 ? 'answer' : 'answers'}, but can’t open {recovery.missing} local{' '}
              {recovery.missing === 1 ? 'question' : 'questions'}.
            </p>
            {recovery.deadline !== undefined && (
              <p role="status">
                Your timed session keeps its original deadline. Reconnect to resume or record the result.
              </p>
            )}
            <LibraryTransfer recovery={recovery} />
            <div className="row">
              <button className="secondary" onClick={() => window.location.reload()}>
                Try again
              </button>
              <StartFresh />
              <button className="text" onClick={() => download(recovery.raw)}>
                Export saved progress
              </button>
            </div>
            <footer>{updates.footer}</footer>
          </section>
        </main>
        {updates.dialog}
      </Context.Provider>
    )
  const close = () => show(undefined)
  const endReview = () => go(page)
  return (
    <Context.Provider value={app}>
      {warning && (
        <div role="alert">
          {warning} <StartFresh />
        </div>
      )}
      {displayed && (
        <div hidden={!!lesson}>
          <Results key={displayed.started} s={displayed} exit={endReview} />
        </div>
      )}
      {activity && (
        <div hidden={!!lesson}>
          <Drills
            deck={activity.deck}
            initialArea={activity.area}
            close={() => setActivity(undefined)}
          />
        </div>
      )}
      {(displayed || activity) && !lesson ? null : running && session ? (
        <Practice exit={() => go('Study')} />
      ) : (
        <>
          <header>
            <div className="wrap row spread">
              <Brand home={() => go('Study')} />
              <nav aria-label="Main">
                {pages.map((name) => (
                  <button
                    key={name}
                    aria-current={mainPage === name ? 'page' : undefined}
                    onClick={() => go(name)}
                  >
                    {name}
                  </button>
                ))}
              </nav>
              <button className="secondary guide" onClick={app.goal}>
                <Cap size={18} />
                {profile.plan?.target ?? 'ASCP'} MLS <Down size={15} />
              </button>
            </div>
          </header>
          <main className="wrap">
            {notice && !warning && !lesson && (
              <Notice
                onClose={() => setNotice(undefined)}
                title={
                  notice === 'reset'
                    ? 'Progress reset'
                    : notice === 'restored'
                      ? 'Progress restored'
                      : 'Saved progress reopened'
                }
              >
                {notice === 'reset'
                  ? 'Your study library and backup files are unchanged.'
                  : 'Your saved answers and reading list are ready.'}
              </Notice>
            )}
            {page === 'Study' && !lesson && !modal && updates.banner}
            {retired && !lesson && (
              <section className="sub" role="status">
                <h2>Session unavailable</h2>
                <p>
                  This session uses questions outside the active bank. Your scores and notes are saved.
                  Discard the session to start a new one.
                </p>
                <button className="secondary" onClick={app.discard}>
                  Discard session
                </button>
              </section>
            )}
            {active && !lesson && page !== 'Study' && !activity && !report && (
              <div className="resume row">
                <div className="grow">
                  <strong>{active.title}</strong>
                  <small>
                    {active.deadline ? 'Timer running' : warning ? 'Temporary session' : 'Saved session'}{' '}
                    ·{' '}
                    {active.stream
                      ? checked(active) + ' answered'
                      : active.index === -1
                        ? 'Review answers'
                        : 'Case ' + (active.index + 1) + ' of ' + active.items.length}
                  </small>
                </div>
                <button className="primary" onClick={resume}>
                  <Play size={15} />
                  Resume
                </button>
                {active.stream && checked(active) > 0 ? (
                  <button onClick={finish}>Finish &amp; review</button>
                ) : (
                  <button onClick={app.discard}>Discard</button>
                )}
              </div>
            )}
            {!lesson && links.length > 0 && (
              <div className="subnav row">
                {links.map((p) => (
                  <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}>
                    {navTitle(p)}
                  </button>
                ))}
              </div>
            )}
            {page === 'Progress' && (
              <div hidden={!!lesson}>
                <Progress />
              </div>
            )}
            {page === 'Review' && (
              <div hidden={!!lesson}>
                <ReviewQueue />
              </div>
            )}
            {lesson ? (
              <Reader
                key={lesson.id}
                lesson={lesson}
                back={() => go('Library')}
                exit={exitLesson}
                returnLabel={returnLabel}
              />
            ) : page === 'Study' ? (
              retired ? null : (
                <Dashboard />
              )
            ) : page === 'Practice' ? (
              <Builder value={builder} change={changeBuilder} />
            ) : page === 'Library' ? (
              <Library area={lessonArea} setArea={pickArea} term={term} setTerm={search} />
            ) : page === 'Exams' ? (
              <Exams />
            ) : page === 'Tools' ? (
              <section className="sub">
                <h1>Study tools</h1>
                <p>
                  {drills.length
                    ? 'Practice a skill with your Study selections, or choose another subject.'
                    : 'No recall exercises are available in this library.'}
                </p>
                {drills.length ? (
                  <Tools />
                ) : (
                  <button className="text" onClick={() => go('Library')}>
                    Browse lessons
                  </button>
                )}
              </section>
            ) : null}
            <footer>
              Independent MLS study tool · Clinical review pending ·{' '}
              {warning ? 'Temporary progress' : 'Progress saved locally'}
              {updates.footer}
            </footer>
          </main>
        </>
      )}
      {updates.dialog}
      {modal === 'guide' && <Guide close={close} />}
      {modal === 'goal' && <Goal close={close} />}
      <SessionDialogs modal={modal} close={close} />
    </Context.Provider>
  )
}
