import type { FC, ReactNode } from 'react'
import { useEffect, useRef } from 'react'

import { MenuIcon } from 'lucide-react'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The props of {@link Menu}.
 */
interface ComponentProps {
  /**
   * Its links.
   */
  children: ReactNode
}

/**
 * The menu of the header on phones.
 * A tap outside, a tap on a link or the Escape key closes it.
 *
 * @param props - The menu's props
 * @returns The button and its panel
 */
export const Menu: FC<ComponentProps> = ({ children }) => {
  const { t } = useI18N()
  const menu = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const onClick = ({ target }: MouseEvent) => {
      if (!(target instanceof Element) || !menu.current?.open) return
      if (!menu.current.contains(target) || target.closest('a')) menu.current.open = false
    }
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== 'Escape' || !menu.current?.open) return
      menu.current.open = false
      menu.current.querySelector('summary')?.focus()
    }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <details ref={menu} className='relative desk:hidden'>
      <summary aria-label={t.nav.menu} className='grid size-11 place-items-center select-none'>
        <MenuIcon />
      </summary>
      <div className='absolute inset-e-0 top-12.5 grid w-50 origin-top-right animate-open rounded-xl border border-[#353538] bg-eclipse px-5 py-2 rtl:origin-top-left'>{children}</div>
    </details>
  )
}
