import { Navigate } from 'react-router'
import { LOCALES } from '@/i18n'

/**
 * Leads `/` to the default language, without leaving `/` in the history.
 *
 * @returns The redirection
 */
export default function Start() {
  return <Navigate to={`/${LOCALES[0]}`} replace />
}
