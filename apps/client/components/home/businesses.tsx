import { Icon, type IconName } from './icon'
import { Rail } from './rail'
import { Wall } from './wall'

//#region Constants

/**
 * The kinds of business, with their colours and what the product does for each.
 * The colours go on from one card to the next, so the row is one passage from violet to light blue.
 */
const KINDS: { icon: IconName; name: string; text: string; ground: string }[] = [
  { icon: 'scissors', name: 'Barbers and salons', text: 'let customers choose who they want, or take whoever is free.', ground: 'bg-linear-to-br from-[#4338ca] to-[#5b5cf0]' },
  { icon: 'cutlery', name: 'Restaurants', text: 'seat two at the smallest free table, and keep the big one for eight.', ground: 'bg-linear-to-br from-[#4a4fe0] to-[#2f6be6]' },
  { icon: 'ball', name: 'Sports courts', text: 'are booked on their own. Nobody on the team has to be free.', ground: 'bg-linear-to-br from-[#2b62de] to-[#0272d5]' },
  { icon: 'care', name: 'Clinics', text: 'keep a break after each visit, so the next patient doesn’t wait.', ground: 'bg-linear-to-br from-[#0467c4] to-[#0a86dc]' },
  { icon: 'leaf', name: 'Spas', text: 'offer a massage only when the therapist and the room are both free.', ground: 'bg-linear-to-br from-[#0a7dd2] to-[#0f9ce2]' },
  { icon: 'note', name: 'Studios and tutors', text: 'plan private lessons as far ahead as they like, up to a year.', ground: 'bg-linear-to-br from-[#0d92da] to-[#14b2e8]' },
]

//#endregion

//#region Component

/**
 * The kinds of business the product is for, in a row of colours.
 *
 * @returns The section
 */
export function Businesses() {
  return (
    <Rail id="businesses" title="Made for work that runs by the hour." rest="One calendar that follows the rules of your trade.">
      {KINDS.map(({ icon, name, text, ground }, index) => (
        <li key={name} className="group relative w-[min(16rem,78%)] shrink-0 snap-start pb-6">
          <div className={`relative grid h-68 place-items-center overflow-hidden rounded-xl ${ground}`}>
            <Wall shape="full" ink="white" start={index * 7} />
            <span className="relative grid size-18 place-items-center rounded-2xl bg-white text-eclipse shadow-[0_24px_48px_-16px_rgb(0_0_0/0.45)] transition-[scale] duration-500 ease-spring group-hover:scale-108">
              <span className="size-8">
                <Icon name={icon} />
              </span>
            </span>
          </div>
          <h3 className="sr-only">{name}</h3>
          <p className="mt-4 pe-4 text-[14px] leading-[1.45] text-pretty text-foreground-muted">
            <span className="font-medium text-foreground-primary">{name}</span> {text}
          </p>
        </li>
      ))}
    </Rail>
  )
}

//#endregion
