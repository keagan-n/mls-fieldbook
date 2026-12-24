import { useId, useState, type ReactNode } from 'react'
import { groupLessons } from '../core/topicGroups'
import type { Topic } from '../core/library'
import { SubjectIcon } from './Common'
import { Down, Right } from './Icons'

export function LessonGroups<T extends Topic>({
  items,
  children,
  ranked = false,
  action,
  priority,
  noun = 'topics',
}: {
  items: T[]
  children: (lesson: T) => ReactNode
  ranked?: boolean
  priority?: string[]
  action?: (name: string, rows: T[]) => ReactNode
  noun?: 'lessons' | 'topics'
}) {
  const prefix = useId()
  const [closed, setClosed] = useState<string[]>([])
  return groupLessons(items, ranked, priority).map(({ area, groups, count }) => {
    const collapsed = closed.includes(area)
    const id = prefix + area.replaceAll(' ', '')
    return (
      <div key={area} className="subject-group">
        <h2>
          <button
            className="subject-heading"
            aria-expanded={!collapsed}
            aria-controls={id}
            onClick={() =>
              setClosed((current) =>
                collapsed ? current.filter((name) => name !== area) : [...current, area],
              )
            }
          >
            <SubjectIcon area={area} />
            <span className="grow">{area}</span>
            <small>
              {count} {count === 1 ? noun.slice(0, -1) : noun}
            </small>
            {collapsed ? <Right size={18} /> : <Down size={18} />}
          </button>
        </h2>
        <div id={id} hidden={collapsed}>
          {groups.map(({ name, rows }) => (
            <div key={name} className="topic-group">
              <div className="group-title row spread">
                <h3>{name}</h3>
                {action?.(name, rows)}
              </div>
              {rows.map(children)}
            </div>
          ))}
        </div>
      </div>
    )
  })
}
