import { decks, drillSet } from '../../core/drills'
import { defaultPlan, availablePlan } from '../../core/plan'
import { useApp } from '../../shell/context'
import { Flashcards, Calculator, Chart, Right } from '../../components/Icons'

const icons = [Flashcards, Calculator, Chart]
export function Tools({ due = false }: { due?: boolean }) {
  const { drill, profile, now } = useApp()
  const plan = availablePlan(profile.plan ?? defaultPlan())
  const area = due ? 'Due' : 'Focus'
  const tools = decks.map((k, i) => {
    const { due: ready, selected, group } = drillSet(k, area, plan, profile.drills, now)
    if (!group.length || (due && !ready.length)) return null
    const Icon = icons[i]
    const summary = !selected.length
      ? 'Choose another subject'
      : ready.length
        ? ready.length + ' due'
        : i === 0
          ? 'Explain it from memory'
          : i === 1
            ? 'Work through the numbers'
            : 'Recall exam values'
    return (
      <button className="line" key={k} onClick={() => drill(k, area)}>
        <Icon size={19} />
        <span className="grow">
          {k}
          <small>{summary}</small>
        </span>
        <Right size={16} />
      </button>
    )
  })
  return tools.some(Boolean) ? <section className="drill-tools panel">{tools}</section> : null
}
