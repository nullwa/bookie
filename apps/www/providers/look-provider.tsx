'use client'

import type { JSX, ReactNode } from 'react'
import { createContext, useContext, useState } from 'react'
import { lookStore, type Look, type LookStore } from '@/providers/store/look-store'

//#region Provider

/**
 * The props of {@link LookProvider}.
 */
interface ComponentProps {
  children: ReactNode
}

/**
 * Keeps the look of the example booking page, because links in other sections change it too.
 *
 * @param props - The provider's props
 * @param props.children - The page
 * @returns The page, with the look available in it
 */
export function LookProvider({ children }: ComponentProps): JSX.Element {
  const [look, setLook] = useState<Look>(lookStore.look)

  return <LookContext.Provider value={{ look, setLook }}>{children}</LookContext.Provider>
}

//#endregion

//#region Context

/**
 * The look of the example booking page, and the function that changes it.
 */
const LookContext = createContext<LookStore>(lookStore)

/**
 * Reads the look of the example booking page.
 *
 * @returns The look, and the function that changes it
 */
export const useLook = () => useContext(LookContext)

//#endregion
