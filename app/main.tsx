import { useDesktopUpdates } from './components/Updates'
import { useDesktopMenu } from './core/desktop'
import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource-variable/dm-sans/index.css'
import './style.css'
import './study.css'
import './topics.css'
import './reading.css'
import { Context, pages, selection, type Page, type Fieldbook } from './core/context'
import { createSession, summarize, transition, checked, type Session, type Profile } from './core/study'
import { startPractice, continuePractice } from './core/adaptive'
import { download, loadProfile, persist } from './core/storage'
import { lessonMap, type Credential } from './core/library'
import { Brand, Modal } from './components/Common'
import { Cap, Play, Down, Left } from './components/Icons'
import { Dashboard } from './views/Dashboard'
import { Builder } from './views/Builder'
import { Reader, Library } from './views/Lessons'
import { Practice, Results } from './views/Practice'
import { ReviewQueue, Progress } from './views/Records'
import { Exam, Exams, Guide } from './views/Guide'
import { Goal } from './views/FocusPlan'
import { Drills, Tools } from './views/Drills'
import type { Deck } from './core/drills'

const libraryPages: Page[] = ['Library', 'Tools', 'Practice']
const navTitle = (p: Page) =>
  p === 'Library'
    ? 'Lessons'
    : p === 'Tools'
      ? 'Study tools'
      : p === 'Practice'
        ? 'Custom practice'
        : p === 'Progress'
          ? 'Overview'
          : 'Review & notes'
