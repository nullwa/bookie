/**
 * The look of the example booking page, and how to change it.
 */
export interface LookStore {
  /**
   * The current look.
   */
  look: LookType
  /**
   * Changes the look.
   */
  setLook: (look: LookType) => void
}

/**
 * The look before the visitor changes it. Outside the provider, it can't be changed.
 */
export const lookStore: LookStore = {
  look: { trade: 'salon' },
  setLook: () => {},
}
