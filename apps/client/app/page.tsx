import { Button } from '@bookie/ui/button'

/**
 * The home page, still the Next.js starter page.
 *
 * @returns The page
 */
export default function Home() {
  return (
    <div className='h-screen items-center flex flex-col justify-center gap-4'>
      <Button label='Publish' state='brand' />
    </div>
  )
}
