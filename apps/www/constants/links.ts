/**
 * Where the links outside this page go.
 * Those pages don't exist yet, so each is an anchor that leads nowhere for now.
 */
export const LINKS = {
  signUp: '#sign-up',
  signIn: '#sign-in',
  contact: '#contact',
  privacy: '#privacy',
  terms: '#terms',
}

/**
 * The sections of the home page that the header and the footer lead to, in order.
 * Each is the `id` of the section, and the key of its name in the `nav` texts.
 */
export const SECTIONS = ['try', 'page', 'features', 'pricing', 'questions'] as const
