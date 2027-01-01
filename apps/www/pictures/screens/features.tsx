import { Avatar } from '@bookie/ui/avatar'
import { Button } from '@bookie/ui/button'
import { Card } from '@bookie/ui/card'
import { Switch } from '@bookie/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@bookie/ui/table'
import type { ReactNode } from 'react'
import { useT } from '@/providers/store/i18n'
import { BookingStatus } from '@/components/booking'
import { Icon, type IconName } from '@/components/icon'

//#region Screens

/**
 * The bookings of a day, whatever way they came.
 * On phones the service, the status and the icons leave the table.
 *
 * @returns The screen
 */
export function Bookings() {
  const t = useT()
  const { table, sources } = t.features
  const { people, words } = t
  const bookings: { time: string; customer: string; service: string; icon: IconName; source: string }[] = [
    { time: '11:15', customer: people.maya, service: t.haircut.name, icon: 'door', source: sources.door },
    { time: '12:00', customer: people.farah, service: t.services.manicure, icon: 'link', source: sources.page },
    { time: '13:15', customer: people.salma, service: t.blowDry.name, icon: 'phone', source: sources.phone },
    { time: '14:00', customer: people.hana, service: t.haircut.name, icon: 'link', source: sources.page },
  ]
  return (
    <Scene className='h-73'>
      <Table variant='card'>
        <TableHeader>
          <TableRow>
            <TableHead>{table.time}</TableHead>
            <TableHead>{table.customer}</TableHead>
            <TableHead className='max-desk:hidden'>{table.service}</TableHead>
            <TableHead>{table.source}</TableHead>
            <TableHead className='max-desk:hidden'>{table.status}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bookings.map(({ time, customer, service, icon, source }) => (
            <TableRow key={time}>
              <TableCell>
                <span className='text-foreground-muted'>{time}</span>
              </TableCell>
              <TableCell>
                <span className='flex items-center gap-1.5 font-medium'>
                  <Avatar alt='' fallback={customer[0]} />
                  {customer}
                </span>
              </TableCell>
              <TableCell className='max-desk:hidden'>{service}</TableCell>
              <TableCell>
                <span className='flex items-center gap-1.5 whitespace-nowrap'>
                  <Icon name={icon} size={14} stroke={1.7} className='text-sky max-desk:hidden' />
                  {source}
                </span>
              </TableCell>
              <TableCell className='max-desk:hidden'>
                <BookingStatus label={time === '14:00' ? words.waiting : words.confirmed} waiting={time === '14:00'} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Scene>
  )
}

/**
 * A phone at night, with two requests.
 *
 * @returns The screen
 */
export function Night() {
  const t = useT()
  const { features: text } = t
  return (
    <Scene className='h-80 desk:h-73'>
      <div className='relative h-full px-3 pb-4 desk:px-4'>
        <div className='absolute inset-x-0 -top-4.5 bottom-0 rounded-t-xl bg-eclipse ring ring-white/9' />
        <div className='relative mb-4 text-center'>
          <div className='text-5xl leading-none font-semibold tracking-[-0.03em]'>00:16</div>
          <div className='mt-1.5 text-foreground-muted'>{text.nightDate}</div>
        </div>
        <div className='relative grid gap-2'>
          {text.nightRequests.map((request, index) => (
            <Card key={request}>
              <div className='flex items-center gap-2.5 text-sm'>
                <span className='grid size-8 flex-none place-items-center rounded-lg bg-brand'>
                  <Icon name='calendar' />
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='flex justify-between gap-2'>
                    <strong className='font-semibold'>{t.words.newRequest}</strong>
                    <span className='text-foreground-muted'>{index === 0 ? text.now : '23:48'}</span>
                  </span>
                  <span className='text-foreground-muted'>{request}</span>
                </span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </Scene>
  )
}

/**
 * The people of the salon and their roles.
 *
 * @returns The screen
 */
export function Team() {
  const t = useT()
  const { people } = t
  const { invite, roles } = t.features
  return (
    <Scene className='h-72'>
      <Card titleAs='p' title={t.words.team} action={<Button label={invite} state='neutral' variant='outline' prefix={<Icon name='plus' stroke={2.2} />} />}>
        {[
          [people.yasmine, roles.owner],
          [people.dora, roles.manager],
          [people.sami, roles.staff],
          [people.amel, roles.staff],
        ].map(([name, role]) => (
          <div key={name} className='flex items-center gap-2.5 border-t border-hairline py-1.5'>
            <Avatar alt='' fallback={name[0]} />
            <span className='flex-1 font-medium'>{name}</span>
            <Button label={role} state='neutral' variant='outline' suffix={<Icon name='down' stroke={1.7} className='text-foreground-muted' />} />
          </div>
        ))}
      </Card>
    </Scene>
  )
}

/**
 * The e-mail sent the day before a visit.
 *
 * @returns The screen
 */
export function Reminder() {
  const t = useT()
  const { features: text } = t
  return (
    <Scene className='h-72'>
      <Card>
        <div className='flex items-center gap-2.25 pb-2.5 text-sm leading-[1.35]'>
          <Avatar alt='' fallback={t.salon[0]} />
          <span className='flex-1'>
            <strong className='block font-semibold'>{t.salon}</strong>
            <span className='text-foreground-muted'>{text.toHana}</span>
          </span>
          <span className='text-foreground-muted'>{text.sentAt}</span>
        </div>
        <div className='border-t border-hairline pt-2.5 text-sm'>
          <strong className='text-lg leading-[1.4] font-semibold'>{text.seeYou}</strong>
          <div className='my-2.5 flex items-center gap-3 rounded-lg bg-surface-tertiary p-[9px]'>
            <span className='w-10 overflow-hidden rounded-md bg-white text-center leading-[1.2] text-eclipse'>
              <span className='block bg-brand py-0.5 text-xs leading-[1.2] text-white'>{text.march}</span>
              <strong className='block py-0.5 text-lg leading-[1.2] font-semibold'>18</strong>
            </span>
            <span>
              <strong className='block font-semibold'>{text.visit}</strong>
              <span className='text-foreground-muted'>{text.visitTime}</span>
            </span>
          </div>
          <div className='grid'>
            <Button label={text.change} state='neutral' variant='outline' />
          </div>
        </div>
      </Card>
    </Scene>
  )
}

/**
 * Four days with Friday afternoon closed, and the two bookings it touches.
 *
 * @returns The screen
 */
export function Closure() {
  const { features: text } = useT()
  return (
    <Scene className='h-72'>
      <Card>
        <div className='flex items-center justify-between pb-2.5 text-sm'>
          <span>
            <strong className='font-semibold'>{text.afternoon}</strong> <span className='text-foreground-muted'>{text.closed}</span>
          </span>
          <Switch aria-label={text.closed} state='brand' defaultChecked />
        </div>
        <div className='-mx-4 grid grid-cols-4 border-t border-hairline text-center text-sm'>
          {text.closedDays.map((day, index) => (
            <div key={day} className='border-s border-hairline first:border-0'>
              <div className={`leading-[26px] whitespace-nowrap ${index === 2 ? 'font-semibold' : 'text-foreground-muted'}`}>{day}</div>
              <div className='relative h-28 border-t border-hairline'>
                {index === 2 && <span className='absolute inset-x-0 top-[58px] bottom-0 hatch' />}
                {BLOCKS[index].map(({ top, height, colour }) => (
                  <span key={top} style={{ top, height }} className={`absolute inset-x-[3px] rounded-sm border-s-3 ${colour}`} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className='-mx-4 -mb-4 flex items-center gap-2.5 bg-warning-alt px-4 py-2 text-sm font-medium text-warning-alt-foreground'>
          <Icon name='clock' size={15} stroke={1.7} />
          <span className='flex-1'>{text.review}</span>
          {text.view}
        </div>
      </Card>
    </Scene>
  )
}

//#endregion

//#region Helpers

/**
 * The colours of the blocks of {@link BLOCKS}.
 */
const BLOCK = {
  blue: 'border-brand bg-white/12',
  purple: 'border-[#9152d5] bg-white/12',
  green: 'border-[#17c964] bg-white/12',
  touched: 'border-[#f5a524] bg-[#f5a524]/32',
}

/**
 * The bookings of the four days of {@link Closure}: their place and their height, in pixels, and their colours.
 */
const BLOCKS = [
  [
    { top: 6, height: 22, colour: BLOCK.blue },
    { top: 34, height: 16, colour: BLOCK.purple },
    { top: 68, height: 28, colour: BLOCK.blue },
  ],
  [
    { top: 6, height: 16, colour: BLOCK.green },
    { top: 28, height: 30, colour: BLOCK.blue },
    { top: 66, height: 18, colour: BLOCK.purple },
    { top: 90, height: 14, colour: BLOCK.blue },
  ],
  [
    { top: 6, height: 24, colour: BLOCK.blue },
    { top: 36, height: 14, colour: BLOCK.green },
    { top: 66, height: 16, colour: BLOCK.touched },
    { top: 88, height: 18, colour: BLOCK.touched },
  ],
  [
    { top: 10, height: 28, colour: BLOCK.purple },
    { top: 44, height: 18, colour: BLOCK.blue },
    { top: 76, height: 24, colour: BLOCK.green },
  ],
]

/**
 * The frame of a screen on its sky, which the page draws. The lower edge cuts what doesn't fit.
 *
 * @param props - The scene's props
 * @param props.className - The class of its height
 * @param props.children - The screen
 * @returns The scene
 */
function Scene({ className, children }: { className: string; children: ReactNode }) {
  return <div className={`dark overflow-hidden px-6 pt-6 text-sm leading-[1.4] text-snow tabular-nums ${className}`}>{children}</div>
}

//#endregion
