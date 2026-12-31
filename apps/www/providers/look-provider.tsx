import { useState, type ReactNode } from 'react'
import { LookContext, START_LOOK } from './store/look'

/**
 * Keeps the look of the example booking page, because links in other sections change it too.
 *
 * @param props - The provider's props
 * @param props.children - The page
 * @returns The page, with the look available in it
 */
export function LookProvider({ children }: { children: ReactNode }) {
  return <LookContext value={useState(START_LOOK)}>{children}</LookContext>
}