function App() {
  const [initial] = useState(loadProfile)
  const [profile, update] = useState(initial.profile),
    [warning, warn] = useState(initial.warning)
  const [page, setPage] = useState<Page>('Study'),
    [running, run] = useState(false)
  const [modal, show] = useState<'goal' | 'guide' | 'exam' | 'resume' | 'discard' | 'finish'>()
  const [examTarget, chooseExam] = useState<Credential>('ASCP')
  const [lessonId, openLesson] = useState<string>(),
    [lessonArea, pickArea] = useState(''),
    [term, search] = useState('')
  const [builder, changeBuilder] = useState(selection())
  const [report, showResults] = useState<Session>()
  const [activity, setActivity] = useState<{ deck: Deck; area: string }>()
  const savedOffset = useRef<number | undefined>(undefined)
  const [now, setNow] = useState(Date.now())
  const history = useMemo(() => summarize(profile.log), [profile.log])
  const { session } = profile
  const active = session && session.phase !== 'done' ? session : undefined
  const lesson = lessonMap.get(lessonId || '')
  const deadline = active?.deadline
  const updates = useDesktopUpdates(
    profile,
    warning
      ? 'Resolve the progress warning before updating.'
      : deadline
        ? 'Finish your timed session before updating. The timer is still running.'
        : running || activity
          ? 'Return to Study before updating so you can keep your place.'
          : '',
  )
  const displayed = report ?? (running && session?.phase === 'done' ? session : undefined)
  const mainPage =
    lesson || libraryPages.includes(page) ? 'Library' : page === 'Review' ? 'Progress' : page
  const links: Page[] =
    mainPage === 'Library' ? libraryPages : mainPage === 'Progress' ? ['Progress', 'Review'] : []
  useEffect(() => {
    if (warning) return
    try {
      persist(profile)
    } catch {
      warn('Progress cannot be saved automatically. Export a backup from Progress before closing.')
    }
  }, [profile, warning])
  useEffect(() => {
    function checkTime() {
      const at = Date.now()
      setNow(at)
      if (deadline !== undefined && at >= deadline) {
        update((prev) => transition(prev, { type: 'expire' }, at))
        show(undefined)
        if (!running) go('Progress')
      }
    }
    checkTime()
    const id = setInterval(checkTime, deadline ? 1000 : 30000)
    window.addEventListener('focus', checkTime)
    document.addEventListener('visibilitychange', checkTime)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', checkTime)
      document.removeEventListener('visibilitychange', checkTime)
    }
  }, [deadline, running])
  useEffect(() => {
    if (lessonId) return
    if (
      (report || activity || page === 'Progress' || page === 'Review') &&
      savedOffset.current !== undefined
    ) {
      window.scrollTo(0, savedOffset.current)
      savedOffset.current = undefined
    } else window.scrollTo(0, 0)
  }, [page, running, report, lessonId, builder.area, displayed?.started, activity])
  function go(next: Page) {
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
  useDesktopMenu((command) => {
    if (document.querySelector('dialog[open]')) return
    if (command === 'updates') updates.check()
    else if (command === 'export') download(profile)
    else if (command === 'preferences') show('goal')
    else if (command === 'guide') show('guide')
    else if (command === 'resume') active ? resume() : go('Study')
    else if (!activity && pages.includes(command)) go(command)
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
  function restore(data: Profile) {
    try {
      persist(data)
      update(data)
      warn('')
      go('Progress')
    } catch {
      warn('The backup could not be saved. Current progress is unchanged.')
    }
  }
  const app: Fieldbook = {
    profile,
    update,
    history,
    now,
    go,
    showResults,
    restore,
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
    showExam: (target) => {
      chooseExam(target ?? profile.plan?.target ?? 'ASCP')
      show(active ? 'resume' : 'exam')
    },
    start: (set, title, mode, adjustOrder) => {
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
      if (displayed && !lessonId) {
        savedOffset.current = window.scrollY
        showResults(displayed)
      }
      if (!lessonId && (activity || page === 'Progress' || page === 'Review'))
        savedOffset.current = window.scrollY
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
  const close = () => show(undefined)
  const endReview = () => go(page)
  return (
    <Context.Provider value={app}>
      {warning && <div role="alert">{warning}</div>}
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
            {page === 'Study' && !lesson && !modal && updates.banner}
            {report && lesson && (
              <button className="text return" onClick={() => openLesson(undefined)}>
                <Left size={16} />
                Back to {report.title} results
              </button>
            )}
            {lesson && !report && (activity || page === 'Review' || page === 'Progress') && (
              <button className="text return" onClick={() => openLesson(undefined)}>
                <Left size={16} />
                Back to {activity ? 'exercises' : page === 'Review' ? 'review queue' : 'progress'}
              </button>
            )}
            {active && (page !== 'Study' || lesson) && !activity && !report && (
              <div className="resume row">
                <div className="grow">
                  <strong>{active.title}</strong>
                  <small>
                    {active.deadline ? 'Timer running' : 'Saved session'} ·{' '}
                    {active.stream
                      ? checked(active) + ' answered'
                      : active.index === -1
                        ? 'Review answers'
                        : 'Case ' + (active.index + 1) + ' of ' + active.items.length}
                  </small>
                </div>
                <button className="primary" onClick={resume}>
                  <Play size={15} />
                  {lesson ? 'Back to question' : 'Resume'}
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
              <Reader key={lesson.id} lesson={lesson} back={() => go('Library')} />
            ) : page === 'Study' ? (
              <Dashboard />
            ) : page === 'Practice' ? (
              <Builder value={builder} change={changeBuilder} />
            ) : page === 'Library' ? (
              <Library area={lessonArea} setArea={pickArea} term={term} setTerm={search} />
            ) : page === 'Exams' ? (
              <Exams />
            ) : page === 'Tools' ? (
              <section className="sub">
                <h1>Study tools</h1>
                <p>Practice a skill with your Study selections, or choose another subject.</p>
                <Tools />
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
      {modal === 'exam' && <Exam close={close} initial={examTarget} />}
      {modal === 'resume' && active && (
        <Modal title="Session in progress" onClose={close}>
          <p>
            {active.stream
              ? 'Finish or resume your practice before starting another set.'
              : 'Resume ' + active.title + ' or discard it before starting another set.'}
          </p>
          <div className="row">
            <button className="primary" onClick={resume}>
              Resume
            </button>
            {active.stream && checked(active) > 0 ? (
              <button onClick={finish}>Finish &amp; review</button>
            ) : (
              <button onClick={app.discard}>Discard session</button>
            )}
          </div>
        </Modal>
      )}
      {modal === 'finish' && (
        <Modal title="Finish practice?" onClose={close}>
          <p>Your current choice hasn’t been checked. Only checked answers will count.</p>
          <div className="row">
            <button onClick={close}>Go back</button>
            <button className="primary" onClick={finish}>
              Finish practice
            </button>
          </div>
        </Modal>
      )}
      {modal === 'discard' && active && (
        <Modal title="Discard this session?" onClose={close}>
          <p>
            {active.deadline
              ? 'Unsubmitted timed answers will be lost.'
              : 'Your checked answers will stay in your history.'}
          </p>
          <div className="row">
            <button onClick={close}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                update((v) => ({ ...v, session: undefined }))
                close()
              }}
            >
              Discard session
            </button>
          </div>
        </Modal>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
